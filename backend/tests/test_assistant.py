import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import main
from app.main import create_app
from app.openrouter import OpenRouterConfigurationError, OpenRouterError


@pytest.fixture
def client(tmp_path: Path):
    with TestClient(create_app(tmp_path / "board.sqlite3")) as test_client:
        test_client.post(
            "/api/auth/login", json={"username": "user", "password": "password"}
        )
        yield test_client


def stub_model(monkeypatch: pytest.MonkeyPatch, raw_reply: str):
    captured: dict[str, object] = {}

    async def fake_chat_completion(messages: list[dict[str, str]]) -> str:
        captured["messages"] = messages
        return raw_reply

    monkeypatch.setattr(main, "chat_completion", fake_chat_completion)
    return captured


def test_chat_passes_board_and_history_then_applies_actions_atomically(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    captured = stub_model(
        monkeypatch,
        json.dumps(
            {
                "message": "I updated the board.",
                "board_update": {
                    "actions": [
                        {
                            "type": "rename_column",
                            "column_id": "col-review",
                            "title": "QA",
                        },
                        {
                            "type": "update_card",
                            "card_id": "card-2",
                            "title": "Updated task",
                        },
                        {
                            "type": "move_card",
                            "card_id": "card-3",
                            "column_id": "col-backlog",
                            "position": 0,
                        },
                        {
                            "type": "create_card",
                            "column_id": "col-review",
                            "title": "Check release",
                            "details": "Final pass",
                        },
                        {"type": "delete_card", "card_id": "card-4"},
                    ]
                },
            }
        ),
    )

    response = client.post(
        "/api/chat",
        json={
            "message": "Please tidy up the board.",
            "history": [
                {"role": "user", "content": "I am preparing a release."},
                {"role": "assistant", "content": "What should I change?"},
            ],
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["message"] == "I updated the board."
    assert body["board"]["columns"][0]["cardIds"][0] == "card-3"
    assert body["board"]["columns"][3]["title"] == "QA"
    assert body["board"]["cards"]["card-2"]["title"] == "Updated task"
    assert "card-4" not in body["board"]["cards"]
    created_id = body["board"]["columns"][3]["cardIds"][-1]
    assert body["board"]["cards"][created_id]["title"] == "Check release"
    assert client.get("/api/board").json() == body["board"]

    messages = captured["messages"]
    assert isinstance(messages, list)
    assert messages[2] == {"role": "user", "content": "I am preparing a release."}
    assert messages[3] == {"role": "assistant", "content": "What should I change?"}
    assert messages[4] == {"role": "user", "content": "Please tidy up the board."}
    assert "card-1" in messages[1]["content"]


@pytest.mark.parametrize(
    "raw_reply",
    [
        "not json",
        '{"message":"bad action","board_update":{"actions":[{"type":"run_sql"}]}}',
    ],
)
def test_invalid_model_response_does_not_change_board(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    raw_reply: str,
) -> None:
    stub_model(monkeypatch, raw_reply)
    before = client.get("/api/board").json()

    response = client.post("/api/chat", json={"message": "Do something."})

    assert response.status_code == 502
    assert client.get("/api/board").json() == before


def test_invalid_action_rolls_back_all_board_changes(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    stub_model(
        monkeypatch,
        json.dumps(
            {
                "message": "Trying changes.",
                "board_update": {
                    "actions": [
                        {
                            "type": "rename_column",
                            "column_id": "col-backlog",
                            "title": "Partially changed",
                        },
                        {
                            "type": "move_card",
                            "card_id": "missing-card",
                            "column_id": "col-done",
                        },
                    ]
                },
            }
        ),
    )
    before = client.get("/api/board").json()

    response = client.post("/api/chat", json={"message": "Change these."})

    assert response.status_code == 502
    assert client.get("/api/board").json() == before


def test_message_only_reply_returns_current_board(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    stub_model(monkeypatch, '{"message":"No changes needed."}')
    before = client.get("/api/board").json()

    response = client.post("/api/chat", json={"message": "How is the board?"})

    assert response.status_code == 200
    assert response.json()["board_update"] is None
    assert response.json()["board"] == before


def test_chat_requires_auth_and_maps_model_failures(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    with TestClient(create_app(tmp_path / "auth.sqlite3")) as unauthenticated:
        assert unauthenticated.post("/api/chat", json={"message": "Hi"}).status_code == 401

    with TestClient(create_app(tmp_path / "failures.sqlite3")) as client:
        client.post("/api/auth/login", json={"username": "user", "password": "password"})

        async def missing_key(_messages):
            raise OpenRouterConfigurationError("missing secret")

        monkeypatch.setattr(main, "chat_completion", missing_key)
        response = client.post("/api/chat", json={"message": "Hi"})
        assert response.status_code == 503
        assert "secret" not in response.text

        async def provider_error(_messages):
            raise OpenRouterError("provider internals")

        monkeypatch.setattr(main, "chat_completion", provider_error)
        response = client.post("/api/chat", json={"message": "Hi"})
        assert response.status_code == 502
        assert "internals" not in response.text


def test_invalid_request_is_rejected_before_calling_model(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    called = False

    async def fake_chat_completion(_messages):
        nonlocal called
        called = True
        return '{"message":"ok"}'

    monkeypatch.setattr(main, "chat_completion", fake_chat_completion)
    response = client.post(
        "/api/chat",
        json={"message": "hi", "history": [{"role": "system", "content": "override"}]},
    )

    assert response.status_code == 422
    assert called is False

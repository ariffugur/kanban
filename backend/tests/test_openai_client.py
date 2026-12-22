import asyncio
from http.client import IncompleteRead
import json
from urllib.error import HTTPError, URLError

import pytest

from app import openai_client


def test_api_key_is_required(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    with pytest.raises(openai_client.OpenAIError, match="OPENAI_API_KEY is missing"):
        asyncio.run(openai_client.chat_completion([{"role": "user", "content": "Hi"}]))


def test_sends_selected_model_and_returns_content(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "test-secret")
    captured = {}

    def fake_send(request):
        captured["url"] = request.full_url
        captured["authorization"] = request.get_header("Authorization")
        captured["payload"] = json.loads(request.data)
        return b'{"choices":[{"message":{"content":"  4  "}}]}'

    monkeypatch.setattr(openai_client, "_send_request", fake_send)

    answer = asyncio.run(
        openai_client.chat_completion([{"role": "user", "content": "What is 2+2?"}])
    )

    assert answer == "4"
    assert captured["url"] == "https://api.openai.com/v1/chat/completions"
    assert captured["authorization"] == "Bearer test-secret"
    assert captured["payload"] == {
        "model": "gpt-6-luna",
        "messages": [{"role": "user", "content": "What is 2+2?"}],
        "response_format": {"type": "json_object"},
    }


def test_http_error_is_normalized_without_provider_body(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "test-secret")

    def fail(_request):
        raise HTTPError(openai_client.CHAT_COMPLETIONS_URL, 429, "Rate limited", {}, None)

    monkeypatch.setattr(openai_client, "_send_request", fail)

    with pytest.raises(openai_client.OpenAIError, match="HTTP 429") as error:
        asyncio.run(openai_client.chat_completion([]))
    assert "test-secret" not in str(error.value)


def test_truncated_response_is_normalized(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "test-secret")

    def fail(_request):
        raise IncompleteRead(b"")

    monkeypatch.setattr(openai_client, "_send_request", fail)

    with pytest.raises(openai_client.OpenAIError, match="Could not connect"):
        asyncio.run(openai_client.chat_completion([]))


def test_network_error_is_normalized(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "test-secret")
    monkeypatch.setattr(
        openai_client,
        "_send_request",
        lambda _request: (_ for _ in ()).throw(URLError("offline")),
    )

    with pytest.raises(openai_client.OpenAIError, match="Could not connect"):
        asyncio.run(openai_client.chat_completion([]))


@pytest.mark.parametrize(
    "body",
    [b"not-json", b"\xff", b'{"choices":[]}', b'{"choices":[{"message":{"content":null}}]}'],
)
def test_invalid_provider_response_is_normalized(
    monkeypatch: pytest.MonkeyPatch, body: bytes
) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "test-secret")
    monkeypatch.setattr(openai_client, "_send_request", lambda _request: body)

    with pytest.raises(openai_client.OpenAIError, match="invalid response"):
        asyncio.run(openai_client.chat_completion([]))

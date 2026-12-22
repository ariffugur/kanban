from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.db import SCHEMA_PATH, connect, seed_board
from app.main import SESSION_COOKIE, create_app


@pytest.fixture
def client(tmp_path: Path):
    app = create_app(tmp_path / "kanban.sqlite3")
    with TestClient(app) as test_client:
        yield test_client


def sign_in(client: TestClient) -> None:
    response = client.post(
        "/api/auth/login", json={"username": "user", "password": "password"}
    )
    assert response.status_code == 200


def test_authentication_is_required_and_demo_login_sets_http_only_cookie(
    client: TestClient,
) -> None:
    assert client.get("/api/board").status_code == 401
    bad_login = client.post(
        "/api/auth/login", json={"username": "user", "password": "wrong"}
    )
    assert bad_login.status_code == 401
    assert SESSION_COOKIE not in client.cookies

    login = client.post(
        "/api/auth/login", json={"username": "user", "password": "password"}
    )
    assert login.status_code == 200
    set_cookie = login.headers["set-cookie"].lower()
    assert "httponly" in set_cookie
    assert "samesite=lax" in set_cookie
    assert client.cookies.get(SESSION_COOKIE)
    assert client.get("/api/auth/me").json() == {"username": "user"}


def test_logout_invalidates_session(client: TestClient) -> None:
    sign_in(client)

    response = client.post("/api/auth/logout")

    assert response.status_code == 204
    assert client.get("/api/board").status_code == 401


def test_first_start_creates_seeded_board(client: TestClient) -> None:
    sign_in(client)

    response = client.get("/api/board")

    assert response.status_code == 200
    board = response.json()
    assert [column["title"] for column in board["columns"]] == [
        "Backlog",
        "Discovery",
        "In Progress",
        "Review",
        "Done",
    ]
    assert len(board["cards"]) == 8
    assert board["columns"][0]["cardIds"] == ["card-1", "card-2"]


def test_column_rename_and_validation(client: TestClient) -> None:
    sign_in(client)

    renamed = client.patch(
        "/api/board/columns/col-backlog", json={"title": "  Ready  "}
    )
    assert renamed.status_code == 200
    assert renamed.json()["title"] == "Ready"
    assert client.patch(
        "/api/board/columns/col-backlog", json={"title": "   "}
    ).status_code == 422
    assert client.patch(
        "/api/board/columns/not-this-users-column", json={"title": "Hidden"}
    ).status_code == 404


def test_card_create_edit_delete_and_order(client: TestClient) -> None:
    sign_in(client)

    created = client.post(
        "/api/board/columns/col-backlog/cards",
        json={"title": "  New task  ", "details": "Initial notes"},
    )
    assert created.status_code == 201
    card_id = created.json()["id"]
    assert created.json()["title"] == "New task"
    assert client.get("/api/board").json()["columns"][0]["cardIds"] == [
        "card-1",
        "card-2",
        card_id,
    ]

    updated = client.patch(
        f"/api/board/cards/{card_id}", json={"title": "Revised task", "details": "New notes"}
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Revised task"
    assert updated.json()["details"] == "New notes"
    assert client.patch(f"/api/board/cards/{card_id}", json={}).status_code == 422

    deleted = client.delete(f"/api/board/cards/{card_id}")
    assert deleted.status_code == 204
    board = client.get("/api/board").json()
    assert board["columns"][0]["cardIds"] == ["card-1", "card-2"]
    assert card_id not in board["cards"]
    assert client.delete(f"/api/board/cards/{card_id}").status_code == 404


def test_card_can_reorder_move_and_reject_invalid_position(client: TestClient) -> None:
    sign_in(client)

    reordered = client.patch(
        "/api/board/cards/card-1/move",
        json={"column_id": "col-backlog", "position": 1},
    )
    assert reordered.status_code == 200
    assert reordered.json()["columns"][0]["cardIds"] == ["card-2", "card-1"]

    moved = client.patch(
        "/api/board/cards/card-1/move",
        json={"column_id": "col-done", "position": 1},
    )
    assert moved.status_code == 200
    board = moved.json()
    assert board["columns"][0]["cardIds"] == ["card-2"]
    assert board["columns"][4]["cardIds"] == ["card-7", "card-1", "card-8"]

    invalid_position = client.patch(
        "/api/board/cards/card-1/move",
        json={"column_id": "col-backlog", "position": 99},
    )
    assert invalid_position.status_code == 422
    assert client.get("/api/board").json()["columns"][4]["cardIds"] == [
        "card-7",
        "card-1",
        "card-8",
    ]
    assert client.patch(
        "/api/board/cards/card-1/move",
        json={"column_id": "missing-column", "position": 0},
    ).status_code == 404


def test_board_data_is_scoped_to_authenticated_user(client: TestClient) -> None:
    sign_in(client)
    database_path = client.app.state.database_path

    with connect(database_path) as connection, connection:
        connection.execute("INSERT INTO users (username) VALUES ('other-user')")
        other_user_id = connection.execute(
            "SELECT id FROM users WHERE username = 'other-user'"
        ).fetchone()["id"]
        connection.execute(
            "INSERT INTO boards (user_id, name) VALUES (?, 'Other board')",
            (other_user_id,),
        )
        other_board_id = connection.execute(
            "SELECT id FROM boards WHERE user_id = ?", (other_user_id,)
        ).fetchone()["id"]
        connection.execute(
            "INSERT INTO board_columns (id, board_id, title, position) "
            "VALUES ('other-column', ?, 'Other', 0)",
            (other_board_id,),
        )
        connection.execute(
            "INSERT INTO cards (id, column_id, title, position) "
            "VALUES ('other-card', 'other-column', 'Private', 0)"
        )

    assert client.patch(
        "/api/board/columns/other-column", json={"title": "Changed"}
    ).status_code == 404
    assert client.patch(
        "/api/board/cards/other-card", json={"title": "Changed"}
    ).status_code == 404
    assert "other-card" not in client.get("/api/board").json()["cards"]


def test_database_reopen_preserves_changes(tmp_path: Path) -> None:
    database_path = tmp_path / "kanban.sqlite3"
    with TestClient(create_app(database_path)) as first_client:
        sign_in(first_client)
        first_client.patch(
            "/api/board/columns/col-backlog", json={"title": "Persisted"}
        )

    with TestClient(create_app(database_path)) as second_client:
        sign_in(second_client)
        board = second_client.get("/api/board").json()

    assert board["columns"][0]["title"] == "Persisted"
    assert database_path.exists()


def test_null_title_is_ignored_when_details_are_updated(client: TestClient) -> None:
    sign_in(client)

    response = client.patch(
        "/api/board/cards/card-1", json={"title": None, "details": "Only details"}
    )

    assert response.status_code == 200
    assert response.json()["title"] == "Align roadmap themes"
    assert response.json()["details"] == "Only details"


def test_concurrent_writes_keep_positions_unique(client: TestClient) -> None:
    sign_in(client)

    def create(number: int) -> int:
        return client.post(
            "/api/board/columns/col-backlog/cards", json={"title": f"Card {number}"}
        ).status_code

    def move(number: int) -> int:
        return client.patch(
            f"/api/board/cards/card-{number % 8 + 1}/move",
            json={"column_id": "col-review", "position": 0},
        ).status_code

    with ThreadPoolExecutor(20) as pool:
        created = list(pool.map(create, range(40)))
        moved = list(pool.map(move, range(40)))

    assert set(created) == {201}
    assert set(moved) == {200}
    assert len(client.get("/api/board").json()["cards"]) == 48


def test_second_user_gets_an_independent_board(client: TestClient) -> None:
    seed_data = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))["seed_data"]

    with connect(client.app.state.database_path) as connection, connection:
        user_id = connection.execute(
            "INSERT INTO users (username) VALUES ('second')"
        ).lastrowid
        seed_board(connection, user_id, seed_data)
        count = connection.execute("SELECT COUNT(*) FROM cards").fetchone()[0]

    assert count == 16

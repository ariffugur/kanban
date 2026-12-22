from contextlib import asynccontextmanager
from pathlib import Path
import secrets
import sqlite3
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.assistant import (
    AssistantOutputError,
    BoardData,
    BoardUpdate,
    BoardUpdateError,
    ChatRequest,
    apply_board_update,
    build_model_messages,
    parse_assistant_reply,
)
from app.db import (
    DEFAULT_DATABASE_PATH,
    SCHEMA_PATH,
    connect,
    initialize_database,
    write_transaction,
)
from app.openai_client import (
    OpenAIConfigurationError,
    OpenAIError,
    chat_completion,
)

SESSION_COOKIE = "pm_session"
DEMO_USERNAME = "user"
DEMO_PASSWORD = "password"


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=200)


class ColumnRename(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(max_length=120)

    @field_validator("title")
    @classmethod
    def trim_nonempty_title(cls, value: str) -> str:
        title = value.strip()
        if not title:
            raise ValueError("Title cannot be empty")
        return title


class CardCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(max_length=200)
    details: str = Field(default="", max_length=5000)

    @field_validator("title")
    @classmethod
    def trim_nonempty_title(cls, value: str) -> str:
        title = value.strip()
        if not title:
            raise ValueError("Title cannot be empty")
        return title


class CardUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, max_length=200)
    details: str | None = Field(default=None, max_length=5000)

    @field_validator("title")
    @classmethod
    def trim_nonempty_title(cls, value: str | None) -> str | None:
        if value is None:
            return value
        title = value.strip()
        if not title:
            raise ValueError("Title cannot be empty")
        return title

    @model_validator(mode="after")
    def require_an_update(self) -> "CardUpdate":
        if self.title is None and self.details is None:
            raise ValueError("At least one field must be provided")
        return self


class CardMove(BaseModel):
    model_config = ConfigDict(extra="forbid")

    column_id: str = Field(min_length=1)
    position: int = Field(ge=0)


class ChatResponse(BaseModel):
    message: str
    board_update: BoardUpdate | None
    board: BoardData


def create_app(
    database_path: Path = DEFAULT_DATABASE_PATH,
    schema_path: Path = SCHEMA_PATH,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(_: FastAPI):
        initialize_database(database_path, schema_path)
        yield

    app = FastAPI(title="Project Management API", lifespan=lifespan)
    app.state.database_path = database_path
    app.state.sessions: dict[str, int] = {}

    def current_user(request: Request) -> dict[str, int | str]:
        session_id = request.cookies.get(SESSION_COOKIE)
        user_id = request.app.state.sessions.get(session_id)
        if user_id is None:
            raise HTTPException(status_code=401, detail="Not authenticated")

        with connect(request.app.state.database_path) as connection:
            user = connection.execute(
                "SELECT id, username FROM users WHERE id = ?", (user_id,)
            ).fetchone()
        if user is None:
            raise HTTPException(status_code=401, detail="Not authenticated")
        return {"id": user["id"], "username": user["username"]}

    AuthenticatedUser = Annotated[dict[str, int | str], Depends(current_user)]

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/api/auth/login")
    def login(payload: LoginRequest, response: Response) -> dict[str, str]:
        if payload.username != DEMO_USERNAME or payload.password != DEMO_PASSWORD:
            raise HTTPException(status_code=401, detail="Invalid username or password")

        with connect(database_path) as connection:
            user = connection.execute(
                "SELECT id FROM users WHERE username = ?", (DEMO_USERNAME,)
            ).fetchone()
        if user is None:
            raise HTTPException(status_code=401, detail="Invalid username or password")

        session_id = secrets.token_urlsafe(32)
        app.state.sessions[session_id] = user["id"]
        response.set_cookie(
            SESSION_COOKIE,
            session_id,
            httponly=True,
            samesite="lax",
            path="/",
        )
        return {"username": DEMO_USERNAME}

    @app.post("/api/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
    def logout(request: Request, response: Response) -> Response:
        session_id = request.cookies.get(SESSION_COOKIE)
        if session_id:
            app.state.sessions.pop(session_id, None)
        response.status_code = status.HTTP_204_NO_CONTENT
        response.delete_cookie(SESSION_COOKIE, path="/", httponly=True, samesite="lax")
        return response

    @app.get("/api/auth/me")
    def who_am_i(user: AuthenticatedUser) -> dict[str, str]:
        return {"username": str(user["username"])}

    @app.get("/api/board")
    def read_board(user: AuthenticatedUser) -> dict[str, object]:
        with connect(database_path) as connection:
            board_id = get_board_id(connection, int(user["id"]))
            return board_data(connection, board_id)

    @app.post("/api/chat", response_model=ChatResponse)
    async def chat(payload: ChatRequest, user: AuthenticatedUser) -> ChatResponse:
        with connect(database_path) as connection:
            board_id = get_board_id(connection, int(user["id"]))
            current_board = board_data(connection, board_id)

        messages = build_model_messages(
            current_board, payload.message, payload.history
        )
        try:
            raw_reply = await chat_completion(messages)
        except OpenAIConfigurationError:
            raise HTTPException(
                status_code=503, detail="AI assistant is not configured."
            ) from None
        except OpenAIError:
            raise HTTPException(
                status_code=502, detail="AI assistant service is unavailable."
            ) from None

        try:
            reply = parse_assistant_reply(raw_reply)
        except AssistantOutputError:
            raise HTTPException(
                status_code=502, detail="AI assistant returned an invalid response."
            ) from None

        try:
            with write_transaction(database_path) as connection:
                board_id = get_board_id(connection, int(user["id"]))
                latest_board = board_data(connection, board_id)
                if reply.board_update is not None:
                    apply_board_update(
                        connection, board_id, latest_board, reply.board_update
                    )
                result_board = board_data(connection, board_id)
        except BoardUpdateError:
            raise HTTPException(
                status_code=502,
                detail="AI assistant returned an invalid board update.",
            ) from None
        except sqlite3.IntegrityError:
            raise HTTPException(
                status_code=502,
                detail="AI assistant returned an invalid board update.",
            ) from None

        return ChatResponse(
            message=reply.message,
            board_update=reply.board_update,
            board=result_board,
        )

    @app.patch("/api/board/columns/{column_id}")
    def rename_column(
        column_id: str, payload: ColumnRename, user: AuthenticatedUser
    ) -> dict[str, str]:
        with write_transaction(database_path) as connection:
            board_id = get_board_id(connection, int(user["id"]))
            result = connection.execute(
                "UPDATE board_columns SET title = ? "
                "WHERE id = ? AND board_id = ?",
                (payload.title, column_id, board_id),
            )
            if result.rowcount == 0:
                raise HTTPException(status_code=404, detail="Column not found")
            touch_board(connection, board_id)
        return {"id": column_id, "title": payload.title}

    @app.post(
        "/api/board/columns/{column_id}/cards", status_code=status.HTTP_201_CREATED
    )
    def create_card(
        column_id: str, payload: CardCreate, user: AuthenticatedUser
    ) -> dict[str, str]:
        with write_transaction(database_path) as connection:
            board_id = get_board_id(connection, int(user["id"]))
            column = connection.execute(
                "SELECT id FROM board_columns WHERE id = ? AND board_id = ?",
                (column_id, board_id),
            ).fetchone()
            if column is None:
                raise HTTPException(status_code=404, detail="Column not found")

            position = connection.execute(
                "SELECT COALESCE(MAX(position) + 1, 0) FROM cards WHERE column_id = ?",
                (column_id,),
            ).fetchone()[0]
            card_id = f"card-{secrets.token_urlsafe(12)}"
            connection.execute(
                "INSERT INTO cards (id, column_id, title, details, position) "
                "VALUES (?, ?, ?, ?, ?)",
                (card_id, column_id, payload.title, payload.details, position),
            )
            touch_board(connection, board_id)
        return {"id": card_id, "title": payload.title, "details": payload.details}

    @app.patch("/api/board/cards/{card_id}")
    def update_card(
        card_id: str, payload: CardUpdate, user: AuthenticatedUser
    ) -> dict[str, str]:
        changes = payload.model_dump(exclude_unset=True, exclude_none=True)
        with write_transaction(database_path) as connection:
            board_id = get_board_id(connection, int(user["id"]))
            card = card_for_board(connection, board_id, card_id)
            if card is None:
                raise HTTPException(status_code=404, detail="Card not found")

            assignments = ", ".join(f"{field} = ?" for field in changes)
            connection.execute(
                f"UPDATE cards SET {assignments}, updated_at = CURRENT_TIMESTAMP "
                "WHERE id = ?",
                (*changes.values(), card_id),
            )
            touch_board(connection, board_id)
            updated = connection.execute(
                "SELECT id, title, details FROM cards WHERE id = ?", (card_id,)
            ).fetchone()
        return dict(updated)

    @app.delete("/api/board/cards/{card_id}", status_code=status.HTTP_204_NO_CONTENT)
    def delete_card(card_id: str, user: AuthenticatedUser) -> Response:
        with write_transaction(database_path) as connection:
            board_id = get_board_id(connection, int(user["id"]))
            card = card_for_board(connection, board_id, card_id)
            if card is None:
                raise HTTPException(status_code=404, detail="Card not found")
            connection.execute("DELETE FROM cards WHERE id = ?", (card_id,))
            reset_card_positions(connection, card["column_id"])
            touch_board(connection, board_id)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @app.patch("/api/board/cards/{card_id}/move")
    def move_card(
        card_id: str, payload: CardMove, user: AuthenticatedUser
    ) -> dict[str, object]:
        with write_transaction(database_path) as connection:
            board_id = get_board_id(connection, int(user["id"]))
            card = card_for_board(connection, board_id, card_id)
            if card is None:
                raise HTTPException(status_code=404, detail="Card not found")

            target = connection.execute(
                "SELECT id FROM board_columns WHERE id = ? AND board_id = ?",
                (payload.column_id, board_id),
            ).fetchone()
            if target is None:
                raise HTTPException(status_code=404, detail="Column not found")

            source_column_id = card["column_id"]
            source_ids = card_ids(connection, source_column_id)
            target_ids = (
                source_ids
                if payload.column_id == source_column_id
                else card_ids(connection, payload.column_id)
            )
            source_ids.remove(card_id)
            if payload.position > len(target_ids):
                raise HTTPException(status_code=422, detail="Position is out of range")

            target_ids.insert(payload.position, card_id)
            if payload.column_id != source_column_id:
                temporary_position = max(
                    (row["position"] for row in connection.execute(
                        "SELECT position FROM cards WHERE column_id = ?",
                        (payload.column_id,),
                    )),
                    default=-1,
                ) + 1
                connection.execute(
                    "UPDATE cards SET column_id = ?, position = ?, "
                    "updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                    (payload.column_id, temporary_position, card_id),
                )
                reset_card_positions(connection, source_column_id, source_ids)
            reset_card_positions(connection, payload.column_id, target_ids)
            touch_board(connection, board_id)
            result = board_data(connection, board_id)
        return result

    @app.get("/", include_in_schema=False)
    def home() -> FileResponse:
        return FileResponse(app.state.static_dir / "index.html")

    app.state.static_dir = Path(__file__).resolve().parent.parent / "static"
    app.mount("/", StaticFiles(directory=app.state.static_dir, html=True), name="frontend")
    return app


def get_board_id(connection: sqlite3.Connection, user_id: int) -> int:
    board = connection.execute(
        "SELECT id FROM boards WHERE user_id = ?", (user_id,)
    ).fetchone()
    if board is None:
        raise HTTPException(status_code=404, detail="Board not found")
    return board["id"]


def board_data(connection: sqlite3.Connection, board_id: int) -> dict[str, object]:
    columns = connection.execute(
        "SELECT id, title FROM board_columns WHERE board_id = ? ORDER BY position",
        (board_id,),
    ).fetchall()
    result_columns: list[dict[str, object]] = []
    result_cards: dict[str, dict[str, str]] = {}

    for column in columns:
        cards = connection.execute(
            "SELECT id, title, details FROM cards WHERE column_id = ? ORDER BY position",
            (column["id"],),
        ).fetchall()
        result_columns.append(
            {"id": column["id"], "title": column["title"], "cardIds": [c["id"] for c in cards]}
        )
        result_cards.update(
            {card["id"]: {"id": card["id"], "title": card["title"], "details": card["details"]} for card in cards}
        )

    return {"columns": result_columns, "cards": result_cards}


def card_for_board(
    connection: sqlite3.Connection, board_id: int, card_id: str
) -> sqlite3.Row | None:
    return connection.execute(
        "SELECT cards.id, cards.column_id FROM cards "
        "JOIN board_columns ON board_columns.id = cards.column_id "
        "WHERE cards.id = ? AND board_columns.board_id = ?",
        (card_id, board_id),
    ).fetchone()


def card_ids(connection: sqlite3.Connection, column_id: str) -> list[str]:
    rows = connection.execute(
        "SELECT id FROM cards WHERE column_id = ? ORDER BY position", (column_id,)
    ).fetchall()
    return [row["id"] for row in rows]


def reset_card_positions(
    connection: sqlite3.Connection, column_id: str, ordered_ids: list[str] | None = None
) -> None:
    ids = ordered_ids if ordered_ids is not None else card_ids(connection, column_id)
    if not ids:
        return
    max_position = connection.execute(
        "SELECT COALESCE(MAX(position), -1) FROM cards WHERE column_id = ?",
        (column_id,),
    ).fetchone()[0]
    offset = max_position + len(ids) + 1
    connection.execute(
        "UPDATE cards SET position = position + ? WHERE column_id = ?",
        (offset, column_id),
    )
    for position, item_id in enumerate(ids):
        connection.execute(
            "UPDATE cards SET position = ? WHERE id = ?", (position, item_id)
        )


def touch_board(connection: sqlite3.Connection, board_id: int) -> None:
    connection.execute(
        "UPDATE boards SET updated_at = CURRENT_TIMESTAMP WHERE id = ?", (board_id,)
    )


app = create_app()

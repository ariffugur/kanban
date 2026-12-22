import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

SCHEMA_PATH = Path(
    os.environ.get(
        "PM_SCHEMA_PATH",
        Path(__file__).resolve().parents[2] / "docs" / "DB_SCHEMA.json",
    )
)
DEFAULT_DATABASE_PATH = Path(
    os.environ.get(
        "PM_DATABASE_PATH",
        Path(__file__).resolve().parents[1] / "data" / "kanban.sqlite3",
    )
)


@contextmanager
def connect(database_path: Path) -> Iterator[sqlite3.Connection]:
    connection = sqlite3.connect(database_path, timeout=5)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
    finally:
        connection.close()


@contextmanager
def write_transaction(database_path: Path) -> Iterator[sqlite3.Connection]:
    """Take the write lock before the first read so positions cannot go stale."""
    with connect(database_path) as connection, connection:
        connection.execute("BEGIN IMMEDIATE")
        yield connection


def initialize_database(
    database_path: Path = DEFAULT_DATABASE_PATH,
    schema_path: Path = SCHEMA_PATH,
) -> None:
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    database_path.parent.mkdir(parents=True, exist_ok=True)

    with connect(database_path) as connection:
        with connection:
            for pragma in schema["pragmas"]:
                connection.execute(pragma)
            for table in schema["tables"]:
                connection.execute(table["create_sql"])
            seed_demo_board(connection, schema["seed_data"])


def seed_demo_board(
    connection: sqlite3.Connection, seed_data: dict[str, list[dict[str, object]]]
) -> None:
    demo_user = seed_data["users"][0]
    username = demo_user["username"]
    user = connection.execute(
        "SELECT id FROM users WHERE username = ?", (username,)
    ).fetchone()

    if user is None:
        cursor = connection.execute(
            "INSERT INTO users (username) VALUES (?)", (username,)
        )
        user_id = cursor.lastrowid
    else:
        user_id = user["id"]

    seed_board(connection, user_id, seed_data)


def seed_board(
    connection: sqlite3.Connection,
    user_id: int,
    seed_data: dict[str, list[dict[str, object]]],
) -> None:
    board = connection.execute(
        "SELECT id FROM boards WHERE user_id = ?", (user_id,)
    ).fetchone()
    if board is not None:
        return

    board_seed = seed_data["boards"][0]
    cursor = connection.execute(
        "INSERT INTO boards (user_id, name) VALUES (?, ?)",
        (user_id, board_seed["name"]),
    )
    board_id = cursor.lastrowid
    # Column and card ids are global keys; only the first board keeps the plain ones.
    suffix = "" if board_id == 1 else f"-{board_id}"

    for column in seed_data["board_columns"]:
        connection.execute(
            "INSERT INTO board_columns (id, board_id, title, position) "
            "VALUES (?, ?, ?, ?)",
            (column["id"] + suffix, board_id, column["title"], column["position"]),
        )

    for card in seed_data["cards"]:
        connection.execute(
            "INSERT INTO cards (id, column_id, title, details, position) "
            "VALUES (?, ?, ?, ?, ?)",
            (
                card["id"] + suffix,
                card["column_id"] + suffix,
                card["title"],
                card["details"],
                card["position"],
            ),
        )

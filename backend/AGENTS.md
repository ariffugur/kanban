# Backend guide

The backend is a Python FastAPI application. `app/main.py` defines the ASGI app, authentication and board API routes, and serves the exported Next.js site at `/` with `GET /api/health`. `app/db.py` creates the SQLite schema from `docs/DB_SCHEMA.json`, seeds a missing demo board, and opens per-request connections. API endpoint and cookie behavior is documented in `docs/API.md`.

Run backend tests from this directory with `uv run --group dev pytest`. They use temporary SQLite files. Python dependencies are declared in `pyproject.toml` and locked in `uv.lock`; use `uv` to manage them.

The root `Dockerfile` builds the single application image, installs locked production dependencies with `uv`, and runs Uvicorn on port 8000. The root `data/` directory is mounted at `/app/data` by the start scripts so the SQLite file survives container replacement. Keep runtime secrets out of the image.

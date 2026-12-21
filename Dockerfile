FROM node:22-bookworm-slim AS frontend-builder
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS uv
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

FROM python:3.12-slim-bookworm
WORKDIR /app
COPY --from=uv /app/.venv /app/.venv
COPY backend/app ./app
COPY --from=frontend-builder /frontend/out ./static
COPY docs/DB_SCHEMA.json ./docs/DB_SCHEMA.json

ENV PATH="/app/.venv/bin:$PATH"
ENV PM_SCHEMA_PATH="/app/docs/DB_SCHEMA.json"
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

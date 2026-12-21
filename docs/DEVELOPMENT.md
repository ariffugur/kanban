# Local development

The Docker image builds the Next.js frontend as a static export and serves it with FastAPI in one container. The app signs in through the backend session API and loads and saves board data through the same origin. `GET /api/health` is the backend health endpoint.

- macOS/Linux: `sh scripts/start.sh` and `sh scripts/stop.sh`
- Windows PowerShell: `./scripts/start.ps1` and `./scripts/stop.ps1`

The default address is `http://localhost:8000`; change the host port with `PORT` (PowerShell: `-Port`).

Sign in with `user` / `password`. The backend session uses an HttpOnly cookie; board changes are stored in SQLite under the mounted `data/` directory. See [API.md](API.md) for endpoints.

Set `OPENROUTER_API_KEY` in the root `.env` before starting the container to enable server-side OpenRouter calls. The start scripts pass that file into the container without adding it to the image. To make the optional live connection check, set the variable in the shell and run `python -m app.openrouter` from `backend/`; it sends `2+2` and prints only the model response.

Frontend checks run from `frontend/`: `npm run lint`, `npm run test:unit`, `npm run test:e2e`, and `npm run build`. Browser tests mock the API; the backend API tests use temporary SQLite databases.

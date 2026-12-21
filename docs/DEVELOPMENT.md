# Local development

The Docker image builds the Next.js frontend as a static export and serves it with FastAPI in one container. The home page shows the Kanban demo; `GET /api/health` is the backend health endpoint.

- macOS/Linux: `sh scripts/start.sh` and `sh scripts/stop.sh`
- Windows PowerShell: `./scripts/start.ps1` and `./scripts/stop.ps1`

The default address is `http://localhost:8000`; change the host port with `PORT` (PowerShell: `-Port`).

The frontend demo sign-in uses `user` / `password` and currently remains browser-side until frontend/API integration. The backend API uses its own HttpOnly session cookie; see [API.md](API.md).

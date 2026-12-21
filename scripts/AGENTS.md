# Server scripts

These scripts build and run the root Docker image as the `pm-app` container. `start.sh` and `stop.sh` work on macOS/Linux; `start.ps1` and `stop.ps1` work in Windows PowerShell. The default host port is 8000; set `PORT` (or pass `-Port` in PowerShell) to change it. Start replaces an existing container, mounts the ignored root `data/` directory at `/app/data`, and waits for `/api/health` before printing the ready URL. Stop removes the container but leaves the database file. Run shell scripts with `sh scripts/start.sh` if the executable bit is unavailable.

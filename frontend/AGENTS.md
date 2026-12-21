# Frontend guide

This Next.js app is exported as static files and served by FastAPI. The backend is the source of truth for the board and owns the HttpOnly login session.

## Structure

- `src/app/page.tsx` renders `AuthGate`.
- `src/components/AuthGate.tsx` checks the API session, handles sign-in/out, and displays session errors.
- `src/lib/api.ts` contains the same-origin API client; `src/lib/auth.ts` only holds demo credentials for the sign-in screen.
- `src/lib/kanban.ts` defines board types, demo fixture data for tests, and the pure drag-and-drop helper.
- `src/components/KanbanBoard.tsx` loads board data and saves rename, card CRUD, and move requests through the API client.
- `src/components/KanbanColumn.tsx`, `KanbanCard.tsx`, and `NewCardForm.tsx` render and edit board items.
- Vitest tests live beside source files. `tests/kanban.spec.ts` contains Playwright flows with an isolated API mock.

## Commands

Run from this directory:

- `npm run dev` starts the frontend development server.
- `npm run lint` runs ESLint.
- `npm run test:unit` runs Vitest.
- `npm run test:e2e` runs Playwright.
- `npm run build` creates the static production build.

Keep the five-column layout and visual theme. Use the API client for server requests and do not persist board or session data in browser storage. Keep OpenRouter credentials on the backend. Check compatibility with static export when changing Next.js features.

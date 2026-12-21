# Frontend guide

This directory contains the Next.js Kanban demo. It is currently a client-side prototype: board data lives in React state and resets to the sample data on reload. The demo login gates the board using the hard-coded `user` / `password` credentials and `sessionStorage`; it is not server-side authentication. Backend API integration, database persistence, and AI chat have not been added yet. Keep this guide current as those features are added.

## Structure

- `src/app/page.tsx` is the home page and renders `AuthGate`, which reveals `KanbanBoard` after demo sign-in.
- `src/app/layout.tsx` and `src/app/globals.css` provide the document shell, fonts, and global/theme styles.
- `src/components/AuthGate.tsx` handles the demo sign-in, session storage, and logout. `src/lib/auth.ts` contains its fixed credentials and session key.
- `src/lib/kanban.ts` defines `Card`, `Column`, and `BoardData`, sample board data, card IDs, and the pure `moveCard` drag-and-drop helper.
- `src/components/KanbanBoard.tsx` owns in-memory board state and drag, rename, add, and delete handlers.
- `src/components/KanbanColumn.tsx` renders an editable, droppable column and its card list and new-card form.
- `src/components/KanbanCard.tsx` renders a sortable card and its remove action; `KanbanCardPreview.tsx` renders the drag overlay.
- `src/components/NewCardForm.tsx` provides the form for adding a card.
- `src/lib/*.test.ts` and `src/components/*.test.tsx` are Vitest unit/component tests. `tests/kanban.spec.ts` contains Playwright browser tests.
- `vitest.config.ts` configures jsdom, Testing Library setup, and the `@/` source alias. `playwright.config.ts` runs browser tests against the local Next.js development server.

## Commands

Run from this directory:

- `npm run dev` starts the development server.
- `npm run lint` runs ESLint.
- `npm run test:unit` runs Vitest once.
- `npm run test:e2e` runs Playwright (Chromium).
- `npm run build` creates the Next.js production build.

## Conventions and planned integration

- Use the existing TypeScript types and `@/` alias for imports from `src`.
- Keep board transformations in small pure helpers where practical; keep UI state and event handling in components.
- Preserve the five-column board and the existing visual theme unless the product plan calls for a change.
- The target deployment serves a static Next.js export from FastAPI. Check compatibility with static export when introducing routes, server components, or server-only Next.js features.
- The current demo login is client-side only and does not protect API routes. Once backend integration is implemented, server-side authentication must protect data access.
- Once backend integration is implemented, the backend is the source of truth for board data. Do not add a second persistence mechanism in the browser.
- Keep OpenRouter credentials on the backend; never expose secrets in frontend code, browser storage, or generated assets.
- Add or update focused tests for behavior changes. Use Vitest for pure logic/component behavior and Playwright for user flows across the rendered app.

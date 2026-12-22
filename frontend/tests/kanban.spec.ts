import { expect, test, type Page } from "@playwright/test";
import { initialData, moveCard, type BoardData } from "../src/lib/kanban";

const installApi = async (page: Page) => {
  let authenticated = false;
  let board: BoardData = structuredClone(initialData);
  let lastChatRequest: unknown;
  await page.route("**/api/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (pathname === "/api/auth/me") return authenticated ? json({ username: "user" }) : json({ detail: "Unauthorized" }, 401);
    if (pathname === "/api/auth/login" && method === "POST") {
      const credentials = route.request().postDataJSON();
      if (credentials.username === "user" && credentials.password === "password") {
        authenticated = true;
        return json({ username: "user" });
      }
      return json({ detail: "Unauthorized" }, 401);
    }
    if (pathname === "/api/auth/logout") { authenticated = false; return route.fulfill({ status: 204 }); }
    if (!authenticated) return json({ detail: "Unauthorized" }, 401);
    if (pathname === "/api/board" && method === "GET") return json(board);
    if (pathname === "/api/chat" && method === "POST") {
      lastChatRequest = route.request().postDataJSON();
      const message = (lastChatRequest as { message: string }).message;
      if (message === "Move Align roadmap themes to Review") {
        board = {
          ...board,
          columns: moveCard(board.columns, "card-1", "col-review"),
        };
      }
      return json({
        message: message.startsWith("Move ") ? "Moved the task to Review." : "I can help with the board.",
        board_update: message.startsWith("Move ")
          ? { actions: [{ type: "move_card", card_id: "card-1", column_id: "col-review" }] }
          : null,
        board,
      });
    }
    const columnMatch = pathname.match(/^\/api\/board\/columns\/([^/]+)$/);
    if (columnMatch && method === "PATCH") {
      const column = board.columns.find(({ id }) => id === columnMatch[1]);
      if (!column) return json({ detail: "Not found" }, 404);
      column.title = route.request().postDataJSON().title;
      return json({ id: column.id, title: column.title });
    }
    const createMatch = pathname.match(/^\/api\/board\/columns\/([^/]+)\/cards$/);
    if (createMatch && method === "POST") {
      const card = { id: `e2e-${Date.now()}`, ...route.request().postDataJSON() };
      board.cards[card.id] = card;
      board.columns.find(({ id }) => id === createMatch[1])?.cardIds.push(card.id);
      return json(card, 201);
    }
    const cardMatch = pathname.match(/^\/api\/board\/cards\/([^/]+)(?:\/(move))?$/);
    if (cardMatch && cardMatch[2] && method === "PATCH") {
      const { column_id, position } = route.request().postDataJSON();
      const columns = moveCard(board.columns, cardMatch[1], column_id);
      const target = columns.find(({ id }) => id === column_id);
      if (target) {
        const ids = target.cardIds.filter((id) => id !== cardMatch[1]);
        ids.splice(position, 0, cardMatch[1]);
        target.cardIds = ids;
      }
      board = { ...board, columns };
      return json(board);
    }
    if (cardMatch && method === "PATCH") {
      board.cards[cardMatch[1]] = { id: cardMatch[1], ...route.request().postDataJSON() };
      return json(board.cards[cardMatch[1]]);
    }
    if (cardMatch && method === "DELETE") {
      delete board.cards[cardMatch[1]];
      board.columns.forEach((column) => { column.cardIds = column.cardIds.filter((id) => id !== cardMatch[1]); });
      return route.fulfill({ status: 204 });
    }
    return json({ detail: "Not found" }, 404);
  });

  return {
    emptyColumn(columnId: string) {
      const column = board.columns.find(({ id }) => id === columnId);
      if (!column) throw new Error(`Unknown column: ${columnId}`);
      column.cardIds.forEach((cardId) => delete board.cards[cardId]);
      column.cardIds = [];
    },
    getLastChatRequest() {
      return lastChatRequest;
    },
  };
};

let mockApi: Awaited<ReturnType<typeof installApi>>;
test.beforeEach(async ({ page }) => { mockApi = await installApi(page); });

const signIn = async (page: Page) => {
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();
};

test("requires sign-in before showing the board", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Sign in to Kanban Studio" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Kanban Studio", exact: true })
  ).toHaveCount(0);
});

test("rejects incorrect credentials", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Username").fill("wrong-user");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(
    page.getByText("Username or password is incorrect.", { exact: true })
  ).toBeVisible();
  await expect(page.getByTestId("column-col-backlog")).toHaveCount(0);
});

test("keeps a valid session on reload and clears it on logout", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await expect(page.getByTestId("column-col-backlog")).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("column-col-backlog")).toBeVisible();

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(
    page.getByRole("heading", { name: "Sign in to Kanban Studio" })
  ).toBeVisible();
  await expect(page.getByTestId("column-col-backlog")).toHaveCount(0);
});

test("loads the kanban board", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("adds a card to a column", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
  await firstColumn.locator('[aria-label="Delete Playwright card"]').click();
  await expect(firstColumn.getByText("Playwright card")).toHaveCount(0);
});

test("renames a column", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  const title = firstColumn.getByRole("textbox", { name: "Column title" });

  await title.fill("Ready to plan");
  await title.press("Enter");

  await expect(title).toHaveValue("Ready to plan");
  await expect(page.getByText("Ready to plan", { exact: true })).toBeVisible();
});

test("moves a card between columns", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const card = page.getByRole("button", { name: "Move Align roadmap themes" });
  const targetColumn = page.getByTestId("column-col-review");
  const cardBox = await card.boundingBox();
  const columnBox = await targetColumn.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + 120,
    { steps: 12 }
  );
  await page.mouse.up();
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
});

test("moves a card into an empty column", async ({ page }) => {
  mockApi.emptyColumn("col-review");
  await page.goto("/");
  await signIn(page);

  const card = page.getByRole("button", { name: "Move Align roadmap themes" });
  const emptyDropzone = page
    .getByTestId("column-col-review")
    .getByTestId("empty-column-dropzone");
  const cardBox = await card.boundingBox();
  const dropzoneBox = await emptyDropzone.boundingBox();
  if (!cardBox || !dropzoneBox) {
    throw new Error("Unable to resolve empty-column drag coordinates.");
  }

  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    dropzoneBox.x + dropzoneBox.width / 2,
    dropzoneBox.y + dropzoneBox.height / 2,
    { steps: 16 }
  );
  await page.mouse.up();

  await expect(page.getByTestId("column-col-review").getByTestId("card-card-1")).toBeVisible();
});

test("moves a card with the keyboard", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  const handle = page.getByRole("button", { name: "Move Align roadmap themes" });

  await handle.focus();
  await page.keyboard.press("Space");
  const announcement = page.locator('[id^="DndLiveRegion"]');
  await expect(announcement).toContainText("over droppable area card-1");
  await page.keyboard.press("ArrowRight");
  await expect(announcement).toContainText("over droppable area card-3");
  await page.keyboard.press("Space");

  await expect(
    page.getByTestId("column-col-discovery").getByTestId("card-card-1")
  ).toBeVisible();
});

test("assistant chat keeps history and reflects board updates", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await page.getByRole("button", { name: "AI assistant" }).click();
  await expect(page.getByRole("dialog", { name: "Ask Kanban AI" })).toBeVisible();

  const message = page.getByLabel("Message");
  await message.fill("Give me a quick board overview");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("I can help with the board.")).toBeVisible();

  await message.fill("Move Align roadmap themes to Review");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Moved the task to Review.")).toBeVisible();
  await expect(page.getByTestId("column-col-review").getByTestId("card-card-1")).toBeVisible();
  await expect(page.getByTestId("column-col-backlog").getByTestId("card-card-1")).toHaveCount(0);
  expect(mockApi.getLastChatRequest()).toEqual({
    message: "Move Align roadmap themes to Review",
    history: [
      { role: "user", content: "Give me a quick board overview" },
      { role: "assistant", content: "I can help with the board." },
    ],
  });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Ask Kanban AI" })).toBeHidden();
  await expect(page.getByRole("button", { name: "AI assistant" })).toBeFocused();
});

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KanbanBoard } from "@/components/KanbanBoard";
import { createCard, deleteCard, getBoard, renameColumn, updateCard } from "@/lib/api";
import { initialData } from "@/lib/kanban";

vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error { constructor(public status: number, message: string) { super(message); } },
  getBoard: vi.fn(), renameColumn: vi.fn(), createCard: vi.fn(), updateCard: vi.fn(),
  deleteCard: vi.fn(), moveBoardCard: vi.fn(),
}));

const copyBoard = () => structuredClone(initialData);
describe("KanbanBoard API flows", () => {
  beforeEach(() => {
    vi.mocked(getBoard).mockResolvedValue(copyBoard());
    vi.mocked(renameColumn).mockImplementation(async (id, title) => ({ id, title }));
    vi.mocked(createCard).mockImplementation(async (_columnId, title, details) => ({ id: "card-new", title, details }));
    vi.mocked(updateCard).mockImplementation(async (id, title, details) => ({ id, title, details }));
    vi.mocked(deleteCard).mockResolvedValue(undefined);
  });

  it("loads columns from the board API", async () => {
    render(<KanbanBoard />);
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
    expect(getBoard).toHaveBeenCalledOnce();
  });

  it("shows a retry action when board loading fails", async () => {
    vi.mocked(getBoard).mockRejectedValueOnce(new Error("offline"));
    render(<KanbanBoard />);
    const retry = await screen.findByRole("button", { name: "Retry" });
    await userEvent.click(retry);
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("saves column rename through the API", async () => {
    const user = userEvent.setup();
    render(<KanbanBoard />);
    const column = await screen.findByTestId("column-col-backlog");
    const input = within(column).getByLabelText("Column title");
    await user.clear(input);
    await user.type(input, "Ready");
    await user.keyboard("{Enter}");
    expect(renameColumn).toHaveBeenCalledWith("col-backlog", "Ready");
  });

  it("ignores a second submit while a card is being added", async () => {
    vi.mocked(createCard).mockClear();
    vi.mocked(createCard).mockReturnValueOnce(new Promise(() => {}));
    const user = userEvent.setup();
    render(<KanbanBoard />);
    const column = await screen.findByTestId("column-col-backlog");
    await user.click(within(column).getByRole("button", { name: /add a card/i }));
    await user.type(within(column).getByPlaceholderText("Card title"), "Once");
    await user.dblClick(within(column).getByRole("button", { name: /add card/i }));
    expect(createCard).toHaveBeenCalledOnce();
  });

  it("creates, edits, then deletes a card through the API", async () => {
    const user = userEvent.setup();
    render(<KanbanBoard />);
    const column = await screen.findByTestId("column-col-backlog");
    await user.click(within(column).getByRole("button", { name: /add a card/i }));
    await user.type(within(column).getByPlaceholderText("Card title"), "New card");
    await user.type(within(column).getByPlaceholderText("Details"), "Notes");
    await user.click(within(column).getByRole("button", { name: /add card/i }));
    expect(await within(column).findByText("New card")).toBeInTheDocument();
    expect(createCard).toHaveBeenCalledWith("col-backlog", "New card", "Notes");

    await user.click(within(column).getByRole("button", { name: "Edit New card" }));
    await user.clear(within(column).getByLabelText("Card title"));
    await user.type(within(column).getByLabelText("Card title"), "Updated card");
    await user.click(within(column).getByRole("button", { name: "Save card" }));
    expect(updateCard).toHaveBeenCalledWith("card-new", "Updated card", "Notes");
    expect(await within(column).findByText("Updated card")).toBeInTheDocument();

    await user.click(within(column).getByRole("button", { name: "Delete Updated card" }));
    expect(deleteCard).toHaveBeenCalledWith("card-new");
    expect(within(column).queryByText("Updated card")).not.toBeInTheDocument();
  });
});

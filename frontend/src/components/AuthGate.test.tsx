import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthGate } from "@/components/AuthGate";
import { ApiError, getCurrentUser, login, logout, getBoard } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error {
    constructor(public status: number, message: string) { super(message); }
  },
  getCurrentUser: vi.fn(), login: vi.fn(), logout: vi.fn(), getBoard: vi.fn(),
  renameColumn: vi.fn(), createCard: vi.fn(), updateCard: vi.fn(),
  deleteCard: vi.fn(), moveBoardCard: vi.fn(),
}));

const board = {
  columns: [{ id: "col-1", title: "Backlog", cardIds: [] }],
  cards: {},
};

describe("AuthGate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCurrentUser).mockRejectedValue(new ApiError(401, "Unauthorized"));
    vi.mocked(login).mockResolvedValue({ username: "user" });
    vi.mocked(logout).mockResolvedValue(undefined);
    vi.mocked(getBoard).mockResolvedValue(board);
  });

  it("signs in through the API and loads the board", async () => {
    const user = userEvent.setup();
    render(<AuthGate />);
    await user.type(await screen.findByLabelText("Username"), "user");
    await user.type(screen.getByLabelText("Password"), "password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Kanban Studio" })).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith("user", "password");
    expect(getBoard).toHaveBeenCalled();
  });

  it("shows login failures without opening the board", async () => {
    vi.mocked(login).mockRejectedValue(new ApiError(401, "Unauthorized"));
    const user = userEvent.setup();
    render(<AuthGate />);
    await user.type(await screen.findByLabelText("Username"), "wrong");
    await user.type(screen.getByLabelText("Password"), "wrong");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Username or password is incorrect.")).toBeInTheDocument();
    expect(getBoard).not.toHaveBeenCalled();
  });

  it("restores an API session and logs out through the API", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ username: "user" });
    const user = userEvent.setup();
    render(<AuthGate />);
    await screen.findByRole("heading", { name: "Kanban Studio" });
    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(logout).toHaveBeenCalled();
    expect(await screen.findByRole("heading", { name: "Sign in to Kanban Studio" })).toBeInTheDocument();
  });
});

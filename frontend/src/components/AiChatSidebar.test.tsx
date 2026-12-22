import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AiChatSidebar } from "@/components/AiChatSidebar";
import { ApiError, sendChat } from "@/lib/api";
import { initialData } from "@/lib/kanban";

vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error {
    constructor(public status: number, message: string) { super(message); }
  },
  sendChat: vi.fn(),
}));

describe("AiChatSidebar", () => {
  const onBoardUpdate = vi.fn();
  const onSessionExpired = vi.fn();
  const onClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(sendChat).mockResolvedValue({
      message: "Moved the task.",
      board_update: null,
      board: initialData,
    });
  });

  it("sends messages with conversation history and syncs the returned board", async () => {
    const user = userEvent.setup();
    render(
      <AiChatSidebar
        isOpen
        onClose={onClose}
        onBoardUpdate={onBoardUpdate}
        onSessionExpired={onSessionExpired}
      />
    );

    await user.type(screen.getByLabelText("Message"), "Move the first task");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Moved the task.")).toBeInTheDocument();
    expect(sendChat).toHaveBeenCalledWith("Move the first task", []);
    expect(onBoardUpdate).toHaveBeenCalledWith(initialData);
    expect(screen.getByText("Move the first task")).toBeInTheDocument();
  });

  it("shows pending and server error states while preserving the prompt", async () => {
    let rejectRequest: (error: unknown) => void = () => {};
    vi.mocked(sendChat).mockImplementation(
      () => new Promise((_resolve, reject) => { rejectRequest = reject; })
    );
    const user = userEvent.setup();
    render(
      <AiChatSidebar
        isOpen
        onClose={onClose}
        onBoardUpdate={onBoardUpdate}
        onSessionExpired={onSessionExpired}
      />
    );

    const input = screen.getByLabelText("Message");
    await user.type(input, "Try this request");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(screen.getByRole("status")).toHaveTextContent("thinking");
    expect(screen.getByRole("button", { name: "Sending..." })).toBeDisabled();

    rejectRequest(new ApiError(503, "AI assistant is not configured."));
    expect(await screen.findByRole("alert")).toHaveTextContent("not configured");
    expect(input).toHaveValue("Try this request");
  });

  it("expires the session when the chat API returns 401", async () => {
    vi.mocked(sendChat).mockRejectedValue(new ApiError(401, "Not authenticated"));
    const user = userEvent.setup();
    render(
      <AiChatSidebar
        isOpen
        onClose={onClose}
        onBoardUpdate={onBoardUpdate}
        onSessionExpired={onSessionExpired}
      />
    );
    await user.type(screen.getByLabelText("Message"), "Hello");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(onSessionExpired).toHaveBeenCalledOnce();
  });

  it("sends at most the last 30 messages as history", async () => {
    render(
      <AiChatSidebar
        isOpen
        onClose={onClose}
        onBoardUpdate={onBoardUpdate}
        onSessionExpired={onSessionExpired}
      />
    );

    for (let turn = 1; turn <= 17; turn += 1) {
      fireEvent.change(screen.getByLabelText("Message"), { target: { value: `turn ${turn}` } });
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
      await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
    }

    const history = vi.mocked(sendChat).mock.lastCall![1];
    expect(history).toHaveLength(30);
    expect(history[0]).toEqual({ role: "user", content: "turn 2" });
  });

  it("closes the dialog on Escape", async () => {
    const user = userEvent.setup();
    render(
      <AiChatSidebar
        isOpen
        onClose={onClose}
        onBoardUpdate={onBoardUpdate}
        onSessionExpired={onSessionExpired}
      />
    );
    expect(screen.getByRole("dialog", { name: "Ask Kanban AI" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });
});

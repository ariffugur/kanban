"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, sendChat, type ChatMessage } from "@/lib/api";
import type { BoardData } from "@/lib/kanban";

type AiChatSidebarProps = {
  isOpen: boolean;
  onClose: () => void;
  onBoardUpdate: (board: BoardData) => void;
  onSessionExpired: () => void;
};

export const AiChatSidebar = ({
  isOpen,
  onClose,
  onBoardUpdate,
  onSessionExpired,
}: AiChatSidebarProps) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);
  const transcript = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    transcript.current?.scrollTo?.({ top: transcript.current.scrollHeight });
  }, [messages, isSending]);

  useEffect(() => {
    if (!isOpen) return;
    closeButton.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = panel.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), textarea:not(:disabled)'
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = input.trim();
    if (!content || isSending) return;

    const priorMessages = messages;
    const userMessage: ChatMessage = { role: "user", content };
    setMessages([...priorMessages, userMessage]);
    setInput("");
    setError("");
    setIsSending(true);

    try {
      const result = await sendChat(content, priorMessages.slice(-30));
      onBoardUpdate(result.board);
      setMessages([
        ...priorMessages,
        userMessage,
        { role: "assistant", content: result.message },
      ]);
    } catch (requestError) {
      setMessages(priorMessages);
      setInput(content);
      if (requestError instanceof ApiError && requestError.status === 401) {
        onSessionExpired();
      } else {
        setError(
          requestError instanceof ApiError && requestError.status === 503
            ? "The AI assistant is not configured. Set OPENAI_API_KEY and restart the app."
            : requestError instanceof ApiError && requestError.status === 502
              ? "The AI assistant could not complete this request. Try again."
              : "Could not send the message. Check your connection and try again."
        );
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-[rgba(3,33,71,0.28)]"
        />
      )}
      <aside
        ref={panel}
        id="ai-chat-sidebar"
        role="dialog"
        aria-modal={isOpen}
        aria-labelledby="ai-chat-title"
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[var(--stroke)] bg-white shadow-2xl transition-transform duration-200 ${isOpen ? "translate-x-0" : "translate-x-full"}`}
      >
        <header className="flex items-center justify-between border-b border-[var(--stroke)] px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--primary-blue)]">
              Board assistant
            </p>
            <h2 id="ai-chat-title" className="mt-1 font-display text-xl font-semibold text-[var(--navy-dark)]">
              Ask Kanban AI
            </h2>
          </div>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            className="rounded-full border border-[var(--stroke)] px-3 py-2 text-sm font-semibold text-[var(--navy-dark)] hover:border-[var(--primary-blue)] focus-visible:outline-2 focus-visible:outline-[var(--primary-blue)]"
          >
            Close
          </button>
        </header>

        <div
          ref={transcript}
          className="flex-1 space-y-4 overflow-y-auto px-5 py-5"
          role="log"
          aria-label="Conversation"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {messages.length === 0 && (
            <p className="rounded-2xl bg-[var(--surface)] p-4 text-sm leading-6 text-[var(--gray-text)]">
              Ask about your board or request a change. The assistant can create,
              edit, move, or remove cards and rename columns.
            </p>
          )}
          {messages.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
                message.role === "user"
                  ? "ml-auto bg-[var(--secondary-purple)] text-white"
                  : "mr-auto border border-[var(--stroke)] bg-[var(--surface)] text-[var(--navy-dark)]"
              }`}
            >
              {message.content}
            </div>
          ))}
          {isSending && (
            <p className="text-sm text-[var(--gray-text)]" role="status">
              Assistant is thinking...
            </p>
          )}
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        </div>

        <form onSubmit={handleSubmit} className="border-t border-[var(--stroke)] p-4">
          <label htmlFor="ai-chat-message" className="sr-only">Message</label>
          <textarea
            id="ai-chat-message"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask about your board..."
            rows={3}
            maxLength={4000}
            disabled={isSending}
            className="w-full resize-none rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--navy-dark)] outline-none focus:border-[var(--primary-blue)] disabled:opacity-60"
          />
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-xs text-[var(--gray-text)]">AI changes are saved to this board.</span>
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="rounded-full bg-[var(--secondary-purple)] px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-blue)]"
            >
              {isSending ? "Sending..." : "Send"}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
};

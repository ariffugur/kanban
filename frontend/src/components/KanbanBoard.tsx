"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  pointerWithin,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { AiChatSidebar } from "@/components/AiChatSidebar";
import {
  ApiError,
  createCard,
  deleteCard,
  getBoard,
  moveBoardCard,
  renameColumn,
  updateCard,
} from "@/lib/api";
import { moveCard, type BoardData } from "@/lib/kanban";

type KanbanBoardProps = {
  onLogout?: () => void | Promise<void>;
  onSessionExpired?: () => void;
  isLoggingOut?: boolean;
};

export const KanbanBoard = ({
  onLogout,
  onSessionExpired,
  isLoggingOut = false,
}: KanbanBoardProps = {}) => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const assistantTrigger = useRef<HTMLButtonElement>(null);

  const closeAssistant = useCallback(() => {
    setIsAssistantOpen(false);
    assistantTrigger.current?.focus();
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  useEffect(() => {
    let isCurrent = true;
    getBoard()
      .then((nextBoard) => {
        if (isCurrent) {
          setBoard(nextBoard);
          setLoadError("");
        }
      })
      .catch((requestError: unknown) => {
        if (!isCurrent) return;
        if (requestError instanceof ApiError && requestError.status === 401) {
          onSessionExpired?.();
        } else {
          setLoadError("Could not load the board. Check your connection and retry.");
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [loadAttempt, onSessionExpired]);

  const cardsById = useMemo(() => board?.cards ?? {}, [board]);

  const reportError = (requestError: unknown, message: string) => {
    if (requestError instanceof ApiError && requestError.status === 401) {
      onSessionExpired?.();
      return;
    }
    setError(message);
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);
    if (!board || !over || active.id === over.id) return;

    const activeId = active.id as string;
    const nextColumns = moveCard(board.columns, activeId, over.id as string);
    const targetColumn = nextColumns.find((column) =>
      column.cardIds.includes(activeId)
    );
    const position = targetColumn?.cardIds.indexOf(activeId) ?? -1;
    if (!targetColumn || position < 0) return;

    moveBoardCard(activeId, targetColumn.id, position)
      .then((nextBoard) => {
        setBoard(nextBoard);
        setError("");
      })
      .catch((requestError: unknown) =>
        reportError(requestError, "Could not move the card. Try again.")
      );
  };

  const handleRenameColumn = async (columnId: string, title: string) => {
    try {
      const renamed = await renameColumn(columnId, title);
      setBoard((current) =>
        current
          ? {
              ...current,
              columns: current.columns.map((column) =>
                column.id === columnId
                  ? { ...column, title: renamed.title }
                  : column
              ),
            }
          : current
      );
      setError("");
      return true;
    } catch (requestError) {
      reportError(requestError, "Could not rename the column. Try again.");
      return false;
    }
  };

  const handleAddCard = async (
    columnId: string,
    title: string,
    details: string
  ) => {
    try {
      const card = await createCard(columnId, title, details);
      setBoard((current) =>
        current
          ? {
              ...current,
              cards: { ...current.cards, [card.id]: card },
              columns: current.columns.map((column) =>
                column.id === columnId
                  ? { ...column, cardIds: [...column.cardIds, card.id] }
                  : column
              ),
            }
          : current
      );
      setError("");
    } catch (requestError) {
      reportError(requestError, "Could not add the card. Try again.");
      throw requestError;
    }
  };

  const handleUpdateCard = async (
    cardId: string,
    title: string,
    details: string
  ) => {
    try {
      const card = await updateCard(cardId, title, details);
      setBoard((current) =>
        current ? { ...current, cards: { ...current.cards, [card.id]: card } } : current
      );
      setError("");
      return true;
    } catch (requestError) {
      reportError(requestError, "Could not update the card. Try again.");
      return false;
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    try {
      await deleteCard(cardId);
      setBoard((current) =>
        current
          ? {
              ...current,
              cards: Object.fromEntries(
                Object.entries(current.cards).filter(([id]) => id !== cardId)
              ),
              columns: current.columns.map((column) => ({
                ...column,
                cardIds: column.cardIds.filter((id) => id !== cardId),
              })),
            }
          : current
      );
      setError("");
    } catch (requestError) {
      reportError(requestError, "Could not delete the card. Try again.");
    }
  };

  const activeCard = activeCardId ? cardsById[activeCardId] : null;

  if (!board) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        {isLoading ? (
          <p className="text-sm text-[var(--gray-text)]" role="status">
            Loading board...
          </p>
        ) : (
          <div className="max-w-md text-center">
            <p className="text-sm text-red-700" role="alert">
              {loadError || "The board is unavailable."}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoadError("");
                setIsLoading(true);
                setLoadAttempt((attempt) => attempt + 1);
              }}
              className="mt-4 rounded-full bg-[var(--secondary-purple)] px-5 py-2 text-sm font-semibold text-white"
            >
              Retry
            </button>
          </div>
        )}
      </main>
    );
  }

  return (
    <div className="relative">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-0 top-0 h-[420px] w-[420px] -translate-x-1/3 -translate-y-1/3 rounded-full bg-[radial-gradient(circle,_rgba(32,157,215,0.25)_0%,_rgba(32,157,215,0.05)_55%,_transparent_70%)]" />
        <div className="absolute bottom-0 right-0 h-[520px] w-[520px] translate-x-1/4 translate-y-1/4 rounded-full bg-[radial-gradient(circle,_rgba(117,57,145,0.18)_0%,_rgba(117,57,145,0.05)_55%,_transparent_75%)]" />
      </div>

      <main className="relative mx-auto flex min-h-screen max-w-[1500px] flex-col gap-10 px-6 pb-16 pt-12">
        {error && (
          <p className="rounded-xl bg-white px-4 py-3 text-sm text-red-700 shadow" role="alert">
            {error}
          </p>
        )}
        <header className="flex flex-col gap-6 rounded-[32px] border border-[var(--stroke)] bg-white/80 p-8 shadow-[var(--shadow)] backdrop-blur">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[var(--gray-text)]">
                Single Board Kanban
              </p>
              <h1 className="mt-3 font-display text-4xl font-semibold text-[var(--navy-dark)]">
                Kanban Studio
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--gray-text)]">
                Keep momentum visible. Rename columns, drag cards between stages,
                and capture quick notes without getting buried in settings.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] px-5 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--gray-text)]">
                  Focus
                </p>
                <p className="mt-2 text-lg font-semibold text-[var(--primary-blue)]">
                  One board. Five columns. Zero clutter.
                </p>
              </div>
              {onLogout && (
                <button
                  type="button"
                  disabled={isLoggingOut}
                  onClick={() => void onLogout()}
                  className="rounded-full border border-[var(--stroke)] bg-white px-4 py-2 text-sm font-semibold text-[var(--navy-dark)] transition hover:border-[var(--primary-blue)] disabled:opacity-60"
                >
                  {isLoggingOut ? "Signing out..." : "Log out"}
                </button>
              )}
              <button
                ref={assistantTrigger}
                type="button"
                aria-controls="ai-chat-sidebar"
                aria-expanded={isAssistantOpen}
                onClick={() => setIsAssistantOpen(true)}
                className="rounded-full bg-[var(--secondary-purple)] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary-blue)]"
              >
                AI assistant
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {board.columns.map((column) => (
              <div
                key={column.id}
                className="flex items-center gap-2 rounded-full border border-[var(--stroke)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--navy-dark)]"
              >
                <span className="h-2 w-2 rounded-full bg-[var(--accent-yellow)]" />
                {column.title}
              </div>
            ))}
          </div>
        </header>

        <DndContext
          sensors={sensors}
          collisionDetection={(args) => {
            // Prefer the column under the pointer over a nearby card's corners.
            const pointerCollisions = pointerWithin(args);
            return pointerCollisions.length > 0
              ? pointerCollisions
              : closestCorners(args);
          }}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <section className="grid gap-6 lg:grid-cols-5">
            {board.columns.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                cards={column.cardIds.map((cardId) => board.cards[cardId])}
                onRename={handleRenameColumn}
                onAddCard={handleAddCard}
                onUpdateCard={handleUpdateCard}
                onDeleteCard={handleDeleteCard}
              />
            ))}
          </section>
          <DragOverlay>
            {activeCard ? (
              <div className="w-[260px]">
                <KanbanCardPreview card={activeCard} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </main>
      <AiChatSidebar
        isOpen={isAssistantOpen}
        onClose={closeAssistant}
        onBoardUpdate={setBoard}
        onSessionExpired={() => onSessionExpired?.()}
      />
    </div>
  );
};

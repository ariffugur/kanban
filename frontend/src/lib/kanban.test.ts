import { describe, expect, it } from "vitest";
import { moveCard, type Column } from "@/lib/kanban";

describe("moveCard", () => {
  const baseColumns: Column[] = [
    { id: "col-a", title: "A", cardIds: ["card-1", "card-2"] },
    { id: "col-b", title: "B", cardIds: ["card-3"] },
  ];

  it("reorders cards in the same column", () => {
    const result = moveCard(baseColumns, "card-2", "card-1");
    expect(result[0].cardIds).toEqual(["card-2", "card-1"]);
  });

  it("moves cards to another column", () => {
    const result = moveCard(baseColumns, "card-2", "card-3");
    expect(result[0].cardIds).toEqual(["card-1"]);
    expect(result[1].cardIds).toEqual(["card-2", "card-3"]);
  });

  it("drops cards to the end of a column", () => {
    const result = moveCard(baseColumns, "card-1", "col-b");
    expect(result[0].cardIds).toEqual(["card-2"]);
    expect(result[1].cardIds).toEqual(["card-3", "card-1"]);
  });

  it("moves a card into an empty column", () => {
    const emptyColumns = [baseColumns[0], { ...baseColumns[1], cardIds: [] }];
    const result = moveCard(emptyColumns, "card-2", "col-b");

    expect(result[0].cardIds).toEqual(["card-1"]);
    expect(result[1].cardIds).toEqual(["card-2"]);
  });

  it("keeps the original columns unchanged", () => {
    moveCard(baseColumns, "card-2", "card-3");

    expect(baseColumns[0].cardIds).toEqual(["card-1", "card-2"]);
    expect(baseColumns[1].cardIds).toEqual(["card-3"]);
  });

  it("returns the original columns for an unknown card", () => {
    expect(moveCard(baseColumns, "missing-card", "col-b")).toBe(baseColumns);
  });
});

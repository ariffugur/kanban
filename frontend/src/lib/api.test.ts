import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, getCurrentUser, getBoard, login } from "@/lib/api";

describe("API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses same-origin credentials for session requests", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ username: "user" }));
    vi.stubGlobal("fetch", fetchMock);
    await getCurrentUser();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/me", expect.objectContaining({ credentials: "same-origin" }));
  });

  it("sends JSON credentials and exposes API errors", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ detail: "Unauthorized" }, { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(login("wrong", "wrong")).rejects.toMatchObject({ status: 401, message: "Unauthorized" });
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ username: "wrong", password: "wrong" }),
      headers: { "Content-Type": "application/json" },
    }));
  });

  it("normalizes connectivity failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(getBoard()).rejects.toBeInstanceOf(ApiError);
    await expect(getBoard()).rejects.toMatchObject({ status: 0 });
  });
});

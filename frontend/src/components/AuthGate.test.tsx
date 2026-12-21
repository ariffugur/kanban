import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthGate } from "@/components/AuthGate";
import { SESSION_STORAGE_KEY } from "@/lib/auth";

describe("AuthGate", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("requires sign-in before showing the board", async () => {
    render(<AuthGate />);

    expect(
      await screen.findByRole("heading", { name: "Sign in to Kanban Studio" })
    ).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "Kanban Studio" })
    ).not.toBeInTheDocument();
  });

  it("rejects incorrect credentials without creating a session", async () => {
    render(<AuthGate />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Username"), "wrong-user");
    await user.type(screen.getByLabelText("Password"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Username or password is incorrect."
    );
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(screen.queryByTestId("column-col-backlog")).not.toBeInTheDocument();
  });

  it("opens the board and clears the session on logout", async () => {
    render(<AuthGate />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Username"), "user");
    await user.type(screen.getByLabelText("Password"), "password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByTestId("column-col-backlog")).toBeVisible();
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe("true");

    await user.click(screen.getByRole("button", { name: "Log out" }));

    expect(
      await screen.findByRole("heading", { name: "Sign in to Kanban Studio" })
    ).toBeVisible();
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(screen.queryByTestId("column-col-backlog")).not.toBeInTheDocument();
  });

  it("restores an existing browser session", async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, "true");
    render(<AuthGate />);

    expect(await screen.findByTestId("column-col-backlog")).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "Sign in to Kanban Studio" })
    ).not.toBeInTheDocument();
  });
});

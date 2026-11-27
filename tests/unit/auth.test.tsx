// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Auth } from "../../apps/web/src/Auth";
import {
  readEmailAction,
  withoutEmailAction,
} from "../../apps/web/src/auth-actions";
const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  verifyOtp: vi.fn(),
}));
vi.mock("../../apps/web/src/cloud", () => ({ cloud: { auth } }));
beforeEach(() => {
  vi.resetAllMocks();
  for (const fn of Object.values(auth))
    fn.mockResolvedValue({ data: {}, error: null });
});
afterEach(cleanup);
const fill = () => {
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "timoza-test@example.test" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "test-password-1234" },
  });
};
describe("account workflows with mocked Auth service", () => {
  it("registers with the public callback and explains verification", async () => {
    render(<Auth close={vi.fn()} />);
    fireEvent.click(screen.getByText("Create a TIMOZA account"));
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await screen.findByText(/Check your email to verify/);
    expect(auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "timoza-test@example.test",
        options: { emailRedirectTo: location.origin + location.pathname },
      }),
    );
  });
  it("signs in and surfaces expired-session/provider errors", async () => {
    const close = vi.fn();
    auth.signInWithPassword.mockResolvedValueOnce({
      error: new Error("Session expired"),
    });
    render(<Auth close={close} />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toContain("Session expired");
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
  });
  it("does not claim recovery email success when rate limited", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({
      error: new Error("Rate limit exceeded"),
    });
    render(<Auth close={vi.fn()} />);
    fireEvent.click(screen.getByText("Forgot password?"));
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "timoza-test@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send recovery link" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Rate limit",
    );
    expect(screen.queryByText(/a recovery link has been sent/)).toBeNull();
  });
  it("exchanges a cross-browser recovery link only after an explicit click", async () => {
    const close = vi.fn();
    render(
      <Auth
        close={close}
        emailAction={{ type: "recovery", tokenHash: "public-test-fixture" }}
      />,
    );
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Continue securely" }));
    await screen.findByRole("heading", { name: "Choose a new password." });
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: "public-test-fixture",
      type: "recovery",
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "new-test-password-1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save new password" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(auth.updateUser).toHaveBeenCalledWith({
      password: "new-test-password-1234",
    });
  });
  it("keeps invalid or consumed verification links visible as errors", async () => {
    auth.verifyOtp.mockResolvedValue({ error: new Error("Link has expired") });
    render(
      <Auth
        close={vi.fn()}
        emailAction={{ type: "email", tokenHash: "used-test-fixture" }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Continue securely" }));
    expect((await screen.findByRole("alert")).textContent).toContain("expired");
  });
  it("removes email tokens from the address without following redirect parameters", () => {
    const href =
      "https://timoza.example/?token_hash=test-fixture&type=recovery&next=https://untrusted.invalid/#settings";
    expect(readEmailAction(href)).toEqual({
      tokenHash: "test-fixture",
      type: "recovery",
    });
    expect(withoutEmailAction(href)).toBe(
      "/?next=https%3A%2F%2Funtrusted.invalid%2F#settings",
    );
    expect(
      readEmailAction("https://timoza.example/?token_hash=test&type=admin"),
    ).toBeNull();
  });
});

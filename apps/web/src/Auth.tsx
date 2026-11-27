import { Button, Modal } from "@timoza/ui";
import { Cloud } from "lucide-react";
import { useEffect, useState } from "react";
import type { EmailAction } from "./auth-actions";
import { cloud } from "./cloud";
export function Auth({
  close,
  recovery = false,
  emailAction,
}: {
  close: () => void;
  recovery?: boolean;
  emailAction?: EmailAction | null;
}) {
  const [mode, setMode] = useState(
    emailAction ? "confirm" : recovery ? "update" : "login",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (recovery) setMode("update");
  }, [recovery]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cloud) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (mode === "confirm" && emailAction) {
        const { error } = await cloud.auth.verifyOtp({
          token_hash: emailAction.tokenHash,
          type: emailAction.type,
        });
        if (error) throw error;
        if (emailAction.type === "recovery") setMode("update");
        else close();
        return;
      }
      const redirect =
        location.protocol === "file:"
          ? undefined
          : location.origin + location.pathname;
      const result =
        mode === "register"
          ? await cloud.auth.signUp({
              email,
              password,
              options: { emailRedirectTo: redirect },
            })
          : mode === "reset"
            ? await cloud.auth.resetPasswordForEmail(email, {
                redirectTo: redirect,
              })
            : mode === "update"
              ? await cloud.auth.updateUser({ password })
              : await cloud.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (mode === "register")
        setMessage(
          "Check your email to verify your TIMOZA account, then sign in.",
        );
      else if (mode === "reset")
        setMessage("If that account exists, a recovery link has been sent.");
      else {
        setPassword("");
        close();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      onOpenChange={(o) => {
        if (!o) close();
      }}
      title={
        mode === "confirm"
          ? emailAction?.type === "recovery"
            ? "Continue password recovery."
            : "Verify your email."
          : mode === "register"
            ? "A little more connected."
            : mode === "reset"
              ? "Find your way back."
              : mode === "update"
                ? "Choose a new password."
                : "Welcome to your workspace."
      }
      description="One account. Your tasks, across your devices."
    >
      {cloud ? (
        <form className="auth-form" onSubmit={submit}>
          {mode === "confirm" && (
            <p>
              Continue to securely verify this email link. You can open it in a
              different browser from the one where you requested it.
            </p>
          )}
          {mode !== "update" && mode !== "confirm" && (
            <label>
              Email address
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
          {mode !== "reset" && mode !== "confirm" && (
            <label>
              Password
              <input
                type="password"
                required
                minLength={mode === "login" ? 1 : 12}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                placeholder={
                  mode === "login" ? "Your password" : "At least 12 characters"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          {error && (
            <p className="error-box" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="success-box" role="status">
              {message}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "confirm"
                ? "Continue securely"
                : mode === "register"
                  ? "Create account"
                  : mode === "reset"
                    ? "Send recovery link"
                    : mode === "update"
                      ? "Save new password"
                      : "Sign in"}
          </Button>
          {mode !== "update" && mode !== "confirm" && (
            <div className="auth-links">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "register" ? "login" : "register");
                  setMessage("");
                  setError("");
                }}
              >
                {mode === "register"
                  ? "Already have an account? Sign in"
                  : "Create a TIMOZA account"}
              </button>
              <button type="button" onClick={() => setMode("reset")}>
                Forgot password?
              </button>
            </div>
          )}
          <p className="muted">
            Local and cloud workspaces are kept separate. Your local tasks
            remain available when you sign out.
          </p>
        </form>
      ) : (
        <div className="cloud-setup">
          <div className="empty-icon">
            <Cloud size={28} />
          </div>
          <h3>Connect your TIMOZA cloud project</h3>
          <p>
            Local tasks work immediately. To activate secure accounts and cloud
            synchronization, configure this build with your dedicated TIMOZA
            Supabase project.
          </p>
          <p className="muted">
            Your local workspace remains available. Cloud accounts will be
            available after this build has been connected and verified.
          </p>
        </div>
      )}
    </Modal>
  );
}

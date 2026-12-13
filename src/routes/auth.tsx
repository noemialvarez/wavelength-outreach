import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import logoDark from "@/assets/logo-dark.png";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Wavelength" },
      { name: "description", content: "Sign in to the InsightSphere Outreach Hub." },
      { property: "og:title", content: "Sign in — Wavelength" },
      { property: "og:description", content: "Sign in to the InsightSphere Outreach Hub." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Already signed in: go straight to the app.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/lead-discovery", replace: true });
    });
  }, [navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    if (mode === "signin") {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) setError("Wrong email or password.");
      else await navigate({ to: "/lead-discovery", replace: true });
    } else {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (err) setError("Couldn't send the email. Try again in a minute.");
      else {
        toast.success("If this email has an account, a reset link is on its way.");
        setMode("signin");
      }
    }
    setBusy(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4">
      <Card className="w-full max-w-sm p-8">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <img src={logoDark} alt="InsightSphere" className="h-10 w-auto" />
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Outreach Hub</p>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <Input
            type="email"
            aria-label="Email"
            placeholder="Email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
          {mode === "signin" && (
            <Input
              type="password"
              aria-label="Password"
              placeholder="Password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>
            {mode === "signin" ? "Sign in" : "Send reset link"}
          </Button>
          <button
            type="button"
            className="block w-full text-center text-xs text-brand-blue hover:underline"
            onClick={() => {
              setError("");
              setMode(mode === "signin" ? "forgot" : "signin");
            }}
          >
            {mode === "signin" ? "Forgot password?" : "Back to sign in"}
          </button>
        </form>
      </Card>
    </div>
  );
}

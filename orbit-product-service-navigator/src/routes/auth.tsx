import { useState } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COMPANY_EMAIL_ERROR, isCompanyEmail } from "@/lib/email-domain";

function safePath(r: unknown): string {
  if (typeof r !== "string") return "/";
  try {
    const u = new URL(r, "http://x");
    return r.startsWith("/") && !r.startsWith("//") ? u.pathname + u.search + u.hash : "/";
  } catch { return "/"; }
}

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => (typeof s["redirect"] === "string" ? { redirect: s["redirect"] } : {}),
  beforeLoad: async ({ search }) => {
    const { data } = await supabase.auth.getUser();
    if (data.user) throw redirect({ to: safePath(search.redirect) });
  },
  head: () => ({
    meta: [
      { title: "Sign in — SES P-S-R Visualizer" },
      { name: "description", content: "Sign in with your SES company account to open the P-S-R catalog." },
      { property: "og:title", content: "Sign in — SES P-S-R Visualizer" },
      { property: "og:description", content: "Sign in with your SES company account to open the P-S-R catalog." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const friendly = (m: string) => (/company email|database error saving new user/i.test(m) ? COMPANY_EMAIL_ERROR : m);

function AuthPage() {
  const nav = useNavigate();
  const { redirect: back } = Route.useSearch();
  const target = safePath(back);
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "up" && !isCompanyEmail(email)) { toast.error(COMPANY_EMAIL_ERROR); return; }
    setBusy(true);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) toast.error(error.message);
      else nav({ to: target, replace: true });
    } else {
      const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
      if (error) toast.error(friendly(error.message));
      else toast.success("Check your email to confirm your account.");
    }
    setBusy(false);
  };
  const google = async () => {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) { toast.error(friendly(r.error.message ?? "Google sign-in failed")); return; }
    if (r.redirected) return;
    nav({ to: target, replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border bg-card p-8 shadow-sm">
        <div>
          <Link to="/auth" className="font-display text-2xl font-bold text-primary">SES</Link>
          <h1 className="mt-2 text-xl font-semibold">{mode === "in" ? "Sign in" : "Create account"}</h1>
          <p className="text-sm text-muted-foreground">Use your @ses.com company account.</p>
        </div>
        <Button variant="outline" className="w-full" onClick={google}>Continue with Google</Button>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1"><Label htmlFor="email">Email</Label><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="pw">Password</Label><Input id="pw" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <Button type="submit" className="w-full" disabled={busy}>{mode === "in" ? "Sign in" : "Sign up"}</Button>
        </form>
        <button className="w-full text-center text-sm text-muted-foreground hover:text-foreground" onClick={() => setMode(mode === "in" ? "up" : "in")}>
          {mode === "in" ? "No account? Create one" : "Have an account? Sign in"}
        </button>
      </div>
    </div>
  );
}

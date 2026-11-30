import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowLeft, Download, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useCatalog, useRefresh, useRoles } from "@/hooks/use-catalog";
import { applyWorkbook, downloadWorkbook, parseWorkbook, type ParsedWorkbook } from "@/lib/excel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin — SES P-S-R Simulator" },
      { name: "description", content: "Download and upload the P-S-R master data workbook and manage the review team." },
      { property: "og:title", content: "Admin — SES P-S-R Simulator" },
      { property: "og:description", content: "Master data workbook and reviewer management." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

type Member = { user_id: string; email: string; role: string };

function AdminPage() {
  const user = useAuth();
  const roles = useRoles(user);
  const { data } = useCatalog();
  const refresh = useRefresh();
  const [parsed, setParsed] = useState<ParsedWorkbook | null>(null);
  const [busy, setBusy] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (user && roles.data && !roles.data.admin) {
      supabase.rpc("claim_first_admin").then(({ data: ok }) => { if (ok) roles.refetch(); });
    }
  }, [user, roles.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadMembers = () => supabase.rpc("list_role_members").then(({ data: m }) => setMembers((m ?? []) as Member[]));
  useEffect(() => { if (roles.data?.admin) loadMembers(); }, [roles.data?.admin]);

  if (!user) return <Shell><p><Link to="/auth" className="text-primary underline">Sign in</Link> to open the admin page.</p></Shell>;
  if (roles.isLoading) return <Shell><p className="text-muted-foreground">Checking access…</p></Shell>;
  if (!roles.data?.admin) return <Shell><p>Only admins can use this page.</p></Shell>;

  const onFile = async (f?: File) => {
    if (!f) return;
    try { setParsed(await parseWorkbook(f)); } catch { toast.error("Could not read that file. Upload the .xlsx workbook."); }
  };
  const publish = async () => {
    if (!parsed || !data) return;
    setBusy(true);
    try {
      const r = await applyWorkbook(parsed, data.items, user.email ?? "admin");
      toast.success(`Published: ${r.items} items (${r.newItems} new), ${r.statusChanges} status changes, ${r.attrsUpdated + r.attrsAdded} attributes, ${r.relations} relations`);
      setParsed(null); refresh();
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  };
  const grant = async () => {
    const { error } = await supabase.rpc("grant_role_by_email", { _email: email, _role: "psr_team" });
    if (error) toast.error(error.message); else { toast.success("Added to P-S-R team"); setEmail(""); loadMembers(); }
  };
  const revoke = async (m: Member) => {
    const { error } = await supabase.from("user_roles").delete().eq("user_id", m.user_id).eq("role", m.role as "admin" | "psr_team");
    if (error) toast.error(error.message); else loadMembers();
  };

  return (
    <Shell>
      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">1. Download master data workbook</h2>
        <p className="text-sm text-muted-foreground">Every item, attribute and relation with status and owner. Edit it, then upload it below.</p>
        <Button disabled={!data} onClick={() => data && downloadWorkbook(data.items, data.attributes, data.relations)}><Download className="size-4" /> Download Excel</Button>
      </section>
      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">2. Upload the latest workbook</h2>
        <Input type="file" accept=".xlsx" onChange={(e) => onFile(e.target.files?.[0])} />
        {parsed && (
          <div className="space-y-2 text-sm">
            <p>{parsed.items.length} items · {parsed.attributes.length} attributes · {parsed.relations.length} relations</p>
            {parsed.errors.length > 0 ? (
              <ul className="max-h-60 list-disc overflow-y-auto pl-5 text-destructive">{parsed.errors.map((e) => <li key={e}>{e}</li>)}</ul>
            ) : <p className="text-muted-foreground">No problems found. Publishing replaces the catalog with this file's contents.</p>}
            <Button onClick={publish} disabled={busy || parsed.errors.length > 0}><Upload className="size-4" /> {busy ? "Publishing…" : "Publish to catalog"}</Button>
          </div>
        )}
      </section>
      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">P-S-R review team</h2>
        <p className="text-sm text-muted-foreground">Reviewers approve owners' change requests. The person must have signed in once.</p>
        <div className="flex gap-2"><Input placeholder="name@ses.com" value={email} onChange={(e) => setEmail(e.target.value)} /><Button onClick={grant}>Add</Button></div>
        <ul className="divide-y text-sm">{members.map((m) => (
          <li key={m.user_id + m.role} className="flex items-center gap-2 py-2">
            <span className="flex-1">{m.email}</span><span className="text-xs uppercase text-muted-foreground">{m.role === "admin" ? "Admin" : "P-S-R team"}</span>
            {m.user_id !== user.id && <Button size="sm" variant="ghost" onClick={() => revoke(m)}>Remove</Button>}
          </li>))}</ul>
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link to="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Back to catalog</Link>
      <h1 className="text-3xl font-semibold tracking-tight">Admin</h1>
      {children}
    </div>
  );
}

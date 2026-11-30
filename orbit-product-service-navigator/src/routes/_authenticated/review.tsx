import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useCatalog, useRefresh, useRoles } from "@/hooks/use-catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/review")({
  head: () => ({
    meta: [
      { title: "Change requests — SES P-S-R Simulator" },
      { name: "description", content: "Owners' proposed catalog edits awaiting P-S-R team review." },
      { property: "og:title", content: "Change requests — SES P-S-R Simulator" },
      { property: "og:description", content: "Review and publish proposed catalog edits." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReviewPage,
});

function ReviewPage() {
  const user = useAuth();
  const roles = useRoles(user);
  const { byId, data: cat } = useCatalog();
  const refresh = useRefresh();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const q = useQuery({
    queryKey: ["change_requests", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("change_requests").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const reviewer = roles.data?.reviewer;
  const act = async (id: string, approve: boolean) => {
    const { error } = await supabase.rpc("review_change_request", { _id: id, _approve: approve, _note: notes[id] ?? "" });
    if (error) toast.error(error.message);
    else { toast.success(approve ? "Approved and published" : "Rejected"); q.refetch(); refresh(); }
  };
  const attrName = (id: string | null) => (id ? cat?.attributes.find((a) => a.id === id)?.name ?? "attribute" : null);

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <Link to="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Back to catalog</Link>
      <h1 className="text-3xl font-semibold tracking-tight">{reviewer ? "Change requests" : "My change requests"}</h1>
      {!user && <p><Link to="/auth" className="text-primary underline">Sign in</Link> to see change requests.</p>}
      {q.data?.length === 0 && <p className="text-muted-foreground">No requests yet.</p>}
      <div className="space-y-3">
        {q.data?.map((r) => (
          <div key={r.id} className="space-y-2 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">{byId.get(r.item_id)?.name ?? r.item_id}</span>
              <span className="text-muted-foreground">· {attrName(r.attribute_id) ? `attribute "${attrName(r.attribute_id)}" → ${r.field}` : r.field}</span>
              <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${r.status === "pending" ? "bg-secondary" : r.status === "approved" ? "bg-primary text-primary-foreground" : "bg-destructive text-destructive-foreground"}`}>{r.status}</span>
            </div>
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <div className="rounded bg-muted p-2"><div className="text-xs text-muted-foreground">Current</div>{r.old_value || "—"}</div>
              <div className="rounded border border-primary p-2"><div className="text-xs text-muted-foreground">Proposed</div>{r.new_value || "—"}</div>
            </div>
            {r.reason && <p className="text-sm">Reason: {r.reason}</p>}
            <p className="text-xs text-muted-foreground">{r.requester_email} · {new Date(r.created_at).toLocaleString()}
              {r.reviewed_by && ` · reviewed by ${r.reviewed_by}${r.review_note ? `: ${r.review_note}` : ""}`}</p>
            {reviewer && r.status === "pending" && (
              <div className="flex gap-2">
                <Input placeholder="Review note (optional)" value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
                <Button onClick={() => act(r.id, true)}><Check className="size-4" /> Approve</Button>
                <Button variant="outline" onClick={() => act(r.id, false)}><X className="size-4" /> Reject</Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

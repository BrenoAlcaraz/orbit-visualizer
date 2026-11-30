import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Send } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { STATUSES, type Attribute, type Item } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const ITEM_FIELDS = ["name", "description", "aliases", "status", "owner", "next_action", "notes", "monthly_cost", "tax_category"] as const;
const ATTR_FIELDS = ["value", "status", "owner", "name"] as const;

export function RequestChange({ item, attributes, user }: { item: Item; attributes: Attribute[]; user: User }) {
  const [target, setTarget] = useState("item:status");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const [kind, a = "", b] = target.split(":");
  const attr = kind === "attr" ? attributes.find((x) => x.id === a) : undefined;
  const field = (kind === "attr" ? b : a) ?? "status";
  const current = attr
    ? String((attr as Record<string, unknown>)[field] ?? "")
    : field === "aliases" ? item.aliases.join("; ") : String((item as Record<string, unknown>)[field] ?? "");

  const submit = async () => {
    if (value.trim() === current) { toast.error("The proposed value is the same as the current one."); return; }
    setBusy(true);
    const { error } = await supabase.from("change_requests").insert({
      item_id: item.id, attribute_id: attr?.id ?? null, field, old_value: current || null,
      new_value: value.trim(), reason: reason || null, requested_by: user.id, requester_email: user.email ?? null,
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success("Request sent to the P-S-R team for review"); setValue(""); setReason(""); }
  };

  return (
    <section className="space-y-2 rounded-lg border border-primary/40 p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Request a change</h3>
        <Link to="/review" className="text-xs text-primary underline">My requests</Link>
      </div>
      <p className="text-xs text-muted-foreground">Your edit is published only after the P-S-R team approves it.</p>
      <select value={target} onChange={(e) => { setTarget(e.target.value); setValue(""); }} className="w-full rounded-md border bg-background px-2 py-2 text-sm">
        <optgroup label="Item">{ITEM_FIELDS.map((f) => <option key={f} value={`item:${f}`}>{f.replace("_", " ")}</option>)}</optgroup>
        {attributes.map((at) => (
          <optgroup key={at.id} label={`Attribute: ${at.name}`}>
            {ATTR_FIELDS.map((f) => <option key={f} value={`attr:${at.id}:${f}`}>{at.name} — {f}</option>)}
          </optgroup>
        ))}
      </select>
      <p className="text-xs text-muted-foreground">Current: {current || "—"}</p>
      {field === "status" ? (
        <select value={value} onChange={(e) => setValue(e.target.value)} className="w-full rounded-md border bg-background px-2 py-2 text-sm">
          <option value="">Choose new status…</option>
          {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      ) : (
        <Input placeholder={field === "aliases" ? "Alias 1; Alias 2" : "Proposed value"} value={value} onChange={(e) => setValue(e.target.value)} />
      )}
      <Textarea rows={2} placeholder="Reason / source (helps reviewers)" value={reason} onChange={(e) => setReason(e.target.value)} />
      <Button size="sm" onClick={submit} disabled={busy || !value.trim()}><Send className="size-4" /> Submit for review</Button>
    </section>
  );
}

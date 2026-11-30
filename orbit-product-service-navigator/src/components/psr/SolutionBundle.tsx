import { useEffect, useState } from "react";
import { Download, FilePlus, GripVertical, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "./StatusBadge";
import { download, type Item } from "@/lib/catalog";
import { addBundleComponent, componentSourceRow, saveBundle, type SavedBundle } from "@/lib/solution-components";

const STORAGE_KEY = "ses-psr-saved-bundles";

export function SolutionBundle({ components, allComponents, onOpen, ids, name, onIdsChange, onNameChange }: { components: Item[]; allComponents: Item[]; onOpen: (id: string) => void; ids: string[]; name: string; onIdsChange: (ids: string[]) => void; onNameChange: (name: string) => void }) {
  const [saved, setSaved] = useState<SavedBundle[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => {
    try { setSaved(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]")); } catch { setSaved([]); }
  }, []);
  const persist = (next: SavedBundle[]) => { setSaved(next); localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); };
  const add = (id: string) => onIdsChange(addBundleComponent(ids, id, components));
  const selected = allComponents.filter((item) => ids.includes(item.id));
  const save = () => {
    if (!name.trim()) { toast.error("Give the bundle a name first."); return; }
    if (!ids.length) { toast.error("Add at least one component."); return; }
    const next = saveBundle(saved, name, ids, editing);
    if (!next) { toast.error(`A bundle named "${name.trim()}" already exists. Choose a unique name.`); return; }
    persist(next); setEditing(name.trim()); toast.success(`Saved "${name.trim()}"`);
  };
  const startNew = () => { setEditing(null); onIdsChange([]); onNameChange(""); };
  return <div className="grid items-start gap-6 lg:grid-cols-2">
    <section aria-label="Designed solution bundle" className="min-w-0 space-y-4 rounded-lg border-2 border-dashed border-primary/40 p-4" onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }} onDrop={(event) => { event.preventDefault(); add(event.dataTransfer.getData("application/x-ses-component")); }}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Designed solution bundle ({selected.length})</h3>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" aria-label="New bundle" title="New bundle" onClick={startNew}><FilePlus className="size-4" /></Button>
          <Button variant="ghost" size="icon" disabled={!selected.length} aria-label="Download bundle" title="Download bundle" onClick={() => download(`${(name.trim() || "ses-designed-solution-bundle").replace(/[^\w-]+/g, "-")}.json`, JSON.stringify({ name, status: "draft", components: selected.map((item) => ({ id: item.id, name: item.name, sourceRow: componentSourceRow(item.id) })) }, null, 2), "application/json")}><Download className="size-4" /></Button>
        </div>
      </div>
      <div className="flex gap-2">
        <Input aria-label="Bundle name" placeholder="Unique bundle name" value={name} onChange={(event) => onNameChange(event.target.value)} />
        <Button onClick={save}><Save className="size-4" /> Save</Button>
      </div>
      {!selected.length && <p className="py-8 text-center text-sm text-muted-foreground">Drag components here or use + to add them</p>}
      <div className="divide-y">{selected.map((item) => <div key={item.id} className="flex items-center gap-2 py-3"><span className="min-w-0 flex-1 break-words text-sm">{item.name}</span><Button size="icon" variant="ghost" aria-label={`Remove ${item.name} from bundle`} title={`Remove ${item.name} from bundle`} onClick={() => onIdsChange(ids.filter((id) => id !== item.id))}><X className="size-4" /></Button></div>)}</div>
      {saved.length > 0 && <div className="space-y-2 border-t pt-3">
        <h4 className="text-xs font-bold uppercase text-muted-foreground">Saved bundles ({saved.length})</h4>
        <div className="divide-y">{saved.map((bundle) => <div key={bundle.name} className="flex items-center gap-2 py-2">
          <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start whitespace-normal px-0 py-1 text-left" aria-pressed={editing === bundle.name} onClick={() => { setEditing(bundle.name); onNameChange(bundle.name); onIdsChange(bundle.ids); }}>{bundle.name} <span className="text-xs text-muted-foreground">· {bundle.ids.length} components</span></Button>
          <Button size="icon" variant="ghost" aria-label={`Delete ${bundle.name}`} title={`Delete ${bundle.name}`} onClick={() => { persist(saved.filter((entry) => entry.name !== bundle.name)); if (editing === bundle.name) setEditing(null); }}><Trash2 className="size-4" /></Button>
        </div>)}</div>
      </div>}
    </section>
    <section aria-label="Available product components" className="min-w-0 space-y-3">
      <h3 className="border-b pb-3 font-semibold">Product components ({components.length})</h3>
      <div className="divide-y">{components.map((item) => <div key={item.id} draggable onDragStart={(event) => { event.dataTransfer.setData("application/x-ses-component", item.id); event.dataTransfer.effectAllowed = "copy"; }} className="flex items-center gap-2 py-3">
        <GripVertical className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0 flex-1"><Button variant="ghost" className="h-auto max-w-full justify-start whitespace-normal px-0 py-1 text-left" onClick={() => onOpen(item.id)}>{item.name}</Button><div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><StatusBadge status={item.status} /><span>Product Catalog · E{componentSourceRow(item.id)}</span></div></div>
        <Button variant="outline" size="icon" disabled={ids.includes(item.id)} aria-label={`Add ${item.name} to bundle`} title={`Add ${item.name} to bundle`} onClick={() => add(item.id)}><Plus className="size-4" /></Button>
      </div>)}</div>
      {!components.length && <p className="border border-dashed border-mapping-border bg-mapping p-4 text-sm text-mapping-foreground">No supplied components for this selection.</p>}
    </section>
  </div>;
}

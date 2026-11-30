import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { domainLabel, type Item } from "@/lib/catalog";
import { StatusBadge } from "./StatusBadge";

function ItemTable({ items, onOpen }: { items: Item[]; onOpen: (id: string) => void }) {
  if (!items.length) return <p className="py-3 text-sm text-muted-foreground">None in scope.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase text-muted-foreground">
          <tr>
            <th className="py-2 pr-3">Name</th>
            <th className="pr-3">Domain</th>
            <th className="pr-3">Status</th>
            <th className="pr-3">Owner</th>
            <th>Next action</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} className="cursor-pointer border-t hover:bg-muted/60" onClick={() => onOpen(i.id)}>
              <td className="py-2 pr-3 font-medium">{i.name}</td>
              <td className="pr-3 text-muted-foreground">{domainLabel(i.domain)}</td>
              <td className="pr-3"><StatusBadge status={i.status} /></td>
              <td className="pr-3">{i.owner ?? <span className="text-destructive">Unassigned</span>}</td>
              <td className="text-muted-foreground">{i.next_action}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Equivalents({ items, all, onOpen }: { items: Item[]; all: Map<string, Item>; onOpen: (id: string) => void }) {
  const rows = items.flatMap((i) => {
    const equivalent = i.equivalent_of ? all.get(i.equivalent_of) : undefined;
    return [
    ...i.aliases.map((a) => ({ key: i.id + a, alias: a, item: i, legacy: false })),
    ...(equivalent
      ? [{ key: i.id + "eq", alias: i.name, item: equivalent, legacy: true }]
      : []),
  ]; });
  if (!rows.length) return <p className="py-3 text-sm text-muted-foreground">No equivalent names in scope.</p>;
  return (
    <div className="grid gap-1.5 sm:grid-cols-2">
      {rows.map((r) => (
        <button key={r.key} onClick={() => onOpen(r.item.id)} className="flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm hover:bg-muted/60">
          <span>
            <span className="font-medium">{r.alias}</span>
            {r.legacy && <span className="ml-2 rounded bg-secondary px-1.5 text-[10px] uppercase">legacy</span>}
          </span>
          <span className="text-xs text-muted-foreground">→ {r.item.name}</span>
        </button>
      ))}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <h4 className="text-xs font-bold uppercase tracking-wide text-primary">{title}</h4>
      {children}
    </div>
  );
}

export function DetailTabs({ items, all, onOpen, activeLayer }: { items: Item[]; all: Map<string, Item>; onOpen: (id: string) => void; activeLayer?: "product" | "service" | "resource" }) {
  const f = (layer: string, kinds: string[]) => items.filter((i) => i.layer === layer && kinds.includes(i.kind.toLowerCase()));
  return (
    <Tabs defaultValue="product" {...(activeLayer ? { value: activeLayer } : {})} className={activeLayer ? "py-3" : "rounded-xl border bg-card p-4"}>
      {!activeLayer && <TabsList>
        <TabsTrigger value="product">Product tab</TabsTrigger>
        <TabsTrigger value="service">Service tab</TabsTrigger>
        <TabsTrigger value="resource">Resource tab</TabsTrigger>
      </TabsList>}
      <TabsContent value="product" className="space-y-5 pt-3">
        <Section title="Commercial elements"><ItemTable items={f("product", ["commercial"])} onOpen={onOpen} /></Section>
        <Section title="Functional elements"><ItemTable items={f("product", ["functional"])} onOpen={onOpen} /></Section>
        <Section title="Equivalent names"><Equivalents items={items.filter((i) => i.layer === "product")} all={all} onOpen={onOpen} /></Section>
      </TabsContent>
      <TabsContent value="service" className="space-y-5 pt-3">
        <Section title="CFS components"><ItemTable items={f("service", ["cfs"])} onOpen={onOpen} /></Section>
        <Section title="RFS components"><ItemTable items={f("service", ["rfs"])} onOpen={onOpen} /></Section>
        <Section title="Shared services"><ItemTable items={f("service", ["shared"])} onOpen={onOpen} /></Section>
        <Section title="Equivalent names"><Equivalents items={items.filter((i) => i.layer === "service")} all={all} onOpen={onOpen} /></Section>
      </TabsContent>
      <TabsContent value="resource" className="space-y-5 pt-3">
        <Section title="Physical resources"><ItemTable items={f("resource", ["physical"])} onOpen={onOpen} /></Section>
        <Section title="Logical resources"><ItemTable items={f("resource", ["logical"])} onOpen={onOpen} /></Section>
        <Section title="Functions"><ItemTable items={f("resource", ["function", "functional"])} onOpen={onOpen} /></Section>
      </TabsContent>
    </Tabs>
  );
}

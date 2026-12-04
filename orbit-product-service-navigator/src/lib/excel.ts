import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { STATUSES, type Attribute, type Item, type Relation, type Status } from "@/lib/catalog";

const ITEM_COLS = [
  "id", "layer", "kind", "domain", "name", "description", "aliases", "equivalent_of",
  "status", "owner", "next_action", "notes", "monthly_cost", "tax_category",
] as const;
const ATTR_COLS = ["attribute_id", "item_id", "item_name", "name", "value", "status", "owner"] as const;
const REL_COLS = ["parent_id", "parent_name", "child_id", "child_name"] as const;
const STATUS_KEYS = STATUSES.map((s) => s.key) as string[];

export function buildWorkbook(items: Item[], attributes: Attribute[], relations: Relation[]) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const wb = XLSX.utils.book_new();
  const readme = [
    ["P-S-R Catalog — master data workbook"],
    [`Exported ${new Date().toISOString()}`],
    [],
    ["How to use"],
    ["1. Edit rows in Items, Attributes and Relations. Keep the header row unchanged."],
    ["2. 'id' is the permanent key of an item. Change it only to add a new item (new unique id)."],
    ["3. Leave 'attribute_id' blank to add a new attribute; keep it to update an existing one."],
    ["4. Relations sheet is the complete list: rows removed here are removed from the catalog."],
    ["5. aliases: separate multiple values with ';'."],
    ["6. An admin uploads this file on the Admin page. Changes publish immediately."],
    [],
    ["Allowed values"],
    ["layer", "product | service | resource"],
    ["kind", "commercial | functional | equivalent | cfs | rfs | shared | physical | logical | function"],
    ["domain", "media | fixed_data | mobility | government | shared"],
    ["status", STATUS_KEYS.join(" | ")],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(readme), "Instructions");
  const itemRows = items.map((i) => ITEM_COLS.map((c) => (c === "aliases" ? i.aliases.join("; ") : (i[c] ?? ""))));
  const ws1 = XLSX.utils.aoa_to_sheet([[...ITEM_COLS], ...itemRows]);
  ws1["!cols"] = ITEM_COLS.map((c) => ({ wch: c === "description" || c === "notes" ? 50 : c === "name" ? 36 : 16 }));
  XLSX.utils.book_append_sheet(wb, ws1, "Items");
  const attrRows = attributes.map((a) => [a.id, a.item_id, byId.get(a.item_id)?.name ?? "", a.name, a.value ?? "", a.status, a.owner ?? ""]);
  const ws2 = XLSX.utils.aoa_to_sheet([[...ATTR_COLS], ...attrRows]);
  ws2["!cols"] = [{ wch: 38 }, { wch: 20 }, { wch: 36 }, { wch: 24 }, { wch: 30 }, { wch: 14 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, ws2, "Attributes");
  const relRows = relations.map((r) => [r['parent_id'], byId.get(r['parent_id'])?.name ?? "", r['child_id'], byId.get(r['child_id'])?.name ?? ""]);
  const ws3 = XLSX.utils.aoa_to_sheet([[...REL_COLS], ...relRows]);
  ws3["!cols"] = [{ wch: 20 }, { wch: 36 }, { wch: 20 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, ws3, "Relations");
  return wb;
}

export function downloadWorkbook(items: Item[], attributes: Attribute[], relations: Relation[]) {
  XLSX.writeFile(buildWorkbook(items, attributes, relations), `psr-catalog-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

const str = (v: unknown) => (v == null ? "" : String(v).trim());
const orNull = (v: unknown) => str(v) || null;

export type ParsedWorkbook = {
  items: Item[];
  attributes: { id: string | null; item_id: string; name: string; value: string | null; status: Status; owner: string | null }[];
  relations: Relation[];
  errors: string[];
};

export async function parseWorkbook(file: File): Promise<ParsedWorkbook> {
  const wb = XLSX.read(await file.arrayBuffer());
  const rows = (name: string) => (wb.Sheets[name] ? XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name], { defval: "" }) : null);
  const errors: string[] = [];
  const itemRows = rows("Items");
  if (!itemRows) return { items: [], attributes: [], relations: [], errors: ["Missing 'Items' sheet"] };
  const items: Item[] = [];
  itemRows.forEach((r, n) => {
    const id = str(r['id']);
    if (!id && !str(r['name'])) return;
    const status = str(r['status']) || "simulated";
    if (!id || !str(r['name']) || !str(r['layer']) || !str(r['kind']) || !str(r['domain'])) errors.push(`Items row ${n + 2}: id, name, layer, kind and domain are required`);
    if (!STATUS_KEYS.includes(status)) errors.push(`Items row ${n + 2}: unknown status '${status}'`);
    const cost = str(r['monthly_cost']);
    items.push({
      id, layer: str(r['layer']), kind: str(r['kind']), domain: str(r['domain']), name: str(r['name']),
      description: orNull(r['description']), aliases: str(r['aliases']).split(";").map((s) => s.trim()).filter(Boolean),
      equivalent_of: orNull(r['equivalent_of']), status: status as Status, owner: orNull(r['owner']),
      next_action: orNull(r['next_action']), notes: orNull(r['notes']), monthly_cost: cost ? Number(cost) : null,
      tax_category: orNull(r['tax_category']), updated_at: new Date().toISOString(),
    });
  });
  const ids = new Set(items.map((i) => i.id));
  const attributes: ParsedWorkbook["attributes"] = [];
  (rows("Attributes") ?? []).forEach((r, n) => {
    if (!str(r['item_id']) && !str(r['name'])) return;
    const status = str(r['status']) || "simulated";
    if (!ids.has(str(r['item_id']))) errors.push(`Attributes row ${n + 2}: unknown item_id '${str(r['item_id'])}'`);
    if (!STATUS_KEYS.includes(status)) errors.push(`Attributes row ${n + 2}: unknown status '${status}'`);
    attributes.push({ id: orNull(r['attribute_id']), item_id: str(r['item_id']), name: str(r['name']), value: orNull(r['value']), status: status as Status, owner: orNull(r['owner']) });
  });
  const relSheet = rows("Relations");
  const relations: Relation[] = [];
  (relSheet ?? []).forEach((r, n) => {
    if (!str(r['parent_id'])) return;
    if (!ids.has(str(r['parent_id'])) || !ids.has(str(r['child_id']))) errors.push(`Relations row ${n + 2}: unknown item id`);
    relations.push({ parent_id: str(r['parent_id']), child_id: str(r['child_id']) });
  });
  if (!relSheet) errors.push("Missing 'Relations' sheet");
  return { items, attributes, relations, errors };
}

export async function applyWorkbook(p: ParsedWorkbook, current: Item[], actor: string) {
  const prev = new Map(current.map((i) => [i.id, i]));
  const { error: e1 } = await supabase.from("catalog_items").upsert(p.items.map((i) => ({ ...i, equivalent_of: null })));
  if (e1) throw e1;
  const eq = p.items.filter((i) => i.equivalent_of);
  for (const i of eq) {
    const { error } = await supabase.from("catalog_items").update({ equivalent_of: i.equivalent_of }).eq("id", i.id);
    if (error) throw error;
  }
  const hist = p.items.filter((i) => prev.get(i.id) && prev.get(i.id)!.status !== i.status)
    .map((i) => ({ item_id: i.id, from_status: prev.get(i.id)!.status, to_status: i.status, note: "Excel upload", changed_by: actor }));
  if (hist.length) await supabase.from("status_history").insert(hist);
  const upd = p.attributes.filter((a) => a.id).map((a) => ({ ...a, id: a.id! }));
  const ins = p.attributes.filter((a) => !a.id).map(({ id: _id, ...a }) => a);
  if (upd.length) { const { error } = await supabase.from("item_attributes").upsert(upd); if (error) throw error; }
  if (ins.length) { const { error } = await supabase.from("item_attributes").insert(ins); if (error) throw error; }
  const { error: e3 } = await supabase.from("item_relations").delete().neq("parent_id", "");
  if (e3) throw e3;
  if (p.relations.length) { const { error } = await supabase.from("item_relations").insert(p.relations); if (error) throw error; }
  return { items: p.items.length, newItems: p.items.filter((i) => !prev.has(i.id)).length, statusChanges: hist.length, attrsUpdated: upd.length, attrsAdded: ins.length, relations: p.relations.length };
}

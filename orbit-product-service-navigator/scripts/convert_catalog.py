r"""Convert the catalog source workbook into what the app consumes.

  python -I scripts\convert_catalog.py <source.xlsx> [--out-dir .]

Source sheets (header row 1): Product Catalog, Products2Services,
Service Catalog CFS-to-RFS, RFS-to-Resources, Resource Catalog, Resources-to-Components.

Writes
  data/seed.sql                             same data as SQL, for the local database (supabase start)
  data/psr-upload.xlsx                      sheets Items / Attributes / Relations (Admin upload format, src/lib/excel.ts)
  src/lib/catalog-product-source.json       aliases + commercial components (catalog-components.ts, catalog-selection.ts)
  src/lib/solution-component-source.json    designed-solution components (solution-components.ts)

The mapping below was reconstructed from how the app code reads these structures
(attribute names, id prefixes, graph direction); see the CONVENTIONS block.
Rule of the app: only exact, unique source matches become edges; nothing is inferred.

CONVENTIONS
  ids        p--<slug(SKU)> | cfs-<slug> | rfs-<slug> | res-<slug>
  direction  parent -> child = product -> cfs -> rfs -> resource ; physical -> logical/function component
  domain     products: vertical keys (media, fixed_data, ...); services: 'shared'; resources: source domain, lower-case
  status     source value if one of the 5 maturity values, otherwise 'simulated' (original kept in 'Source status')
"""
import argparse
import json
import os
import re
import sys
from collections import OrderedDict, defaultdict

import openpyxl

sys.stdout.reconfigure(encoding="utf-8")

STATUSES = ["simulated", "reviewed", "validated", "implemented", "operational"]
ITEM_COLS = ["id", "layer", "kind", "domain", "name", "description", "aliases", "equivalent_of",
             "status", "owner", "next_action", "notes", "monthly_cost", "tax_category"]
ATTR_COLS = ["attribute_id", "item_id", "item_name", "name", "value", "status", "owner"]
REL_COLS = ["parent_id", "parent_name", "child_id", "child_name"]
SOURCE_FILE = "PSR-Synthetic_Catalog.xlsx"


def s(v):
    return "" if v is None else str(v).strip()


def key(v):
    return re.sub(r"\s+", " ", s(v)).lower()


def slug(v):
    return re.sub(r"[^a-z0-9]+", "-", s(v).lower()).strip("-") or "x"


def pieces(v, delim=r"[;\n|]|, "):
    return [p.strip() for p in re.split(delim, s(v)) if p.strip()]


def read_sheet(wb, name):
    ws = wb[name]
    rows = [r for r in ws.iter_rows(values_only=True) if any(c is not None and s(c) for c in r)]
    header = [s(h) for h in rows[0]]
    out = []
    for i, r in enumerate(rows[1:], start=2):
        d = {h: r[j] if j < len(r) else None for j, h in enumerate(header)}
        d["_row"] = i
        out.append(d)
    return out


def status_of(v):
    st = key(v)
    return (st, False) if st in STATUSES else ("simulated", bool(st))


class Catalog:
    def __init__(self):
        self.items = OrderedDict()   # id -> dict
        self.attrs = []              # dicts
        self.edges = OrderedDict()   # (parent, child) -> True

    def add_item(self, **kw):
        base = dict.fromkeys(ITEM_COLS, None)
        base.update(kw)
        base["aliases"] = base["aliases"] or []
        if base["id"] in self.items:
            raise ValueError(f"duplicate id {base['id']}")
        self.items[base["id"]] = base
        return base

    def add_attr(self, item_id, name, value, status="simulated", owner=None):
        if s(value) == "":
            return
        self.attrs.append({"item_id": item_id, "name": name, "value": s(value), "status": status, "owner": owner})

    def add_edge(self, parent, child):
        if parent != child:
            self.edges[(parent, child)] = True


def unique_id(prefix, raw, taken, row=None):
    base = f"{prefix}{slug(raw)}"
    if base not in taken:
        return base
    return f"{base}-r{row}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("source")
    ap.add_argument("--out-dir", default=".")
    a = ap.parse_args()
    wb = openpyxl.load_workbook(a.source, data_only=True)
    cat = Catalog()
    warnings = []

    # ---------------------------------------------------------------- products
    prod_rows = read_sheet(wb, "Product Catalog")
    name_index = defaultdict(set)    # normalized name/alias -> product ids
    prod_by_row = {}
    for r in prod_rows:
        sku = s(r["Product SKU - marketing name"]) or s(r["Product - marketing name"])
        if not sku:
            warnings.append(f"Product Catalog row {r['_row']}: no SKU/name, skipped")
            continue
        pid = unique_id("p--", sku, cat.items, r["_row"])
        domains = [slug(x).replace("-", "_") for x in pieces(r["vertical"], r", ")] or ["shared"]
        marketing = pieces(r["Product - marketing name"], r", ")
        internal = s(r["Product internal name"])
        aliases = [m for m in marketing if key(m) != key(sku)]
        if internal and key(internal) != key(sku) and internal not in aliases:
            aliases.append(internal)
        status, changed = status_of(r["status"])
        cat.add_item(id=pid, layer="product", kind=key(r["kind"]) or "commercial", domain=",".join(domains),
                     name=sku, description=s(r["description"]) or None, aliases=aliases, status=status,
                     owner=s(r["owner"]) or None, next_action=s(r["next_action"]) or None,
                     notes=None, monthly_cost=r["monthly_cost"] if isinstance(r["monthly_cost"], (int, float)) else None,
                     tax_category=s(r["tax_category"]) or None)
        prod_by_row[r["_row"]] = pid
        for v in [sku, *aliases]:
            name_index[key(v)].add(pid)
        for col in ["Product Line", "Catalog Type", "Product Type", "Product - marketing name",
                    "Product SKU - marketing name", "Product internal name", "Related Products"]:
            cat.add_attr(pid, col, r[col], status, s(r["owner"]) or None)
        cat.add_attr(pid, "Source sheet", "Product Catalog", status)
        cat.add_attr(pid, "Source row", r["_row"], status)
        if changed:
            cat.add_attr(pid, "Source status", r["status"], status)

    # --------------------------------------------------------------- services
    cfs_rows = read_sheet(wb, "Service Catalog CFS-to-RFS")
    r2r_rows = read_sheet(wb, "RFS-to-Resources")
    r2r_by_id = {key(r["Service ID"]): r for r in r2r_rows if s(r["Service ID"])}
    cfs_ids = {}   # CFS raw id -> item id
    cfs_name_index = defaultdict(set)
    rfs_ids = {}   # RFS raw id -> item id
    for r in cfs_rows:
        raw = s(r["CFS ID"])
        if raw and key(raw) not in cfs_ids:
            iid = f"cfs-{slug(raw)}"
            status, changed = status_of(r["Status"])
            cat.add_item(id=iid, layer="service", kind="cfs", domain="shared", name=s(r["CFS Name"]) or raw,
                         description=s(r["CFS Description"]) or None,
                         aliases=pieces(r["Partial or Full Equivalents, Aliases"]),
                         status=status, owner=s(r["Owner"]) or None)
            cfs_ids[key(raw)] = iid
            cfs_name_index[key(s(r["CFS Name"]) or raw)].add(iid)
            cat.add_attr(iid, "CFS Group Name", r["Service by Domain"], status)
            cat.add_attr(iid, "Source sheet", "Service Catalog CFS-to-RFS", status)
            cat.add_attr(iid, "Source row", r["_row"], status)
            if changed:
                cat.add_attr(iid, "Source status", r["Status"], status)
    def ensure_rfs(raw, name, r2r, row_status="simulated"):
        if key(raw) in rfs_ids:
            return rfs_ids[key(raw)]
        iid = f"rfs-{slug(raw)}"
        status, changed = status_of(r2r["Status"]) if r2r else ("simulated", False)
        cat.add_item(id=iid, layer="service", kind="rfs", domain="shared", name=name or raw,
                     description=s(r2r["Purpose"]) if r2r and s(r2r["Purpose"]) else None, status=status)
        rfs_ids[key(raw)] = iid
        cat.add_attr(iid, "Source sheet", "RFS-to-Resources" if r2r else "Service Catalog CFS-to-RFS", status)
        if r2r:
            for col in ["Mapped Physical Resources", "Mapped Logical Resources", "Mapped Resource Functions",
                        "Mapping Logic / Boundary"]:
                cat.add_attr(iid, col, r2r[col], status)
        return iid
    for r in cfs_rows:
        if not s(r["RFS ID"]):
            continue
        cid = cfs_ids[key(r["CFS ID"])]
        rid = ensure_rfs(s(r["RFS ID"]), s(r["RFS"]), r2r_by_id.get(key(r["RFS ID"])))
        cat.add_edge(cid, rid)
        cat.add_attr(rid, "Realization Role", r["Realization Role"])
        cat.add_attr(rid, "Relationship", r["Relationship"])
    for r in r2r_rows:   # RFS that only exist in the resource mapping sheet
        if s(r["Service ID"]):
            ensure_rfs(s(r["Service ID"]), s(r["RFS Name"]), r)

    # -------------------------------------------------------------- resources
    res_rows = read_sheet(wb, "Resource Catalog")
    comp_rows = read_sheet(wb, "Resources-to-Components")
    res_by_raw = {}        # raw resource id -> item id
    phys_by_name = defaultdict(set)
    KIND = {"physical": "physical", "logical": "logical", "functional": "function", "function": "function"}
    for sheet, rows in (("Resource Catalog", res_rows), ("Resources-to-Components", comp_rows)):
        for r in rows:
            raw = s(r["id"])
            if not raw or key(raw) in res_by_raw:
                continue
            iid = f"res-{slug(raw)}"
            kind = KIND.get(key(r["Type"]), "physical" if sheet == "Resource Catalog" else "logical")
            status, changed = status_of(r["status"])
            cat.add_item(id=iid, layer="resource", kind=kind, domain=key(r["domain"]) or "shared",
                         name=s(r["name"]) or raw, description=s(r["description"]) or None,
                         aliases=pieces(r["aliases"]), status=status, owner=s(r["owner"]) or None,
                         next_action=s(r["next_action"]) or None)
            res_by_raw[key(raw)] = iid
            if sheet == "Resource Catalog":
                phys_by_name[key(r["name"])].add(iid)
            for col in ["P-S-R Attributes", "Availability/Logistics Attributes", "Applicability"]:
                cat.add_attr(iid, col, r[col], status)
            cat.add_attr(iid, "Source sheet", sheet, status)
            cat.add_attr(iid, "Source row", r["_row"], status)
            if changed:
                cat.add_attr(iid, "Source status", r["status"], status)

    # physical -> component edges (exact, unique names only)
    for r in comp_rows:
        child = res_by_raw.get(key(r["id"]))
        for nm in pieces(r["Associated Physical Resource"], r", "):
            ids = phys_by_name.get(key(nm), set())
            if child and len(ids) == 1:
                cat.add_edge(next(iter(ids)), child)
            elif child and nm:
                warnings.append(f"Resources-to-Components row {r['_row']}: physical resource not resolved uniquely")
    # product -> resource edges (Resource Catalog 'Associated Products')
    mapped_products = set()
    for r in res_rows:
        rid = res_by_raw.get(key(r["id"]))
        for nm in pieces(r["Associated Products"], r", "):
            ids = name_index.get(key(nm), set())
            if rid and len(ids) == 1:
                pid = next(iter(ids))
                cat.add_edge(pid, rid)
                mapped_products.add(pid)
    for pid in mapped_products:
        cat.add_attr(pid, "Source resource mapping", "Resource Catalog · Associated Products")
    # rfs -> resource edges (ids found inside the Mapped* cells)
    id_rx = re.compile(r"[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+")
    for r in r2r_rows:
        rid = rfs_ids.get(key(r["Service ID"]))
        for col in ["Mapped Physical Resources", "Mapped Logical Resources", "Mapped Resource Functions"]:
            for token in id_rx.findall(s(r[col])):
                target = res_by_raw.get(key(token))
                if rid and target:
                    cat.add_edge(rid, target)

    # ------------------------------------------------ Products2Services links
    p2s = read_sheet(wb, "Products2Services")
    components, unmapped = [], []
    domains_by_product = defaultdict(OrderedDict)
    for r in p2s:
        if not s(r["Commercial Product Components"]):
            continue
        resolved = []
        for nm in pieces(r["Standard Product/Designed Solution/Bespoke Solution"], r"\n"):
            ids = name_index.get(key(nm), set())
            if len(ids) == 1:
                resolved.append((nm, next(iter(ids))))
        base = {"name": s(r["Commercial Product Components"]), "cardinality": s(r["Cardinality"]) or None,
                "sourceRow": r["_row"], "servicesByDomain": s(r["Services by Domain"]),
                "archetypeCFS": s(r["ArcheType CFS"])}
        if resolved:
            for nm, pid in resolved:
                components.append({"sourceProduct": nm, **base, "item_id": pid})
                for dom in pieces(r["Services by Domain"], r", "):
                    domains_by_product[pid][dom] = True
                for cn in pieces(r["ArcheType CFS"], r", "):
                    ids = cfs_name_index.get(key(cn), set())
                    if len(ids) == 1:
                        cat.add_edge(pid, next(iter(ids)))
        else:
            unmapped.append({"sourceProduct": s(r["Standard Product/Designed Solution/Bespoke Solution"]), **base})
    for pid, doms in domains_by_product.items():
        cat.add_attr(pid, "Source service domains", "; ".join(doms))

    # ------------------------------------------------------- JSON snapshots
    aliases = [{"item_id": prod_by_row[r["_row"]], "value": s(r["Related Products"]), "sourceRow": r["_row"]}
               for r in prod_rows if r["_row"] in prod_by_row and s(r["Related Products"])]
    product_source = {"sourceFile": SOURCE_FILE, "aliases": aliases, "components": components,
                      "unmappedComponents": unmapped}
    designed = [r for r in prod_rows if r["_row"] in prod_by_row and key(r["Catalog Type"]) == "designed solution"]
    sol_components = [{"id": prod_by_row[r["_row"]], "sourceRow": r["_row"],
                       "name": s(r["Product SKU - marketing name"]) or s(r["Product - marketing name"]),
                       "bundles": s(r["Product - marketing name"]), "relatedProducts": s(r["Related Products"])}
                      for r in designed]
    mappings = [{"sourceRow": r["_row"], "bundles": s(r["Standard Product/Designed Solution/Bespoke Solution"]),
                 "component": s(r["Commercial Product Components"]), "domains": s(r["Services by Domain"]),
                 "cfs": s(r["ArcheType CFS"])}
                for r in p2s if key(r["Catalog type"]) == "designed solution" and s(r["Commercial Product Components"])]
    solution_source = {"sourceFile": SOURCE_FILE, "components": sol_components, "mappings": mappings}

    # --------------------------------------------------------------- validate
    errors = []
    ids = set(cat.items)
    for it in cat.items.values():
        if not (it["id"] and it["name"] and it["layer"] and it["kind"] and it["domain"]):
            errors.append(f"item {it['id']}: missing required field")
        if it["status"] not in STATUSES:
            errors.append(f"item {it['id']}: bad status")
    for at in cat.attrs:
        if at["item_id"] not in ids:
            errors.append(f"attribute for unknown item {at['item_id']}")
    for (p, c) in cat.edges:
        if p not in ids or c not in ids:
            errors.append(f"edge with unknown id {p}->{c}")
    for c in sol_components:
        if c["id"] not in ids:
            errors.append(f"solution component with unknown id {c['id']}")

    # ----------------------------------------------------------------- write
    out = a.out_dir
    os.makedirs(os.path.join(out, "data"), exist_ok=True)
    up = openpyxl.Workbook()
    up.remove(up.active)
    ws = up.create_sheet("Instructions")
    for row in [["P-S-R Catalog — generated upload workbook"], ["Generated by scripts/convert_catalog.py from the source workbook."],
                ["Sheets: Items, Attributes, Relations (see src/lib/excel.ts for the contract)."]]:
        ws.append(row)
    ws = up.create_sheet("Items")
    ws.append(ITEM_COLS)
    for it in cat.items.values():
        ws.append([("; ".join(it["aliases"]) if c == "aliases" else (it[c] if it[c] is not None else "")) for c in ITEM_COLS])
    ws = up.create_sheet("Attributes")
    ws.append(ATTR_COLS)
    for at in cat.attrs:
        ws.append(["", at["item_id"], cat.items[at["item_id"]]["name"], at["name"], at["value"], at["status"], at["owner"] or ""])
    ws = up.create_sheet("Relations")
    ws.append(REL_COLS)
    for (p, c) in cat.edges:
        ws.append([p, cat.items[p]["name"], c, cat.items[c]["name"]])
    up.save(os.path.join(out, "data", "psr-upload.xlsx"))
    def q(v):
        if v is None or v == "":
            return "null"
        if isinstance(v, (int, float)):
            return str(v)
        return "'" + str(v).replace("'", "''") + "'"

    def batches(rows, n=200):
        for i in range(0, len(rows), n):
            yield rows[i:i + n]

    with open(os.path.join(out, "data", "seed.sql"), "w", encoding="utf-8", newline="\n") as f:
        f.write("-- Generated by scripts/convert_catalog.py. Local development data only (synthetic).\n")
        f.write("truncate public.item_attributes, public.item_relations, public.catalog_items cascade;\n")
        cols = "id,layer,kind,domain,name,description,aliases,status,owner,next_action,monthly_cost,tax_category"
        for chunk in batches(list(cat.items.values())):
            vals = ",\n".join("(" + ",".join([
                q(it["id"]), q(it["layer"]), q(it["kind"]), q(it["domain"]), q(it["name"]), q(it["description"]),
                ("ARRAY[" + ",".join(q(x) for x in it["aliases"]) + "]::text[]") if it["aliases"] else "'{}'",
                q(it["status"]) + "::public.maturity_status", q(it["owner"]), q(it["next_action"]),
                q(it["monthly_cost"]), q(it["tax_category"])]) + ")" for it in chunk)
            f.write(f"insert into public.catalog_items ({cols}) values\n{vals};\n")
        for chunk in batches(list(cat.edges)):
            vals = ",\n".join(f"({q(p)},{q(c)})" for p, c in chunk)
            f.write(f"insert into public.item_relations (parent_id,child_id) values\n{vals};\n")
        for chunk in batches(cat.attrs):
            vals = ",\n".join("(" + ",".join([q(a["item_id"]), q(a["name"]), q(a["value"]),
                                              q(a["status"]) + "::public.maturity_status", q(a["owner"])]) + ")" for a in chunk)
            f.write(f"insert into public.item_attributes (item_id,name,value,status,owner) values\n{vals};\n")
    lib = os.path.join(out, "src", "lib")
    for fname, payload in (("catalog-product-source.json", product_source), ("solution-component-source.json", solution_source)):
        with open(os.path.join(lib, fname), "w", encoding="utf-8", newline="\n") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
            f.write("\n")

    # ---------------------------------------------------------------- report
    by_layer = defaultdict(int)
    for it in cat.items.values():
        by_layer[(it["layer"], it["kind"])] += 1
    print("items:", dict(by_layer), "total", len(cat.items))
    print(f"attributes: {len(cat.attrs)}   relations: {len(cat.edges)}")
    print(f"product-source: aliases={len(aliases)} components={len(components)} unmapped={len(unmapped)}")
    print(f"solution-source: components={len(sol_components)} mappings={len(mappings)}")
    print(f"warnings: {len(warnings)}")
    for w in warnings[:10]:
        print("  ", w)
    print("VALIDATION:", "OK" if not errors else f"{len(errors)} error(s)")
    for e in errors[:10]:
        print("  ", e)
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()

# PSR Workbook Data Contracts

Describes `PSR_Synthetic_Development_Dataset.xlsx` (Version sheet entry 30, 2026-11-24). This document is the reference for the Excel importer, the relational schema and the PSR services.

**Status tags used throughout**

| Tag | Meaning | Safe to hard-code? |
|---|---|---|
| **[W]** | Established by the workbook structure: sheet, header, table, defined name, data validation or formula. It is identical in the original workbook. | Yes, as a structural check. Keep sheet, table and header names in importer configuration and verify them on migration (§8). |
| **[S]** | Synthetic convention adopted for this development dataset. It is **not** a confirmed corporate rule. | No. Make it configurable; a WARNING by default. |
| **[?]** | The workbook gives no evidence of the meaning. The column is carried through as-is. | No. Store the raw string and validate structure only. |

All row values are fictional. No real company data is present. A value list, count or format in this document describes **the synthetic dataset**. It is not a business rule unless it is tagged [W]. An observation about the original workbook (for example "the only value in the original") is evidence, not a constraint.

---

## 1. Workbook structure

### 1.1 Sheets [W]

The importer must locate data by **sheet name plus Excel table name** (or the named range), never by sheet position or a fixed cell range. Table ranges change with the data.

| # | Sheet | Container | Header row | Data rows (dataset) | Role |
|---|---|---|---|---|---|
| 1 | `Version` | cells `B4:E4`, data from row 5 | 4 | 4 | Change history |
| 2 | `Bundle` | table `Table11` | 1 | 12 | Bundle master |
| 3 | `Bundle to PO` | table `Table10` | 1 | 53 | Bundle → PO membership |
| 4 | `PO` | table `tRFS81415` (A:S) | 1 | 42 (40 POs) | PO master + PO → PO dependencies |
| 5 | `PO Attributes` | table `Table8136` (A:K) | 1 | 142 | PO-level attribute restrictions |
| 6 | `PO to PS` | table `tPOPS` | 1 | 45 | PO → PS realisation |
| 7 | `PS` | table `tPS` | 1 | 31 | PS master |
| 8 | `PS Attributes` | table `Table813` (A:O) | 1 | 100 | PS attribute definitions |
| 9 | `PS to CFS` | table `Table7` | 1 | 39 | PS → CFS mapping |
| 10 | `CFS` | **no table**; hidden local name `ExternalData_1` = `CFS!$A$1:$N$21` | 1 | 20 | CFS master + CFS → CFS dependency + CFS → RFS decomposition |
| 11 | `RFS Attributes` | table `tRFSA` | 1 | 37 (16 RFS) | RFS attributes; the only source of RFS identities |
| 12 | `Pricing` | **no table**; presentation layout | 2–4 and 6 | 10 | Illustrative pricing of one bundle |
| 13 | `Values` | 7 tables (§1.3) | 1 | 45 | Lookup lists |
| 14 | `PS to Archetype CFS` | **no table**; autofilter `A1:B32` | 1 | 31 | PS → archetype classification |

Cells outside the tables [W]: `PO!T1` is empty. `PO Attributes!L1` holds a note (" attributes MUST be the same as the  Attributes, only used to restrict values"). `PS Attributes!P1:S1` hold `attributes`, (blank), `PS+Attribute` and `CFS Attribute mapped?` under a sheet autofilter. These columns are empty in the dataset. The importer must ignore them, or store them as raw extras.

### 1.2 Columns per sheet

Headers must be matched **exactly**, including leading and trailing spaces and embedded newlines. They are quoted below to make the spaces visible. Types: `text`, `int`, `num`, `yn` (`Yes`/`No`), `list` (values separated by `"; "`), `card` (cardinality text, §5.3), `date`. These are the **cell formats** the importer parses. They are not related to the workbook columns named `Type` (§1.4).

**Req** reflects completeness in the synthetic dataset [S]. A missing key or a missing FK column on a relationship row is an ERROR, because the row cannot be identified or linked. Any other missing `Req = Y` value is a WARNING (§5.1). Value lists in the "Values / format" column are dataset content. They are closed only where §5.2 says so.

**Bundle** (`Table11`)

| Column | Type | Req | Values / format |
|---|---|---|---|
| `"Bundle"` | text | Y | Bundle name; the key |
| `"Description"` | text | Y | |
| `"Dependency"` | text | Y | `Aggregation`. It is the only value observed in the original and here; that the column can hold no other value is not confirmed [S] |

**Bundle to PO** (`Table10`)

| Column | Type | Req | Values / format |
|---|---|---|---|
| `"Bundle"` | text | Y | FK → Bundle |
| `"Product Offering"` | text | Y | FK → PO. Strictly a PO here; never a Bundle [S] |
| `"Cardinality"` | card | Y | Number of PO instances per bundle instance |
| `"Description"` | text | N | Empty in the dataset |

**PO** (`tRFS81415`). One row per PO when it has no dependency, otherwise one row per dependency target [W: repeated names in the original]. In this dataset, the columns marked "PO" in the Level column are identical across a PO's rows [S]. The set of PO-level columns is importer configuration (§6 step 6).

| Column | Type | Req | Level | Values / format |
|---|---|---|---|---|
| `" Name"` | text | Y | PO | PO name |
| `"vertical"` | text | Y | PO | `Mobility`, `Enterprise`, `Public Sector`, `Media` [S] |
| `"Description"` | text | Y | PO | |
| `"Unique Identifier"` | text | Y | PO | `SYN` + 7 digits, 1:1 with name [S format] |
| `"Product Manager"` | text | Y | PO | Fictional person |
| `"Depends On"` | text | N | row | FK → PO; blank = no dependency |
| `"Dependency"` | text | cond | row | `Dependency` or `Composition` (§3.2) [S] |
| `"Cardinality"` | card | cond | row | Number of target instances required |
| `"Default"` | int | cond | row | Default quantity of the target; must lie within Cardinality [S] |
| `"Orderable individually"` | yn | Y | PO | |
| `" Type"` | text | Y | PO | ∈ `tPSType` (`Standard`, `Usage`, `One-Time`, `Managed`, `Recurring`) [S binding] |
| `"Currencies allowed"` | list | Y | PO | ISO codes, e.g. `USD; EUR` |
| `"Pricing Rules"` | text | N | PO | Free text |
| `"Rate Card"` | text | Y | PO | `RC-SYN-nnn` [S] |
| `"Billing Options"` | text | Y | PO | `Standard`, `Advanced` [S] |
| `"Revenue Recognition / Product Class"` | text | Y | PO | ∈ `tProductClass[Product Class]` [S binding] |
| `"TMF Price Type"` | text | Y | PO | ∈ `tPriceType[Price Type]` (`recurring`, `oneTime`, `usage`) [S binding] |
| `"Other Biz Rules"` | text | N | PO | Empty [?] |
| `"Reuse"` | yn | Y | PO | [?] meaning |

"cond" means that `Depends On`, `Dependency`, `Cardinality` and `Default` are either all populated or all blank on a row [S].

**PO Attributes** (`Table8136`)

| Column | Type | Req | Values / format |
|---|---|---|---|
| `" Name"` | text | Y | FK → PO (strict; no Bundles) [S] |
| `" Attribute"` | text | Y | camelCase attribute label |
| `"Description"` | text | Y | Equals the PS attribute description when related |
| `"Values"` | list | Y | Allowed values at PO level |
| `"Rules"` | text | N | Free-text constraint, e.g. `mirMbps must be greater than or equal to cirMbps.` [S] |
| `"PSR Lifecycle Status"` | text | Y | `Draft`, `Reviewed`, `Approved` [S] |
| `"Values Description"` | text | N | |
| `" Atrribute related"` | yn | Y | `Yes` = restricts an attribute of a linked PS (§3.4) [S]. The header is misspelt [W]; keep it. |
| `"Impacts Price"` | yn | Y | |
| `"Configurable"` | yn | Y | |
| `"Column1"` | — | N | Empty [?] |

**PO to PS** (`tPOPS`)

| Column | Type | Req | Values / format |
|---|---|---|---|
| `"PO Name"` | text | Y | FK → PO (strict) [S] |
| `"PS Name"` | text | Y | FK → PS |
| `"Relation Type"` | text | Y | `Composition` or `Dependency` [S] |
| `"Cardinality"` | card | Y | Number of PS instances per PO instance |
| `"Min"` | int | Y | = lower bound of Cardinality [S] |
| `"Max"` | int | Y | = upper bound; a concrete cap when the bound is `N` [S] |
| `"Description"` | text | N | Empty |

**PS** (`tPS`)

| Column | Type | Req | Values / format |
|---|---|---|---|
| `" Name"` | text | Y | PS name; the key |
| `"Product Specification.Name"` | text | Y | Catalogue code `PS_UPPER_SNAKE`, unique [S] |
| `" Capacity Parameter API names\n(picked up from PI by SATbill for Revenue Recognition)"` | list | N | Subset of this PS's `Attribute API name` values [S]. Header kept verbatim, including `SATbill` and the newline [W]. |
| `"Description"` | text | Y | |
| `"Product Manager"` | text | Y | |

**PS Attributes** (`Table813`, A:O)

| Column | Type | Req | Values / format |
|---|---|---|---|
| `" Name"` | text | Y | FK → PS |
| `"Attribute - User Displayed Label"` | text | Y | Title Case label |
| `" Attribute - Label Name"` | text | Y | camelCase label; unique per PS |
| `"Attribute API name"` | text | Y | `catalog.attr.<label>` [S] |
| `"Attribute Description"` | text | Y | |
| `"Type"` | text | Y | Meaning unknown [?] (§1.4). In the dataset the values come from tPSType [S]. Store as a raw string. |
| `"Drop"` | — | N | Empty [?] |
| `"Unit"` | text | N | `Mbps`, `GB`, `m`, `MHz`, `minutes`, `months`, `units`, `users`, `percent`, `hours`, `days`, `kW`, `messages`; blank = unitless [S: open list] |
| `"Values"` | list | Y | Allowed values |
| `"Value Description"` | text | N | |
| `"PSR Lifecycle Status"` | text | Y | `Draft`, `Reviewed`, `Approved` [S] |
| `"Configurable"` | yn | Y | |
| `"Impacts Price"` | yn | Y | |
| `"Legal"` | yn | Y | |
| `"InSIT"` | — | N | Empty [?] |

**PS to CFS** (`Table7`)

| Column | Type | Req | Values |
|---|---|---|---|
| `" PS Name"` | text | Y | FK → PS |
| `"CFS Name"` | text | Y | FK → CFS.Readable Name |
| `"Relation Type"` | text | Y | `Composition` or `Dependency` [S] |
| `"Cardinality"` | card | Y | |

**CFS** (no table; read `ExternalData_1`, or row 1 to the last non-empty row)

| Column | Type | Req | Values / format |
|---|---|---|---|
| `"Readable Name"` | text | Y | CFS name; the key used by `PS to CFS` |
| `"CFS Code Name"` | text | Y | `SYN` + 7 digits, unique [S format] |
| `"CFS Catalog Name"` | text | Y | `cfs_snake_case`, unique [S] |
| `"Domain"` | text | Y | `Network Delivery`, `Edge Systems`, `Platform Operations`, `Service Engineering`, `Access Engineering` [S] |
| `"Category"` | text | Y | `Connectivity`, `Managed Service`, `Equipment`, `Ground Infrastructure`, `Platform`, `Professional Service` [S] |
| `"To Inventory"` | yn | Y | |
| `"Description"` | text | Y | |
| `"Depends On"` | text | Y | FK → CFS, or `Not Required` |
| `"Dependency Type"` | text | Y | `Dependency`, or `Not Required` [S] |
| `"Decomposition"` | text | Y | FK → RFS name (§2), or `Not Required`. **Single-valued** in this dataset [S]. The single column is [W]; whether it can hold a list is open (§8). |
| `"Dependency Cardinality"` | card | Y | Cardinality, or `Not Required` |
| `"Feasibility Responsible"` | text | Y | Fictional person |
| `"Reservation Responsible"` | text | N | Populated only for capacity-reserving CFS [S] |
| `"Fulfilment Responsible"` | text | Y | Fictional person |

`Depends On`, `Dependency Type` and `Dependency Cardinality` are either all `Not Required` or all populated [S].

**RFS Attributes** (`tRFSA`)

| Column | Type | Req | Values / format |
|---|---|---|---|
| `"RFS Name"` | text | Y | RFS identity (§2) |
| `"Domain"` | text | Y | Same value on every row of an RFS [S] |
| `"Attribute"` | text | Y | camelCase; unique per RFS |
| `"Column1"` | — | N | Empty [?] |
| `"Source"` | text | N | A PS `Attribute API name` that feeds this attribute; blank = generated or resource-side [S] |
| `"Attribute Description"` | text | Y | |
| `"Type"` | text | Y | Meaning unknown [?] (§1.4). In the dataset the values come from tPSType [S]. Store as a raw string. |
| `"Store in Service Inventory"` | yn | Y | |
| `"Values"` | list | N | Blank = free value |
| `"Value Description"` | text | N | |
| `"Feasibility"`, `"Earmark"`, `"Reservation"`, `"Activation"`, `"Modification"`, `"Cease"` | yn | Y | Lifecycle steps that use the attribute [S] |
| `"Yes7"` | — | N | Empty [?]. The header name is an Excel auto-name [W]. |

**PS to Archetype CFS** (no table)

| Column | Type | Req | Values |
|---|---|---|---|
| `"PS"` | text | Y | FK → PS; one row per PS [S] |
| `"ArcheType CFS"` | text | Y | Meaning unknown [?] (§1.4). The original holds tPSType-like values only, not CFS names, so the importer does **not** resolve it as a CFS reference. Store as a raw string. |

**Version** (cells B4:E4): `"Version "` (with a trailing space) int, `"Description"` text, `"Author"` text, `"Date"` date (nullable; the original row 27 has no date).

**Pricing** (layout, not a table) [W]:

- Rows 2–4 hold the factor headers in G:Z (long name / abbreviation / unit). `A2:C2` holds a merged note.
- Row 6 holds the row labels in A and C:F: `Product Offering Type`, `Product Offering`, `Provisioning Type`, `Product Class`, `Product Specification`. Column B has **no label**.
- Row 6 also holds `J6 = =J11` (the only formula in the workbook) and `K6 = 0.3`.
- Data rows start at row 7. Column A is **merged vertically** per PO-type group, so the importer must forward-fill it. Percentages are stored as fractions with format `0%`. USD values use `"$"#,##0`.
- The dataset's rows 7–16 price the members of `Enterprise Managed SD-WAN Bundle` [S]. The numbers are illustrative constants with no implied arithmetic.

### 1.3 Values sheet tables [W]

| Table | Range | Columns | Dataset content | Used by |
|---|---|---|---|---|
| `tCardinalities` | A1:A6 | `Cardinalities` | `0..1`, `1`, `0..N`, `1..N`, `2..N` (text) | name `vPSCardinalities` |
| `tPickList` | C1:C7 | `Pick List` | 6 pick-list names | names `vPickList`, `vEnums` |
| `tPickListValues` | E1:F7 | `Pick List`, `Values` | name → `"; "` list | — |
| `tPSType` | H1:H6 | `" Type"` | `Standard`, `Usage`, `One-Time`, `Managed`, `Recurring` | name `vPSType` |
| `tPSType16` | J1:J4 | `" Type"` | `Managed`, `Recurring`, `Standard` | nothing [?] |
| `tProductClass` | L1:N6 | `Product Class`, `Id`, `Name` | 5 classes, Id 101–105 | name `vProductClass` |
| `tPriceType` | R1:T16 | `Price Type`, `level 1`, `level 2` | 3 price types × charge names. **`Price Type` is not unique.** | name `vPriceType` |

`Values!P1:P6` (`SatBill-Pclass`) sits outside any table. In the dataset it repeats the 5 product classes [S]. The header contains a billing-system name and is kept verbatim [W].

### 1.4 `Type` and `ArcheType CFS` columns [?]

This applies to `PS Attributes.Type`, `RFS Attributes.Type` and `PS to Archetype CFS.ArcheType CFS`.

- **The headers and positions are [W]. The meaning is not known.** The workbook does not say what these columns classify. The headers alone do not show it either.
- The synthetic values (`Standard`, `Usage`, `One-Time`, `Managed`, `Recurring`) are **examples** taken from `tPSType`. They are not an authoritative classification. The corporate workbook may use other values, or may give these columns another meaning.
- They are **not technical data types**. A value such as `Standard` does not mean `string`, `integer` or `boolean`. The importer must not use it to parse or type-check the attribute's `Values`.
- **Importer behaviour:** store the trimmed value as a string. Do not resolve it as an FK, map it to an enum, or derive behaviour from it. A value outside `tPSType` is INFO only. A blank value is a WARNING (a missing `Req` field).
- The visualizer may show these values as labels. It must not filter or group by them until their meaning is confirmed (§8). For the feedback engine, they matter only to rules that read them (§5.5).

---

## 2. Entities

| Entity | Source | Natural key | Count | Notes |
|---|---|---|---|---|
| Bundle | `Bundle` | `Bundle` | 12 | Commercial package of POs |
| Product Offering (PO) | `PO` (deduplicated by name) | `" Name"`; alternate key `Unique Identifier` | 40 | |
| PO Attribute | `PO Attributes` | (`" Name"`, `" Attribute"`) | 142 | |
| Product Specification (PS) | `PS` | `" Name"`; alternate key `Product Specification.Name` | 31 | |
| PS Attribute | `PS Attributes` | (`" Name"`, `" Attribute - Label Name"`) | 100 | 38 distinct labels |
| Customer Facing Service (CFS) | `CFS` | `Readable Name`; alternates `CFS Code Name`, `CFS Catalog Name` | 20 | |
| Resource Facing Service (RFS) | **derived**: distinct `RFS Attributes.RFS Name` | `RFS Name` | 16 | No RFS master sheet exists [W]. An RFS without attributes cannot be represented. |
| RFS Attribute | `RFS Attributes` | (`RFS Name`, `Attribute`) | 37 | |
| Lookup values | `Values` tables | value | — | |
| Price line | `Pricing` rows ≥ 7 | sheet row | 10 | Illustrative only |
| Version entry | `Version` | `Version ` | 4 | |

Counts describe the synthetic dataset only.

**Name uniqueness [S]:** in this dataset every name is unique **across** Bundle, PO, PS, CFS and RFS, and no PO name ends in "Bundle". The real workbook may not guarantee this (§8), so references must be resolved per target type, never through one global name lookup. Do not infer the entity type from a name pattern such as the suffix "Bundle".

---

## 3. Relationships

### 3.1 Summary

The sheet, columns and target types are the edge as the workbook stores it: the row's own entity → the referenced entity [W]. The relationship names and the "Direction / meaning" column are interpretations [S]. The importer stores each edge in the stored orientation, keeps the raw `Relation Type` or `Dependency` value, and sets no semantics. The visualizer applies direction and meaning through configuration. The expected target type of each FK column is also configuration (for example PO, or PO ∪ Bundle; §8).

| # | Relationship | Stored in | Source column → Target | Cardinality column | Direction / meaning [S] |
|---|---|---|---|---|---|
| R1 | Bundle aggregates PO | `Bundle to PO` | `Bundle` → Bundle, `Product Offering` → PO | `Cardinality` | Bundle has PO members |
| R2 | PO depends on PO | `PO` | `" Name"` → PO, `Depends On` → PO | `Cardinality` + `Default` | Source needs the target (§3.2). The direction is unconfirmed. |
| R3 | PO restricts attribute | `PO Attributes` | `" Name"` → PO | — | §3.4 |
| R4 | PO realised by PS | `PO to PS` | `PO Name` → PO, `PS Name` → PS | `Cardinality` + `Min`/`Max` | PO is made of / needs PS |
| R5 | PS has attribute | `PS Attributes` | `" Name"` → PS | — | |
| R6 | PS maps to CFS | `PS to CFS` | `" PS Name"` → PS, `CFS Name` → CFS | `Cardinality` | |
| R7 | CFS depends on CFS | `CFS` | `Readable Name` → CFS, `Depends On` → CFS | `Dependency Cardinality` | At most 1 per CFS in this dataset (single column [W], L2) |
| R8 | CFS decomposes to RFS | `CFS` | `Decomposition` → RFS | — | At most 1 per CFS in this dataset (single column [W], L2) |
| R9 | RFS has attribute | `RFS Attributes` | `RFS Name` | — | |
| R10 | RFS attribute sourced from PS attribute | `RFS Attributes` | `Source` → `PS Attributes.Attribute API name` | — | [S] |
| R11 | PS archetype | `PS to Archetype CFS` | `PS` → PS | — | `ArcheType CFS` is a raw string with unknown meaning [?] (§1.4). It is not an FK and not an enum. |
| R12 | PS capacity parameters | `PS` capacity column | list → own `Attribute API name` | — | [S] |
| R13 | Price line | `Pricing` | C → PO, F → PS; the pair must exist in `PO to PS` | — | [S] |

A complete chain is Bundle → PO → PS → CFS → RFS → RFS attributes. There are 55 such chains in the dataset. The dataset validator checks link coverage: every Bundle has members, every PO and CFS links to a PS, every PS links to a PO and a CFS, and every RFS is referenced by a CFS. Standalone POs and CFS without decomposition are allowed (§3.3). Coverage is a dataset convention [S]. The importer reports it as a WARNING.

### 3.2 Relation-type vocabulary [S]

| Value | Used in | Meaning in this dataset |
|---|---|---|
| `Aggregation` | `Bundle.Dependency` | A bundle aggregates its members (the only value) |
| `Dependency` | PO, PO to PS, PS to CFS, CFS | The source requires the target. The target can exist on its own. |
| `Composition` | PO, PO to PS, PS to CFS | The target is part of the source. For PO → PO only, the source is an **add-on** that exists only inside the target (`Orderable individually = No` if and only if the PO has a Composition dependency). |
| `Not Required` | CFS dependency and decomposition columns | Sentinel: none (§5.4) |

Multiple `Depends On` rows for one PO are **conjunctive** (all required) [S]. Alternatives (A **or** B) cannot be represented. The dataset avoids them, for example by giving the Lease and Purchase POs their own dependency on installation.

### 3.3 Dataset-level graph conventions [S]

- PO → PO and CFS → CFS graphs are acyclic. There are no self-references.
- **Bundle closure:** if PO *p* is in bundle *b* and *p* depends on *q*, then *q* is also in *b*.
- 4 POs belong to no bundle (standalone): Enterprise Backup Connectivity Plan, Maritime Terminal Purchase, Terminal Management Licence and Terminal Relocation Service.
- 3 CFS have `Decomposition = Not Required` (Field Engineering, SLA Management, Training Delivery).
- An RFS can serve several CFS: `Satellite Bandwidth RFS` serves 2.

### 3.4 Attribute inheritance [S, based on the note in `PO Attributes!L1`]

- `" Atrribute related" = Yes`: `" Attribute"` equals a `" Attribute - Label Name"` of a PS linked to that PO via `PO to PS`. `Values` ⊆ that PS attribute's `Values`, and `Description` is equal.
- `" Atrribute related" = No`: the attribute exists only at PO level. In this dataset these are `contractTerm` and `billingCycle`. No linked PS has the attribute.
- One attribute label has one definition everywhere: the same display label, API name, description, Type, Unit and Value Description on every PS.
- When the label equals a `tPickList` name, the `Values` are a subset of that pick list's values. The workbook has no column linking an attribute to a pick list; the link is by name only.

---

## 4. Keys and identifiers

| Table (target) | Natural key | Unique | References by |
|---|---|---|---|
| bundle | `Bundle` | yes | name |
| product_offering | `" Name"` | yes, after deduplicating PO rows | name. `Unique Identifier` is 1:1 with the name, but **no sheet references it**. |
| po_dependency | (`" Name"`, `Depends On`) | yes in dataset [S] | — |
| bundle_po | (`Bundle`, `Product Offering`) | yes in dataset [S] | — |
| po_attribute | (`" Name"`, `" Attribute"`) | yes in dataset [S] | — |
| po_ps | (`PO Name`, `PS Name`) | yes in dataset [S] | — |
| product_specification | `" Name"` | yes | name. `Product Specification.Name` is unique but unreferenced. |
| ps_attribute | (`" Name"`, `" Attribute - Label Name"`) | yes in dataset; API name unique per PS [S] | API name (from RFS `Source` and the PS capacity column) |
| ps_cfs | (`" PS Name"`, `CFS Name`) | yes in dataset [S] | — |
| cfs | `Readable Name` | yes; Code and Catalog Name unique in dataset [S] | Readable Name |
| rfs | `RFS Name` (derived) | yes | name (`CFS.Decomposition`) |
| rfs_attribute | (`RFS Name`, `Attribute`) | yes in dataset [S] | — |
| ps_archetype | `PS` | yes in dataset [S] | — |

All cross-sheet references are **by display name** [W]. A master name (Bundle, PO, PS, CFS, RFS) must be unique within its entity type, because a duplicate makes every reference to it ambiguous. Uniqueness of relationship and attribute keys is a dataset convention [S]. The corporate workbook may legitimately repeat a pair, for example with a different `Relation Type`.

Recommended schema: a surrogate integer ID on every table, including relationship tables. Put a unique constraint only on master natural keys. Index relationship and attribute keys without making them unique, and check their uniqueness as a WARNING-level rule. Keep the natural key as a column so the source can be traced.

The schema has two layers:

- **Raw staging layer.** It holds one record per Excel row read (§6 step 3): `import_run_id`, `sheet`, `table`, `excel_row` and every original cell value as text, unchanged. It is never deduplicated, corrected or merged.
- **Normalized layer.** It holds the tables above. Every normalized record and every validation finding references the staging rows it was built from, so any value can be traced to its sheet and row.

---

## 5. Data validation contract

### 5.1 Severity and invalid-record behaviour

| Severity | Trigger | Behaviour |
|---|---|---|
| FATAL | Missing sheet, missing table, missing or renamed required header | Abort the import; nothing is committed |
| ERROR | Structural problems only: a missing key or FK value on a row; an FK that resolves to nothing in its configured target set; a master name duplicated with conflicting content; a cell that cannot be parsed in its declared format (for example a non-numeric `int`) | Reject the record (and the relationship rows that depend on it). Continue. Report. |
| WARNING | Every [S] rule by default: missing non-key `Req` field; value outside an enumeration (§5.2); cardinality outside `tCardinalities` or unparseable (§5.3); Min/Max/Default rules; self-reference; cycle; §3.3 and §3.4 conventions; coverage (§3.1); Type ↔ TMF mapping; duplicate relationship or attribute key (§4); conflicting PO-level columns (§6 step 6); names repeated across types; exact duplicate row | Load the record with the raw value and report |
| INFO | Unknown or extra columns, cells outside tables, empty [?] columns, unexpected values in [?] columns (§1.4) | Report only |

The severity of each rule is configuration keyed by `rule_id`. A rule tagged [S] can be raised to ERROR, or switched off, without a code change once the data owners confirm it (§8). FATAL and structural ERROR rules are not configurable.

Exact duplicate rows are collapsed to one normalized record with a WARNING. Master rows with the same name and different content are an ERROR on every copy. PO is the exception, because its sheet holds several rows per PO by design; its rows follow §6 step 6. The importer never chooses a winner. "Reject" applies to the normalized layer only: every row stays in the raw staging layer (§4).

### 5.2 Closed enumerations

Every value list in §1.2 is complete **for this dataset** [S]. None is a confirmed corporate list.

- **Source of the allowed values.** Where a `Values` table exists (cardinality, PS type, product class, price type), read the allowed values from the workbook at import time. Do not hard-code them. Which column is checked against which table is configuration. The others (vertical, billing options, relation types, `Bundle.Dependency`, domain, category, lifecycle status, unit) are configuration, not code.
- **Unknown values.** A value outside its list is a WARNING. The raw string is stored unchanged. Code must not branch on a fixed set of values. Unknown values must reach the visualizer as labels.
- **Yes/No.** `Yes` and `No` parse to booleans. Any other value (for example `Y`, `TRUE`, blank) is a WARNING. Store the raw text and a NULL boolean. Accepted variants are configuration.
- **Not enumerations.** `PS Attributes.Type`, `RFS Attributes.Type` and `ArcheType CFS` are not checked against any list (§1.4).

### 5.3 Cardinality

- Format `^\d+(\.\.(\d+|N))?$` in this dataset [S]. Allowed set = `tCardinalities`, read from the workbook. The values are stored as **text**, so a numeric `1` must be converted to `"1"`. The grammar and the unbounded tokens (`N`, possibly `*`) are configuration. A value that does not parse, or is not in the set, is a WARNING. Keep the raw text and store NULL bounds.
- Bounds: `lo..hi`, where a single value `k` means `k..k` and `N` means unbounded.
- `PO to PS`: `Min = lo`; `Max = hi` when hi is a number, otherwise `Max ≥ max(lo, 1)` [S].
- `PO.Default` lies within `PO.Cardinality` [S].

### 5.4 Sentinels

`Not Required` (and `Pending Review` in the source workbooks) are status placeholders, **not references**. Store them as NULL with a status flag (`not_required` / `pending_review`), and never resolve them as FKs. In this dataset they appear only in CFS `Depends On`, `Dependency Type`, `Decomposition` and `Dependency Cardinality`. The sentinel strings, and the columns they may appear in, are configuration [S].

A sentinel's meaning is set **per column**. It is not global. `Not Required` means "intentionally none" in this dataset, but that is confirmed for no column yet. `Pending Review` means unresolved. A string not in the configured set is not a sentinel. It is treated as an FK value and fails resolution if it matches nothing. §5.5 describes how each meaning affects evaluation.

### 5.5 Effect on the Solution Feedback Engine

The engine runs one evaluation per (approved rule, evaluated subject). Each evaluation returns one outcome:

| Outcome | Returned when |
|---|---|
| `VALIDATED` | An approved rule applies, every **required input** of that rule is reliable (see below), and the rule positively supports the conclusion. |
| `INCOMPATIBLE` | An approved rule applies, its required inputs are reliable, and the rule explicitly establishes the incompatibility. |
| `UNDETERMINED` | An applicable rule has a required input that is not reliable, or the rule needs an interpretation that has not been approved, or no approved rule applies. |

**Required inputs.** Each rule declares the entities, relationships, columns and sentinel meanings it reads. Only these determine its outcome. A required input is **reliable** when it is present, resolved (not `unresolved`, §6 step 6), and its record was not rejected with an ERROR. If it is a sentinel or a [?] column, its meaning for that column must be approved. A data-quality finding on anything the rule does not read does not affect the outcome. The finding is still reported separately.

**Sentinels** (§5.4) are evaluated by their approved meaning per column:

- A sentinel whose meaning is approved as *intentional absence* for that column (for example `Not Required` in `CFS.Decomposition`, once confirmed) is a reliable input. The rule may reach `VALIDATED` or `INCOMPATIBLE` with it.
- `Pending Review` means the information is unresolved. When a rule requires that field, the rule returns `UNDETERMINED`.
- A sentinel with no approved meaning for that column, including `Not Required` in a column where it is not yet confirmed and any unknown sentinel, is unreliable. It blocks only the rules that require it.

**[?] columns** (§1.4: `PS Attributes.Type`, `RFS Attributes.Type`, `ArcheType CFS`) stay raw strings. They are irrelevant to rules that do not read them. A rule that needs to interpret one returns `UNDETERMINED` until that interpretation is approved.

Requirements:

1. **Approved rules only.** The engine evaluates approved, versioned, deterministic rules. A rule tagged [S] in this document is not approved until §8 confirms it. Rules derived from [S] conventions may run in development, but their results are labelled synthetic and never count as `VALIDATED` against corporate data.
2. **No positive inference.** Absence of evidence of incompatibility is not evidence of compatibility. The engine never returns `VALIDATED` only because no conflict was found, because no rule failed, because a link was inferred (for example a §3.3 bundle closure or a §3.4 inheritance that is not stored as a row), or because a WARNING was ignored. When no approved rule applies, the outcome is `UNDETERMINED` with reason `NO_APPLICABLE_RULE`.
3. **Independent evaluations.** Each evaluation depends only on its own required inputs. An `UNDETERMINED` result in one evaluation does not change the outcome of another. Aggregating results (for example one status for a whole solution) is itself an approved rule with declared inputs.
4. **No invention.** The engine never creates missing dependencies, cardinalities or compatibility rules, and never fills a NULL or `unresolved` field with a default.
5. **Traceability.** Every result records:
   - `outcome`
   - `reason_code`, for example `RULE_SATISFIED`, `RULE_VIOLATED`, `REQUIRED_INPUT_MISSING`, `REQUIRED_INPUT_UNRESOLVED`, `REQUIRED_INPUT_PENDING_REVIEW`, `INTERPRETATION_NOT_APPROVED` or `NO_APPLICABLE_RULE`
   - `rule_id` (`null` when no rule applies)
   - `rule_set_version`
   - the required inputs used: their normalized records and staging rows (sheet, `excel_row`)
   - the validation findings on those inputs
6. **Separation from AI.** The outcome is computed before any explanation is produced. An LLM may write an explanation from the recorded result and trace. It must not decide, change or override the outcome.

---

## 6. Import requirements

1. **Discovery.** Open the workbook as values only (cached results). Check that the 14 sheet names and the 16 table names exist. Read the table refs and `ExternalData_1` dynamically. Keep the sheet, table and header names in a mapping file, not in code, so that a renamed table in the corporate workbook needs only a configuration change.
2. **Headers.** Do an exact match first. As a fallback, normalise (strip, collapse whitespace including `\n`, casefold) and report each fallback match as a WARNING. Never match by column position alone.
3. **Rows.** Read only inside the table ref. Skip fully blank rows; the original workbook has them inside tables. Report non-empty cells below or beside a table as INFO. Write every non-blank row to the raw staging layer (§4) before any normalisation or validation.
4. **Cell normalisation.**
   - Text: strip, collapse internal runs of whitespace, keep case.
   - Keys: compare exactly after normalisation. Report a case-insensitive near-match as a hint on the unresolved-FK error.
   - `list` columns: split on `;`, then strip.
   - Integers: accept `int`, or a `float` with an integer value.
   - Cardinality: see §5.3.
   - Dates: Excel serial or datetime.
   - Enumerated and [?] columns: keep the raw string (§1.4, §5.2). Coded values are derived from it and are never stored in its place.
5. **Two-pass load.** Pass 1 loads the masters: Bundle, PO (deduplicated), PS, CFS, RFS (derived), lookups. Pass 2 loads the relationships and attributes and resolves each FK against **its configured target set**. The default is the entity type in §1.2. A set can list more than one type (for example PO ∪ Bundle, §8), so a polymorphic reference needs no schema redesign.
6. **PO sheet.** Group the staged rows by `" Name"`. Each group becomes **one** `product_offering` record. The list of PO-level columns is configuration; the default is the "PO" rows in §1.2.
   - **Consistent column:** when all rows in the group hold the same normalised value, store that value.
   - **Conflicting column:** when the values differ, store NULL with status `unresolved` in the normalized record. The distinct values and the staging rows that hold them stay in the raw staging layer. Do not pick the first row, the most frequent value or any other winner. This includes `Unique Identifier`: the PO stays keyed and referenced by `" Name"`.
   - **Finding:** raise one WARNING (`rule_id` `po.level_conflict`) per PO and column. It names the PO, the column, and each distinct value with its `excel_row` list.
   - **Row-level data:** each row with `Depends On` becomes a `po_dependency` record linked to its own staging row. It is loaded and validated on its own, whether or not the PO has conflicting columns. Other sheets (`Bundle to PO`, `PO to PS`, `PO Attributes`) still resolve to the PO by name.
   - An `unresolved` field stays unresolved until a re-import of a corrected source gives consistent values. The importer never edits the workbook. Consumers treat `unresolved` as unknown (§5.5).
7. **Pricing.** Parse rows ≥ 7 where C is non-empty. Forward-fill column A across merged ranges. Keep factor columns G:Z as nullable numbers, with the unit taken from row 4. Treat column B as raw text with an INFO note, because it has no label.
8. **Checks after the load.** Run cycle detection on R2 and R7, plus the coverage and convention checks (§3.1, §3.3, §3.4). All of them are WARNINGs by default (§5.1). Graph traversal in the services must tolerate cycles, for example by tracking visited nodes, so that a cyclic corporate graph does not break the visualizer.
9. **Error report.** Produce one record per finding: `severity, rule_id, sheet, excel_row, column, value, expected, message`. A finding that spans several rows, such as `po.level_conflict`, lists every `excel_row` and value. Make it available as JSON or CSV, with totals per rule and a pass/fail summary. The import is idempotent: the same file gives the same result.
10. **Do not read** Excel data validations or formulas at runtime. The DVs are UI aids, and several are wrong (§7.2).

---

## 7. Synthetic assumptions and known structural limitations

### 7.1 Conventions adopted only for this dataset [S]

1. A PO-role column references only POs. Bundles are referenced only in `Bundle` and `Bundle to PO.Bundle`. There is no nested bundle, no bundle-level attribute and no bundle realised directly by a PS. (The original did all of these; a bundle cannot carry attributes in this schema.)
2. `PO.Depends On` is a PO → PO prerequisite or add-on link, not bundle membership (§3.2). Multiple rows are combined with AND.
3. Composition ⇔ add-on ⇔ `Orderable individually = No`.
4. The PO ` Type` drives `TMF Price Type`: `One-Time` → `oneTime`, `Usage` → `usage`, and every other type → `recurring`.
5. `Rate Card` is one per vertical. `Currencies allowed` is one set per vertical.
6. `PO Attributes` restrict linked PS attributes (§3.4). `contractTerm` and `billingCycle` are PO-only.
7. `Attribute API name = catalog.attr.<label>`. `RFS.Source` and the PS capacity column reference those API names.
8. `Min`/`Max` derive from Cardinality, with a numeric cap when the upper bound is `N`.
9. `PS to Archetype CFS.ArcheType CFS`, `PS Attributes.Type` and `RFS Attributes.Type` were filled with example values from `tPSType`. Their business meaning is not established. They are not data types and they are stored as raw strings (§1.4).
10. CFS dependency and decomposition use the `Not Required` sentinel; no `Pending Review` is used.
11. Bundle closure, acyclic graphs, and names unique across entity types.
12. Pricing numbers are illustrative constants. The only formula, `J6 = J11`, is kept, and it now points at the Managed Router row (MVP 150). Its business meaning is not established.

### 7.2 Limitations that the schema cannot fix (not changed, per instruction)

| ID | Limitation | Effect |
|---|---|---|
| L1 | No RFS master sheet | RFS identity comes from `RFS Attributes`. An RFS with no attributes cannot exist, and RFS-level fields (description, owner) have nowhere to go. |
| L2 | `CFS.Depends On` and `CFS.Decomposition` are single cells | Each CFS has at most one CFS dependency and one RFS. |
| L3 | No Bundle attribute sheet | Bundle-level attributes cannot be represented. |
| L4 | OR-dependencies cannot be expressed | Alternatives must be modelled outside the workbook. |
| L5 | Data validation `vCFS` (= `tPS[ Name]`, the PS list) is applied to `Bundle to PO!A:B` and `PO Attributes!A` | Excel's list check rejects every valid value there (106/106 and 142/142). |
| L6 | Data validation `vPSCardinalities` is applied to `PO to PS!E:G` (Min, Max, Description) | Integer Min/Max values are checked against cardinality text. 3 of 90 values (`F10`, `F21`, `E36`) fail even under text comparison, and Excel may reject more because of the number/text mismatch. |
| L7 | Defined names `DynamicCFSAttributeList` and `faList` (global and `RFS Attributes` scope) reference the undefined `vCFSAttrib` and `vCFSNameA` | Broken. Nothing uses them. |
| L8 | `ExternalData_1` is left over from a removed data connection | Kept; it now covers `CFS!$A$1:$N$21`. |
| L9 | `Pricing!B` has no label; `Pricing!L6` held a typed `#VALUE!` in the original | B is left empty. L6 is left empty. |
| L10 | `tPSType16`, `SatBill-Pclass`, `Drop`, `InSIT`, `Column1`, `Yes7`, `Other Biz Rules`, `Reuse`, PS Attributes P:S | Purpose unknown. They are carried through, and most are empty. |
| L11 | Cross-sheet references use display names | A rename breaks the links. `Unique Identifier` and `CFS Code Name` exist but no sheet references them. |

Fixing L5–L7 requires changing data validations or defined names. That is a schema change and needs approval.

---

## 8. Migration checklist (synthetic → corporate workbook)

**Structure**

- [ ] 14 sheet names, 16 table names and every header string are identical. Run the FATAL checks of §6.1–6.2 against the real file first.
- [ ] `PO Attributes!L1` note, `PS Attributes!P:S` and `PO!T` are unchanged. Any new column triggers INFO, not failure.
- [ ] Table refs grow as expected and contain no data outside them. Expect blank rows inside tables.
- [ ] The defined names and data validations match §7.2 (or have been fixed upstream).
- [ ] Sensitivity labels and system names in the headers (`SATbill`, `SatBill-Pclass`) are acceptable in the target environment.

**Semantics to confirm with the data owners before enforcing anything tagged [S]**

- [ ] Can a PO-role column (`Bundle to PO.Product Offering`, `PO.Depends On`, `PO Attributes.Name`, `PO to PS.PO Name`) legitimately reference a **Bundle**? The previous synthetic file (CORRECTED v2) did this in 607 cells. If it can, the FK must be polymorphic (PO ∪ Bundle) and §7.1 item 1 must be dropped.
- [ ] What `PO.Depends On`, `Dependency` and `Cardinality` mean, and the **direction** of the link (does the source need the target, or is the source a member of the target?). Are multiple rows combined with AND or OR?
- [ ] What `Composition`, `Dependency` and `Aggregation` mean, and whether `Orderable individually` is tied to them.
- [ ] Whether `Min`/`Max` are bounds or defaults; whether `Default` relates to `Cardinality`.
- [ ] Whether PO-level columns are guaranteed identical across a PO's rows (v2 had 19 conflicts). Until this is confirmed, conflicting fields stay `unresolved` (§6 step 6).
- [ ] Whether names are unique across entity types; whether `Unique Identifier` or `CFS Code Name` should become the join key.
- [ ] Where RFS master data lives (L1). Whether `Decomposition` can hold several RFS (for example as a `;` list).
- [ ] What `ArcheType CFS`, `Type` (PS and RFS attributes), `tPSType16`, `SatBill-Pclass`, `Drop`, `InSIT`, `Reuse`, `Yes7` and `Pricing!B` mean. For the first three: which values are valid, whether they are bound to `tPSType` or `tPSType16`, and whether `ArcheType CFS` can name a CFS (§1.4). Until this is answered they stay raw strings.
- [ ] Whether relationship and attribute keys (§4) are unique, or whether a pair can repeat, for example with a different `Relation Type`.
- [ ] Whether cycles and self-references are legitimate in the PO → PO and CFS → CFS graphs, and whether every entity must take part in a chain (coverage).
- [ ] Which fields are mandatory in the corporate data. `Req` in §1.2 reflects the synthetic dataset only.
- [ ] The authoritative value list for each enumeration in §5.2, and which `Values` table each column is bound to.
- [ ] The full sentinel set (`Not Required`, `Pending Review`, others?), which columns each may appear in, and what each means **per column** (intentional absence or unresolved; §5.4, §5.5).
- [ ] The cardinality formats actually used (numbers? `0..*`?), and the Yes/No variants (`Y`, `TRUE`, blanks).
- [ ] Whether `J6 = J11` and the rest of the `Pricing` sheet are a real model or a worked example.

**Process**

- [ ] Run the importer in report-only mode on the corporate file. Triage the findings by rule_id before turning WARNINGs into ERRORs.
- [ ] Keep every [S] rule behind configuration, so that disabling it needs no code change. This covers the severity per `rule_id`, the FK target sets, the PO-level column list, the enumeration lists and bindings, the cardinality grammar, the Yes/No variants and the sentinel set.
- [ ] Raise a rule from WARNING to ERROR only after the data owners confirm it. Record the confirmation by changing the rule's tag here from [S] to a confirmed rule.
- [ ] Check that no code branches on synthetic values (tPSType values, verticals, relation-type strings) or on [?] columns.
- [ ] Before the feedback engine runs on corporate data, get the data owners to approve and version its rule set, with the required inputs of each rule declared. Until then it returns only `UNDETERMINED` (`NO_APPLICABLE_RULE`), or results labelled synthetic (§5.5).

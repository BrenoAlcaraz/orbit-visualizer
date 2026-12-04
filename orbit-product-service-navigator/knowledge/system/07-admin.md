---
id: system-admin
title: Administration - workbook and team
source: system
version: 1
reviewed_by: pending
---

# Administration: workbook and team

## Master workbook
The Admin page lets administrators download the whole catalog as an Excel workbook, edit it offline and upload it again.

Sheets:
- **Instructions:** how to edit and the allowed values.
- **Items:** one row per item (id, layer, kind, domain, name, description, aliases, status, owner, next action, notes, cost, tax category…).
- **Attributes:** one row per attribute (attribute id, item id, name, value, status, owner).
- **Relations:** one row per parent → child link.

## Editing rules
- Keep the header row unchanged.
- `id` is the permanent key of an item. Use a new unique id only to add a new item.
- Leave `attribute_id` blank to add an attribute; keep it to update one.
- The Relations sheet is the complete list: rows removed there are removed from the catalog.
- Separate several aliases with `;`.
- Allowed values:
  - layer: product, service, resource
  - kind: commercial, functional, equivalent, cfs, rfs, shared, physical, logical, function
  - domain: media, fixed_data, mobility, government, shared
  - status: simulated, reviewed, validated, implemented, operational

## Check and publish
1. Upload the file. The app **checks** it and lists errors by sheet and row, for example: missing required fields (id, name, layer, kind, domain), unknown status, an attribute or relation pointing to an unknown item id, or a missing Relations sheet.
2. Publishing is blocked while errors remain.
3. **Publish** applies the file to the catalog at once and reports how many items, status changes, attributes and relations were applied.

## Team management
- Add people to the P-S-R team by email; remove them when needed.
- A person must have signed in at least once before being added.
- When no administrator exists yet, the first signed-in user can claim the administrator role.

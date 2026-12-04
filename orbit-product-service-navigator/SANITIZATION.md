# Sanitization log

This folder is a sanitized mirror of the original application. No real catalog data lives here.
This file lists every change made to the original code so the work can be merged back or reverted.
It deliberately does not name the original company or products.

## Removed
- `.env`, `.lovable/` (project metadata and plans), `roadmap.md`, all `*.test.ts` files (they asserted real data).
- Seed `INSERT`/`UPDATE` statements at the end of `supabase/migrations/20260924145309_*.sql` (schema above them untouched).
- Data snapshots `src/lib/catalog-product-classification.json`, `catalog-resource-source.json`, `catalog-service-source.json`
  (only the removed tests imported them).
- Logo/avatar/favicon assets (brand artwork).

## Replaced by neutral values (original app strings → neutral)
| Where | What changed |
| --- | --- |
| `src/components/psr/Assistant.tsx` | 2 suggested questions → generic questions |
| `src/components/psr/Personas.tsx` | initial focus id → `null` |
| `src/routes/__root.tsx`, `auth.tsx`, `_authenticated/{index,admin,review}.tsx` | page titles, meta descriptions, sign-in copy: company name removed; header text → `PSR` |
| `src/lib/assistant.functions.ts` | system prompt: company/industry named generically |
| `src/lib/catalog.ts`, `src/lib/excel.ts`, `src/components/psr/SolutionBundle.tsx` | export file names, report title, localStorage key, drag MIME type: company prefix → `psr` |
| `src/styles.css`, `src/routes/_authenticated/index.tsx` | CSS class prefix `*-logo-*` → `psr-logo-*`; logo import → `@/assets/psr-logo.asset.json` |
| `src/lib/email-domain.ts`, `drizzle/migrations/0001*`, `0002*` | allowed e-mail domain → `example.com` (must stay in sync in all three) |
| `src/assets/*.asset.json`, `public/*.svg` | placeholder logo, avatar, favicon (SVG); `__root.tsx` favicon link → `/favicon.svg` |
| `supabase/config.toml`, `.env.example` | project ids/keys blank |

To port back to the original app: reverse the table above (brand strings, e-mail domain, assets); everything else is unchanged code.

## Added (not in the original)
- `scripts/convert_catalog.py`: source workbook → `data/psr-upload.xlsx` (Items/Attributes/Relations, the Admin upload format)
  + `src/lib/catalog-product-source.json` + `src/lib/solution-component-source.json`.
  The original conversion was done once, interactively, and never saved; this script reconstructs it from how the app reads the data.
  Counts for the synthetic workbook: 634 items (103 products, 80 CFS, 114 RFS, 337 resources), 3430 attributes, 5568 relations.
- `data/psr-upload.xlsx`: generated output (regenerate with the script).

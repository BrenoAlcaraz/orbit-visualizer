# PSR Visualizer: working context

`orbit-product-service-navigator/` is a **sanitized mirror** of an existing app (Lovable-built; the original is the "main").
We add two features on top of it, sharing one AI engine:
1. **Knowledge Assistant**: a chatbot over the catalog (today `src/lib/assistant.functions.ts` stuffs the whole catalog into one prompt).
2. **Feedback Engine**: AI feedback on items generated in the app (scope still to be specified with the owner).

## Rules
- **No real data in this repo.** Data comes from the workbook `PSR-Synthetic_Catalog.xlsx`
  (anonymized from the real one; same structure and relationships). Never ask for or paste real catalog data.
- Keep the **original stack and conventions** (TanStack Start, Supabase, shadcn/ui). Read
  `orbit-product-service-navigator/AGENTS.md` (the app's own behaviour rules) before touching catalog logic.
- **Keep edits to existing files small** while the destination is undecided (merge back into the original app, or this repo
  becomes the source of truth). New code goes in new files.
  Everything changed for sanitization is listed in `orbit-product-service-navigator/SANITIZATION.md`.
- **Lovable is probably (not certainly) being left.** New code must not depend on it: no `@lovable.dev/*` imports, no
  `LOVABLE_API_KEY`, no Lovable-only runtime APIs. The AI engine sits behind a provider-agnostic interface (provider still to
  be chosen). Write server code runtime-neutral (standard `fetch`, no Node-only APIs). Backend = Supabase/Postgres (portable).
  Existing Lovable parts (`vite.config.ts` wrapper, `integrations/lovable`, `lovable-error-reporting.ts`, `previewAuthStorage.ts`)
  are left alone and not extended; replace them only when the move is decided.
- Data flow: workbook → `scripts/convert_catalog.py` → `data/psr-upload.xlsx` (Admin upload) + two JSON snapshots in `src/lib/`.
- Installing Bun/dependencies, running containers, committing and pushing need the owner's explicit OK.

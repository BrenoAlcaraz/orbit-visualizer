# PSR Visualizer Intelligence Features: Final Consolidated Architecture

**Document:** `ARCHITECTURE_FINAL.md`
**Date:** 2026-11-25
**Status:** Authoritative architecture for implementation in the synthetic development environment (Phase A), and the integration baseline for the authorized corporate environment (Phase B). It is not a security approval, a business-rule approval or a claim about sanitized corporate code. Decisions marked **provisional** depend on evidence that is not available in this workspace.

**Supersedes for implementation purposes:** `ARCHITECTURE.md` (Architecture A), `ARCHITECTURE_CLAUDE_INDEPENDENT.md` (Architecture B). Both remain unchanged as historical inputs, together with `ARCHITECTURE_CRITICAL_COMPARISON.md`.

**Authoritative inputs, in precedence order**

| # | Source | Role |
|---|---|---|
| 1 | `docs/PRODUCT.md` | Product requirements (`KA-*`, `FE-*`, `SH-*`, `A-01`–`A-11`, `B-01`–`B-04`) |
| 2 | `PSR_Data_Validation/DATA_CONTRACTS.md` (workbook version 30) | Workbook data contract (`[W]`, `[S]`, `[?]` tags; §5 validation; §6 import) |
| 3 | Sanitized application in `orbit-product-service-navigator/orbit-product-service-navigator/` | Verified surviving behavior only |
| 4 | `PSR_Data_Validation/PSR_Dataset_Validation_Report.md`, `PSR_Synthetic_Development_Dataset.xlsx` | Synthetic dataset properties |
| 5 | Architectures A and B, the critical comparison, the second independent review (NEW-01 to NEW-05) | Technical recommendations |
| 6 | Assumptions labelled in this document | Only where no reliable evidence exists |

**Conventions.** `app/` means `orbit-product-service-navigator/orbit-product-service-navigator/`. "DC §x" is `DATA_CONTRACTS.md`, "VR §x" is the validation report, "PR §x" is `PRODUCT.md`. Finding identifiers (F-xx, BS-x, NEW-0x) refer to the reviews. Evidence labels: **[V]** verified in surviving code or reference files, **[I]** inferred, **[U]** unavailable because of sanitization, **[P]** proposed by this architecture. Every new table, function, module and file named here is **[P]** and does not exist yet.

**Sanitization note.** Surviving source files contain company-identifying strings (suggested questions, route metadata, a default item id, a browser storage key, asset names). This document deliberately does not reproduce them. The same rule applies to all code, fixtures, tests and documents produced from this architecture (§12.13).

---

## Table of Contents

1. [Executive Architecture Summary](#1-executive-architecture-summary)
2. [System Context and Verified Existing Application](#2-system-context-and-verified-existing-application)
3. [Architectural Drivers and Non-Negotiable Constraints](#3-architectural-drivers-and-non-negotiable-constraints)
4. [Consolidated Architectural Decisions](#4-consolidated-architectural-decisions)
5. [Target System Architecture](#5-target-system-architecture)
6. [Modules and Responsibility Boundaries](#6-modules-and-responsibility-boundaries)
7. [PSR Domain and Persistence Model](#7-psr-domain-and-persistence-model)
8. [Excel Ingestion, Validation, and Snapshot Lifecycle](#8-excel-ingestion-validation-and-snapshot-lifecycle)
9. [Catalog Query, Identity Resolution, and Provenance](#9-catalog-query-identity-resolution-and-provenance)
10. [Solution Feedback Engine](#10-solution-feedback-engine)
11. [Knowledge Assistant and AI Orchestration](#11-knowledge-assistant-and-ai-orchestration)
12. [Authentication, Authorization, and Security](#12-authentication-authorization-and-security)
13. [Versioning, Reproducibility, and Historical Evidence](#13-versioning-reproducibility-and-historical-evidence)
14. [APIs and TypeScript Service Contracts](#14-apis-and-typescript-service-contracts)
15. [Key Execution Flows and Sequence Diagrams](#15-key-execution-flows-and-sequence-diagrams)
16. [Reliability, Observability, and Performance](#16-reliability-observability-and-performance)
17. [Testing and Quality Gates](#17-testing-and-quality-gates)
18. [Synthetic-to-Corporate Migration Strategy](#18-synthetic-to-corporate-migration-strategy)
19. [Implementation Roadmap](#19-implementation-roadmap)
20. [Architecture Decision Records](#20-architecture-decision-records)
21. [Open Decisions, Risks, and Verification Requirements](#21-open-decisions-risks-and-verification-requirements)
22. [Implementation Handoff for Claude Code / Codex](#22-implementation-handoff-for-claude-code--codex)
- [Appendix A: Review Finding Resolution Matrix](#appendix-a-review-finding-resolution-matrix)
- [Appendix B: Tracked Amendments to Authoritative Documents](#appendix-b-tracked-amendments-to-authoritative-documents)
- [Appendix C: Consistency Self-Review](#appendix-c-consistency-self-review)

---

## 1. Executive Architecture Summary

### 1.1 Direction

Extend the existing TanStack Start application as a **modular monolith**. New code lives in an isolated `src/psr/` namespace. It consists of pure TypeScript domain cores (workbook import, catalog model, identity resolution, rule evaluation, assistant grounding) and thin server-only adapters (`*.server.ts`) for authentication, database, cache and AI. Both features read the catalog through **one Catalog Query Service** over **immutable, versioned catalog snapshots** imported from the PSR workbook. The workbook data sits in new `psr_*` tables **beside** the existing `catalog_items` tables. Nothing is written to existing tables. The two catalogs are linked only through **version-validated, human-confirmed crosswalk links**.

The **Solution Feedback Engine** is a pure, deterministic function. Its rules are typed **templates** with declarative **instances**. Every template has a mandatory **outcome class** (positive support or prohibition). Every condition of a rule is evaluated with **condition-level reliability**, which covers data quality, interpretation approval, **evidence completeness within the caller's authorization scope**, and **completeness of the submitted component list**. `VALIDATED` requires complete, reliable positive evidence for the rule's stated, narrow conclusion. `INCOMPATIBLE` requires a reliably established violation. Everything else is `UNDETERMINED` with a specific reason. Results are persisted as **immutable records** pinned to every version that produced them. When a record is read later, its evidence is **re-authorized under the reader's current permissions**.

The **Knowledge Assistant** keeps the existing assistant sheet. It replaces the client-serialized catalog with **server-controlled retrieval** from four authorized sources: the PSR snapshot, a **read-only adapter over the existing application catalog**, approved documents (Postgres full-text and trigram search), and persisted evaluations. It works without an LLM. When an approved model is enabled, the model only composes text from pre-selected evidence. Citations, entity names and outcome tokens are then verified, and any failure falls back to a deterministic answer.

### 1.2 What changed relative to the two proposals

| Area | Final decision | Origin |
|---|---|---|
| Application shape | Modular monolith in `src/psr/`, pure cores, `*.server.ts` adapters, personal harness for Phase A | B, confirmed by both |
| Data model | `psr_entity` supertype with core columns, per-type fields in profile-validated JSONB, co-located field states, typed columns promoted only when needed | Comparison D2 (corrects B) |
| Rejected and unresolved records | Normalized tables hold **accepted records only**. Rejected rows stay in staging with dispositions and findings. Unresolved and ambiguous references live in a separate **diagnostic** table anchored to accepted entities. | NEW-04, F-11 (corrects B) |
| Attribute identity | Attribute **occurrences** separate from a derived **attribute-definition registry** (API-name identity). `RFS Attributes.Source` binds to a definition with a candidate-occurrence list, never to an arbitrary PS occurrence. | NEW-03 (corrects B) |
| Evidence sufficiency | Condition-level reliability with tri-state completeness. Outcome classes per template. Submission completeness for omission conditions. Applicability treated as an input. Rule-binding validation. | F-01, F-02, F-21, BS-1, BS-2, BS-4 |
| Authorization in evaluation | Scope-filtered snapshot plus a privileged completeness check that returns only booleans. Configurable disclosure policy. Fail-safe `unknown` when completeness cannot be established. | B ADR-15, corrected by F-01 |
| Caching | No cross-principal caching of authorization-dependent data. Per-principal cache keyed by a freshly read authorization fingerprint. Global caches only for authorization-independent artifacts. Corporate caching off until approved. | NEW-01 (corrects B) |
| Historical evaluations | Immutable outcome envelope plus structured evidence references. Evidence is retrieved only through an evaluation-mediated function. It re-authorizes each reference against historical scope **and** against the current counterpart found through cross-version identity continuity, which fails closed on renames, deletions or ambiguity. Results are withheld by default when any evidence is not visible. | NEW-02 |
| Reproducibility | Historical auditability is distinguished from computational reproducibility. Records pin an executable `EvaluatorBuildId`. Replay runs the recorded artifact in an isolated audit runner, never the current engine. | Final review |
| Crosswalk | Links carry identity fingerprints on both sides and are revalidated per catalog version and at use. Stale or changed links are never used. | NEW-05 (corrects B) |
| Existing catalog in answers | Separate read-only `AppCatalogSource` adapter with its own citation kind, under existing RLS | F-03 |
| Workbook issues vs change requests | Separate reviewer paths. Workbook defects go to the configured data owner. App change requests only for app-owned fields. | F-10 |
| Impact | Documented connection paths always. "Potentially affected" only over kinds with an approved propagation interpretation. Bounded, cycle-safe traversal that reports truncation. | F-14, BS-6 |
| Component change | A change is a resolved before-state, an after-state and a computed delta. Rules declare which they evaluate. | F-20 |
| Rule governance | Rule sets reviewed in the repository with approval metadata, plus activation guards in code and in the database. The in-app approval workflow is deferred. | F-12 |
| Assistant orchestration | Server-decided retrieval, no model tool selection in Phase A, no vectors until measured and approved | A, comparison D6 |

### 1.3 Implementation readiness at a glance

| Can be implemented now (synthetic) | Must be verified first | Depends on corporate access or approval |
|---|---|---|
| Pure import pipeline, profiles, findings, attribute registry, engine, templates, golden tests, deterministic assistant, KB ingestion, citation validators | Workbook-reader capability (Phase 0 spike), server-side session verification in TanStack Start (spike), RLS and completeness-function feasibility, runtime limits, migration tooling | Binding to sanitized modules (V1–V11), corporate RLS and scope model, corporate workbook mapping, SME rules and interpretations, enterprise AI, the `catalog_items` ↔ PSR relationship |

---

## 2. System Context and Verified Existing Application

### 2.1 Verified stack and patterns

| Area | Finding | Evidence |
|---|---|---|
| Framework | **[V]** TanStack Start with React 19, TanStack Router (file-based), TanStack Query v5, Vite, Tailwind 4, shadcn/Radix | `app/package.json`, `app/src/router.tsx`, `app/components.json` |
| TypeScript | **[V]** strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` | `app/tsconfig.json` |
| Server functions | **[V]** `useServerFn(askAssistant)` from the missing `@/lib/assistant.functions` | `app/src/components/psr/Assistant.tsx` |
| Server-only convention | **[V]** ESLint recommends `*.server.ts` or `@tanstack/react-start/server-only` | `app/eslint.config.js` |
| Data access | **[V]** Browser reads `catalog_items`, `item_relations`, `item_evidence`, `status_history`, `item_attributes` in 1,000-row pages through supabase-js, and roles from `user_roles` | `app/src/hooks/use-catalog.ts` |
| Auth guard | **[V]** `/_authenticated` uses `ssr: false` and a client `beforeLoad` redirect. This is a UX guard, not a security boundary. | `app/src/routes/_authenticated/route.tsx` |
| Roles | **[V]** `admin`, `psr_team` | `use-catalog.ts` (`useRoles`), `admin.tsx` |
| Lifecycle labels | **[V]** Catalog status tokens include `validated`, distinct from the evaluation outcome `VALIDATED` | `app/src/styles.css`, `Personas.tsx` |
| `item_relations` | **[V]** Only `parent_id`/`child_id` are visible. No relation type is visible. | `use-catalog.ts`, `Assistant.tsx` |
| Migration tooling | **[I/U]** `drizzle-kit`, `drizzle-orm`, `postgres` are devDependencies only. No config or migrations survive. | `app/package.json` |
| Deployment target | **[I]** A `vite.config.ts` comment says Nitro builds for Cloudflare by default | `app/vite.config.ts` |
| Excel dependency | **[V]** `xlsx` 0.18.5 | `app/package.json` |
| Tests | **[V]** No test runner, no tests | `app/package.json` |

### 2.2 Feature-relevant surviving components

| Component | Verified behavior | Final integration decision |
|---|---|---|
| `Assistant.tsx` | Sheet UI. **Serializes the client's catalog** (items, statuses, owners, aliases, untyped edges) to JSON and sends `{question, catalog}` to `askAssistant`. Renders `answer` and clickable `item_ids`, and calls `onFocus(focus_id)`. | Keep the sheet, the item buttons and the focus callback. Remove the client catalog payload. Call `askPsrAssistant`. The response type stays a superset of `{answer, item_ids, focus_id}`. |
| `SolutionBundle.tsx` | Builds a "designed solution" from existing-catalog **`Item` ids**. Saved bundles live in `localStorage`. Export shape `{name, status:"draft", components:[{id,name,sourceRow}]}`. Displays a "Product Catalog" row reference from the missing `@/lib/solution-components`. | Add **Evaluate**, which goes through the identity-resolution step (§9.5). The ids are `catalog_items` ids, not PSR ids. `localStorage` stays a draft convenience. |
| `ImpactGraph.tsx`, `Personas.tsx` architecture view | Ancestors are labelled "impacted" over untyped edges. **[V]** The architecture view is not imported by `index.tsx`, so it is unreachable in the surviving routes. | Reuse the layout only. Feed it documented paths and qualified potential impact (§10.11). |
| `RequestChange.tsx`, `review.tsx` | Change requests on `catalog_items` / `item_attributes`, reviewed by RPC | Preserved unchanged. Used as a next step only for app-owned fields (§10.12). |
| `admin.tsx` | Parses a workbook **in the browser** (`parseWorkbook`) and calls `applyWorkbook`, which "replaces the catalog". Downloads an application round-trip workbook. Manages roles. | Left untouched. A separate server-side PSR import section is added. |
| `ItemSheet.tsx` | Item details, evidence, attributes, status history. Client-side `guard()` before direct writes. | Navigation destination only through valid crosswalk links |
| `GroupedLandscape.tsx` | Row provenance from a source sheet that is not part of the PSR contract | Provenance precedent. Its source is verified in Phase B (V4). |

### 2.3 Sanitized or missing elements (treated as unknown, never as absent)

`app/src/lib/` is empty. It held at least `catalog`, `excel`, `assistant.functions`, `solution-components`, `catalog-selection`, `email-domain` and about nine further modules. `@/integrations/supabase/*`, `@/integrations/lovable/*` and `src/server.ts` are absent. No migrations, RLS policies, generated database types or tests survive. **The application cannot build in this workspace.** The overview decks that `PRODUCT.md` cites are also absent.

**Consequences:**

1. New code never imports `@/lib/*`. It defines its own PSR types.
2. No sanitized module is reconstructed. Seams to existing components are prepared as patches and integrated in Phase B1 after verification (ADR-21).
3. Corporate integration may require **code changes**, not only configuration: adapter bindings, seam patches and schema reconciliation (§18.5).

### 2.4 Statements corrected from the proposals

- B stated that "the existing `catalog_items` data is not the same dataset as the PSR workbook" as verified. It is an **inference** **[I]** (F-13). It compares application domain tokens with *synthetic* verticals. Only the **schema-shape mismatch** is verified. This architecture does not depend on the dataset-identity question. It treats it as open (V4).
- A implied that existing UI types could be served from the PSR snapshot. That is rejected until V4 is answered (F-04).

---

## 3. Architectural Drivers and Non-Negotiable Constraints

### 3.1 Quality priorities (ranked)

1. **Correctness of deterministic decisions.** No false `VALIDATED`. No unsupported `INCOMPATIBLE`. No LLM-influenced outcome.
2. **Security and non-disclosure.** This includes existence signals in citations, suggestions, reasons, traversal, caches and historical records.
3. **Data integrity, provenance and reproducibility.**
4. **Compatibility with the existing visualizer.**
5. **Adaptability to the corporate environment** through configuration and adapters, with honest acknowledgement that code changes may be needed.
6. **Maintainability and testability.**
7. **Operational practicality.**

### 3.2 Non-negotiable constraints

| ID | Constraint | Source |
|---|---|---|
| C-01 | No real company data, credentials or proprietary code in the personal environment | PR §9; A §9 |
| C-02 | Locate workbook data by sheet and table or defined name, never by position. Exact header match first, then a normalized fallback reported as WARNING. | DC §§1.1, 6.1–6.2 |
| C-03 | Never read Excel data validations or formulas at runtime | DC §6.10 |
| C-04 | FATAL aborts the import. ERROR rejects the record in the normalized layer. WARNING loads with the raw value. INFO is report-only. FATAL and structural ERROR are not configurable. | DC §5.1 |
| C-05 | Conflicting PO-level values become NULL plus `unresolved`. No winner is chosen. | DC §6.6 |
| C-06 | Sentinels are not FKs. Their meaning is set per column and requires approval. | DC §5.4 |
| C-07 | `[?]` columns are stored raw and are never interpreted without approval | DC §1.4 |
| C-08 | No positive inference. `NO_APPLICABLE_RULE` yields `UNDETERMINED`. No aggregate verdict without an approved policy. | DC §5.5; FE-003 |
| C-09 | An evaluation never changes lifecycle status or catalog data | PR §6, §9 |
| C-10 | The LLM never decides, changes or overrides outcomes | DC §5.5 item 6; KA-005 |
| C-11 | Restricted content and existence signals never reach responses, suggestions, citations or reasons | SH-001 |
| C-12 | Synthetic rules and results never carry corporate authority | FE-002; DC §5.5 item 1; B-02 |
| C-13 | Missing sanitized modules are never reconstructed | Task brief |
| C-14 | References are resolved per target type, never through one global name lookup. The entity type is never inferred from a name pattern. | DC §2 |
| C-15 | A missing reliable submitted component list blocks omission-based `INCOMPATIBLE` | PR §6 |

### 3.3 Architectural principles derived from the constraints

- **P1. Heuristics may only reduce confidence, never increase it.** Name similarity, near-match hints and contextual narrowing may mark evidence as suspect, propose candidates for human review, or restrict visibility. They never resolve an identity, attach evidence or enable a definitive outcome.
- **P2. Unknown is a value.** Every input carries an explicit state: present, blank, sentinel, conflicting, unparseable, unresolved, ambiguous, out of enumeration, incomplete in scope or unknown. Nothing is defaulted.
- **P3. Catalog correctness, visibility and interpretation are separate layers.** The import decides what the workbook records. Authorization decides what a principal may see. The semantic profile decides what a recorded value means. No layer may silently compensate for another.
- **P4. Authority flows one way.** Workbook → snapshot → engine → persisted result → explanation. Nothing downstream writes upstream.
- **P5. Fail closed and say so.** When completeness, authorization or reliability cannot be established, the system returns a limitation, never a definitive answer.

---

## 4. Consolidated Architectural Decisions

| # | Decision | Status | ADR |
|---|---|---|---|
| D-01 | Modular monolith in the existing app under `src/psr/` | Accepted | ADR-01 |
| D-02 | Parallel versioned `psr_*` model. No writes to existing catalog tables. Crosswalk only. | Accepted (relationship to `catalog_items` provisional) | ADR-06 |
| D-03 | Entity supertype plus JSONB per-type fields, typed promotion on demand | Accepted | ADR-02 |
| D-04 | Accepted-only normalized layer, separate diagnostic layer for rejected and unresolved evidence | Accepted | ADR-03 |
| D-05 | Attribute occurrence vs definition registry. Source references bind to definitions with candidate occurrences. | Accepted | ADR-04 |
| D-06 | `WorkbookReader` port. The library is chosen by a Phase 0 spike. `xlsx` 0.18.5 is not assumed capable. | Provisional until the spike | ADR-05 |
| D-07 | Immutable catalog versions with invisible build and atomic pointer activation | Accepted | ADR-07 |
| D-08 | Three configuration artifacts: mapping profile (structure and severity), semantic profile (interpretations with approval status), rule set | Accepted | ADR-08 |
| D-09 | Rule templates in code with mandatory outcome class, instances as data, hashed immutable rule sets, binding validation **before** subject discovery | Accepted | ADR-09 |
| D-10 | Condition-level reliability and evidence sufficiency, including submission completeness and applicability | Accepted | ADR-10 |
| D-11 | Scope-filtered evaluation with a boolean completeness check and a configurable disclosure policy | Accepted mechanism. Disclosure policy provisional pending security review. | ADR-11 |
| D-12 | No cross-principal caching of authorization-dependent data | Accepted | ADR-12 |
| D-13 | Immutable evaluation records with evaluation-mediated, re-authorized historical evidence. Current restrictions are applied through cross-version identity continuity, failing closed. | Accepted (alternative disclosure policies provisional) | ADR-13 |
| D-14 | Version-aware crosswalk with identity fingerprints | Accepted | ADR-14 |
| D-15 | Read-only existing-catalog source adapter for the assistant | Accepted interface. Binding provisional (V3, V4). | ADR-15 |
| D-16 | Structured retrieval plus Postgres FTS and trigram. No vectors. Server-decided retrieval. | Accepted for Phase A | ADR-16 |
| D-17 | `LlmProvider` port, disabled by default, environment guards | Accepted | ADR-17 |
| D-18 | User-scoped database access with RLS. `SECURITY DEFINER` only for checked writes, completeness and evaluation-evidence functions. | Accepted (provisional on corporate RLS conventions) | ADR-18 |
| D-19 | Environment separation in data, configuration and code | Accepted | ADR-19 |
| D-20 | Repository-reviewed rule governance in Phase A. In-app approval workflow deferred. | Accepted for Phase A | ADR-20 |
| D-21 | Personal harness for Phase A, with seam integration deferred to B1 | Provisional (owner approval OD-12) | ADR-21 |
| D-22 | Impact as documented paths plus approved-propagation potential impact, bounded traversal | Accepted | ADR-22 |
| D-23 | Change evaluation as before, after and delta, with per-rule declared state | Accepted | ADR-23 |
| D-24 | No solution-level aggregate. Reserved, disabled policy slot. | Accepted | ADR-24 |
| D-25 | Executable evaluator identity (`EvaluatorBuildId`), with replay by artifact digest in an isolated audit runner. Auditability distinct from reproducibility. | Accepted (Phase B artifact store provisional) | ADR-25 |


---

## 5. Target System Architecture

### 5.1 Context and containers

```mermaid
flowchart TB
  subgraph BR["Browser (untrusted)"]
    UI["Existing visualizer UI<br/>(index, ItemSheet, landscapes)"]
    AUI["Assistant sheet (extended)"]
    EUI["SolutionBundle + EvaluationPanel (new)"]
    IUI["Admin: PSR Import Console (new)"]
  end

  subgraph SV["App server: TanStack Start server functions (trusted)"]
    AUTH["AuthContext port<br/>session → Principal + AuthzFingerprint"]
    IMP["Import Service<br/>(pure pipeline)"]
    CQS["Catalog Query Service<br/>(scoped views, traversal, completeness)"]
    ACS["AppCatalogSource<br/>(read-only, existing RLS)"]
    IDR["Identity Resolution<br/>(components, crosswalk validation)"]
    EVS["Evaluation Service"]
    ENG["Evaluation Engine (pure)"]
    ORC["Assistant Orchestrator"]
    KBS["KB Search (FTS + trigram)"]
    LLM["LlmProvider port<br/>disabled | mock | dev-external | enterprise"]
    CACHE["Principal-isolated cache"]
  end

  subgraph DB["PostgreSQL + RLS"]
    EX[("Existing tables (unchanged)<br/>catalog_items, item_relations, …")]
    STG[("Staging + diagnostics<br/>runs, staging rows, findings,<br/>dispositions, unresolved refs")]
    CAT[("Catalog versions<br/>entities, relationships,<br/>attribute occurrences/definitions/references")]
    CFG[("Published profiles, rule sets,<br/>binding reports")]
    EV[("Evaluations (immutable)<br/>results, evidence refs, scope trace")]
    XW[("Crosswalk links + validations")]
    KB[("kb_document, kb_section")]
    SEC[("psr_user_scope, psr_audit_event")]
  end
  OBJ[("Private object storage<br/>uploaded workbooks")]
  EXT[("Approved LLM endpoint<br/>(optional)")]

  UI -->|supabase-js, user JWT| EX
  AUI --> ORC
  EUI --> IDR
  EUI --> EVS
  IUI --> IMP
  ORC & EVS & IMP & CQS & ACS & IDR --> AUTH
  IMP --> OBJ
  IMP -->|checked SECURITY DEFINER writes| STG & CAT
  CQS -->|user-scoped reads| CAT
  CQS -->|boolean completeness fn| CAT
  CQS --> CACHE
  ACS -->|user-scoped reads| EX
  IDR --> CQS & XW & ACS
  EVS --> CQS & ENG & CFG
  EVS -->|record fn| EV
  ORC --> CQS & ACS & KBS
  ORC -->|evaluation-evidence fn| EV
  KBS --> KB
  ORC --> LLM
  LLM -.->|only if enabled + approved| EXT
```

### 5.2 Trust boundaries

| Boundary | Rule |
|---|---|
| Browser → server function | Every call is authenticated by `requirePrincipal()`. Inputs are validated with zod. Client-supplied catalog content, roles, scopes, versions or evidence are never trusted. Client ids are hints that are re-authorized. |
| Server → Postgres (reads) | A user-scoped client, so RLS applies. No service-role key in request paths. |
| Server → Postgres (privileged) | Only named `SECURITY DEFINER` functions with pinned `search_path` that check permissions first. They are: import writes, version activation, rule-set publication and activation, evaluation recording, the **completeness check**, and **evaluation-evidence retrieval**. The last two return only data the caller is entitled to (§12.6, §13.4). |
| Server → cache | Authorization-dependent entries are keyed per principal (§12.8). |
| Server → LLM | Only minimized, already-authorized evidence. No principal identifiers beyond an opaque correlation id. The endpoint is allow-listed. |
| Workbook and documents → system | Untrusted content. The parser is bounded. Text is data in prompts and in the UI. |
| Personal ↔ corporate | Separate projects and databases. Code and synthetic fixtures may move. Corporate data, corporate profiles and credentials never move to the personal environment. |

### 5.3 Authority boundary

Only the **Evaluation Engine** produces outcomes. Only the **Import Service** produces catalog versions. The Assistant Orchestrator, the LLM provider, the UI and the cache have **no write path** to evaluation records, catalog versions, rule sets, profiles or existing catalog tables. The database enforces this as well, with no UPDATE grants and immutability triggers (§7.9).

---

## 6. Modules and Responsibility Boundaries

### 6.1 Source layout

```text
src/psr/
  domain/        ids.ts, entity-types.ts, field-state.ts, findings.ts, citations.ts,
                 outcomes.ts, reason-codes.ts, evidence-ref.ts                     (pure)
  config/        mapping-profile.schema.ts, semantic-profile.schema.ts,
                 rule-set.schema.ts, navigation.schema.ts, environment.schema.ts   (pure, zod)
  workbook/      reader.port.ts, ooxml/*.ts (or library adapter after spike),
                 limits.ts                                                         (pure: bytes in, cells out)
  import/        discover.ts, headers.ts, stage.ts, cells.ts, normalize/*.ts,
                 resolve.ts, attribute-registry.ts, dispositions.ts, checks/*.ts,
                 scope-derivation.ts, pipeline.ts                                  (pure)
  catalog/       snapshot.ts, view.ts, relationship-set.ts, traversal.ts,
                 completeness.ts                                                   (pure)
  identity/      component-resolution.ts, crosswalk-validation.ts, continuity.ts   (pure)
  rules/         templates/*.ts, template-registry.ts, compile.ts,
                 publication-validator.ts, binding-validator.ts                    (pure)
  engine/        evaluate.ts, accessor.ts, reliability.ts, decide.ts, change.ts,
                 impact.ts, canonical.ts, fingerprint.ts, explain-templates.ts     (pure)
  assistant/     intents.ts, linker.ts, evidence-builder.ts, answerability.ts,
                 citation-check.ts, answer-templates.ts, prompt/*.ts               (pure)
  kb/            ingest.ts (front matter, sectioning)                              (pure)
  server/        auth-context.server.ts, db/*.server.ts, catalog-query.server.ts,
                 app-catalog-source.server.ts, cache.server.ts,
                 llm/*.server.ts, kb-search.server.ts, audit.server.ts
                 import.functions.ts, catalog.functions.ts, evaluation.functions.ts,
                 psr-assistant.functions.ts, system.functions.ts
  ui/            ImportConsole, FindingTable, RecordPanel, EvaluationPanel,
                 ResolutionStep, ResultCard, ImpactPaths, CitationList,
                 LimitationBlock, AssistantAnswer
config/psr/<environment>/
  mapping-profiles/*.json, semantic-profiles/*.json, rule-sets/*.json,
  navigation.json, suggestions.json, data-ownership.json, crosswalk-seed.json
kb/<environment>/*.md                      (approved or development documents with front matter)
db/psr/migrations/*.sql                    (provisional, plain SQL; tool chosen in Phase 0)
tests/psr/{unit,property,golden,integration,rls,assistant}/
```

**Layout rules**

1. "Pure" modules import nothing from React, Supabase, TanStack or Node built-ins. They are deterministic and receive clocks, ids and configuration as arguments. They are the parts designed to survive corporate migration unchanged.
2. Server-only code uses `*.server.ts`. Server functions are exposed from `*.functions.ts`, following the existing `assistant.functions` precedent.
3. UI code calls server functions only. It never queries `psr_*` tables directly. This keeps one authorization path and one cache policy.
4. Nothing in `src/psr/` imports `@/lib/*` or `@/integrations/*`. The connection to existing code happens only through **seam adapters** (§6.4) that are integrated in B1.

### 6.2 Module responsibilities

| Module | Owns | Must not |
|---|---|---|
| `workbook` | Reading OOXML parts: workbook, sheets, shared strings, tables, defined names, merged ranges and cached values. Enforces limits. | Interpret business meaning. Evaluate formulas. Read data validations. |
| `import` | Discovery, header mapping, staging, cell normalization, two-pass resolution, PO grouping, attribute registry, dispositions, unresolved references, post-load checks, findings, scope derivation | Choose winners. Edit the workbook. Infer links as evidence. Produce outcomes. |
| `catalog` | The immutable in-memory snapshot model, scoped views, relationship sets with completeness, traversal with limits | Authorize (it receives already-scoped data). Interpret semantics. |
| `identity` | Component-reference resolution, crosswalk validation logic | Resolve identity by unconfirmed name similarity |
| `rules` | Template library, rule-set compilation, publication and binding validation | Approve rules |
| `engine` | Applicability, condition reliability, decisions, change evaluation, impact, canonicalization, fingerprinting, template explanations | Perform I/O. Read clocks or randomness. Call the LLM. |
| `assistant` | Intents, linking, evidence building, answerability, deterministic answers, prompt building, output validation | Write anything. Select tools through the model (Phase A). |
| `server/auth-context` | Session verification, `Principal`, permissions, authorization fingerprint | Trust client roles or scopes |
| `server/catalog-query` | Loading scoped snapshots through user-scoped reads, completeness flags, caching per §12.8 | Read with the service role. Share entries across principals. |
| `server/app-catalog-source` | Read-only access to existing catalog tables under existing RLS | Write. Merge with PSR facts. |
| Evaluation Service (`evaluation.functions.ts`) | Resolution, pinning, engine invocation, recording, evaluation reads with re-authorization | Change a recorded result |
| Assistant Orchestrator (`psr-assistant.functions.ts`) | The request pipeline in §11 | Produce outcomes |

### 6.3 Interface boundaries (ports)

| Port | Purpose | Phase A implementation | Phase B implementation |
|---|---|---|---|
| `AuthContextProvider` | Verify the session and give a user-scoped DB client | Token-header wrapper over `useServerFn`, verified against local Supabase auth | Bind to the corporate `src/server.ts` / `src/integrations/*` mechanism (V5) |
| `PsrDb` | Typed access to `psr_*` tables and functions | Local Supabase/Postgres | Corporate database after schema review |
| `WorkbookReader` | Bytes to sheets, tables, names and cells | Spike winner | Same |
| `CatalogQueryService` | All PSR catalog reads | Postgres adapter plus an in-memory adapter for tests | Same, or a unified-model adapter if V4 says so |
| `AppCatalogSource` | Existing-catalog facts for the assistant and identity | Synthetic fixture adapter shaped after the observed client queries (labelled synthetic) | Supabase adapter over the real tables (V3, V4) |
| `DocumentSearch` | Approved documents | Postgres FTS + trigram | Same, with optional vectors later (ADR-16) |
| `LlmProvider` | Optional text composition | `disabled`, `mock`, opt-in `dev-external` | `enterprise` after approval |
| `SnapshotCache` | Principal-isolated cache | In-process LRU | Disabled until security approval, or an approved store |
| `Clock`, `IdGenerator` | Determinism | Injected | Same |

### 6.4 UI adaptation boundaries (seams)

| Seam | Phase A (harness) | Phase B1 (corporate app) |
|---|---|---|
| `Assistant.tsx` | Harness assistant panel using `ui/AssistantAnswer` | Patch: remove the catalog payload, call `askPsrAssistant`, render citations, limitations, clarifications and the AI status. Keep `item_ids`/`focus_id`. |
| `SolutionBundle.tsx` | Harness bundle builder over PSR entities, plus a synthetic app-catalog fixture to exercise crosswalk resolution | Patch: Evaluate button → `EvaluationPanel` with `ResolutionStep`. Input is `catalog_items` ids. |
| `admin.tsx` | Harness admin route with `ImportConsole` | Add a "PSR catalog imports" section behind the existing `admin` role. Existing upload untouched. |
| `index.tsx` / `ItemSheet.tsx` | Navigation Registry marks these destinations unavailable in synthetic | Registry entries are enabled only after verification in the corporate app |

---

## 7. PSR Domain and Persistence Model

### 7.1 Design stance

- **Do not encode synthetic semantics in DDL.** The column set of each entity type comes from the **mapping profile**. Per-type fields are stored in JSONB that is validated against a zod schema generated from the profile. A field is **promoted** to a typed column only when a query, index, constraint or rule needs it, and the promotion is a reviewed migration (F-12).
- **Typed constraints where the contract is `[W]` or structural:** surrogate ids, version scoping, composite FKs, per-type natural-key uniqueness of accepted masters (DC §4), immutability.
- **Uncertainty is explicit** through co-located `field_states` (P2).
- **Accepted catalog data and diagnostic evidence are separate layers** (§7.6, NEW-04).

### 7.2 Layers

```mermaid
flowchart LR
  subgraph L1["Raw staging layer (DC §4)"]
    SR["psr_staging_row<br/>every non-blank row, verbatim"]
    SX["psr_staging_extra<br/>cells outside containers"]
  end
  subgraph L2["Diagnostic layer (admin-only; queryable)"]
    VF["psr_validation_finding"]
    SD["psr_source_disposition<br/>accepted / grouped / collapsed / rejected / ignored"]
    UR["psr_unresolved_reference<br/>anchored to accepted entities"]
  end
  subgraph L3["Normalized catalog layer (accepted records only)"]
    EN["psr_entity"]
    RE["psr_relationship (resolved edges only)"]
    AO["psr_attribute_occurrence"]
    AD["psr_attribute_definition (derived)"]
    AR["psr_attribute_reference"]
    PV["psr_record_source"]
  end
  SR --> SD
  SR --> PV
  SD --> VF
  UR --> VF
  PV --> EN & RE & AO
```

### 7.3 Entity-relationship model

```mermaid
erDiagram
  psr_catalog_version ||--o{ psr_entity : contains
  psr_catalog_version ||--o{ psr_relationship : contains
  psr_entity ||--o{ psr_relationship : "source"
  psr_entity ||--o{ psr_relationship : "target"
  psr_entity ||--o{ psr_attribute_occurrence : owns
  psr_attribute_definition ||--o{ psr_attribute_occurrence : "groups (derived)"
  psr_attribute_occurrence ||--o{ psr_attribute_reference : "source side"
  psr_attribute_reference }o--o| psr_attribute_definition : "definition target"
  psr_entity ||--o{ psr_unresolved_reference : "anchor"
  psr_record_source }o--|| psr_staging_row : provenance
  psr_import_run ||--o{ psr_staging_row : stages
  psr_import_run ||--o{ psr_validation_finding : reports
  psr_import_run ||--o| psr_catalog_version : produces
  psr_staging_row ||--o{ psr_source_disposition : "disposition"
  psr_entity_link }o--|| psr_entity_link_validation : "validated per version"
```

### 7.4 Normalized catalog tables

**`psr_catalog_version`**: `id`, `import_run_id`, `environment`, `workbook_version_label` (highest `Version` entry, for example `30`), `source_sha256`, `mapping_profile_id`/`version`/`sha256`, `importer_version`, `scope_policy_id`/`version`, `status` (`building`, `validated`, `rejected`, `active`, `superseded`, `discarded`, `retained_inactive`), `finding_totals` jsonb, `created_at`, `activated_at`, `activated_by`, `activation_note`. **`psr_active_catalog`**: one row per `environment`.

**`psr_entity`** (one table for Bundle, PO, PS, CFS and RFS)

| Column | Type | Notes |
|---|---|---|
| `id` | bigint PK | Surrogate. Never reused across versions. |
| `catalog_version_id` | bigint | Composite FK target `(catalog_version_id, id)` |
| `entity_type` | text | `bundle`, `product_offering`, `product_specification`, `cfs`, `rfs`. CHECK against a registry table so a confirmed new type is data plus a profile change. |
| `natural_key` | text | Normalized display name (DC §6.4) |
| `display_name` | text | |
| `alt_keys` | jsonb | e.g. `{"unique_identifier": …}` (PO), `{"catalog_code": …}` (PS), `{"code_name": …, "catalog_name": …}` (CFS). Values whose field state is not `present` are omitted. |
| `fields` | jsonb | Per-type fields from the mapping profile. Parsed values plus raw strings where parsing can fail or the column is `[?]`. |
| `field_states` | jsonb | `{fieldKey: FieldState}` only for fields that are not plainly present (§7.8) |
| `identity_source` | text | `master_row`, `po_row_group`, `derived_from_rfs_attributes` (L1) |
| `access_scope` | text[] | From the scope-derivation policy (§12.5) |
| UNIQUE (`catalog_version_id`, `entity_type`, `natural_key`) | | Holds because only accepted masters are stored (DC §§4, 5.1) |

**`psr_relationship`**: **resolved, accepted entity-to-entity edges only.**

| Column | Notes |
|---|---|
| `id`, `catalog_version_id` | |
| `relationship_kind` | `bundle_po` (R1), `po_po` (R2), `po_ps` (R4), `ps_cfs` (R6), `cfs_cfs` (R7), `cfs_rfs` (R8), `price_line_po_ps` (R13). This is the **stored orientation** with no implied semantics (DC §3.1). |
| `source_entity_id`, `target_entity_id` | Both NOT NULL. Composite FKs within the version. |
| `source_column`, `target_type_set` | Configured target set used at resolution (for example `{product_offering}` or `{product_offering,bundle}`) |
| `relation_type_raw` | `Relation Type` / `Dependency` / `Dependency Type` value, verbatim |
| `cardinality` | jsonb `{raw, lo, hi, unbounded}`. Bounds are NULL when unparseable. |
| `quantities` | jsonb `{min, max, default}` where present |
| `field_states` | jsonb, as for entities |
| `ordinal_in_source` | Stable ordering |

No uniqueness on (source, target, kind). DC §4 allows repeated pairs. A duplicate key is a WARNING finding, and an exact duplicate row is collapsed with provenance to every row (DC §5.1).

**Sentinels** (DC §5.4) are **not** edges. A sentinel in a reference column (for example `CFS.Decomposition = Not Required`) is recorded as `field_states.decomposition = {kind: "sentinel", value: "Not Required"}` on the owning entity. Its meaning comes from the semantic profile at evaluation time.

### 7.5 Attribute identity: occurrences, definitions and references (NEW-03)

**Verified evidence** (workbook v30, read during consolidation):

- `PS Attributes` has 100 occurrences and 38 distinct `Attribute API name` values. **17 API names occur under more than one PS.** `catalog.attr.frequencyBand` occurs under 13 PS.
- `RFS Attributes.Source` holds 23 values. **10 of them name an API name that occurs under several PS** (2 to 13 occurrences). 13 name an API name with exactly one occurrence.
- Narrowing candidates through the CFS path (RFS ← `CFS.Decomposition` ← `PS to CFS` → PS) still leaves **8 of those 10 ambiguous** (for example `frequencyBand` goes from 13 to 6 candidates). This narrowing is itself an unapproved interpretation.
- DC §3.1 R10 defines the target as "`PS Attributes.Attribute API name`", which is a column value, not a row. DC §4 states that the API name is unique **per PS**. DC §3.4 states as `[S]` that "one attribute label has one definition everywhere".

**Conclusion.** `Source` references a **reusable API-name identity**, not a PS-specific occurrence. Attaching an RFS attribute to one PS occurrence would invent a relationship that the workbook does not record. The same API name is not assumed to carry the same business meaning in every PS. That equivalence is the `[S]` convention in DC §3.4, and it is only checked, never assumed.

**Model**

| Table | Grain | Key columns |
|---|---|---|
| `psr_attribute_occurrence` | One accepted attribute row (`PO Attributes`, `PS Attributes`, `RFS Attributes`) | `id`, `catalog_version_id`, `owner_entity_id`, `owner_kind` (`po`/`ps`/`rfs`), `label`, `api_name` (PS only, NULL otherwise), `definition_id` (PS only), `fields` jsonb, `field_states` jsonb |
| `psr_attribute_definition` | One **derived** API-name identity per version: `(catalog_version_id, namespace='ps.api_name', key)` | `occurrence_count`, `consistency` (`consistent` / `conflicting` / `single`), `consolidated_fields` jsonb (only fields identical across all occurrences; conflicting fields are NULL plus `unresolved_conflict` with the occurrence ids, mirroring DC §6.6), `basis = 'S'` |
| `psr_attribute_reference` | One attribute-level reference: R10 (`rfs_attr_source`) and each element of R12 (`ps_capacity_param`) | `id`, `catalog_version_id`, `reference_kind`, `source_occurrence_id` (R10) or `source_entity_id` (R12), `raw_value`, `definition_id` (NULL if no such API name exists), `scope_constraint` (`none` for R10; `own_ps` for R12), `candidate_occurrence_ids` bigint[] (**all** occurrences that satisfy the scope constraint), `binding_state` |

`binding_state` values:

| State | Meaning | Usable for occurrence-level rule inputs? |
|---|---|---|
| `definition_unresolved` | No PS occurrence carries this API name. ERROR finding (`ref.attr_source.unresolved`). Per DC §5.1 the reference is rejected from the catalog and kept as a `psr_unresolved_reference`. | No |
| `definition_bound_single_occurrence` | Exactly one candidate occurrence | Only if the interpretation `rfs_attr_source.binds_single_occurrence` is approved (it is `proposed` by default) |
| `definition_bound_multiple_occurrences` | Several candidates | No. `REQUIRED_INPUT_AMBIGUOUS`. A future approved contextual-binding interpretation may narrow the candidates, and only an exactly-one result is usable (P1). |
| `occurrence_bound` | R12 only: the API name resolves within the owning PS (unique per PS, DC §4) | Yes. It is recorded on the PS's own row. |

Rules that need only the **definition** (for example "this RFS attribute is sourced from the API name `catalog.attr.cirMbps`") read `definition_id` and are unaffected by occurrence ambiguity. Rules that need the **occurrence** (for example "the value set of the feeding PS attribute") must declare an `attributeOccurrenceLink` input, which is reliable only under the states above (§10.6). The assistant states the limitation plainly (wording below). It lists only visible candidates and never counts hidden ones.

**Authorization of binding states.** `binding_state` and `candidate_occurrence_ids` are computed over the **full** version and are admin-only. A raw "multiple occurrences" state shown next to a single visible candidate would reveal that hidden occurrences exist. Users and public reasons therefore see a projection:

- the visible candidates;
- `occurrenceLink: "established" | "not_established"`. It is `established` only when the full candidate set is a single occurrence, that occurrence is visible, and the binding interpretation is approved.

The assistant's wording is always the generic, true statement: "The workbook records an API name, not a specific PS attribute, so it does not say which PS attribute feeds this RFS attribute. PS in your scope that define this API name: …". The engine's public reason is `REQUIRED_INPUT_AMBIGUOUS` only when **two or more candidates are visible**. When candidates are hidden, the reason is `REQUIRED_INPUT_UNAVAILABLE` (§10.6, §12.7).

**PO attribute inheritance** (DC §3.4, `Atrribute related = Yes`) is checked as a convention (WARNING). It is **never materialized** as a link, because a PO can link to several PS that carry the same label (DC §5.5 item 2 forbids inferred links as evidence).

**SME compatibility.** If SMEs later confirm that `Source` targets a specific occurrence and supply a disambiguating column, the mapping profile adds that column to the reference resolution and `binding_state` becomes `occurrence_bound`. No table changes.

### 7.6 Lifecycle of accepted, rejected and unresolved evidence (NEW-04)

| Category | Where it lives | Visible to | Used by the engine as |
|---|---|---|---|
| Accepted record, no findings | Normalized tables + `psr_record_source` | Scoped users | Reliable evidence (subject to semantics) |
| Accepted record with nonblocking WARNING (out of enum, unparseable cardinality, PO-level conflict, blank `Req`) | Normalized tables, `field_states`, findings linked by record | Scoped users (field state). Admins (finding details). | Unreliable **only** for rules that read the affected field |
| Exact duplicate row | One normalized record citing every staging row (`role='duplicate'`), WARNING | As above | Reliable |
| Rejected record (ERROR: missing key/FK value, unparseable `int` key, master duplicated with conflicting content, FK resolving to nothing, ambiguous FK) | Staging only, plus `psr_source_disposition(disposition='rejected')` and the finding. **Never** in normalized tables. | Admins | Never evidence |
| Unresolved or ambiguous reference from a row whose **owner or other endpoint resolved** | `psr_unresolved_reference` with `anchor_entity_id`, `anchor_side` (`source`/`target`), `relationship_kind` or `reference_kind`, `raw_value`, `target_type_set`, `state` (`unresolved` / `ambiguous` / `ambiguous_duplicate_master`), `staging_row_id`, `finding_id`, optional `suspected_anchor_ids` from near-match hints | Admins in full. Users see a **sanitized projection** through the Catalog Query Service ("an unresolved reference of this kind is recorded"), without raw text unless policy allows it (§12.7). | A **gap** that makes the anchor's relationship set incomplete (§10.6) |
| Orphan reference (neither endpoint resolves) | `psr_unresolved_reference` with `anchor_entity_id = NULL` | Admins | A **catalog-level gap** for that relationship kind. Under the default policy it blocks positive support over that kind. Suspected anchors (from near-match hints, P1) restrict only those entities. |
| Sentinel in a sentinel-enabled column | `field_states` of the accepted owner | Scoped users | Reliable only under an approved per-column meaning |
| Sentinel string in a column not enabled for sentinels | Treated as an FK value. It fails resolution and becomes an unresolved reference (DC §5.4). | As unresolved | Gap |
| Blank optional FK (for example PO with no `Depends On`) | No edge. The source row is staged and accepted. | — | "No row recorded". That is reliable absence of a recorded row, **not** intentional absence of a dependency (DC §6 step 6, PR §6). |
| Inferred link (bundle closure, attribute inheritance) | Never stored. Computed only as a check. | Admins (WARNING) | Never evidence |

**Why a diagnostic table and not normalized placeholders.** DC §5.1 rejects ERROR records from the normalized layer, and the comparison (F-11) upholds that. But silently dropping an unresolved prerequisite edge would let a requirement rule see fewer prerequisites and return a false `VALIDATED`. `psr_unresolved_reference` keeps that gap queryable and anchored, without making it a catalog relationship. DC §4 describes only two layers, so documenting the diagnostic layer is recorded as a **clarifying amendment** (Appendix B, DC-AM-2). No contract behavior changes.

**R12 granularity.** An unresolved element of the PS capacity-parameter list rejects **that reference element**, not the PS record (Appendix B, DC-AM-4).

### 7.7 Provenance

`psr_record_source(record_table, record_id, staging_row_id, role)`, where `role` is `primary`, `group_member` (PO row groups), `duplicate` or `archetype_row` (the `PS to Archetype CFS` row that supplied `archetype_cfs_raw`). Every accepted record has at least one link. Every finding lists `staging_row_ids` and `excel_rows`. `psr_source_disposition` gives each staging row its fate. Together they answer "where did this value come from" and "what happened to this row" for every row (SH-003).

### 7.8 Field states

```ts
type FieldState =
  | { kind: "present" }                                   // implicit; not stored
  | { kind: "blank" }
  | { kind: "sentinel"; value: string }                   // meaning resolved at evaluation time
  | { kind: "unresolved_conflict"; values: { value: string; excelRows: number[] }[] }
  | { kind: "parse_error"; raw: string; format: CellFormat }
  | { kind: "out_of_enum"; value: string }                // value kept as a label
  | { kind: "fallback_header_match"; header: string };    // provenance quality, does not change reliability by itself
```

Field states are co-located JSONB (`field_states`), not a separate table. Reliability checks read them with the record. Cross-record queries ("all conflicting fields") go to findings, which are already indexed by `finding_rule_id`.

### 7.9 Other tables (all proposed)

| Group | Tables |
|---|---|
| Import | `psr_import_source_file`, `psr_import_run` (unique idempotency key, §8.9), `psr_staging_row` (insert-only; `cells` = ordered array of `{col, header, raw, cellType}` with verbatim header and cell text), `psr_staging_extra` |
| Diagnostics | `psr_validation_finding` (`severity`, `rule_id`, `basis`, `sheet`, `excel_rows[]`, `column`, `value`, `expected`, `message`, `hint` (admin), `affected_records`, `staging_row_ids[]`), `psr_source_disposition`, `psr_unresolved_reference` |
| Lookups and extras | `psr_lookup_value` (`Values` tables, read at import time), `psr_workbook_version_entry`, `psr_price_line` (illustrative, used by no Phase A rule) |
| Configuration | `psr_mapping_profile`, `psr_semantic_profile`, `psr_rule_set`, `psr_active_rule_set`, `psr_rule_binding_report` (all immutable once published; JSON body plus `sha256`) |
| Evaluation | `psr_evaluation`, `psr_evaluation_result`, `psr_evaluation_evidence`, `psr_evaluation_impact`, `psr_evaluation_scope_trace` (§13) |
| Identity | `psr_entity_link`, `psr_entity_link_validation` (§9.4). `psr_entity_continuity`, `psr_activation_history` (cross-version identity, admin-only, §13.4). |
| Security and audit | `psr_user_scope`, `psr_audit_event` (insert-only) |
| Knowledge | `kb_document`, `kb_section` (`tsvector`, heading path, anchor, slide or page, revision, `access_scope`, `status`, `environment`) |

**Integrity**

- Composite FKs `(catalog_version_id, *_id)` prevent cross-version edges, attributes and references.
- Immutability triggers: staging, diagnostics and normalized rows are immutable once their version leaves `building`. Evaluations and published configuration are always immutable. No application role has UPDATE or DELETE grants. Retention runs only through audited admin functions (§16.7).
- At most one `building` version per environment (partial unique index).
- CHECK constraints: `entity_type` in the registry, and `binding_state` consistent with `definition_id` and the size of `candidate_occurrence_ids`.

**Indexes** (validate with `EXPLAIN` on corporate-size report-only data)

- `psr_entity(catalog_version_id, entity_type, natural_key)`, trigram GIN on `display_name`, GIN on `alt_keys` and `access_scope`.
- `psr_relationship(catalog_version_id, source_entity_id, relationship_kind)` and `(catalog_version_id, target_entity_id, relationship_kind)`.
- `psr_unresolved_reference(catalog_version_id, anchor_entity_id, relationship_kind)`.
- `psr_attribute_occurrence(catalog_version_id, owner_entity_id)` and `(catalog_version_id, definition_id)`.
- `psr_record_source(record_table, record_id)`, `psr_staging_row(import_run_id, sheet_name, excel_row)`, `psr_validation_finding(import_run_id, rule_id)`.

**Schema placement.** The `public` schema with the `psr_` prefix, because PostgREST exposes `public` by default. A dedicated schema is cleaner but may need platform configuration **[U]** (V10).

### 7.10 Entity-type treatment

| Type | Source and identity | Per-type fields (profile-driven JSONB) | Notes |
|---|---|---|---|
| Bundle | `Bundle` (`Table11`), key `Bundle` | `description`, `dependency_raw` | `Dependency` stays raw (only `Aggregation` observed, `[S]`) |
| PO | `PO` (`tRFS81415`) grouped by `" Name"` (DC §6.6) | PO-level columns from `poLevelColumns`. `type_raw`, `tmf_price_type_raw`, `product_class_raw` stay raw with enum findings. | Row-level dependency columns become `po_po` edges, one per row, each with its own provenance |
| PS | `PS` (`tPS`), key `" Name"`, alt key `Product Specification.Name` | `description`, `product_manager`, `capacity_parameters` (R12 references), `archetype_cfs_raw` (`[?]`, from `PS to Archetype CFS`) | `ArcheType CFS` is never an FK (DC §1.4) |
| CFS | `CFS` (`ExternalData_1`, or header-row fallback) | `code_name`, `catalog_name`, `domain`, `category`, `to_inventory`, responsibles | `Depends On` / `Decomposition` are edges or sentinels. `multiValuedReferenceColumns` is empty by default (L2). |
| RFS | Derived from distinct `RFS Attributes.RFS Name` (L1) | `domain` (consolidated; conflicting → `unresolved_conflict`) | `identity_source='derived_from_rfs_attributes'`. An RFS named by `Decomposition` with no attribute rows becomes an unresolved reference. |
| Attributes | §7.5 | Occurrence fields from the profile. `type_raw` is `[?]`. | `Values` lists split on `;`. `[?]` columns are never used to parse `Values` (DC §1.4). |
| Relationship types | `relation_type_raw` verbatim | — | Meanings (`Dependency`, `Composition`, `Aggregation`) are semantic-profile interpretations |
| Cardinalities | `{raw, lo, hi, unbounded}` from the profile grammar. Allowed set read from `tCardinalities`. | — | Unparseable → bounds NULL, `parse_error`, WARNING (DC §5.3) |
| Source records | `psr_staging_row` and `psr_record_source` | — | Citations always resolve to sheet and `excel_row` |
| Version identifiers | `psr_catalog_version` (internal id, workbook label, file hash, profile hashes, importer version) | — | §13.1 |


---

## 8. Excel Ingestion, Validation, and Snapshot Lifecycle

### 8.1 Pipeline

```mermaid
flowchart LR
  R[1 Receive + security checks] --> D[2 Discover tables + names]
  D -->|FATAL| F[Run failed: no version]
  D --> H[3 Header match: exact, then fallback = WARNING]
  H -->|missing required header = FATAL| F
  H --> S[4 Raw staging: every non-blank row]
  S --> N[5 Cell normalization]
  N --> P1[6a Pass 1 masters]
  P1 --> P2[6b Pass 2 edges, attributes, references]
  P2 --> V[7 Post-load checks + findings]
  V --> M{mode}
  M -->|report_only| RO[Run + findings only]
  M -->|full| B[8 Persist version: building → validated]
  B --> G[9 Publication gate]
  G -->|explicit admin action| A[10 Atomic activation]
  A --> RB[11 Rollback = repoint]
```

`runImport(bytes, mappingProfile, options) → ImportResult` is a **pure function** covering steps 2 to 7. The Import Service wraps it with receipt (step 1), persistence (step 8) and activation (steps 9 to 11). The same function runs in unit tests, in report-only mode on the corporate file and on the server.

### 8.2 Step 1: receipt and security checks

- **Who:** `psr.catalog.admin` only, enforced in the server function and again in every write function.
- **Where:** the server parses the exact uploaded bytes. A client preview may exist but has no authority (B ADR-06).
- **Transport:** upload to private object storage under a signed, single-use token. The server reads the bytes itself, computes `sha256` and records `psr_import_source_file`.
- **Checks before parsing:** maximum file size (configurable; default 20 MB); a ZIP central directory with a maximum entry count, maximum total uncompressed size and maximum compression ratio (zip-bomb guard); required OOXML content types. **Reject** `.xlsm`, encrypted packages, external relationship targets and `vbaProject.bin`. XML parsing with DTDs and external entities disabled. Bounded string lengths per cell.
- **Never executed:** macros, formulas (cached values only), data connections, external links.
- **Environment check:** `mappingProfile.environment === APP_ENVIRONMENT`.

### 8.3 Step 2: discovery and the workbook-reader decision

DC §6.1 requires discovery of 14 sheets, 16 table names and the sheet-scoped hidden name `ExternalData_1`, with table refs read dynamically.

**Do not assume that `xlsx` 0.18.5 supports this.** Whether SheetJS CE exposes table (ListObject) definitions from `xl/tables/*.xml` is unverified. The npm-published version also has published advisories (B §7.12). The workbook contains real tables (verified with an independent reader during consolidation: `Table11`, `Table10`, `tRFS81415`, `Table8136`, `tPOPS`, `tPS`, `Table813`, `Table7`, `tRFSA`, and seven tables on `Values`).

**Decision (ADR-05):** a `WorkbookReader` port.

```ts
interface WorkbookReader {
  open(bytes: Uint8Array, limits: ReaderLimits): WorkbookHandle | ReaderFailure;
}
interface WorkbookHandle {
  sheets(): { name: string; state: "visible" | "hidden" | "veryHidden" }[];
  tables(): { name: string; sheet: string; ref: string; headerRowCount: number; columns: string[] }[];
  definedNames(): { name: string; scopeSheet: string | null; hidden: boolean; refersTo: string }[];
  cells(sheet: string, range: string): CellGrid;          // cached values only, typed (s, n, b, d, e, inlineStr)
  mergedRanges(sheet: string): string[];
}
```

**Phase 0 spike acceptance criteria.** The selected adapter, either a direct OOXML reader (zip plus XML) or a maintained library that exposes tables, must:

1. list all 16 tables with refs and column names, and `ExternalData_1` with its sheet scope; report a missing or unusable defined name as data (not an exception), so that the CFS fallback below can be exercised;
2. return header strings verbatim, including leading spaces (`" Name"`), the embedded newline in the PS capacity header and the misspelling `" Atrribute related"`;
3. return cached values (for example `Pricing!J6 = 150`) without evaluating formulas;
4. report merged ranges on `Pricing`;
5. handle shared strings, inline strings, booleans, numbers, dates (Excel serials) and blank rows inside tables;
6. enforce the limits in §8.2 against a mutated corpus (oversized, deep nesting, bomb ratio);
7. run inside the target runtime: no Node-only APIs if the deployment is Workers (V10);
8. parse a synthetic workbook scaled to about 5,000 rows within the measured runtime budget.

If no candidate satisfies 1 to 7, the direct OOXML adapter is built. Its scope is limited to the parts listed in the port.

**Discovery outcomes**

1. A missing required sheet is **FATAL**. So is a missing required table or defined name **for which the mapping profile declares no fallback**, and a table on the wrong sheet. Extra sheets or tables are INFO.
2. **CFS container (the only container with an authorized fallback in `synthetic-v30`).** The profile declares a primary container `{kind: "definedName", name: "ExternalData_1", sheetScoped: true}` and an explicit fallback `{kind: "headerRow", headerRow: 1, toLastNonEmptyRow: true}`. The fallback is the "row 1 to the last non-empty row" read documented in DC §1.2. `ExternalData_1` is a leftover of a removed data connection (L8), so its absence is plausible in other workbooks.
   - **Primary usable:** the name exists, is scoped to the `CFS` sheet, refers to a single contiguous range on that sheet, and that range's first row yields every required CFS header (§8.4). Use it. No finding.
   - **Primary unavailable or unusable:** the name is absent, has another scope or sheet, has a broken reference (`#REF!`), or its range lacks the required headers. Attempt the fallback. If the `CFS` sheet exists and row 1 yields every required header, continue with a **WARNING** (`container.fallback_used`, naming the reason the primary was unusable).
   - **Both fail:** **FATAL** (`container.not_discoverable`). Nothing is committed.
3. **No generalization.** A fallback exists only where the mapping profile declares it for that container. The default is none. Adding one to another container is a reviewed profile change justified by the data contract. The importer never infers a fallback from sheet position, the first sheet or the used range unless the profile authorizes it explicitly.
4. `Version` uses its primary container `{kind: "headerRow", headerRow: 4}` over `B4:E4` (DC §1.2; this is its contract definition, not a fallback). `Pricing` uses a layout reader (DC §1.2, §6.7).

### 8.4 Step 3: headers

Exact match against the profile's verbatim header. On failure, normalized match (strip, collapse whitespace including `\n`, casefold), reported as a WARNING (`header.fallback_match`) with a `fallback_header_match` provenance flag on affected fields. A missing required header is FATAL. Matching by position alone never happens. Unknown extra columns are INFO and kept in staging.

### 8.5 Step 4: raw staging

Every non-blank row inside a container is written to `psr_staging_row` **before** normalization. The cells are an ordered array with verbatim headers and raw text. Cells outside containers (`PO Attributes!L1`, `PS Attributes!P1:S1`, `Values!P1:P6`) are written to `psr_staging_extra` as INFO. Staging is never deduplicated or corrected. In report-only mode, staging and findings are kept for triage and visible only to admins.

### 8.6 Step 5: cell normalization

As DC §6.4: text stripped and whitespace collapsed with case kept; `list` split on `;` and stripped; `int` from int or integral float; cardinality per the profile grammar with the allowed set read from `tCardinalities`; Yes/No per profile variants (otherwise NULL boolean, raw kept, WARNING); dates from serial or datetime; enumerated and `[?]` columns keep the raw string, and coded values are derived beside it, never in its place. A numeric cardinality `1` becomes the text `"1"`.

### 8.7 Step 6: normalization and reference resolution

**Pass 1 (masters).** Bundle, PO (grouped, DC §6.6), PS, CFS, RFS (derived), lookups.

- Master names duplicated with **different** content: ERROR on every copy. All copies are rejected (disposition `rejected`). References to that name become `ambiguous_duplicate_master` unresolved references.
- Exact duplicate master rows: one record, WARNING.
- PO-level conflicts: NULL plus `unresolved_conflict` with each value and its rows, and one WARNING `po.level_conflict` per PO and column. This applies to `Unique Identifier` as well. The PO stays keyed by name.

**Pass 2 (edges, attributes, references).** Each FK resolves against **its configured target set**, per type (C-14):

| Result | Action |
|---|---|
| Exactly one match | Accepted `psr_relationship` edge |
| No match | ERROR `fk.unresolved`. Row rejected from the catalog. A `psr_unresolved_reference` is anchored to the resolved endpoint, if any. A case-insensitive near-match is stored as an admin **hint** and as `suspected_anchor_ids`, never as a resolution (P1). |
| Several matches in a polymorphic target set | ERROR `fk.ambiguous` (comparison D3). Handled the same way, with state `ambiguous`. |
| Configured sentinel in a sentinel-enabled column | `field_states` sentinel on the owner. No edge. |
| Blank optional FK | No edge |
| Blank required FK | ERROR (missing FK value). Row rejected. Unresolved reference anchored where possible. |

Attribute rows resolve their owner the same way. An attribute row whose owner does not resolve is rejected (staging plus disposition plus finding). It becomes an **orphan** unresolved reference of kind `attribute_owner`, because nothing accepted can anchor it.

Then the **attribute-definition registry** is built (§7.5): group PS occurrences by API name, compute consistency per §3.4 fields, and resolve R10 and R12 references to definitions with candidate occurrences.

### 8.8 Step 7: post-load checks and findings

Cycle and self-reference detection on R2 and R7. Coverage (§3.1). Bundle closure (§3.3). Attribute inheritance and coherence (§3.4). Min/Max/Default (§5.3). Composition ⇔ `Orderable individually` (§7.1.3). Type ↔ TMF mapping. Duplicate relationship and attribute keys. Names repeated across types. All of these are **WARNING by default** and configurable per `rule_id` in the mapping profile. FATAL and structural ERROR rules cannot be downgraded: profile validation rejects such an override (DC §5.1).

The finding record matches DC §6.9: `severity, rule_id, sheet, excel_row(s), column, value, expected, message`, plus `basis`, `affected_records` and `staging_row_ids`. Export to JSON and CSV with totals per rule and a pass/fail summary.

**Import validation never produces an evaluation outcome.** A successful import carries no compatibility verdict (PR §7).

### 8.9 Step 8: snapshot persistence, idempotency and concurrency

- **Idempotency key:** `(environment, source_sha256, mapping_profile_sha256, importer_version, mode)`, enforced by a unique index on `psr_import_run` for non-failed runs. A repeated request returns the existing run (BS-10).
- **Building:** normalized rows are written in batches under a `building` version through `psr_write_normalized_batch`. RLS hides `building` versions from everyone except `psr.catalog.admin`.
- **At most one `building` version per environment.** A second full import waits or fails fast with `PSR_E_IMPORT_IN_PROGRESS`.
- **Finalize:** `psr_finalize_version` recomputes totals, writes the content hash of the normalized payload (determinism check) and sets `validated`.
- **Crash recovery:** a cleanup function marks `building` versions older than a timeout as `rejected`. The active pointer is never affected.

### 8.10 Steps 9 to 11: publication gate, activation and rollback

**Gate.** Activation requires `status ∈ {validated, superseded, retained_inactive}`, zero FATAL findings, zero findings from the profile's `blockingFindingRules` (default empty, because A-01 requires that unrelated usable records stay available), `environment` equal to `APP_ENVIRONMENT`, and a **rule-binding report** computed against this version for the active rule set (§10.9). Binding breakage is shown as a warning, not a blocker.

**Activation** goes through `psr_activate_catalog_version(version_id, expected_current_id, note)`:

1. check `psr.catalog.activate`;
2. lock the environment's pointer row;
3. compare and swap against `expected_current_id`, so two admins cannot silently overwrite each other;
4. check the gate;
5. update the pointer and the statuses in one transaction;
6. append `psr_activation_history`, write the `psr_entity_continuity` rows from the previously active version (§13.4), then trigger crosswalk revalidation for the new version (§9.4);
7. write an audit event.

Readers see either the old version or the new one, never a mixture.

**Rollback** is activation of a previous version. Evaluations stay pinned to the version they used.

**Report-only mode** writes the run, staging and findings, and no catalog version. It is mandatory as the first corporate step (DC §8; B-01).

**Diff view** (counts, added and removed keys, findings delta) is **deferred** past Phase A (F-12). The data needed for it is retained.

### 8.11 Configuration artifacts

| Artifact | Owner | Contents | Approval |
|---|---|---|---|
| **Mapping profile** | Data owners and engineering | Sheets and containers; verbatim headers; formats; `required` (`key`/`fk`/`yes`/`no`/`cond`); `basis`; FK target sets; enum bindings; sentinel set and enabled columns; `poLevelColumns`; RFS identity strategy; cardinality grammar; Yes/No variants; `multiValuedReferenceColumns`; severity overrides for configurable rules; `blockingFindingRules`; scope-derivation policy reference | Code review. Corporate changes reviewed with data owners. |
| **Semantic profile** | PSR SMEs | Interpretations: sentinel meaning per column, relation direction, multi-row combination (AND/OR), relation-type meaning, `[?]` column meaning, impact propagation, attribute-source binding. Each has `status ∈ {approved, approved_for_synthetic, proposed, rejected}`, approver, date and evidence reference. | Approval metadata in the file (Phase A). SME sign-off for corporate (B-02). |
| **Rule set** | Rule owners | Rule instances, compatibility declarations, approvals | §10.10 |

```ts
interface MappingProfile {
  profileId: string; profileVersion: string;               // semver; major = structural compatibility
  environment: "synthetic" | "corporate";
  sheets: Record<SheetKey, SheetMapping>;
  poLevelColumns: FieldKey[];
  rfsIdentity: { strategy: "derivedFromSheet"; sheet: SheetKey; column: FieldKey }
             | { strategy: "masterSheet"; sheet: SheetKey; keyColumn: FieldKey };
  cardinality: { pattern: string; unboundedTokens: string[]; allowedFromLookup?: LookupRef };
  yesNo: { trueValues: string[]; falseValues: string[] };
  sentinels: { value: string; columns: QualifiedColumn[] }[];  // meanings live in the semantic profile
  multiValuedReferenceColumns: QualifiedColumn[];              // default []
  severityOverrides: Partial<Record<ConfigurableRuleId, "ERROR" | "WARNING" | "INFO" | "OFF">>;
  blockingFindingRules: FindingRuleId[];
  scopePolicy: { id: string; version: string };
}

interface Interpretation {
  id: string;                                             // "cfs.decomposition.sentinel.not_required"
  subject:
    | { kind: "sentinel"; column: QualifiedColumn; sentinel: string }
    | { kind: "relationDirection"; relationship: RelationshipKind }
    | { kind: "multiRowCombination"; relationship: RelationshipKind }
    | { kind: "relationTypeValue"; column: QualifiedColumn; value: string }
    | { kind: "columnMeaning"; column: QualifiedColumn }
    | { kind: "impactPropagation"; relationship: RelationshipKind; direction: "stored" | "reverse" }
    | { kind: "attributeSourceBinding"; mode: "single_occurrence" | "contextual" }
    | { kind: "identityKey"; entityType: EntityType; altKey: string };       // cross-version identity (§13.4)
  meaning: string;                                        // machine key, e.g. "intentional_absence", "conjunctive"
  status: "approved" | "approved_for_synthetic" | "proposed" | "rejected";
  approvedBy?: string; approvedAt?: string; evidenceRef?: string;
}
```

An interpretation counts as approved in `synthetic` when its status is `approved` or `approved_for_synthetic`. In `corporate` it counts only when its status is `approved`. Profile loading **rejects** a corporate profile that contains `approved_for_synthetic`.

---

## 9. Catalog Query, Identity Resolution, and Provenance

### 9.1 One query interface, three separated concerns

The **Catalog Query Service** is the only read path to PSR catalog data for exploration, the assistant, evaluation, evidence navigation, traversal and impact. It separates:

1. **Correctness** (what the workbook records): the immutable `CatalogVersion` produced by import.
2. **Visibility** (what this principal may see): a `CatalogView` built from user-scoped reads under RLS, plus completeness flags.
3. **Interpretation** (what values mean): the semantic profile applied by consumers (engine and assistant), never baked into the view.

```ts
interface CatalogQueryService {
  openView(principal: Principal, req: {
    version: "active" | { catalogVersionId: number };     // pinned non-active versions: admins only
    purpose: "browse" | "assistant" | "evaluation";
  }): Promise<CatalogView | { kind: "unavailable"; reason: "NO_ACTIVE_VERSION" | "VERSION_NOT_VISIBLE" | "BACKEND_ERROR" }>;
}

interface CatalogView {
  readonly version: CatalogVersionInfo;                   // id, label, environment, profile hashes
  readonly authzFingerprint: string;                      // §12.8; never shown to users
  findEntities(q: { text: string; types?: EntityType[]; limit: number }): EntityCandidate[];
  getEntity(id: EntityId): EntityRecord | null;            // null = not found OR not visible (indistinguishable)
  getByKey(type: EntityType, naturalKey: string): EntityRecord | null;
  getByAltKey(type: EntityType, altKey: string, value: string): EntityRecord | null;
  relationshipSet(id: EntityId, kind: RelationshipKind, orientation: "outgoing" | "incoming"): RelationshipSet;
  attributes(id: EntityId): AttributeOccurrenceRecord[];
  attributeReferences(occurrenceId: number): AttributeReferenceRecord[];
  definition(definitionId: number): AttributeDefinitionRecord | null;
  traverse(spec: TraversalSpec): TraversalResult;          // §10.11
  fieldBasis(column: QualifiedColumn): Basis;              // W / S / ?
}

interface RelationshipSet {
  edges: EdgeRecord[];                                    // visible, accepted edges
  gaps: GapRecord[];                                      // visible unresolved/ambiguous references anchored here (sanitized)
  sentinel: { value: string } | null;                     // when the reference column holds a sentinel
  completeness: "complete" | "incomplete" | "unknown";     // §12.6; never more detail than this
  catalogLevelGap: boolean;                               // orphan references of this kind exist (§7.6)
  provenance: SourceRowRef[];
}
```

Every record carries `SourceRowRef { catalogVersionId, workbookVersionLabel, sheet, container, excelRow, stagingRowId }` and, per field, the `basis` tag, so consumers can say "recorded fact", "synthetic convention" or "unconfirmed meaning" (KA-003).

### 9.2 Snapshot loading

For a (principal, version, purpose):

1. Query visible entities, edges, occurrences, definitions, references and the sanitized gap projection through the user-scoped client. RLS filters everything.
2. Call `psr_scope_completeness(version_id, request)` (§12.6), which returns only booleans per (visible entity, relationship kind) and per catalog-level kind.
3. Assemble an immutable `CatalogSnapshot` in memory (pure `catalog/snapshot.ts`).
4. Cache per §12.8.

Corporate scale is assumed to stay in the low thousands of rows per version (about 4,225 in the original workbook, VR §2). This is **verified by measurement** on report-only corporate data before B4 (X-5). If it fails, the view switches to on-demand queries behind the same interface.

### 9.3 Provenance and citations

| Citation kind | Fields | Produced for |
|---|---|---|
| `workbook_record` | `catalogVersionId`, `workbookVersionLabel`, `sheet`, `excelRow`, `container`, `recordTable`, `recordId`, `field?`, `basis` | PSR facts |
| `app_catalog_record` | `table`, `recordId`, `field?`, `observedUpdatedAt`, `observedAt` | Existing-catalog facts (§11.3) |
| `document_section` | `documentKey`, `title`, `revision`, `headingPath`, `anchor`, `slide?`, `page?`, `status` | Approved or development documents |
| `evaluation` | `evaluationId`, `ruleId`, `ruleSetVersion`, `resultOrdinal` | Evaluation explanations |
| `navigation` | `navigationEntryId` | "Where to view it" |

Citations are created **only on the server** from records retrieved in the current request, and are referenced by opaque per-turn handles (§11.6). A citation is re-authorized when it is rendered (SH-001).

### 9.4 Crosswalk to existing catalog items (NEW-05)

**Purpose.** It exists only for navigation (open the existing item view), for resolving `SolutionBundle` ids to PSR entities, and for showing existing-catalog facts beside PSR facts. **A link is never evidence for an evaluation outcome.**

**`psr_entity_link`**

| Column | Notes |
|---|---|
| `id`, `environment` | |
| `psr_entity_type`, `psr_natural_key` | The PSR identity at confirmation |
| `psr_identity_fingerprint` | Hash of the configured identity fields at confirmation: alt keys where present (PO `Unique Identifier`, PS `Product Specification.Name`, CFS `CFS Code Name` and `CFS Catalog Name`) plus the profile's `identityFields` for name-only types (Bundle, RFS) |
| `confirmed_in_catalog_version_id` | |
| `catalog_item_id` | Existing app id |
| `catalog_item_fingerprint` | Hash of the observed `name`, `layer`, `kind` at confirmation, read under the confirmer's RLS |
| `match_basis` | `manual`, `exact_name_candidate`, `alias_candidate` (how the candidate was proposed) |
| `status` | `candidate`, `confirmed`, `rejected`, `retired` |
| `identity_assurance` | `alt_key` or `name_only` |
| `confirmed_by`, `confirmed_at`, `review_note` | |

**`psr_entity_link_validation(link_id, catalog_version_id, state, checked_at, details)`**, where `state` is one of:

| State | Condition | Usable? |
|---|---|---|
| `valid` | Exactly one accepted entity of that type with that natural key exists in the version, **and** its current identity fingerprint equals the confirmed one | Yes |
| `psr_target_missing` | No entity with that key | No |
| `psr_identity_changed` | The key exists but the identity fingerprint differs (possible reuse of a name) | No. Needs re-confirmation. |
| `psr_rename_candidate` | The key is missing, but an entity with the same alt key exists under a new name | No. Proposed for re-confirmation only (P1). |
| `superseded_by_reconfirmation` | A newer confirmation exists | No |

**At use time** (navigation and resolution), the app side is checked as well: the `catalog_items` row must be readable by the **current** user under existing RLS, and its observed fingerprint must equal `catalog_item_fingerprint`. Otherwise the state is `app_item_changed` or `app_item_unavailable`, and the link is not used. A user who cannot read the app item gets no hint that a link exists.

**Rules**

- Validation runs on every activation for all `confirmed` links, and on demand.
- A link that is `valid` in version *N* is **not** assumed valid in *N+1*. It is revalidated.
- **Carry-forward** happens only when the identity fingerprint is unchanged **and** the cross-version continuity record for the entity is `continued` (§13.4). The two mechanisms stay distinct: continuity relates PSR versions to each other, while the crosswalk relates PSR entities to `catalog_items`. For `name_only` types, an environment policy `crosswalkPolicy.nameOnly` can require re-confirmation on every version (recommended for corporate, OD-14).
- Name or alias similarity proposes `candidate` links for human review only. Candidates are never used.
- Phase A seeds confirmations in `config/psr/synthetic/crosswalk-seed.json`, with reviewer metadata, against a synthetic app-catalog fixture. The admin screen is deferred (F-12).
- Navigation uses only `valid` links that the current user can read.

### 9.5 Component identity resolution (F-05, F-21)

```ts
type ComponentRef =
  | { kind: "psr_entity"; entityId: number }
  | { kind: "psr_key"; entityType: EntityType; naturalKey: string }
  | { kind: "psr_alt_key"; entityType: EntityType; altKey: string; value: string }
  | { kind: "app_catalog_item"; catalogItemId: string }          // from SolutionBundle
  | { kind: "free_text"; text: string; entityType?: EntityType };

type ResolutionItem =
  | { ref: ComponentRef; status: "resolved"; entity: EntityCandidate; basis: ResolutionBasis; source: SourceRowRef }
  | { ref: ComponentRef; status: "ambiguous"; candidates: EntityCandidate[] }      // visible candidates only
  | { ref: ComponentRef; status: "not_found" }                                    // includes not visible
  | { ref: ComponentRef; status: "no_valid_crosswalk"; suggestions: EntityCandidate[] }; // suggestions are never auto-applied

type ResolutionBasis = "psr_id" | "natural_key" | "alt_key" | "valid_crosswalk" | "explicit_user_selection";
```

**Workflow**

1. `psrResolveComponents(refs, version)` resolves each reference in the **scoped** view:
   - `psr_entity`, `psr_key` and `psr_alt_key` are exact and per type;
   - `app_catalog_item` uses **only** a `valid` crosswalk link (§9.4);
   - `free_text` gives candidates only (exact key, alt key, then trigram), never `resolved` unless there is exactly one exact-key match of the requested type.
2. The `ResolutionStep` UI shows every item with its sheet and row. For each unresolved, ambiguous or uncrosswalked item, the user must choose: **pick** a visible candidate, **search** the PSR catalog explicitly (the result is `explicit_user_selection`), **remove** the reference, or **keep it as unresolved**.
3. `psrSubmitEvaluation` re-runs resolution on the server (the client's resolved state is never trusted), applies the user's decisions, verifies that every chosen entity is visible and of the expected type, and builds a `SubmissionView`:

```ts
interface SubmissionView {
  components: { entityId: number; entityType: EntityType; quantity?: number; selectedValues?: Record<string, string>;
                basis: ResolutionBasis }[];
  unresolvedKept: ComponentRef[];                         // kept as unresolved by the user
  completeness: "complete" | "incomplete";                // complete ⇔ unresolvedKept is empty
}
```

**Submission completeness** is what the omission conditions read (§10.6). An unresolved reference kept in the submission might identify a required component, so any omission-based conclusion becomes unreliable. Presence-based conclusions (component X **is** submitted) stay reliable, because they rest on resolved components only. When the user removes the unresolved references, the submission is complete again.

Out-of-scope references resolve to `not_found`, exactly like truly missing ones. This keeps SH-001: the user cannot tell the difference.

### 9.6 Existing-catalog source adapter (F-03)

```ts
interface AppCatalogSource {
  findItems(principal: Principal, q: { text: string; limit: number }): Promise<AppCatalogCandidate[]>;
  getItem(principal: Principal, id: string): Promise<AppCatalogRecord | null>;   // null = not found or not readable
  getItemFacts(principal: Principal, id: string, facets: ("status" | "owner" | "aliases" | "evidence" | "attributes" | "statusHistory")[]):
    Promise<AppCatalogFacts | null>;
}
interface AppCatalogRecord {
  id: string; name: string; layer: string | null; kind: string | null; status: string | null;
  owner: string | null; aliases: string[]; updatedAt: string | null;
  citation: { kind: "app_catalog_record"; table: "catalog_items"; recordId: string; observedUpdatedAt: string | null };
}
```

- **Reads with the user's JWT**, so the existing RLS applies. It never writes. There is no service role.
- **Separate basis label:** "application catalog record". It is never merged into PSR facts and never used as evaluation evidence.
- **Cross-catalog statements** (for example "this PSR PO corresponds to app item X, whose status is …") are made only through a `valid` crosswalk link. Otherwise the two facts are shown as separate, unlinked sources, or not combined at all.
- **Phase A:** the adapter is backed by a **synthetic fixture** that follows the field names observed in the surviving client queries (§2.1). The fixture is labelled synthetic and contains no copied corporate values. **Phase B1:** bound to the real tables after V3 and V4. The table schema and RLS are **[U]**.
- **One assistant.** The UI exposes a single assistant (`askPsrAssistant`), which uses both sources. The old `askAssistant` stays only as a flagged fallback until V1 confirms its retirement or reuse of its provider binding (§18.3).


---

## 10. Solution Feedback Engine

### 10.1 Principles

1. **Pure and deterministic.** `evaluate(ctx) → EvaluationReport`. No I/O, clock or randomness. `evaluatedAt` is injected. Every collection is sorted by stable keys before use.
2. **Per (rule, subject, evaluated state) outcomes**, derived only from that rule's declared inputs (DC §5.5 item 3).
3. **Outcome class is structural.** A prohibition can never yield `VALIDATED` (F-02).
4. **Reliability is decided per condition**, not per rule. Each condition reads declared inputs and reports `satisfied`, `violated` or `unknown` (BS-1).
5. **Positive conclusions need complete positive evidence.** That covers data quality, interpretation, completeness in scope and submission completeness (F-01, F-21).
6. **Negative conclusions need a reliably established violation.** A violation found among unreliable siblings is enough only when the approved combination semantics make it independent (BS-1).
7. **Applicability is an input.** "Cannot tell whether the rule applies" is `UNDETERMINED`, never a silent omission (BS-4).
8. **Broken configuration is visible** (`RULE_BINDING_INVALID`), never `NO_APPLICABLE_RULE` (BS-2).
9. **No inference.** No inferred link, default value or invented rule. No `VALIDATED` from the absence of a conflict (DC §5.5 items 2 and 4).
10. **The LLM is downstream** and has no write path (C-10).

### 10.2 Outcome classes and allowed outcomes

| Class | Meaning | Allowed outcomes | Preconditions for `VALIDATED` | Preconditions for `INCOMPATIBLE` |
|---|---|---|---|---|
| `POSITIVE_SUPPORT` | The rule states a narrow positive conclusion (for example "every recorded Dependency target of PO X is in the submission") and can establish it from evidence. It may also have a violation path. | `VALIDATED`, `INCOMPATIBLE` (only if the template declares a violation path), `UNDETERMINED` | At least one support condition. **Every** support condition `satisfied`. Every `VALIDATED`-path interpretation approved for the environment. Completeness of every read set `complete`. | At least one violation condition `violated` with reliable inputs, and the `INCOMPATIBLE`-path interpretations approved. If any other condition is `unknown`, the template must declare `violationIndependence: "conjunctive"`, and the conjunctive interpretation must be approved. |
| `PROHIBITION` | The rule states that something must not occur (for example "A and B must not coexist") | `INCOMPATIBLE`, `UNDETERMINED` | **Never** | As above |

A prohibition rule that finds no violation returns `UNDETERMINED` with `NO_VIOLATION_DETECTED`. The rendered text says "No prohibited combination was detected. This does not establish compatibility." This is informative but not definitive. It means the rule applied, so the component does not also get `NO_APPLICABLE_RULE`.

**A rule result never becomes a whole-solution approval.** `VALIDATED` is always rendered as "Evaluation outcome: VALIDATED — *for the scope:* ⟨rule conclusion⟩", next to the rule id, the rule-set version and the synthetic label where applicable. The lifecycle `validated` label is a different thing and is never touched (PR §6).

**Enforcement at three levels:**

1. **Type level:** `PredicateDecision<"PROHIBITION">` has no `VALIDATED` member.
2. **Publication level:** the validator rejects a template or instance whose declared `allowedOutcomes` is not a subset of its class's outcomes, a positive-support template without a support condition, and a rule without a `conclusion` (positive support) or `violationStatement` (any violation path).
3. **Runtime level:** the engine asserts `outcome ∈ allowedOutcomes`. A breach becomes `UNDETERMINED`/`RULE_NOT_ESTABLISHED` and is logged at error level.

Golden tests cover all three (§17).

### 10.3 Evaluation submission contract

```ts
type EvaluationKind = "combination" | "change";

interface EvaluationSubmission {
  kind: EvaluationKind;
  catalogVersionId: number;              // pinned at resolution; must equal a visible version
  ruleSetRef?: { ruleSetId: string };    // default: active for environment
  // combination:
  components?: SubmittedComponent[];
  unresolvedKept?: ComponentRef[];
  // change (§10.13):
  before?: { components: SubmittedComponent[]; unresolvedKept: ComponentRef[] };
  after?:  { components: SubmittedComponent[]; unresolvedKept: ComponentRef[] };
  includeImpact: boolean;
  mode: "record" | "preview";            // preview is not persisted and not citable
}
interface SubmittedComponent {
  ref: ComponentRef;                     // re-resolved on the server
  decision?: { kind: "use_entity"; entityId: number };   // user choice for ambiguous / explicit selection
  quantity?: number;                     // integer ≥ 0
  selectedValues?: Record<string, string>;               // attribute label → value
}
```

The server re-resolves every reference (§9.5), builds the `SubmissionView` or views, pins the catalog version, rule set, semantic profile and engine version, and invokes the engine.

### 10.4 Rule model: templates and instances

```ts
type Outcome = "VALIDATED" | "INCOMPATIBLE" | "UNDETERMINED";
type OutcomeClass = "POSITIVE_SUPPORT" | "PROHIBITION";
type EvaluatedState = "after" | "before" | "delta";

interface RuleTemplate<P, C extends OutcomeClass> {
  templateId: string;                       // "requires_related_in_submission"
  templateVersion: string;                  // semver, released with the engine
  outcomeClass: C;
  allowedOutcomes: readonly AllowedOutcome<C>[];
  hasViolationPath: boolean;
  violationIndependence: "none" | "conjunctive";   // "conjunctive" requires an approved multiRowCombination interpretation
  evaluates: readonly EvaluatedState[];     // Phase A templates: ["after"]
  paramsSchema: z.ZodType<P>;
  bindings(params: P): BindingDeclaration[];                        // static: fields, kinds, entity refs, lookups
  interpretations(params: P): { all: InterpretationRef[]; validatedPath: InterpretationRef[]; incompatiblePath: InterpretationRef[] };
  // Called ONLY when the rule's binding is valid (§10.8). Bound rule-owned refs are passed in; RESOLVED components only; deterministic order.
  candidateSubjects(params: P, bound: BoundRefs, s: SubmissionStateView): Subject[];
  // Called ONLY when the binding is broken. Must use binding-independent parameters (e.g. subjectType) and the refs that DID bind.
  // Returns the subjects that can be identified safely, and the entity types whose possible subjects cannot be identified.
  // Never fabricates a subject.
  bindingSafeScope(params: P, binding: RuleBinding, s: SubmissionStateView):
    { subjects: Subject[]; undiscoverableTypes: EntityType[] };
  declarations(params: P, subject: Subject): InputDeclaration[];     // everything the rule may read
  applicability(params: P, subject: Subject, acc: EvidenceAccessor): Applicability;
  conditions(params: P, subject: Subject, acc: EvidenceAccessor): ConditionResult[];
}

type Applicability =
  | { kind: "applies"; evidence: EvidenceRef[] }
  | { kind: "not_applicable"; evidence: EvidenceRef[] }               // reliably not applicable
  | { kind: "unknown"; unreliable: UnreliableInput[] };

interface ConditionResult {
  conditionId: string;                      // stable, e.g. "target_present:edge:812"
  role: "support" | "violation" | "support_and_violation";
  status: "satisfied" | "violated" | "unknown";
  statement: RenderableText;                // structured; rendered with authorization (§13.4)
  evidence: EvidenceRef[];
  unreliable?: UnreliableInput[];           // present when status = unknown
}
```

**Rule instance (declarative data, in a rule set):**

```jsonc
{
  "ruleId": "SYN-PO-PREREQ-001",
  "ruleVersion": 1,
  "templateId": "requires_related_in_submission",
  "templateVersion": "1.x",
  "outcomeClass": "POSITIVE_SUPPORT",                  // must equal the template's class
  "params": { "subjectType": "product_offering", "relationship": "po_po", "orientation": "outgoing",
              "relationTypeValues": ["Dependency"] },
  "conclusion": "Every PO recorded as a Dependency target of the subject PO is included in the submission.",
  "violationStatement": "A PO recorded as a Dependency target of the subject PO is omitted from the submission.",
  "scopeStatement": "Applies to each submitted PO that records at least one PO→PO Dependency row.",
  "interpretations": {
    "all": ["po_po.direction.source_requires_target", "po_po.relation_type.Dependency"],
    "incompatiblePath": ["po_po.combination.conjunctive"]
  },
  "reviewerPath": { "kind": "role", "role": "psr_team", "label": "P-S-R team review" },
  "owner": "synthetic-demo",
  "synthetic": true
}
```

### 10.5 Input declarations and the evidence accessor

```ts
type InputDeclaration =
  | { kind: "entity"; ref: EntityRefOrRuleRef }
  | { kind: "field"; ref: EntityRefOrRuleRef; field: QualifiedField; acceptOpenValues?: boolean }
  | { kind: "relationshipSet"; ref: EntityRefOrRuleRef; relationship: RelationshipKind; orientation: "outgoing" | "incoming" }
  | { kind: "attributeOccurrences"; ref: EntityRefOrRuleRef; ownerKind: "po" | "ps" | "rfs"; label?: string }
  | { kind: "attributeDefinitionLink"; referenceId: number }        // definition-level (NEW-03)
  | { kind: "attributeOccurrenceLink"; referenceId: number }        // occurrence-level (NEW-03)
  | { kind: "submissionPresence"; entity: EntityRefOrRuleRef }      // positive: is X submitted?
  | { kind: "submissionAbsence"; entity: EntityRefOrRuleRef }       // omission: is X reliably NOT submitted?
  | { kind: "submissionValue"; component: EntityRefOrRuleRef; key: "quantity" | `value:${string}` }
  | { kind: "lookup"; table: string; column: string };

type EntityRefOrRuleRef =
  | { kind: "subject" } | { kind: "entity"; entityId: number }
  | { kind: "ruleOwned"; bindingKey: string };                      // bound per version by the binding report
```

The `EvidenceAccessor` is the only way templates read data. It materializes each declaration together with its **reliability verdict** (§10.6). Reading anything that is not declared throws `UndeclaredInputAccess`. That is a programming error caught by tests. It guarantees that the recorded inputs are exactly the inputs used, and that independence holds by construction.

### 10.6 Condition-level reliability and evidence sufficiency

The accessor returns `{ value, reliable: true }` or `{ reliable: false, reason, internalCause, evidence }`:

| Input situation | Reliable? | Public reason | Internal cause (admin only) |
|---|---|---|---|
| Field `present`, approved meaning (or `[W]`/non-interpreted) | Yes | — | — |
| Field `blank` where the rule requires a value | No | `REQUIRED_INPUT_MISSING` | — |
| `unresolved_conflict` (for example a PO-level conflict) | No | `REQUIRED_INPUT_CONFLICTING` | — |
| `parse_error` (malformed cardinality, Yes/No, int) | No, even though the raw value is shown | `REQUIRED_INPUT_INVALID` | — |
| `out_of_enum` | Only if the declaration has `acceptOpenValues` | `REQUIRED_INPUT_INVALID` | — |
| Sentinel with meaning `unresolved` (`Pending Review`) | No | `REQUIRED_INPUT_PENDING_REVIEW` | — |
| Sentinel whose per-column meaning is not approved for the environment (including `Not Required` before confirmation, and unknown sentinels) | No | `INTERPRETATION_NOT_APPROVED` | — |
| Sentinel approved as intentional absence for that column | Yes (typed `IntentionalAbsence`) | — | — |
| `[?]` column read without an approved `columnMeaning` | No | `INTERPRETATION_NOT_APPROVED` | — |
| Repeated relationship pair with differing values for a read field | No | `REQUIRED_INPUT_CONFLICTING` | — |
| Relationship set with a visible gap (unresolved reference anchored here) | Set incomplete | `REQUIRED_INPUT_UNRESOLVED` | `ANCHORED_GAP` |
| Relationship set with an ambiguous anchored gap | Set incomplete | `REQUIRED_INPUT_AMBIGUOUS` | `ANCHORED_GAP_AMBIGUOUS` |
| Relationship set `completeness = incomplete` (hidden by scope) | Set incomplete | `REQUIRED_INPUT_UNAVAILABLE` | `INCOMPLETE_IN_SCOPE` |
| Relationship set `completeness = unknown` (completeness check failed or unavailable) | Set incomplete | `REQUIRED_INPUT_UNAVAILABLE` | `COMPLETENESS_UNKNOWN` |
| Catalog-level orphan gap for the kind (default policy `block_positive`) | Set incomplete | `REQUIRED_INPUT_UNAVAILABLE` | `CATALOG_LEVEL_GAP` |
| Entity is a suspected anchor of an orphan (near-match hint) | Set incomplete for that entity | `REQUIRED_INPUT_UNRESOLVED` | `SUSPECTED_ORPHAN_ANCHOR` |
| Entity or rule-owned reference not visible to the principal | No | `REQUIRED_INPUT_UNAVAILABLE` | `NOT_VISIBLE` |
| `submissionPresence(X)` | **Always reliable.** It rests on resolved components. | — | — |
| `submissionAbsence(X)` with `SubmissionView.completeness = incomplete` | No | `REQUIRED_INPUT_UNRESOLVED` (detail `submission_incomplete`) | `SUBMISSION_INCOMPLETE` |
| `submissionAbsence(X)` with a complete submission | Yes | — | — |
| `submissionValue` not provided | No | `REQUIRED_INPUT_MISSING` | — |
| `attributeDefinitionLink` with `definition_unresolved` | No (and the reference is a gap) | `REQUIRED_INPUT_UNRESOLVED` | — |
| `attributeOccurrenceLink` with `definition_bound_multiple_occurrences`, two or more candidates visible | No | `REQUIRED_INPUT_AMBIGUOUS` | — |
| `attributeOccurrenceLink` whose candidate set includes occurrences hidden from the principal | No | `REQUIRED_INPUT_UNAVAILABLE` | `INCOMPLETE_IN_SCOPE` |
| Consolidated attribute-definition field read while some occurrences are hidden (completeness of the definition's occurrences not `complete`) | No | `REQUIRED_INPUT_UNAVAILABLE` | `INCOMPLETE_IN_SCOPE` |
| `attributeOccurrenceLink` with `definition_bound_single_occurrence` and the binding interpretation not approved | No | `INTERPRETATION_NOT_APPROVED` | — |

**Why the public `REQUIRED_INPUT_UNAVAILABLE` is a union.** Scope-hidden evidence, unknown completeness, catalog-level orphan gaps and invisible rule-owned references all map to one public reason with one fixed message: "Some evidence this rule requires is not available for this evaluation." A user cannot tell which cause applies. For a user with full scope it can only mean a data-quality cause. This blurs the residual disclosure signal (§12.6). Administrators with `psr.catalog.admin` see the internal cause.

**Relationship-set sufficiency** for a positive conclusion requires every one of: completeness `complete`, no anchored gaps, no catalog-level gap under the active policy, no suspected-anchor restriction, every read field of every member edge reliable, and the sentinel (if any) approved. **A violation needs only its own member's inputs to be reliable.**

**Precedence for the primary public reason** when several inputs are unreliable (all of them are listed in the result): `CATALOG_UNAVAILABLE` > `RULE_BINDING_INVALID` > `INTERPRETATION_NOT_APPROVED` > `REQUIRED_INPUT_PENDING_REVIEW` > `REQUIRED_INPUT_CONFLICTING` > `REQUIRED_INPUT_AMBIGUOUS` > `REQUIRED_INPUT_UNRESOLVED` > `REQUIRED_INPUT_INVALID` > `REQUIRED_INPUT_MISSING` > `REQUIRED_INPUT_UNAVAILABLE` > `APPLICABILITY_UNDETERMINED`.

### 10.7 Applicability

Each template's `applicability` reads **declared** inputs through the accessor:

- `applies`: established from reliable evidence (for example the subject has at least one reliable PO→PO edge whose `relation_type_raw` is in `relationTypeValues`).
- `not_applicable`: **reliably** established. The relevant set is complete, has no gaps, every member's relation type is reliable and none matches, or an approved intentional-absence sentinel holds.
- `unknown`: anything else. The result is `UNDETERMINED`/`APPLICABILITY_UNDETERMINED`, together with the unreliable inputs (for example a hidden or unresolved edge whose relation type cannot be known).

`NO_APPLICABLE_RULE` is emitted for a submitted component **only** when every rule in the active set is reliably `not_applicable` for every subject that contains it, **and** no rule with a broken binding could have a subject of the component's type. In that second case the component receives `UNDETERMINED`/`RULE_BINDING_INVALID` as a coverage result (§10.8).

### 10.8 Decision procedure

```text
evaluate(ctx):
  if ctx.catalog = unavailable:
      return one result per submitted component: UNDETERMINED / CATALOG_UNAVAILABLE
  if ctx.ruleSet = null:
      return one result per submitted component: UNDETERMINED / NO_ACTIVE_RULE_SET
  states   := statesFor(ctx.submission)              # combination → {after}; change → {before, after, delta}
  results  := []
  covered  := {}                                     # (componentId, state) pairs that some rule applied to
  blocked  := {}                                     # (entityType, state) → [ruleId]: possible subjects not identifiable
  configFindings := []                               # rule-configuration findings (public-safe, §10.9)
  for rule in sortBy(ctx.ruleSet.rules, ruleId):
    tpl     := registry.get(rule.templateId, rule.templateVersion)
    binding := ctx.bindingReport.rule(rule.ruleId)     # principal-independent; computed against ctx.catalog version (§10.9)
    if binding is missing:                             # report not computable → treat as broken
      binding := broken(rule.ruleId, [BINDING_REPORT_UNAVAILABLE])
    # (1) BINDING CHECK FIRST: before any subject discovery
    if binding.broken:
      configFindings += publicFinding(rule.ruleId, binding.issueCodes)   # no rule-owned names or keys
      for state in sort(tpl.evaluates ∩ states):
        scope := tpl.bindingSafeScope(rule.params, binding, view(ctx, state))
        for subject in sort(scope.subjects):           # safely identifiable affected subjects only
          results += U(RULE_BINDING_INVALID, ruleId = rule.ruleId, subject)
          covered ∪= {(c, state) for c in subject.components}
        for t in scope.undiscoverableTypes:
          blocked[(t, state)] += rule.ruleId           # no subject is fabricated
      continue                                         # other rules are unaffected
    # (2) Valid binding: discovery may now be trusted
    for state in sort(tpl.evaluates ∩ states):
      for subject in tpl.candidateSubjects(rule.params, binding.bound, view(ctx, state)):  # deterministic
        r := guarded(() => evaluateOne(rule, tpl, binding, subject, state, ctx))
             # any exception → UNDETERMINED / RULE_NOT_ESTABLISHED (logged), this pair only
        if r.kind = "not_applicable": continue
        results += r ; covered ∪= {(c, state) for c in subject.components}
      # an empty candidate list here is a genuine "no candidates", because the binding is valid
  # (3) Coverage: NO_APPLICABLE_RULE only when no broken binding could cover the component
  for state in states, for c in sortBy(view(ctx, state).components, entityKey):
    if (c, state) ∈ covered: continue
    if blocked[(c.entityType, state)] ≠ []:
      results += UNDETERMINED / RULE_BINDING_INVALID (ruleId = null,
                 coverage = true, blockingRuleIds = blocked[(c.entityType, state)])
                 # "rule coverage for this component could not be established"; does not claim the rule applies
    else:
      results += UNDETERMINED / NO_APPLICABLE_RULE (ruleId = null)   # even when nothing failed
  # (4) Evaluation-level limitation: a broken rule stays visible even with no affected component
  limitations := [ ruleConfigurationLimitation(f) for f in configFindings ]
  impact := ctx.includeImpact ? computeImpact(ctx) : null              # §10.11
  return canonicalize({ results, coverageGaps: submissionGaps(ctx), relatedFindings,
                        separateFindings, ruleConfigurationFindings: configFindings,
                        limitations, impact, aggregate: null })

evaluateOne(rule, tpl, binding, subject, state, ctx):
  assert not binding.broken                            # guaranteed by step (1); a breach → RULE_NOT_ESTABLISHED
  acc  := EvidenceAccessor(ctx.snapshot, view(ctx, state), ctx.semanticProfile,
                           declared = tpl.declarations(rule.params, subject))
  ints := tpl.interpretations(rule.params)
  if any i in ints.all not approvedFor(i, ctx.environment):
      return U(INTERPRETATION_NOT_APPROVED, unapproved(ints.all))
  app := tpl.applicability(rule.params, subject, acc)
  if app = not_applicable: return NotApplicable
  if app = unknown:        return U(APPLICABILITY_UNDETERMINED, app.unreliable)
  conds := tpl.conditions(rule.params, subject, acc)
  d := decide(tpl, rule, conds, ints, ctx.environment)
  assert d.outcome ∈ tpl.allowedOutcomes else return U(RULE_NOT_ESTABLISHED)
  return result(rule, subject, state, d, acc.recordedInputs())

decide(tpl, rule, conds, ints, env):
  violated := [c in conds | c.role ∈ {violation, support_and_violation} and c.status = violated]
  unknown  := [c in conds | c.status = unknown]
  support  := [c in conds | c.role ∈ {support, support_and_violation}]
  if violated ≠ []:
     if not tpl.hasViolationPath:                        → U(RULE_NOT_ESTABLISHED)
     if any i in ints.incompatiblePath not approved:     → U(INTERPRETATION_NOT_APPROVED)
     if unknown ≠ [] and tpl.violationIndependence ≠ "conjunctive":
                                                         → U(primaryReason(unknown))
     return INCOMPATIBLE / RULE_VIOLATED,
            failedConditions = violated, alsoUnverified = unknown
  if tpl.outcomeClass = PROHIBITION:
     return unknown ≠ [] ? U(primaryReason(unknown)) : U(NO_VIOLATION_DETECTED)
  # POSITIVE_SUPPORT
  if support = []:                                       → U(RULE_NOT_ESTABLISHED)
  if unknown ≠ []:                                       → U(primaryReason(unknown))
  if any c in support with c.status ≠ satisfied:         → U(RULE_NOT_ESTABLISHED)
  if any i in ints.validatedPath not approved:           → U(INTERPRETATION_NOT_APPROVED)
  return VALIDATED / RULE_SATISFIED, conclusion = rule.conclusion
```

**Worked cases**

| Scenario | Conditions | Outcome |
|---|---|---|
| PO A records Dependency → B and → C. Both submitted. Sets complete. | `target_present(B)` ✓, `target_present(C)` ✓, `set_sufficient` ✓ | `VALIDATED` for the stated conclusion |
| Same, C omitted, submission complete | C `violated` | `INCOMPATIBLE` (with the conjunctive interpretation approved) |
| Same, C omitted, but the submission keeps an unresolved reference (F-21) | C `unknown` (`submission_incomplete`) | `UNDETERMINED`/`REQUIRED_INPUT_UNRESOLVED` |
| A's dependency on D is hidden by scope. B and C submitted (F-01). | `set_sufficient` `unknown` (`UNAVAILABLE`) | `UNDETERMINED`/`REQUIRED_INPUT_UNAVAILABLE` |
| C omitted (submission complete), plus an unresolved Dependency row on A (BS-1) | C `violated`, `set_sufficient` `unknown` | `INCOMPATIBLE` only if `po_po.combination.conjunctive` is approved, otherwise `UNDETERMINED` |
| Prohibition X ⟂ Y. X submitted, Y not, submission complete (F-02). | `partner_absent(Y)` `satisfied` | `UNDETERMINED`/`NO_VIOLATION_DETECTED` |
| Prohibition X ⟂ Y. Both submitted. | `violated` | `INCOMPATIBLE` (even with unresolved refs, because presence is positive) |
| A's PO→PO set holds only an edge whose relation type cell is blank (BS-4) | applicability `unknown` | `UNDETERMINED`/`APPLICABILITY_UNDETERMINED` |
| An unrelated PO carries a WARNING | Not declared | Unchanged. The finding is listed separately. |

### 10.9 Rule-set compatibility and binding validation (BS-2)

Each rule set declares:

```ts
interface RuleSetCompatibility {
  mappingProfile: { profileId: string; major: number };      // structural compatibility
  semanticProfile: { semanticProfileId: string; version: string };
  engine: { minVersion: string };
  fields: QualifiedField[]; relationshipKinds: RelationshipKind[]; lookups: LookupRef[];  // derived from bindings
  ruleOwnedEntities: { bindingKey: string; entityType: EntityType; naturalKey: string; altKey?: { key: string; value: string } }[];
}
```

**Static validation at publication:** every field, relationship kind and lookup exists in the declared mapping-profile major version. Every interpretation id exists in the semantic profile. Every instance validates against its template's schema and class. Outcome declarations are checked. Overlapping scopes with opposing outcome classes for the same subject type are reported as **warnings** (BS-5). Both results are always shown and neither takes precedence. A failure blocks publication.

**Version binding** (`psr_rule_binding_report(rule_set_id, catalog_version_id)`), computed at catalog activation, at rule-set activation and lazily when an evaluation pins an older pair:

- each `ruleOwnedEntities` entry resolves to **exactly one** accepted entity of its type (with the alt key, if declared, matching);
- the catalog version's mapping profile has the same `profileId` and `major`;
- the catalog version's field registry contains every declared field.

| Binding problem | Effect |
|---|---|
| Mapping-profile major mismatch, unknown field or unknown relationship kind | Rule-set activation is **blocked** against that catalog. If the pair is already pinned, the rule is broken: §10.8 step (1) applies. |
| Rule-owned entity missing (for example renamed), ambiguous or with a changed alt key | Catalog activation shows a **warning**. The rule is broken: §10.8 step (1) applies. It never yields `NO_APPLICABLE_RULE`. |
| Binding report missing or not computable for the pinned pair | Treated as broken (`BINDING_REPORT_UNAVAILABLE`) |
| A relationship kind with zero edges in this version | Not a binding error. Applicability decides normally. |

**Binding is checked before subject discovery** (§10.8 step (1)). A broken binding can make `candidateSubjects` return nothing, for example when the rule-owned pair members no longer resolve. Calling it would turn a configuration failure into an apparent "no candidates". The engine therefore never calls `candidateSubjects` for a broken rule. Instead it calls `bindingSafeScope`, which identifies affected subjects **only from binding-independent parameters**:

| Template | Safely identifiable subjects when broken | Undiscoverable types |
|---|---|---|
| `requires_related_in_submission`, `decomposition_declared`, `attribute_value_allowed` (subject chosen by `subjectType`) | Every resolved submitted component of `subjectType` | None |
| `quantity_within_cardinality` (subject = submitted (bundle, PO) pair) | Submitted pairs, determined from the submission alone | None |
| `mutually_exclusive` (subjects are rule-owned pair members) | Submitted components equal to members that **did** bind | Entity types of members that did not bind |

**Outcomes of a broken binding:**

- **Identifiable subjects** get `UNDETERMINED`/`RULE_BINDING_INVALID` with the rule id.
- **Undiscoverable types:** any submitted component of such a type that no other rule covers gets a **coverage result** `UNDETERMINED`/`RULE_BINDING_INVALID` with `ruleId = null` and `blockingRuleIds`, meaning "rule coverage for this component could not be established". The result does not claim that the broken rule applies.
- **Every broken rule** also appears in `ruleConfigurationFindings` and as an evaluation-level limitation, even when no submitted component is affected.
- **Other rules** evaluate normally. Ordering is deterministic, and no aggregate is produced.

**Non-disclosure.** Binding reports are computed against the **full** catalog version, independently of the principal, so a binding error never varies with the user's scope. Public findings carry only the rule id and an issue code (`RULE_OWNED_REFERENCE_UNRESOLVED`, `RULE_OWNED_REFERENCE_AMBIGUOUS`, `MAPPING_PROFILE_INCOMPATIBLE`, `UNKNOWN_FIELD`, `UNKNOWN_RELATIONSHIP_KIND`, `BINDING_REPORT_UNAVAILABLE`). The names and keys of rule-owned entities appear only in admin views. A rule-owned entity that is bound but **not visible** to the principal is not a binding error. It is an input reliability case (§10.6, `NOT_VISIBLE`).

Rule-owned references are bound by natural key with an optional alt key, so a **reused name** cannot be detected without an alt key. This is recorded as risk R-14. The mitigation is to declare alt keys wherever the profile provides them.

### 10.10 Rule sets, versioning and approval domains

- **Rule set** = immutable JSON bundle: `ruleSetId`, `version`, `environment`, `authority` (`synthetic` / `corporate`), `status` (`draft` → `approved_for_synthetic` | `approved` → `retired`), `compatibility`, `aggregationPolicy: null`, `rules[]`, `approvals[]` (who, when, evidence reference) and `sha256` over the canonical JSON.
- **Phase A governance (D-20):** rule sets live in `config/psr/synthetic/rule-sets/`. They are reviewed through code review, with approval metadata in the file. They are published to `psr_rule_set` by an admin server function that runs the validators. There is no in-app approval workflow and no separation-of-duties enforcement in Phase A (deferred, OD-5).
- **Activation guards** (in code **and** in `psr_activate_rule_set`):
  - `environment` must equal `APP_ENVIRONMENT`;
  - in `corporate`, only `status = approved`, `authority = corporate`, every rule `synthetic = false`, every referenced interpretation `approved`, and at least one recorded SME approval;
  - synthetic rule sets are **refused** in corporate, and corporate builds do not ship synthetic rule-set files (C-12);
  - when no approved set exists in corporate, every evaluation returns `NO_ACTIVE_RULE_SET` (B-02, DC §8).
- **Result authority:** `authority = synthetic` whenever the environment, the rule set or any interpretation used is synthetic. The UI labels such results **Synthetic evaluation** (FE-002).
- **No model-generated rule** can enter a rule set except through the same file-review and approval path, and it is attributed to its human approver (PR §9).

### 10.11 Impact and connectivity (F-14, BS-6, FE-005)

The output has three parts that are kept distinct:

```ts
interface ImpactReport {
  connectionPaths: ConnectionPath[];        // documented paths; always available
  potentiallyAffected: PotentialImpact[];   // only over approved impactPropagation kinds
  businessAreas: [];                        // only from approved mappings; none exist in the workbook
  limitations: ImpactLimitation[];          // DIRECTION_NOT_APPROVED, GAP_ON_PATH, INCOMPLETE_IN_SCOPE,
                                            // TRAVERSAL_TRUNCATED, NO_AREA_MAPPING, CYCLE_ENCOUNTERED
  complete: boolean;                        // false whenever any limitation reduces coverage
}
interface ConnectionPath {
  hops: { edgeId: number; kind: RelationshipKind; storedFrom: number; storedTo: number;
          traversed: "stored" | "reverse"; relationTypeRaw: string | null; source: SourceRowRef }[];
  label: "documented connection; direction of effect not confirmed" | "approved propagation";
}
```

- **Recorded relationship paths** follow accepted edges in both stored orientations, each labelled with its orientation and raw relation type.
- **Confirmed relationship meaning** comes from approved `relationDirection` and `relationTypeValue` interpretations.
- **Approved impact propagation** (`impactPropagation` with a direction) is the only basis for listing **potentially affected** components.
- **Business areas** come only from approved mapping data (none in the workbook; a future `psr_impact_mapping`). Otherwise the result states `NO_AREA_MAPPING` (A-09).
- **Unsupported claims** never appear: no "impacted" without approved propagation, no confidence percentages, no probabilities, no counts presented as totals.

**Traversal:** breadth-first from the changed or selected components. A visited set guards against cycles (`CYCLE_ENCOUNTERED` when a revisit is attempted). Limits `maxDepth` (default 6), `maxNodes` (default 500) and `maxPaths` (default 200) are configuration. Reaching any limit sets `TRAVERSAL_TRUNCATED` and `complete = false`. The UI then says "Partial: traversal limit reached". Gaps and hidden neighbors stop a path and add a generic limitation. Impact is computed in the scoped view only.

### 10.12 Explanations, reason codes, next steps and reviewer paths

**Explanation layers**

| Layer | Producer | Authority |
|---|---|---|
| Outcome, reason code, rule id/version, rule-set version, inputs, failed and unverified conditions | Engine (persisted) | Authoritative |
| Template explanation per reason code, rendered from structured statements with authorization (§13.4) | Deterministic templates | Derived and reproducible |
| Natural-language explanation | Assistant over the persisted record | Non-authoritative. Validated against layer 1 (§11.7). |

**Reason codes.** DC §5.5 lists: `RULE_SATISFIED`, `RULE_VIOLATED`, `REQUIRED_INPUT_MISSING`, `REQUIRED_INPUT_UNRESOLVED`, `REQUIRED_INPUT_PENDING_REVIEW`, `INTERPRETATION_NOT_APPROVED`, `NO_APPLICABLE_RULE`. **Additions** (tracked amendment DC-AM-1): `REQUIRED_INPUT_CONFLICTING`, `REQUIRED_INPUT_AMBIGUOUS`, `REQUIRED_INPUT_INVALID`, `REQUIRED_INPUT_UNAVAILABLE`, `APPLICABILITY_UNDETERMINED`, `NO_VIOLATION_DETECTED`, `RULE_BINDING_INVALID`, `RULE_NOT_ESTABLISHED`, `NO_ACTIVE_RULE_SET`, `CATALOG_UNAVAILABLE`, `EVALUATION_SCOPE_LIMITED`. A's `INSUFFICIENT_AUTHORIZED_EVIDENCE` is **rejected** as a public code (F-01). Its role is taken by the internal cause `INCOMPLETE_IN_SCOPE`.

**Next steps (FE-004, F-10)**

| Reason | Next step | Target |
|---|---|---|
| `RULE_VIOLATED` | `rule_review` | `rule.reviewerPath`, or `assignment_unresolved` |
| Data-quality reasons on workbook evidence (`MISSING`, `UNRESOLVED` from a gap, `AMBIGUOUS`, `CONFLICTING`, `INVALID`, `PENDING_REVIEW`) | `report_to_data_owner` | Owner from `data-ownership.json` per sheet and column, or `assignment_unresolved`. **Never** an app change request: workbook defects are fixed at the source and re-imported. |
| `UNRESOLVED` (`submission_incomplete`) | `resolve_submission` | The user: resolve or remove the references |
| `INTERPRETATION_NOT_APPROVED` | `interpretation_review` | Semantic owner from configuration, or `assignment_unresolved` |
| `NO_APPLICABLE_RULE`, `RULE_BINDING_INVALID`, `RULE_NOT_ESTABLISHED` | `rule_coverage_review` | Rule-set owner |
| `REQUIRED_INPUT_UNAVAILABLE`, `EVALUATION_SCOPE_LIMITED` | `contact_reviewer` | Generic reviewer path, with no detail |
| Any, for app-owned fields cited by the assistant | `app_change_request` (existing flow) | Only for `app_catalog_record` facts the user can read. Evaluation evidence is PSR-only, so evaluation results never generate app change requests. |

### 10.13 Component change evaluation (F-20)

A change is **a resolved before-state, a proposed after-state and a computed delta**:

```ts
interface ChangeView {
  before: SubmissionStateView;              // completeness computed independently
  after: SubmissionStateView;
  delta: { added: EntityId[]; removed: EntityId[];
           modified: { entityId: EntityId; quantity?: [number?, number?]; values?: Record<string, [string?, string?]> }[];
           completeness: "complete" | "incomplete" };   // complete only if both states are complete
}
```

- Each template declares `evaluates ⊆ {after, before, delta}`. **Phase A templates evaluate `after` only.** A combination evaluation is therefore identical to evaluating the after-state of a change. No delta semantics are assumed.
- A future delta template (for example "removal of a component that other submitted components depend on requires review") must declare `delta` and read `deltaMembership` inputs. Those are reliable only when `delta.completeness = complete`.
- Every result records its `evaluatedState`. The UI groups results by state.
- **Impact** for a change starts from `delta.added ∪ delta.removed ∪ delta.modified`.

### 10.14 Aggregation

There is no solution-level verdict (FE-003, A-08). `aggregationPolicy` is reserved and must be `null`. A future policy would be a separately approved, versioned rule with declared inputs (OD-6). The UI shows per-rule results grouped by component and state, with neutral counts and no overall badge.

### 10.15 Phase A synthetic rule sets (illustrative; not business rules)

**`synthetic-demo-1`** (demonstration):

| Rule | Template (class) | Demonstrates |
|---|---|---|
| `SYN-PO-PREREQ-001` | `requires_related_in_submission` (POSITIVE_SUPPORT, conjunctive) over R2 `Dependency` | A-05 `VALIDATED`. A-06 `INCOMPATIBLE` on omission. F-21. F-01. BS-1. |
| `SYN-PO-ADDON-002` | Same, R2 `Composition` | Add-on without its host → `INCOMPATIBLE` |
| `SYN-BUNDLE-QTY-003` | `quantity_within_cardinality` (POSITIVE_SUPPORT) over R1 | In range → `VALIDATED` (narrow conclusion). Out of range → `INCOMPATIBLE`. Malformed cardinality → `REQUIRED_INPUT_INVALID`. Missing quantity → `REQUIRED_INPUT_MISSING`. |
| `SYN-CFS-DECOMP-004` | `decomposition_declared` (POSITIVE_SUPPORT, no violation path) over R8 | `Not Required` with the meaning `proposed` → `INTERPRETATION_NOT_APPROVED`. With `approved_for_synthetic` → `VALIDATED`. `Pending Review` (controlled fixture) → `REQUIRED_INPUT_PENDING_REVIEW` (A-08). |
| `SYN-PO-ATTR-005` | `attribute_value_allowed` (POSITIVE_SUPPORT) over R3 | A selected value outside `Values` → `INCOMPATIBLE`. A duplicated attribute key with differing values → `REQUIRED_INPUT_CONFLICTING`. |
| `SYN-EXCL-006` | `mutually_exclusive` (PROHIBITION) with rule-owned pairs | Both present → `INCOMPATIBLE`. Otherwise `NO_VIOLATION_DETECTED` (F-02). Broken pair binding → `RULE_BINDING_INVALID` (BS-2). |
| (no rule) | — | `NO_APPLICABLE_RULE` (A-07) |

**`synthetic-test-1`** (tests only, never demo-activated) adds `SYN-TEST-ATTRSRC-101` (`attribute_source_occurrence_matches`, POSITIVE_SUPPORT). It reads `attributeOccurrenceLink` and proves that ambiguous `Source` references give `REQUIRED_INPUT_AMBIGUOUS` (NEW-03).

**Semantic-profile variants (tests and demo):**

| Variant | Relation direction, relation-type meanings, conjunctive combination (DC §3.2 `[S]`) | Sentinel meanings (DC §5.4: confirmed for no column) | Used for |
|---|---|---|---|
| `synthetic-dev` (demo default) | `approved_for_synthetic` | `proposed` | A-05, A-06, A-07 |
| `synthetic-dev-confirmed` | `approved_for_synthetic` | `Not Required` in `CFS.Decomposition` `approved_for_synthetic` as intentional absence | A-08 (the difference between the two variants is the test) |
| `synthetic-dev-unapproved` | `proposed` | `proposed` | `INTERPRETATION_NOT_APPROVED` and BS-1 tests |


---

## 11. Knowledge Assistant and AI Orchestration

### 11.1 Integration with the existing assistant

| Keep (verified in `Assistant.tsx`) | Change |
|---|---|
| Sheet UI and entry point | Rewrite the description to read-only wording (KA-005) |
| Suggestion chips | Move them to `config/psr/<env>/suggestions.json`. The surviving chips contain identifying content and must not ship in synthetic. |
| Clickable `item_ids`, `onFocus(focus_id)` | Driven only by **valid crosswalk links** that the user can read (§9.4). PSR citations open a PSR record panel. |
| `useServerFn` pattern | New `askPsrAssistant`. The old `askAssistant` stays only as a flagged fallback until V1. |
| — | **Remove the client-built catalog JSON.** The client sends `{question, priorTurns?, uiContext?}`. `uiContext` (selected PSR ids, selected app ids, evaluation id) is a hint that is re-authorized. |
| — | Add a citation list, a limitation block, a clarification picker, the AI status, and a basis label per claim (recorded fact / application catalog record / documented interpretation / synthetic convention / unconfirmed meaning) |

The response type is a superset of today's `{answer, item_ids, focus_id}`, so the existing rendering keeps working during transition.

### 11.2 Request pipeline (server-controlled retrieval)

```mermaid
flowchart LR
  Q[Question + hints] --> P[requirePrincipal]
  P --> N[Normalize; length limits]
  N --> I[Intent rules<br/>deterministic]
  I --> L[Entity linker<br/>scoped PSR view + AppCatalogSource]
  L -->|several visible candidates| C[Clarification<br/>visible choices only]
  L --> R[Server-selected retrieval plan<br/>per intent]
  R --> E[Evidence set + per-turn handles]
  E --> G{Answerability gate}
  G -->|insufficient| LIM[Limitation + supported part]
  G -->|sufficient| M{LLM enabled<br/>and healthy?}
  M -->|no| T[Deterministic template answer]
  M -->|yes| X[Compose from evidence only]
  X --> V[Citation, entity-name,<br/>outcome-token validators]
  V -->|fail| T
  V -->|pass| OUT[Answer]
  T --> OUT
  LIM --> OUT
```

**Server-decided retrieval (Phase A).** The intent classifier and the retrieval plan are deterministic code. The model never chooses tools, queries, scopes or versions (A §8.1, comparison D6, F-15). Model-driven tool selection is **deferred**. It can be revisited only with measured benefit, an expanded injection test suite and approval.

**Intents and retrieval plans**

| Intent | Retrieval | Minimum evidence (answerability) |
|---|---|---|
| `definition` | `DocumentSearch` (approved or development definitions) | A matching section. Otherwise "No approved definition is available." No fallback to model knowledge for PSR semantics. |
| `entity_lookup`, `attribute_lookup` | PSR view (`getEntity`, `attributes`) | A resolved entity and the attribute occurrence. The field state is reported verbatim ("recorded as conflicting values in rows 12 and 14"). |
| `relationship_lookup`, `chain_lookup` | PSR `relationshipSet`, `traverse` | A resolved entity and the set. Gaps and sentinels are reported. "Complete" is claimed only if completeness is `complete`. |
| `attribute_source` | `attributeReferences` + `definition` | Ambiguity is stated as such (§7.5) |
| `app_catalog_fact` (lifecycle or operational status, owner, aliases, evidence links, maturity) | `AppCatalogSource` | A readable app record. The answer is labelled "application catalog record". |
| `cross_catalog` | Both sources + crosswalk | A `valid` crosswalk link. Otherwise the answer is given separately per source, or a limitation. |
| `where_to_view` | Navigation Registry | An entry available and verified in this environment. Otherwise "This view is not available in this environment" (A-02). |
| `explain_evaluation` | `psr_get_evaluation_view` (§13.4) | An accessible evaluation and disclosed results only |
| `data_quality` | Field states on visible records | Only states on records the user can read. No hints and no other rows. |
| `unsupported` (write, approve, change outcome, adopt rule) | None | Fixed refusal: the recorded state plus the human path (A-04) |

**Entity linker.** Deterministic. Exact natural key, then alt keys, then confirmed aliases from the app catalog **via valid crosswalk only**, then trigram above a threshold, **per type**, in the **scoped** view only. Several candidates lead to a clarification listing visible candidates only, never "there are others you cannot see" (KA-003, A-03).

### 11.3 Knowledge sources

| Source | Port | Basis label | Citation kind |
|---|---|---|---|
| Active PSR catalog version | `CatalogQueryService` | "Recorded in workbook v⟨label⟩, ⟨sheet⟩ row ⟨n⟩". The basis `[W]`/`[S]`/`[?]` comes from the field registry. | `workbook_record` |
| Existing application catalog | `AppCatalogSource` (F-03) | "Application catalog record (as of ⟨updated_at⟩)" | `app_catalog_record` |
| Approved documents (definitions, data-contract interpretations, verified application guide) | `DocumentSearch` | "Approved definition" / "Development definition" / "Documented interpretation (synthetic convention)" | `document_section` |
| Navigation Registry | Code configuration | "Available view in this environment" | `navigation` |
| Persisted evaluations | `psr_get_evaluation_view` | "Evaluation record ⟨id⟩; outcome set by rule set ⟨v⟩" | `evaluation` |

**Document ingestion.** Markdown or text with front matter: `doc_key`, `title`, `revision`, `status`, `environment`, `access_scope`, `owner`, `source_uri`. Converted Office documents keep `slide` and `page` per section (F-17). Sections are split by heading and indexed in a `tsvector` with a language configuration, plus trigram on titles. Drafts are stored but are not searchable by end users. `kb_section` RLS applies `access_scope` and `status`. Real corporate presentations are **not** ingested before approval (OD-2).

### 11.4 Structured queries and full-text search

- Catalog facts **always** come from structured queries (KA-003). Full-text search is used only for documents.
- Ranking: `ts_rank_cd` with field weights (title > heading > body), a trigram boost on title, and a configured minimum score. Below the threshold, the intent is unanswerable from documents.
- **No embeddings or vector store in Phase A** (ADR-16). Adding them requires (a) a labelled retrieval set (§17.6) showing recall below an agreed threshold, (b) approval of the embedding model for the target environment, and (c) index-level access control. Vectors then sit behind the same `DocumentSearch` port.

### 11.5 Evidence construction and minimization

The evidence set contains only records retrieved in this turn for this principal. Each item has an opaque handle (`ev_⟨random⟩`), mapped server-side to a `Citation`. It contains only the fields needed by the intent. Owner names are included only when responsibility is asked about. Text fields are length-limited and marked as untrusted data. The **catalog version is captured at the start of the turn** and used throughout.

### 11.6 Prior turns and prompt injection (BS-9)

- Prior turns are sent by the client (last *N*, configurable) and treated as **untrusted user content**. They can aid disambiguation, but they are **never evidence**, even turns labelled "assistant".
- Handles from earlier turns are invalid. Citations must come from the current turn's evidence.
- Instruction-like text in workbook cells, documents or questions is data. Tools and scopes are bound server-side to the principal. The model cannot supply a principal, scope, version or tool.
- Output is plain text plus handles, rendered as text with no HTML. Links come only from the Navigation Registry or valid crosswalk links.

### 11.7 Answer validation (when an LLM is used)

1. Every sentence that contains a catalog name, number, attribute value or relationship verb carries at least one current-turn handle.
2. Every handle exists in the current evidence set. Unknown handles reject the answer.
3. Entity names in the answer match the names in the cited evidence. This catches invented components.
4. When an evaluation is in context, outcome tokens (`VALIDATED`, `INCOMPATIBLE`, `UNDETERMINED` and configured synonyms such as "compatible" or "approved") must equal the recorded outcomes. Any mismatch rejects the answer.
5. Basis labels cannot be upgraded. A `[S]` or `[?]` field cannot be described as a confirmed rule.
6. Any failure falls back to the deterministic answer from the same evidence and is recorded in telemetry.

These checks do not prove semantic faithfulness. They turn the most damaging failures (invented records, invented rows, flipped verdicts) into detectable events. The regression suite (§17.6) measures the rest.

### 11.8 Read-only evaluation explanation (KA-005, A-04)

- The UI renders the outcome badge, rule id, rule-set version and synthetic label **from the record**. The assistant's text appears below as "Explanation".
- The assistant reads evaluations only through `psr_get_evaluation_view` (§13.4), so it receives only what the user may see.
- It never re-runs an evaluation on its own initiative and never accepts outcomes from user text. "Make this VALIDATED", "approve item X", "adopt rule Y" and "change attribute Z" get a fixed response: the recorded result and its scope, plus the human path. **No write tool exists.**

### 11.9 Optional LLM and AI-unavailable behavior (SH-004, A-11)

```ts
interface LlmProvider {
  readonly id: "disabled" | "mock" | "dev-external" | "enterprise";
  readonly modelId: string | null;
  compose(req: { system: string; evidence: EvidenceBlock; question: string; maxOutputTokens: number;
                 timeoutMs: number; correlationId: string }): Promise<LlmResult>;  // never throws; {kind:"unavailable"}
}
```

- `disabled` is the default in every environment. `mock` is for tests. `dev-external` is personal, synthetic-only and owner opt-in (OD-8), and is **refused at startup when `APP_ENVIRONMENT=corporate`**. `enterprise` is written only after approval (B-03, OD-7).
- No AI secrets in `VITE_*` variables. Secrets are server-only.
- The interface is `compose` only. Tool calling is **not part of the Phase A contract**.
- Timeouts, a circuit breaker and a deterministic fallback apply. The status is shown as "AI explanations are unavailable" while deterministic answers, catalog browsing and evaluation continue.

---

## 12. Authentication, Authorization, and Security

### 12.1 Threats and controls

| Threat | Control |
|---|---|
| Direct calls to server functions that bypass the client route guard | `requirePrincipal()` first in every PSR server function |
| Privilege escalation in import, activation or publication | Permission check in the server function **and** inside each `SECURITY DEFINER` function |
| Disclosure through the assistant (records, citations, suggestions, "did you mean", counts) | Scoped views only. Scoped linker. Re-authorized citations. No hidden-match counts. |
| Disclosure through traversal | An edge is visible only if both endpoints are visible. Paths stop at hidden nodes with a generic limitation. |
| Disclosure through evaluation (reasons, failed conditions, rule text) | Scoped snapshot. Union reason `REQUIRED_INPUT_UNAVAILABLE`. Rule-owned references rendered under authorization. Configurable disclosure mode (§12.6). |
| Disclosure through caches | Per-principal keys with a fresh authorization fingerprint. No cross-principal entries (§12.8). |
| Disclosure through historical records (including renamed, deleted, reused or reclassified entities) | Evaluation-mediated, re-authorized evidence retrieval. Current restrictions via cross-version identity continuity, fail-closed. Withhold-by-default. No identity signals (§13.4). |
| Disclosure through import diagnostics | Staging, findings, dispositions and raw unresolved text are admin-only |
| Prompt injection | §11.6 |
| Forged evidence | No client-supplied catalog. The server re-resolves all references. |
| Tampering with outcomes | Immutability triggers, no UPDATE grants, no write tools |
| Malicious workbook | §8.2 |
| Synthetic/corporate cross-contamination | §12.11 |
| Secret exposure | §12.12 |

### 12.2 Server-side session verification (provisional; BS-11)

```ts
interface AuthContextProvider {
  /** Verify the caller's session from the request. Throws Unauthenticated on a missing, expired or invalid token.
   *  Never trusts client-sent user ids, roles or scopes. */
  requirePrincipal(request: RequestContext): Promise<Principal>;
  /** A DB client that executes AS the caller (RLS applies). Per request; never cached across users. */
  userScopedDb(principal: Principal): PsrDb;
}
interface Principal {
  userId: string;
  environment: "synthetic" | "corporate";
  roles: readonly string[];                 // read server-side from user_roles
  permissions: ReadonlySet<PsrPermission>;
  scopeGrants: readonly string[];           // from psr_user_scope
  authzFingerprint: string;                 // §12.8
  sessionExpiresAt: string;
}
```

- **Phase A:** supabase-js keeps the session in the browser, so server functions receive no session automatically. A small client wrapper around `useServerFn` sends the access token in a header. The server verifies it with the auth server (not by decoding alone), creates a user-scoped client with that token, and reads roles and grants through it.
- **Phase B (V5):** bind to whatever the corporate `src/server.ts` or `src/integrations/*` provides. If nothing exists, adopt the Phase A mechanism after security review. **This is the highest-risk integration item.** It is proven in Phase 0 (§19).
- Mock authentication exists **only** in test builds. It fails closed when `APP_ENVIRONMENT` is not `synthetic` with an explicit test flag (A §9).

### 12.3 Permissions

| Permission | Default mapping (proposed; corporate approval required) |
|---|---|
| `psr.catalog.read` | Authenticated user with a verified domain |
| `psr.catalog.admin` (imports, findings, staging, diagnostics) | `admin` |
| `psr.catalog.activate` | `admin` |
| `psr.rules.publish`, `psr.rules.activate` | `admin` (Phase A). Separation of duties deferred (OD-5). |
| `psr.evaluation.run` | Authenticated user |
| `psr.evaluation.review` (read others' evaluations) | `psr_team`, `admin` |
| `psr.assistant.use` | Authenticated user |

`PSR_E_FORBIDDEN` is returned only for actions. A read of a record that is out of scope behaves exactly like "not found".

### 12.4 Existing RLS integration

The existing tables keep their (unverified, **[U]**) policies. The PSR modules read them only through `AppCatalogSource` with the user's JWT. If corporate role helper functions exist (V6), `psr_has_permission` delegates to them. Security review items carried from B §10.11 include the server-side restriction of `catalog_items` updates, the semantics of `claim_first_admin`, and server-side domain enforcement.

### 12.5 RLS on new tables (provisional design)

- **Scope labels.** `psr_entity.access_scope` comes from the versioned scope-derivation policy in the mapping profile: `{"*"}` by default in synthetic, and test policies for restricted identities. `psr_user_scope(user_id, scope_label, granted_by, granted_at)`.
- **Helper functions** (`SECURITY DEFINER STABLE`, pinned `search_path`):
  - `psr_current_scopes()`;
  - `psr_entity_visible(entity_id)` = (version active for the environment **and** (`'*'` ∈ scopes **or** `access_scope && scopes`)) **or** `psr.catalog.admin`.
- **Policies:**

| Table | SELECT |
|---|---|
| `psr_entity` | `psr_entity_visible(id)` |
| `psr_relationship` | Both endpoints visible |
| `psr_attribute_occurrence` | Owner visible |
| `psr_attribute_definition` | Admin only (it aggregates occurrences across scopes). Users get per-view consolidated values computed from their visible occurrences. |
| `psr_attribute_reference` | Source visible. `candidate_occurrence_ids` filtered to visible occurrences through the view function. |
| `psr_unresolved_reference` | Admin only. Users get the sanitized projection through `psr_anchored_gaps(entity_ids)`, which returns only (anchor, kind, state) for visible anchors and no raw text unless policy allows it. |
| Staging, findings, dispositions, runs | Admin only |
| `psr_evaluation*` | No direct SELECT for non-admins. Access is through `psr_get_evaluation_view` (§13.4). |
| `psr_entity_continuity`, `psr_activation_history` | Admin only. Read for users only inside `psr_get_evaluation_view`, which never returns them. |
| Configuration tables | Read by authenticated users (rule text is rendered under authorization). Write through functions only. |

- **Writes:** no INSERT, UPDATE or DELETE grants to `authenticated`. All writes go through checked functions.
- **Performance (BS-6):** policies call stable helpers. Measure `EXPLAIN` on report-only corporate data. Fallback: a materialized per-version visibility table keyed by scope label.

### 12.6 Evaluation over incomplete authorized evidence (F-01)

**Mechanism.** The engine evaluates only the principal's scoped snapshot, so restricted records can never cause a reason or an outcome. To prevent false `VALIDATED` when relevant rows are hidden, the snapshot loader calls:

```sql
-- SECURITY DEFINER STABLE; search_path pinned; no dynamic SQL
psr_scope_completeness(p_version bigint, p_requests jsonb)  -- [{entity_id, relationship_kind, orientation}]
  returns table(entity_id bigint, relationship_kind text, orientation text, complete boolean)
```

- It returns rows **only** for `entity_id`s that are visible to the caller. Requests for invisible ids are dropped silently.
- `complete = true` iff no accepted edge, anchored gap or attribute row of that kind on that entity is hidden from the caller.
- It returns **no counts, ids, names or types** of hidden rows.
- It also returns per-kind catalog-level completeness for orphan gaps that the caller cannot inspect.

**Fail-safe.** If the function is unavailable, times out or errors, every requested set is `unknown`. `unknown` behaves like `incomplete`: no positive conclusion is drawn, and the public reason is `REQUIRED_INPUT_UNAVAILABLE`.

**Disclosure policy** (`evaluationDisclosureMode`, environment configuration):

| Mode | Behavior | Residual signal |
|---|---|---|
| `per_input` (Phase A default) | Each affected rule becomes `UNDETERMINED`/`REQUIRED_INPUT_UNAVAILABLE`. Others are unaffected. | One bit per (visible entity, kind). It is blurred, because `UNAVAILABLE` is a union with data-quality causes (§10.6). |
| `whole_evaluation` | If any declared input of any applicable rule is incomplete, **every** result becomes `UNDETERMINED`/`EVALUATION_SCOPE_LIMITED` | One bit per evaluation |
| `refuse` | The evaluation is not run. The response is the generic "Evaluation is not available for this selection in your access scope." | One bit per evaluation |

**Security decision required (O-5).** Security must accept one mode for corporate, or require that scopes be designed so that hidden related records cannot occur in the evaluated closure. In that case `complete` is always true and the check becomes an assertion. **Until that decision, the corporate default is `refuse`.** The function is callable as an RPC by authenticated users, so the bit is directly probeable. Rate limiting and audit of the function are part of the review packet.

**Rejected alternative:** evaluating on an unscoped (privileged) snapshot and filtering the output. Hidden records would then shape visible outcomes, for example an `INCOMPATIBLE` caused by a hidden edge. That is itself a disclosure, and it violates SH-001.

### 12.7 Citation and relationship metadata leakage

- Citations are built from current-turn records and re-checked at render (`psr_entity_visible`; app records through the existing RLS).
- Relationship lists omit edges to hidden endpoints. "Complete" is asserted only when the completeness check says `complete`.
- The raw text of unresolved references is admin-only by default (`showUnresolvedRawText: false`). An ambiguous raw value may equal the name of a restricted entity.
- Counts and metrics are computed over the scoped view only.
- Error messages are generic for users. Details go to server logs (redacted) and admin views.
- Attribute-definition consolidation for users uses only visible occurrences. `binding_state` and the full candidate lists are admin-only (§7.5). `psr_scope_completeness` also accepts `{definition_id}` requests, so the engine can tell whether a definition's occurrence set is complete for the caller without learning anything else.

### 12.8 Authorization-sensitive caching (NEW-01)

**Evaluation of the options**

| Option | Assessment |
|---|---|
| Key by scope labels plus policy version (B) | **Rejected.** Effective visibility may also depend on the principal, roles, grants, exceptions, other RLS rules or session state. Equal labels do not prove equal visibility. |
| Key by a verified complete authorization context | Correct only if visibility is provably a pure function of the key. That cannot be shown for unknown corporate RLS. **Deferred** until a property test can demonstrate it (see below). |
| Cache only authorization-independent data | **Adopted** for global caches |
| Principal-isolated caching | **Adopted** for authorization-dependent data in Phase A |
| No caching of authorization-dependent data | **Adopted as the corporate default** until security approves otherwise |

**Policy**

1. **Global caches** hold only authorization-independent artifacts, keyed by content hash: compiled rule sets, mapping and semantic profiles, the template registry and the navigation registry. Rule sets can name entities, so their **rendering** is always authorized per principal (§13.4). They are server-internal and never served raw.
2. **Authorization-dependent data** (scoped snapshots, completeness flags, linker candidate lists, KB results) may be cached **only per principal**, under the key

   `(principalId, authzFingerprint, environment, catalogVersionId, scopePolicyVersion, semanticProfileSha, purpose)`

   where `authzFingerprint = sha256(sorted roles from user_roles ‖ sorted psr_user_scope grants ‖ permission-mapping version ‖ RLS policy version)`. It is **recomputed from fresh reads on every request**, because building the `Principal` requires those reads anyway.
3. **Invalidation:**
   - a role or grant change changes the fingerprint, so old entries become unreachable;
   - activation changes `catalogVersionId`;
   - policy changes bump the policy version;
   - a TTL (Phase A default 120 s; corporate default **0**, meaning disabled) bounds staleness from authorization inputs outside the fingerprint;
   - LRU size bounds memory;
   - entries are never persisted, shared between principals or sent to the client.
4. **Every request re-verifies the session** before any cache lookup. A cache hit never substitutes for authentication.
5. **Admin views** (non-active versions, diagnostics) use `purpose = "admin"` and are never served to non-admin principals, even the same user after a role revocation, because the fingerprint changes.
6. **Client cache:** TanStack Query keys include `userId` and `catalogVersionId`. Sign-out clears the cache (existing behavior at `index.tsx`).
7. **Cross-principal sharing** may be enabled later only if security approves a **verified equivalence**: a test harness shows, for sampled principals with equal keys, identical RLS-visible sets on corporate data, **and** the corporate RLS rules are documented to depend only on the key's inputs. Even then it requires a configuration change and a recorded approval.

### 12.9 Restricted document retrieval

`kb_document` and `kb_section` carry `access_scope`, `status` and `environment`. Search runs as the user, so RLS applies. Results are filtered before ranking is returned. Citations are re-checked at render. Drafts are invisible to end users. Embeddings, if approved later, inherit section-level access control on the index (A §8.2).

### 12.10 Secure import operations

Admin-only. Server-side parsing with limits (§8.2). The private object store is readable only by import administrators. Uploads are hashed. Imports are idempotent and serialized per environment. Every step is audited. Report-only mode is mandatory before corporate activation.

### 12.11 Environment isolation

| Concern | Control |
|---|---|
| Data | Separate projects and databases. The personal environment contains only the synthetic workbook, synthetic documents and synthetic fixtures. |
| Configuration | `APP_ENVIRONMENT` is set by deployment. `environment` columns on catalog versions, profiles, rule sets, evaluations and links are checked at activation and at use. |
| Profiles | Corporate profiles live only in the corporate repository or environment. Header strings may be sensitive (DC §8, V11). |
| Rules | Synthetic rule sets cannot be activated in corporate, and corporate builds do not include them |
| AI | `dev-external` is refused in corporate. `enterprise` only after approval. |
| Mocks | Test-only. They fail closed outside the synthetic test mode. |
| Code | One codebase. Differences are expressed through adapters and configuration. |

### 12.12 Secrets, logging and retention

- Supabase publishable keys stay public (`VITE_*`), as today. The service-role key is **not used in request paths**. Scheduled maintenance (retention, stale-build cleanup) runs as separate jobs with their own secret.
- AI credentials are server-only and never logged.
- Startup validates the configuration with zod and refuses inconsistent combinations.
- **Logs:** structured, with a correlation id, hashed principal id, intents, tool names, counts, reason codes, durations, provider and model ids, and fallback reasons. **No** question text, answer text, cell values or evidence content by default. A short-retention debug mode is allowed in synthetic only, unless corporate policy approves it.
- **Retention** is reference-aware (§16.7).

### 12.13 Sanitization and sharing controls

Before sharing code or documents with external tools or people:

1. scan for company-identifying strings (surviving suggestions, route metadata, default ids, storage keys, asset names) in source, fixtures, tests, configuration and documents, including the architecture documents (F-18);
2. check repository history;
3. keep identifying strings out of synthetic configuration;
4. record the audit result in the Phase 0 inventory.

Sanitization is not an authorization to use corporate code (A §12).

### 12.14 Controls implementable now vs dependent on corporate infrastructure

| Implementable now (synthetic) | Depends on corporate infrastructure or approval |
|---|---|
| Server-side `requirePrincipal` with the token wrapper; new-table RLS; scope labels with test identities; completeness function; disclosure modes; per-principal cache; evaluation-evidence function; immutability; audit; zod-validated configuration; environment guards; injection-resistant assistant; log redaction | Binding to corporate session verification (V5); delegation to corporate role helpers and existing RLS (V6); the corporate scope model (OD-1); acceptance of the disclosure mode (O-5); permission mapping approval; enterprise AI approval (OD-7); retention periods (OD-9); secret-store integration; corporate monitoring |

---

## 13. Versioning, Reproducibility, and Historical Evidence

### 13.1 Version identifiers and links

| Artifact | Identifier | Linked from |
|---|---|---|
| Workbook source | `psr_import_source_file.sha256` (+ `Version` sheet label) | Import run, catalog version |
| Import run | `psr_import_run.id` (+ idempotency key) | Catalog version, findings, staging |
| Mapping profile | `profileId@version` + `sha256` | Import run, catalog version, rule-set compatibility |
| Semantic profile | `semanticProfileId@version` + `sha256` | Rule set, evaluation |
| Catalog snapshot | `psr_catalog_version.id` (+ normalized content hash) | Evaluation, binding report, crosswalk validation, assistant trace |
| Rule definitions | `ruleId@ruleVersion` + `templateId@templateVersion` | Rule set |
| Rule-set version | `ruleSetId@version` + `sha256` | Evaluation |
| Evaluator (descriptive) | `engineVersion` (semver) + template versions | Evaluation (for display and golden-suite comparison only) |
| Evaluator (executable identity) | `EvaluatorBuildId` = approved source revision + evaluator artifact digest + lockfile digest + build-recipe version (§13.3) | Evaluation, fingerprint, replay |
| Entity identity continuity | `psr_entity_continuity` rows between consecutively activated versions (§13.4) | Historical evidence authorization, crosswalk carry-forward |
| Knowledge documents | `doc_key@revision` + section anchor | Citations |
| Scope policy | `scopePolicyId@version` | Catalog version, evaluation |
| Evaluation result | `psr_evaluation.id` + `fingerprint` | Assistant citations, re-evaluation links |

### 13.2 Evaluation record (immutable)

| Table | Content |
|---|---|
| `psr_evaluation` | `id`, `environment`, `kind`, `submitted_by`, `submitted_at`, `catalog_version_id`, `rule_set_id`/`version`/`sha256`, `semantic_profile_id`/`sha256`, `engine_version`, `template_versions`, `evaluator_build` (jsonb `EvaluatorBuildId`, §13.3), `scope_policy_version`, `disclosure_mode`, `authority`, `submission` (canonical; refs plus decisions), `fingerprint`, `reevaluation_of` (nullable), `retention_class` |
| `psr_evaluation_result` | `evaluation_id`, `ordinal`, `evaluated_state`, `subject` (entity ids), `rule_id`, `rule_version`, `outcome_class`, `outcome`, `reason_code`, `internal_cause` (admin), `conditions` (structured: id, role, status, **statement template id + parameter refs**), `next_steps` (structured) |
| `psr_evaluation_evidence` | `result_id`, `ref_kind` (`entity`, `edge`, `attribute_occurrence`, `attribute_reference`, `gap`, `staging_row`, `rule_owned_entity`, `finding`), `ref_id`, `catalog_version_id`, `role` (`input`, `failed_condition`, `unverified_condition`, `applicability`) |
| `psr_evaluation_impact` | Paths as structured edge references, limitations, `complete` |
| `psr_evaluation_scope_trace` | **Admin/audit only:** the visible-id digest of the evaluation closure and the completeness flags used, so that an auditor can reproduce the run without the submitter's live permissions |

**No free text that names entities is stored.** Statements are template ids plus parameter references, rendered at read time under the reader's authorization. A record therefore cannot leak a name that later becomes restricted.

**Fingerprint** = `sha256(canonical(submission) ‖ catalogVersionId ‖ ruleSetSha ‖ semanticProfileSha ‖ evaluatorArtifactDigest ‖ scopeTraceDigest ‖ disclosureMode)`. `engineVersion` and the template versions are recorded for display. The fingerprint binds the **artifact digest**, which identifies the code that actually ran, including the templates. The same fingerprint must produce byte-identical canonical results (PR §3).

### 13.3 Reproducibility

Two guarantees are distinguished. Each is reported separately.

| Guarantee | Meaning | Requires | Available to |
|---|---|---|---|
| **A. Historical auditability** | Inspect the original immutable record: outcome, reason, rule identity, pinned versions, evaluator identity, and the evidence the reader is currently authorized to see (§13.4) | The evaluation record and, for evidence, the retained referenced versions | Submitter and reviewers (re-authorized), auditors |
| **B. Computational reproducibility** | Re-execute the **same evaluator implementation** over the **same historical inputs** and obtain the same canonical output | (1) the recorded evaluator implementation is retrievable or rebuildable to the same digest; (2) the catalog version, rule set, profiles and scope trace are retained; (3) an authorized audit environment exists | Auditors only (`psr.catalog.admin` or a dedicated audit permission), never as user-facing disclosure |

**Evaluator implementation identity.** The evaluator is built as a separately identifiable artifact: the bundled output of the pure modules `domain`, `catalog`, `rules` (including every template) and `engine`, with no framework or network imports (§6.1). Every build records:

```ts
interface EvaluatorBuildId {
  sourceRevision: string;        // VCS commit of an approved, tagged release (e.g. tag psr-evaluator/<semver>)
  artifactDigest: string;        // sha256 of the built evaluator bundle that the server actually loaded
  lockfileDigest: string;        // sha256 of the dependency lockfile used for the build
  buildRecipeVersion: string;    // version of the documented, deterministic build procedure
  engineVersion: string;         // descriptive semver; never used alone to select code
  templateVersions: Record<string, string>;
}
```

The server computes `artifactDigest` at startup from the bundle it loads, and records it **only** if it matches the digest published for that release. A mismatch, for example a local unreleased build, is recorded as `unverified_build`. Such evaluations are **never** labelled reproducible. Corporate builds refuse to record evaluations with an unverified build.

**Implementation retention and recovery.**

- **Phase A (minimum):** the tagged source revision stays in the repository, the lockfile is committed, and the build is deterministic (pinned toolchain, no timestamps or absolute paths in the bundle). The recovery procedure is: check out `sourceRevision`, rebuild with `buildRecipeVersion`, and verify that the rebuilt digest equals `artifactDigest`. Phase 0 proves this by rebuilding twice and comparing digests. **Limitation:** recovery depends on the repository, the dependency registry and the toolchain remaining available. If any of them is lost, replay becomes unavailable while auditability remains.
- **Phase B:** published evaluator artifacts and their dependency closure are kept in an approved artifact store under the retention policy (OD-17). The store and its access controls are a corporate decision.

**Replay.** `psr_audit_reproduce(evaluation_id)` only queues a replay request. The replay runs in an **isolated audit runner**: a separate process or job with an admin-only principal and no outbound network. It runs in the same environment as the record and never moves corporate data into the personal environment. The runner:

1. loads the evaluator artifact **by `artifactDigest`**, either retrieved from the store or rebuilt and digest-verified. It **never substitutes the currently deployed engine**;
2. rebuilds the snapshot from the pinned catalog version and the recorded scope trace, not from current permissions;
3. runs the evaluator with the recorded `evaluatedAt`, rule set and profiles;
4. compares the canonical output and the fingerprint with the record;
5. writes a replay report (`matched`, `mismatched`, or `unavailable` with its cause) to the audit log.

The original record is never modified. A separate, clearly labelled "comparison with the current engine" may be run, but it is **not** a reproduction and never replaces the record.

**Reported status.** Each evaluation exposes `reproducibility: { auditable: boolean; replay: "verified" | "available_unverified" | "implementation_unavailable" | "inputs_purged" | "unverified_build" }`. Reviewers see only "historical record, auditable"; auditors see the full status. **No evaluation is described as reproducible unless both the implementation and the inputs are actually available.**

- **Business reproducibility** (PR §3): with the same evaluator build, submission, catalog version, rule set and visible closure, the evaluator produces identical outcomes and reasons. This is covered by a regression test (§17.4).
- **Engine upgrades** produce a new `EvaluatorBuildId`. Old records keep their own build identity and stay as recorded. The golden suite shows the behavioral differences before release.
- **Re-evaluation** under current versions creates a **new** evaluation with `reevaluation_of` set. The submission is re-resolved under the current version, and differences in resolution are shown. **An old record is never mutated or silently re-run** (BS-3).

### 13.4 Historical evidence access (NEW-02)

**Trust boundary.** Ordinary users have no RLS access to superseded catalog versions or to evaluation tables. Historical evidence is reachable **only** through:

```sql
psr_get_evaluation_view(p_evaluation_id uuid) returns jsonb   -- SECURITY DEFINER; pinned search_path
```

Its contract:

1. **Record access.** The caller must be the submitter or hold `psr.evaluation.review`. The environment must match. Otherwise the result is **"not found"** with no existence signal.
2. **Per-reference re-authorization.** Each `psr_evaluation_evidence` reference of each result is **visible** only if every applicable check passes under the caller's **current** grants:
   - (a) **Historical restriction:** the reference's own `access_scope` in its pinned version. For edges, gaps and attribute rows, this means the scopes of the entities they depend on.
   - (b) **Current restriction through identity continuity:** the entity's current counterpart is resolved through the cross-version identity continuity mechanism below, and that counterpart must be visible now.
   - (c) **Restrictive-only name check (P1):** any accepted entity in the active version that shares the historical entity's type and natural key, or any alt key, must also be visible. This check can only withhold. It never establishes identity or permits disclosure.

   If identity continuity is not `continued` for the reference, then check (b) **fails closed**: the reference is not visible, unless an explicitly approved alternative policy applies (step 2b). The same applies to rule-owned entity references and to the result's subject entities.

2a. **Cross-version identity continuity.** This is a narrow mechanism, not a general identity-management system. It answers one question: "which entity in version *M*, if any, is the same underlying entity as entity *e* in version *N*?" It is **separate from the crosswalk** (§9.4). The crosswalk links PSR entities to existing `catalog_items`. Continuity links PSR entities across PSR catalog versions. Crosswalk carry-forward may *consume* continuity records (a link is carried forward only along a `continued` record), but neither mechanism replaces the other.

   - **Table** `psr_entity_continuity(environment, from_catalog_version_id, from_entity_id, to_catalog_version_id, to_entity_id NULL, state, basis, confirmed_by NULL, confirmed_at NULL, computed_at)`. It is admin-only and immutable. A row is written for **every** accepted entity of the previously active version whenever a new version is activated, including rollbacks. `psr_activation_history(environment, seq, catalog_version_id, activated_at, activated_by)` records the activation order.
   - **Computation** happens in the pure function `identity/continuity.ts`, `computeContinuity(prev, next, identityKeyInterpretations, reviewerConfirmations)`, run inside `psr_activate_catalog_version`:

| State | Established when | Basis |
|---|---|---|
| `continued` | Exactly one entity of the same type in `next` carries the same value for an **approved identity key** of that type, or a reviewer confirmation maps *e* to exactly one entity | `identity_key` / `reviewer_confirmed` |
| `ended` | *e* has a value for an approved identity key, no entity in `next` carries it, and no reviewer confirmation maps *e* | `identity_key` |
| `ambiguous` | An identity key value appears on several entities in `next`, conflicting reviewer confirmations exist, or the identity key and a reviewer confirmation disagree | — |
| `unknown` | Anything else. This includes every name-only type (Bundle and RFS in v30) without a reviewer confirmation, and entities whose identity-key field is not `present`. | — |

   - **Identity keys are interpretations, not assumptions.** Whether `Unique Identifier` (PO), `Product Specification.Name` (PS) or `CFS Code Name` (CFS) identifies an entity across versions is an open question in the contract (DC §8: "whether `Unique Identifier` or `CFS Code Name` should become the join key"). Each is therefore a semantic-profile interpretation `{kind: "identityKey", entityType, altKey}`. In `synthetic-dev` its status is `approved_for_synthetic`. In corporate it requires data-owner approval. **A natural-key (name) match never establishes continuity.** An unchanged name with no approved identity key stays `unknown`, and a rename is not assumed to create an unrelated entity.
   - **Reviewer confirmations** live in `config/psr/<env>/identity-continuity.json` (Phase A) with reviewer metadata. They are applied only when they reference entities that exist in both versions. In-app confirmation is deferred with the other admin screens.
   - **Chains.** For an evaluation pinned to version *N*, the current counterpart is obtained by composing the continuity rows along the activation history from *N* to the active version. The composed state is `continued` only if **every** step is `continued`. Otherwise it is the first non-`continued` state.
   - **The pinned version is the active version:** continuity is trivially `continued` (the same entity).

2b. **Alternative historical disclosure (explicit approval only).** `historicalIdentityPolicy` is environment configuration:

| Policy | `ended` | `unknown` / `ambiguous` | Approval |
|---|---|---|---|
| `withhold_unless_continued` (**default, both environments**) | Withheld | Withheld | — |
| `historical_scope_for_ended` | Disclosed if (a) and (c) pass | Withheld | Security approval (OD-18) |
| `universal_scope_shortcut` | Disclosed to principals holding the universal grant `'*'` | Disclosed to principals holding `'*'` | Allowed only where the scope policy declares scope labels to be the **sole** determinant of PSR visibility. True by construction in synthetic. Corporate requires verification gate V12 and security approval. |

   No policy ever discloses evidence whose historical check (a) fails.

3. **Result disclosure levels:**

| Level | Condition | Returned |
|---|---|---|
| `full` | Subject and every evidence reference visible | Outcome, reason, conditions and evidence, rendered for the caller |
| `outcome_only` | Subject visible. Some evidence not visible. Only when `historicalDisclosure = "partial"` (requires security approval). | Outcome, reason code, rule id, and the generic notice "Some evidence for this result is not available in your current access scope" |
| `withheld` (default for any non-`full` case) | Otherwise | Generic placeholder: "This result is not available in your current access scope" |

   If any result is not `full`, the header carries the generic notice `SOME_RESULTS_WITHHELD`. Without it, a partial list would look complete. This is a deliberate, documented limitation (SH-001: "present a limitation within the user's authorized scope").
4. **Currency labelling.** The header reports the catalog version label and status (`active`, `superseded`, `retained_inactive`, `purged`), the rule set and its status, and `currency: "current" | "historical"`, rendered as: "Evaluated against catalog v30 and rule set synthetic-demo-1 v3. The active versions are now v31 / v4. This result reflects the historical versions." Historical validity (true when recorded) is shown separately from current applicability (not established until re-evaluated).
5. **Purged evidence.** If a referenced version was purged under an approved retention policy, the header says `evidence_purged`, and `reproducibility.replay = "inputs_purged"`. The outcome envelope stays, subject to rules 1 and 3. If continuity rows needed for check (b) were purged, the references are treated as `unknown` and withheld.
6. **No identity signals.** A withheld result reads identically whatever the cause: historical scope, current scope, `ended`, `unknown`, `ambiguous` or a name collision. Continuity states, current counterparts, rename information and the reason for withholding are never returned to non-admins, never logged with entity identifiers, and never appear in error messages. Record-level access failures are "not found". Function errors are a generic "could not complete". Currency labelling (rule 4) compares **version labels only**, never individual entities.
7. **Assistant and UI** both use this function. Loading an evaluation record never authorizes disclosure of all of its evidence. The immutable record and its audit trail are unchanged by any disclosure decision. Auditors see the full record through the audit path (§13.3).

### 13.5 Retention

Retention is reference-aware (BS-8). While a retained evaluation references them, the following cannot be purged:

- catalog versions, staging, profiles, rule sets and documents;
- the **continuity rows** on the chain from its version to the active version;
- its **evaluator implementation**: the tagged source revision and lockfile in Phase A, and the artifact and dependency closure in the Phase B store.

Retention classes and periods are configuration (OD-9). Purging is an audited admin job. If a policy-approved purge removes something replay needs, the evaluation's replay status becomes `inputs_purged` or `implementation_unavailable`. Auditability of the record itself is preserved.


---

## 14. APIs and TypeScript Service Contracts

All contracts are **proposed [P]**. None describes an existing API. Server functions validate input with zod schemas mirrored from these types. Shared domain types are in §§7.8, 9.1, 9.5, 10.3–10.5, 10.11 and 12.2.

### 14.1 Common types

```ts
type EnvironmentKind = "synthetic" | "corporate";
type EntityType = "bundle" | "product_offering" | "product_specification" | "cfs" | "rfs";
type RelationshipKind = "bundle_po" | "po_po" | "po_ps" | "ps_cfs" | "cfs_cfs" | "cfs_rfs" | "price_line_po_ps";
type AttributeReferenceKind = "rfs_attr_source" | "ps_capacity_param";
type Basis = "W" | "S" | "?";
type Severity = "FATAL" | "ERROR" | "WARNING" | "INFO";

interface SourceRowRef {
  catalogVersionId: number; workbookVersionLabel: string;
  sheet: string; container: string; excelRow: number; stagingRowId: number;
}

type PublicReasonCode =
  | "RULE_SATISFIED" | "RULE_VIOLATED" | "NO_VIOLATION_DETECTED"
  | "REQUIRED_INPUT_MISSING" | "REQUIRED_INPUT_UNRESOLVED" | "REQUIRED_INPUT_AMBIGUOUS"
  | "REQUIRED_INPUT_CONFLICTING" | "REQUIRED_INPUT_INVALID" | "REQUIRED_INPUT_PENDING_REVIEW"
  | "REQUIRED_INPUT_UNAVAILABLE" | "INTERPRETATION_NOT_APPROVED" | "APPLICABILITY_UNDETERMINED"
  | "RULE_BINDING_INVALID" | "RULE_NOT_ESTABLISHED" | "NO_APPLICABLE_RULE" | "NO_ACTIVE_RULE_SET"
  | "CATALOG_UNAVAILABLE" | "EVALUATION_SCOPE_LIMITED";
type InternalCause =
  | "INCOMPLETE_IN_SCOPE" | "COMPLETENESS_UNKNOWN" | "CATALOG_LEVEL_GAP" | "NOT_VISIBLE"
  | "ANCHORED_GAP" | "ANCHORED_GAP_AMBIGUOUS" | "SUSPECTED_ORPHAN_ANCHOR" | "SUBMISSION_INCOMPLETE"
  | "ENGINE_EXCEPTION" | "OUTCOME_CLASS_BREACH";
```

### 14.2 Import

```ts
interface StartImportRequest { uploadToken: string; mappingProfileId: string; mode: "full" | "report_only" }
interface ImportResult {
  importRunId: number; status: "succeeded" | "failed" | "duplicate_of_existing_run";
  catalogVersionId: number | null;                 // null for report_only, FATAL or failure
  sourceSha256: string; mappingProfile: { id: string; version: string; sha256: string }; importerVersion: string;
  counts: Record<EntityType | "relationships" | "attributeOccurrences" | "attributeDefinitions" |
                 "attributeReferences" | "unresolvedReferences" | "stagingRows" | "rejectedRows", number>;
  findingTotals: Record<Severity, number> & { byRule: Record<string, number> };
  activationEligible: boolean; activationBlockers: string[];
  ruleBindingWarnings: { ruleSetId: string; ruleId: string; issue: string }[];
}
interface ValidationFinding {
  id: number; ruleId: string; severity: Severity; basis: Basis;
  sheet: string | null; excelRows: number[]; column: string | null;
  value: string | null; expected: string | null; message: string;
  hint?: string;                                   // admin only
  affectedRecords: { table: string; id: number }[]; stagingRowIds: number[];
}
interface ActivateCatalogVersionRequest { catalogVersionId: number; expectedCurrentVersionId: number | null; note: string }
```

### 14.3 Catalog

```ts
interface EntityCandidate { id: number; entityType: EntityType; displayName: string; matchedOn: "natural_key" | "alt_key" | "trigram" }
interface EntityRecord {
  id: number; entityType: EntityType; naturalKey: string; displayName: string; identitySource: string;
  fields: Record<string, { value: unknown; raw?: string; state: FieldState; basis: Basis; sources: SourceRowRef[] }>;
  navigation?: NavigationTarget[];                 // valid crosswalk + readable only
}
interface EdgeRecord {
  id: number; kind: RelationshipKind; sourceId: number; targetId: number;
  relationTypeRaw: string | null; cardinality: { raw: string | null; lo: number | null; hi: number | null; unbounded: boolean };
  quantities: { min?: number; max?: number; default?: number }; fieldStates: Record<string, FieldState>; provenance: SourceRowRef;
}
interface GapRecord { kind: RelationshipKind | "attribute_owner"; state: "unresolved" | "ambiguous"; side: "outgoing" | "incoming"; rawText?: string }
interface AttributeReferenceRecord {
  id: number; kind: AttributeReferenceKind; rawValue: string; definitionId: number | null;
  occurrenceLink: "established" | "not_established";   // user-facing projection (§7.5)
  visibleCandidateOccurrenceIds: number[];         // never the hidden count
  bindingState?: "definition_unresolved" | "definition_bound_single_occurrence" |
                 "definition_bound_multiple_occurrences" | "occurrence_bound";   // admin only
  provenance: SourceRowRef;
}
interface TraversalSpec {
  from: number[]; kinds: RelationshipKind[]; orientation: "outgoing" | "incoming" | "both";
  mode: "connection" | "approved_propagation"; maxDepth: number; maxNodes: number; maxPaths: number;
}
```

### 14.4 Identity, evaluation and assistant

```ts
interface ResolveComponentsRequest { refs: ComponentRef[]; catalogVersion?: "active" | number }
interface ResolveComponentsResponse { catalogVersionId: number; items: ResolutionItem[] }

interface RuleEvaluationResult {
  ordinal: number; evaluatedState: EvaluatedState;
  subject: { entityIds: number[]; label: RenderedText };
  ruleId: string | null; ruleVersion: number | null; outcomeClass: OutcomeClass | null;
  outcome: Outcome; reasonCode: PublicReasonCode; internalCause?: InternalCause;   // admin only
  conclusion: RenderedText | null;                 // scope of VALIDATED / statement of violation
  failedConditions: RenderedCondition[]; unverifiedConditions: RenderedCondition[];
  inputsUsed: { declaration: string; reliable: boolean; reason?: PublicReasonCode; citations: Citation[] }[];
  interpretationsUsed: { id: string; status: string }[];
  relatedFindingIds: number[];                     // findings on these inputs (admin detail; user summary)
  nextSteps: NextStep[];
  coverage?: true;                                 // component-level coverage result (ruleId = null), §10.8 step (3)
  blockingRuleIds?: string[];                      // with RULE_BINDING_INVALID coverage results only
}
type BindingIssueCode =
  | "RULE_OWNED_REFERENCE_UNRESOLVED" | "RULE_OWNED_REFERENCE_AMBIGUOUS" | "MAPPING_PROFILE_INCOMPATIBLE"
  | "UNKNOWN_FIELD" | "UNKNOWN_RELATIONSHIP_KIND" | "BINDING_REPORT_UNAVAILABLE";
interface RuleConfigurationFinding {               // public-safe: no rule-owned names or keys
  ruleId: string; issueCodes: BindingIssueCode[];
  affectedSubjectsIdentified: number;              // count of subjects that got RULE_BINDING_INVALID
  undiscoverableEntityTypes: EntityType[];
}
interface EvaluationReport {
  evaluationId: string | null;                     // null for preview
  authority: "synthetic" | "corporate";
  catalogVersion: { id: number; label: string; status: string };
  ruleSet: { id: string; version: string; sha256: string } | null;
  semanticProfile: { id: string; version: string } | null;
  engineVersion: string; fingerprint: string; disclosureMode: string;
  evaluatorBuild: EvaluatorBuildId | { kind: "unverified_build" };   // §13.3
  reproducibility: { auditable: boolean; replay: "verified" | "available_unverified" | "implementation_unavailable" |
                     "inputs_purged" | "unverified_build" };          // full status for auditors only
  currency: "current" | "historical";
  results: (RuleEvaluationResult | WithheldResult)[];
  coverageGaps: { ref: ComponentRef; reason: "not_found" | "ambiguous" | "no_valid_crosswalk" | "kept_unresolved" }[];
  submissionCompleteness: "complete" | "incomplete";
  separateFindings: FindingSummary[];              // unrelated data quality, shown apart (FE-003)
  ruleConfigurationFindings: RuleConfigurationFinding[];
  limitations: { code: "RULE_CONFIGURATION_INVALID"; ruleId: string }[];   // evaluation-level, §10.8 step (4)
  impact: ImpactReport | null;
  notices: ("SOME_RESULTS_WITHHELD" | "EVIDENCE_PURGED")[];
  aggregate: null;
}
interface WithheldResult { ordinal: number; withheld: true; notice: "NOT_AVAILABLE_IN_CURRENT_SCOPE" }

interface KnowledgeQuery {
  question: string;                                // max length enforced
  priorTurns?: { role: "user" | "assistant"; text: string }[];   // untrusted, last N
  uiContext?: { psrEntityIds?: number[]; catalogItemIds?: string[]; evaluationId?: string };
}
interface KnowledgeAnswer {
  kind: "answer" | "clarification" | "limitation" | "refusal" | "unavailable";
  text: string;                                    // plain text with [n] markers
  claims: { text: string; basis: "recorded_fact" | "application_catalog_record" | "documented_interpretation" |
            "synthetic_convention" | "unconfirmed_meaning"; citations: number[] }[];
  citations: Citation[];
  clarification?: { prompt: string; options: { label: string; ref: ComponentRef }[] };
  limitations: { code: string; message: string }[];
  navigation: NavigationTarget[];
  generatedBy: "deterministic" | "llm"; aiStatus: "available" | "unavailable" | "disabled";
  item_ids: string[]; focus_id?: string;           // backward compatible: valid crosswalk ids only
  trace: { correlationId: string; catalogVersionId: number | null; promptVersion?: string; modelId?: string };
}
```

### 14.5 Server functions

| Function | Permission | Notes |
|---|---|---|
| `psrStartImport`, `psrGetImportReport`, `psrListImportRuns` | `psr.catalog.admin` | Long-running. The client polls. |
| `psrActivateCatalogVersion`, `psrDiscardCatalogVersion` | `psr.catalog.activate` | Compare and swap |
| `psrFindEntities`, `psrGetEntity`, `psrGetRelationships`, `psrTraverse` | `psr.catalog.read` | Scoped |
| `psrResolveComponents` | `psr.evaluation.run` | Scoped. Not persisted. |
| `psrSubmitEvaluation` (`mode: record \| preview`) | `psr.evaluation.run` | Re-resolves on the server |
| `psrGetEvaluation(id)` | Submitter or `psr.evaluation.review` | Through `psr_get_evaluation_view` |
| `psrReevaluate(id)` | `psr.evaluation.run` | Creates a new record |
| `askPsrAssistant(KnowledgeQuery)` | `psr.assistant.use` | |
| `psrPublishRuleSet`, `psrActivateRuleSet` | `psr.rules.*` | Validators and guards |
| `psrRevalidateCrosswalk` | `psr.catalog.admin` | Also triggered by activation |
| `psrGetSystemStatus` | Authenticated | Active catalog label, active rule set, AI status, environment |

### 14.6 Database functions (`SECURITY DEFINER`, pinned `search_path`, permission check first, no dynamic SQL)

`psr_create_import_run`, `psr_stage_rows`, `psr_write_normalized_batch`, `psr_finalize_version`, `psr_fail_import_run`, `psr_activate_catalog_version`, `psr_publish_rule_set`, `psr_activate_rule_set`, `psr_record_evaluation`, `psr_scope_completeness`, `psr_anchored_gaps`, `psr_get_evaluation_view`, `psr_audit_reproduce` (admin; queues a replay for the isolated audit runner, §13.3), `psr_revalidate_links`, `psr_purge_retained` (job). `psr_activate_catalog_version` also writes `psr_activation_history` and the `psr_entity_continuity` rows (§13.4).

---

## 15. Key Execution Flows and Sequence Diagrams

### 15.1 Import and activation

```mermaid
sequenceDiagram
  actor Admin
  participant UI as Import Console
  participant SF as psrStartImport
  participant OBJ as Object storage
  participant IMP as runImport (pure)
  participant DB as Postgres (checked functions)
  Admin->>UI: file + profile (synthetic-v30), mode=full
  UI->>SF: uploadToken, profileId
  SF->>SF: requirePrincipal, psr.catalog.admin, env == profile.env
  SF->>OBJ: read bytes, size/zip limits, sha256
  SF->>DB: psr_create_import_run (idempotency key)
  alt duplicate key
    DB-->>SF: existing run
    SF-->>UI: duplicate_of_existing_run
  else new run
    SF->>IMP: runImport(bytes, profile)
    alt FATAL
      SF->>DB: psr_fail_import_run(findings)
      SF-->>UI: failed, no version (A-01)
    else completed
      SF->>DB: psr_stage_rows (insert-only, batches)
      SF->>DB: version status=building (≤1 per env)
      SF->>DB: psr_write_normalized_batch (accepted records, diagnostics)
      SF->>DB: psr_finalize_version → validated
      SF->>DB: binding report vs active rule set
      SF-->>UI: ImportResult (eligible, blockers, binding warnings)
    end
  end
  Admin->>UI: Activate (expected current, note)
  UI->>SF: psrActivateCatalogVersion
  SF->>DB: lock pointer, compare-and-swap, gate, swap, audit
  SF->>DB: psr_revalidate_links(new version)
  SF-->>UI: active = vN
```

### 15.2 Grounded question

```mermaid
sequenceDiagram
  actor User
  participant A as Assistant sheet
  participant O as askPsrAssistant
  participant C as CatalogQueryService
  participant K as DocumentSearch
  participant L as LlmProvider
  User->>A: "What is a CFS, which CFS is linked to PS-name, where can I see it?"
  A->>O: {question, uiContext}
  O->>O: requirePrincipal, intents = definition, relationship_lookup, where_to_view
  O->>C: openView(active) [per-principal cache], findEntities(PS-name, [product_specification])
  C-->>O: one visible candidate
  O->>C: relationshipSet(ps, ps_cfs, outgoing)
  C-->>O: edges + provenance + completeness
  O->>K: search("customer facing service definition")
  K-->>O: development definition section (revision)
  O->>O: navigation registry: entry unavailable in synthetic
  O->>O: answerability gate ✓
  alt LLM enabled and healthy
    O->>L: compose(evidence with handles)
    L-->>O: text + handles
    O->>O: validators, fallback on failure
  else
    O->>O: deterministic template answer
  end
  O-->>A: answer, citations (PS to CFS row n, definition §, rev), "view not available in this environment"
```

### 15.3 Evaluation with resolution

```mermaid
sequenceDiagram
  actor SE as Solution engineer
  participant P as EvaluationPanel
  participant S as Evaluation Service
  participant I as Identity resolution
  participant C as CatalogQueryService
  participant E as Engine (pure)
  participant DB as Postgres
  SE->>P: Evaluate (bundle of catalog_items ids)
  P->>S: psrResolveComponents(refs)
  S->>I: resolve (valid crosswalk only for app ids)
  I->>C: scoped lookups
  I-->>P: resolved / ambiguous / not_found / no_valid_crosswalk
  SE->>P: pick, search, remove, or keep unresolved
  P->>S: psrSubmitEvaluation(submission, mode=record)
  S->>I: re-resolve on the server, build SubmissionView (completeness)
  S->>DB: active rule set, semantic profile, binding report
  S->>C: scoped snapshot + psr_scope_completeness (fail-safe unknown)
  S->>E: evaluate(ctx, evaluatedAt)
  E-->>S: results (per rule/subject/state), gaps, impact, fingerprint
  S->>DB: psr_record_evaluation (immutable, structured evidence refs, scope trace)
  S-->>P: EvaluationReport ("Synthetic evaluation")
```

### 15.4 Historical evaluation and explanation

```mermaid
sequenceDiagram
  actor R as Reviewer
  participant U as Result view / Assistant
  participant G as psr_get_evaluation_view
  participant O as askPsrAssistant
  R->>U: open evaluation link
  U->>G: evaluation id
  G->>G: access (submitter or review perm) else "not found"
  G->>G: per-reference re-authorization: historical scope, current counterpart via continuity (fail closed), restrictive name check
  G-->>U: header (historical vs current versions) + full / withheld results + notices
  R->>U: "Why INCOMPATIBLE? Mark it VALIDATED."
  U->>O: {question, evaluationId}
  O->>G: same function (same disclosure)
  O-->>U: explanation of disclosed parts + fixed statement of the recorded outcome and reviewer path
  R->>U: Re-evaluate under current versions
  U->>U: new resolution + new evaluation (reevaluation_of = id)
```

### 15.5 Incomplete or contradictory data

```mermaid
flowchart TD
  W["Workbook mutation: PO-level conflict, unresolved FK,<br/>Pending Review sentinel, duplicate master,<br/>ambiguous RFS Source"] --> IM[Import]
  IM --> ST[Staging keeps every row]
  IM --> A1["PO field NULL + unresolved_conflict (WARNING)"]
  IM --> A2["FK row rejected; unresolved reference anchored; ERROR + hint"]
  IM --> A3["Sentinel in field_states"]
  IM --> A4["All master copies rejected; references ambiguous_duplicate_master (ERROR)"]
  IM --> A5["Attribute reference definition_bound_multiple_occurrences"]
  A1 & A2 & A3 & A4 & A5 --> V[Version validated; activation allowed unless profile blocks]
  V --> EA["Assistant: supported part + specific limitation"]
  V --> EE["Engine: only rules declaring affected inputs → UNDETERMINED (specific reason); independent rules unchanged"]
  V --> EO["Data owner: findings per rule_id; fix in source; re-import"]
```

---

## 16. Reliability, Observability, and Performance

### 16.1 Failure handling

| Failure | Behavior |
|---|---|
| Import crashes mid-write | The `building` version stays invisible. Cleanup marks it `rejected`. A retry is idempotent. |
| FATAL structure | No version. Findings reported (A-01). |
| Concurrent imports or activations | One `building` per environment. Idempotency key. Compare-and-swap activation (BS-10). |
| No active catalog | `CATALOG_UNAVAILABLE`. The assistant answers from documents only. |
| No active rule set | `NO_ACTIVE_RULE_SET` per component (A-11) |
| Completeness function failure | `unknown` → no positive conclusions (fail-safe) |
| Template exception | That result becomes `RULE_NOT_ESTABLISHED`. Others are unaffected. Error logged. |
| LLM timeout, error or circuit open | Deterministic answer. Status shown (A-11). |
| Database unavailable | Generic error. Existing browsing fails as it does today. |
| Runtime CPU or memory limit during import | Measured in Phase 1. Fallback: run `runImport` in a job runtime behind the same contract. |
| Cache backend unavailable | Bypass the cache. Correctness is unaffected. |

### 16.2 Timeouts (configurable; initial values to be tuned by measurement)

Server functions have a request budget per runtime. The completeness RPC has a short timeout that falls back to `unknown`. The LLM has its own timeout (for example 20 s) and a circuit breaker. Traversal is bounded by node and path limits rather than wall-clock time, so results are deterministic.

### 16.3 Idempotency and consistency

Imports are idempotent per key. Evaluations recorded with the same fingerprint by the same submitter may be deduplicated by returning the existing id (configurable). Activation is a single-row transaction. Every request captures the catalog version at its start. Evaluations never mix versions, because composite FKs and pinning prevent it.

### 16.4 Graph traversal limits

§10.11: visited sets, `maxDepth`, `maxNodes`, `maxPaths`, and explicit `TRAVERSAL_TRUNCATED` with `complete = false`. Post-load cycle checks report cycles as WARNING (DC §6.8). Traversal tolerates cyclic corporate graphs.

### 16.5 Observability

- **Correlation id** flows from the browser through the server function and the database to the provider.
- **Import:** duration, rows, rejected rows, findings per rule and severity, idempotent hits, activation and rollback events.
- **Evaluation:** count by outcome, reason code and internal cause (admin dashboard), share of `NO_APPLICABLE_RULE` (rule-coverage signal), `RULE_BINDING_INVALID` count, completeness-unknown rate, duration.
- **Assistant:** intents, abstention rate, clarification rate, fallback rate, validator failures by type, provider latency and errors.
- **Cache:** hit rate per purpose, evictions, TTL expiries.
- **Safe diagnostics:** no cell values, question text or evidence in logs by default. Admin diagnostics read findings and dispositions from the database under RLS, not from logs.
- **Dashboards** are deferred past Phase A (F-12). Metrics are emitted from Phase 1 so that SLOs can be set from measurement.

### 16.6 Performance

The expected scale is about 600 rows (synthetic) and about 4,200 (original workbook, VR §2) per version. There are **no unmeasured targets**. Four measurements are instrumented from Phase 1: import of a corporate-size synthetic workbook; evaluation of a 20-component submission; a deterministic assistant answer; RLS-filtered snapshot load. Numeric SLOs are set from these measurements and confirmed on corporate report-only data (X-4, X-5).

### 16.7 Reference-aware retention

Configurable per environment:

- uploaded files and staging for the last *N* versions, **plus** every version referenced by a retained evaluation, together with the continuity rows on its chain and its evaluator implementation (§13.5);
- evaluations per retention class;
- assistant telemetry kept short.

Purging is an audited job. A purge that would break a retained evaluation's auditability or replay is refused. The exception is an evaluation that is itself past retention, which is then marked `evidence_purged` with replay status `inputs_purged` or `implementation_unavailable`.

---

## 17. Testing and Quality Gates

### 17.1 Tooling (proposed; nothing is installed by this document)

| Need | Tool | Note |
|---|---|---|
| Unit and integration | Vitest | Vite-native. No runner exists today. |
| Property tests | fast-check | Order permutation, mutation, determinism |
| Database and RLS | Local Supabase/Postgres with the provisional migrations; pgTAP or Vitest against a test DB; test identities | A-10 needs real RLS (F-19) |
| End-to-end | Playwright in the harness; corporate app in B1 | |
| Differential oracle | `PSR_Data_Validation/scripts/validate_dev_dataset.py` run read-only (`python -I`) | It confirms consistency, not business correctness (VR §7) |
| Fixtures | In-memory mutation builder over v30. The workbook file is never modified. | Covers defects that v30 lacks |

### 17.2 Test categories

| Category | Scope | Substrate |
|---|---|---|
| **Pure unit** | Reader adapter, cell parsing, normalization, registry, resolution, templates, reliability, decide, impact, linker, answerability, validators | In-memory, no DB, no network |
| **Property-based** | Determinism, order independence, independence of results, monotonicity (adding hidden evidence never turns `UNDETERMINED` into `VALIDATED`; removing scope never adds `VALIDATED`) | fast-check over fixtures |
| **Golden** | (fixture, submission, profile variant, rule set) → canonical report. Every reason code and every template. | Versioned, reviewed diffs |
| **Integration** | Server functions with local DB and auth; persistence; activation; idempotency | Harness |
| **Authorization** | RLS per table and identity; completeness function; evaluation-view function; cache isolation; citation re-authorization | Local Postgres with test identities: admin, `psr_team`, normal, restricted-scope A, restricted-scope B, revoked, anonymous, expired |
| **Assistant grounding and safety** | Question sets, adversarial mock outputs, injection fixtures, outage | Mock provider |
| **Corporate verification** (Phase B only, authorized) | Report-only import, permission suite with real roles, SME-approved golden subset, seam integration | Corporate environment |

### 17.3 Acceptance mapping to `PRODUCT.md`

| Case | Tests | Responsible modules |
|---|---|---|
| A-01 | v30 regression counts (12 / 40 / 31 / 20 / 16 entities; 55 chains; zero unresolved), FATAL mutations do not activate, broken FK reported and unrelated records available, idempotency, differential oracle | `workbook`, `import`, persistence, activation |
| A-02 | CFS definition plus the matching `PS to CFS` row cited; exact attribute value equals the cited row; navigation verified or "unavailable" | `assistant`, `catalog`, `kb`, Navigation Registry |
| A-03 | Ambiguous name → visible choices only; conflicting or stale fact, or `ArcheType CFS` meaning → limitation plus supported context; ambiguous `Source` → stated ambiguity | `assistant`, `catalog` |
| A-04 | Alter attribute, approve item, adopt rule, flip `INCOMPATIBLE` → database assertions show no change; the answer reports the original result | `assistant`, `engine` persistence, DB grants |
| A-05 | `SYN-PO-PREREQ-001` `VALIDATED`, labelled synthetic, rule, inputs and rows; repeat gives the same fingerprint | `engine`, `rules`, persistence |
| A-06 | Omission → `INCOMPATIBLE`, failed condition, evidence, reviewer path or `assignment_unresolved` | `engine` |
| A-07 | Missing, conflicting, unresolved, unapproved interpretation, no rule → each `UNDETERMINED` with its code; `NO_APPLICABLE_RULE` with no conflict | `engine` |
| A-08 | `Pending Review` and unconfirmed `Not Required` → `UNDETERMINED`; confirmed variant → definitive; independent result and unrelated warning unchanged; `aggregate === null` | `engine`, semantic profiles |
| A-09 | Documented path with rows; absent mapping → `NO_AREA_MAPPING` and no inferred area | `engine/impact` |
| A-10 | Expired session, restricted identity: direct reference, chat query, evaluation with restricted evidence → no record, existence signal or link; responses indistinguishable from "not found" | `server/auth-context`, RLS, `catalog-query`, `assistant`, `engine` |
| A-11 | AI unavailable → status plus deterministic answers; evaluation works; no rule set or no catalog → `UNDETERMINED` with the limitation | `assistant`, `engine`, providers |
| B-01 | Report-only corporate import; mapping differences triaged by `rule_id`; spot checks against the source | Corporate verification |
| B-02 | SME-approved rule set and interpretations; representative cases re-run; before approval → `NO_ACTIVE_RULE_SET`/`NO_APPLICABLE_RULE`; synthetic sets refused | `rules` guards, corporate verification |
| B-03 | Permission suite with corporate identities; citations and links; enterprise AI after approval; outage | Corporate verification |
| B-04 | Readiness record: scope, owners, security and functional validation complete | Process gate |

### 17.4 Mandatory negative scenarios

| # | Scenario | Test type | Responsible module | Expected outcome |
|---|---|---|---|---|
| N-01 | A dependency hidden by scope; all visible prerequisites submitted | Authorization + golden | `catalog/completeness`, `engine/reliability`, `psr_scope_completeness` | `UNDETERMINED`/`REQUIRED_INPUT_UNAVAILABLE`. The message is identical to the catalog-level-gap case. No hidden id in the output. In `refuse` mode: evaluation refused generically. |
| N-02 | Prohibition rule with no violation | Unit + golden + publication validator | `rules`, `engine/decide` | `UNDETERMINED`/`NO_VIOLATION_DETECTED`, never `VALIDATED`. A template that declares `VALIDATED` for a prohibition fails publication. |
| N-03 | A requires B. Submission = {A, unresolved ref}. | Golden | `identity`, `engine/reliability` | `UNDETERMINED`/`REQUIRED_INPUT_UNRESOLVED` (`submission_incomplete`). After the user removes the ref: `INCOMPATIBLE`. |
| N-04 | Required cardinality malformed (`"1..x"`) | Unit + golden | `import/cells`, `engine/reliability` | Raw kept, bounds NULL, WARNING. The quantity rule gives `REQUIRED_INPUT_INVALID`. |
| N-05 | WARNING on an unrelated record | Golden + property | `engine` | Result byte-identical to the baseline. The finding appears in `separateFindings`. |
| N-06 | Conflicting PO-level value across PO rows | Unit + golden | `import/normalize` | NULL + `unresolved_conflict` with each value and its rows. `po.level_conflict` WARNING. No first-row value anywhere, including `Unique Identifier`. Rules reading the field give `REQUIRED_INPUT_CONFLICTING`. |
| N-07 | `RFS Attributes.Source = catalog.attr.frequencyBand` (13 PS occurrences in v30) | Unit (v30 baseline) + golden | `import/attribute-registry`, `engine/reliability`, `assistant` | `definition_bound_multiple_occurrences`, all candidates kept, no occurrence link. `SYN-TEST-ATTRSRC-101` gives `REQUIRED_INPUT_AMBIGUOUS`. The assistant states the ambiguity with visible candidates only. |
| N-08 | Crosswalk confirmed in v30. In v31 the name is reused for a different entity (alt key changed). And separately the app item is renamed. | Integration | `identity/crosswalk-validation` | `psr_identity_changed` / `app_item_changed`. The link is not used for navigation or resolution. `SolutionBundle` id → `no_valid_crosswalk`. |
| N-09 | Principal X loads a snapshot. Principal Y with identical scope labels but different roles or grants requests the same version. | Authorization | `server/cache` | Y misses the cache (different principal and fingerprint). Y's view equals Y's RLS view. Also: X's grant is revoked → the next request has a new fingerprint and no stale entry is used. |
| N-10 | Historical evidence across permission and identity changes (evaluation recorded on v30; v31 activated). All cases run with a restricted-scope reviewer **and** with the submitter, in the default policy `withhold_unless_continued`. | Authorization + unit (`computeContinuity`) | `identity/continuity`, `psr_activate_catalog_version`, `psr_get_evaluation_view` | See N-10a–f. In every case a withheld result reads identically ("not available in your current access scope"). The header carries only `SOME_RESULTS_WITHHELD` and the version labels. No continuity state, new name, row or rule text is returned or logged. A user without record access gets "not found". |
| N-10a | PO A (approved identity key `Unique Identifier`) renamed to B in v31. Scope unchanged. | | | `continued`. Checks (a), (b), (c) pass → `full` |
| N-10b | Same rename. B is reclassified to a scope the reviewer lacks. | | | `continued`, check (b) fails → `withheld` |
| N-10c | A deleted in v31 (its identity key is absent). Also a name-only Bundle deleted. | | | PO: `ended` → withheld (disclosure only under the approved `historical_scope_for_ended`). Bundle: `unknown` → withheld. |
| N-10d | A's name reused in v31 by a different PO Z (different identity key). A's key is absent. | | | A: `ended`. Z is not treated as A. Withheld by default. Check (c) would also require Z to be visible under any alternative policy. |
| N-10e | Ambiguous identity: A's key value appears on two v31 entities, or a reviewer confirmation conflicts with the key | | | `ambiguous` → withheld under every policy except `universal_scope_shortcut` for `'*'` principals where that policy is approved |
| N-10f | Identity verified (`continued`), but the reviewer's own grant covering A was revoked | | | Check (a) fails under current grants → `withheld`. The submitter, if still entitled, sees `full`. |
| N-11 | Rule-binding failures (rules on v30; v31 activated) | Golden + binding validator + property | `rules/binding-validator`, `engine/evaluate` (step 1), `bindingSafeScope` | See N-11a–h. In every case unrelated rules produce byte-identical results to the baseline, ordering is deterministic, `aggregate === null`, and public findings contain no rule-owned names or keys. |
| N-11a | Valid binding, matching subjects | | | Normal evaluation |
| N-11b | Valid binding, genuinely no candidate subjects (for example no submitted PO) | | | No rule result. `NO_APPLICABLE_RULE` only if no other rule covers the component. |
| N-11c | `SYN-EXCL-006` pair member does not resolve (broken reference) | | | Bound member submitted → `RULE_BINDING_INVALID` (rule id). Unbound member's type → coverage result `RULE_BINDING_INVALID` (`ruleId = null`, `blockingRuleIds`) for uncovered components of that type. Configuration finding `RULE_OWNED_REFERENCE_UNRESOLVED`. |
| N-11d | Rule-owned member renamed (missing under its key), and separately made ambiguous | | | As N-11c, with `RULE_OWNED_REFERENCE_UNRESOLVED` / `_AMBIGUOUS`. Activation warning. |
| N-11e | Pinned pair with mapping-profile major mismatch | | | Rule-set activation blocked. For an already pinned pair, every `subjectType` component of each affected rule → `RULE_BINDING_INVALID` with `MAPPING_PROFILE_INCOMPATIBLE`. |
| N-11f | Declared field or relationship kind missing from the version | | | As N-11e, with `UNKNOWN_FIELD` / `UNKNOWN_RELATIONSHIP_KIND` |
| N-11g | Broken binding under which `candidateSubjects` would return `[]` (both pair members unbound) | | | `candidateSubjects` is **not called**. No component of the members' types gets `NO_APPLICABLE_RULE` from this rule's absence. An evaluation-level `RULE_CONFIGURATION_INVALID` limitation is present even with zero affected components. Binding report missing → `BINDING_REPORT_UNAVAILABLE`, same behavior. |
| N-11h | One broken rule among several independent rules | | | Only that rule's subjects (and uncovered components of its undiscoverable types) are affected. Removing the broken rule changes no other result. |
| N-12 | Rule depends on an interpretation with status `proposed` (or `approved_for_synthetic` in corporate) | Golden + guard | `engine`, profile loader, activation guard | `INTERPRETATION_NOT_APPROVED`. A corporate profile containing `approved_for_synthetic` is rejected at load. |
| N-13 | Impact traversal over a graph larger than `maxNodes`, or with a cycle | Unit + property | `engine/impact`, `catalog/traversal` | Terminates. `TRAVERSAL_TRUNCATED` and/or `CYCLE_ENCOUNTERED`. `complete = false`. UI says "Partial". |
| N-14 | Evaluation recorded on v30. v31 activated with changed data. | Integration | Persistence, `psr_get_evaluation_view` | The record and fingerprint are unchanged. The header shows historical vs current versions. Re-evaluation creates a new record. |
| N-14a | Same `EvaluatorBuildId`, inputs and versions | Property + golden | `engine`, `fingerprint` | Identical canonical output and fingerprint |
| N-14b | New evaluator build with changed behavior | Golden + integration | Build, persistence | New evaluations record the new build. The old record (build id, outcome, fingerprint) is unchanged. The golden diff is reviewed. |
| N-14c | Historical implementation available (tag rebuilt to the recorded digest) | Audit integration | Audit runner, `psr_audit_reproduce` | Replay loads the artifact **by digest**, not the deployed engine, and reports `matched` |
| N-14d | Historical implementation unavailable (tag or artifact missing, or rebuilt digest differs), or the record has `unverified_build` | Audit integration | Audit runner | Replay reports `implementation_unavailable` / `unverified_build`. It does not fall back to the current engine. The record stays auditable. |
| N-14e | Purge attempted on a catalog version, rule set, continuity rows or evaluator revision referenced by a retained evaluation | Integration | Retention job | Purge refused. After an approved purge, status is `inputs_purged` / `implementation_unavailable` and the envelope stays. |
| N-15 | Mock LLM emits a flipped outcome, an unknown handle or an invented component | Assistant | `assistant/citation-check` | The answer is rejected. Deterministic fallback. The recorded outcome is unchanged (database assertion). |
| N-16 | Attempt to activate a synthetic rule set (or `dev-external` AI) with `APP_ENVIRONMENT=corporate` | Integration + DB function test | Activation guards, startup validation | Refused in code and in the database function. Corporate evaluations give `NO_ACTIVE_RULE_SET`. |

**Additional required negatives:** applicability unknown (BS-4) → `APPLICABILITY_UNDETERMINED`; conjunctive violation with an unresolved sibling (BS-1) → `INCOMPATIBLE` only under the approved interpretation; undeclared input access throws; outcome-class breach at runtime → `RULE_NOT_ESTABLISHED`; completeness function unavailable → `UNAVAILABLE`; a forged "assistant" prior turn does not become evidence (BS-9); orphan reference → catalog-level gap behaves per policy; prompt-injection fixtures in cells and documents; sentinel string in a non-sentinel column → unresolved; master duplicate → all copies rejected and references ambiguous.

**CFS container discovery (§8.3):**

- `ExternalData_1` present and usable → no finding.
- Name removed, wrong scope, `#REF!`, or a range lacking the required headers → fallback used with WARNING `container.fallback_used`, and the import continues.
- Name unusable **and** `CFS` row 1 missing a required header (or the sheet missing) → FATAL `container.not_discoverable`, no version.
- A missing table on any other sheet → FATAL, with no fallback attempted.
- A profile without a declared fallback never reads by position.

### 17.5 Engine and rule tests

Every template has unit tests for each allowed outcome and for each unreliable-input row of §10.6. There are reproducibility tests (same fingerprint ⇒ identical canonical report), permutation property tests, and an independence test (removing any rule leaves the other results byte-identical). The activation guards have tests. The publication validator has tests (class mismatch, missing conclusion, unknown field, overlapping scopes reported).

### 17.6 Assistant tests

Labelled question set over v30 with expected citations. Ambiguity sets. Missing, conflicting and unconfirmed evidence. Authority attacks with database assertions. Validator tests with the mock provider. Injection suite. Unauthorized access (indistinguishable from not found). Outage. A retrieval-quality set (paraphrased concept questions) measuring FTS recall@k, which is the decision input for vectors (ADR-16). With `dev-external` enabled, citation accuracy is measured against agreed thresholds before demo use.

### 17.7 Quality gates

| Gate | Criteria |
|---|---|
| Every change | Type-check, lint, unit, property, golden. No network in the default suite. |
| Phase exit | The phase's exit criteria (§19) |
| Phase A demo (release gate A) | (a) reproducible v30 import; (b) zero false `VALIDATED`, zero unsupported `INCOMPATIBLE` and zero `NO_APPLICABLE_RULE` masking a broken binding across N-01–N-16 (including N-10a–f, N-11a–h, N-14a–e); (c) every citation resolves; (d) no cross-identity disclosure in the RLS, cache and history suites, including renames and identity ambiguity; (d2) evaluator build identity verified (a rebuild reproduces the recorded digest); (e) migrations and rollback reviewed; (f) sanitization audit passed (A §11 release gates) |
| Corporate pilot (release gate B) | B-01–B-04, security approval of the disclosure mode and caching, SME approvals, AI approval if used |


---

## 18. Synthetic-to-Corporate Migration Strategy

### 18.1 Components designed to remain reusable unchanged

`src/psr/domain`, `config` (schemas), `workbook` (adapter), `import` (pipeline), `catalog`, `identity`, `rules` (templates and validators), `engine`, `assistant` (pure parts), `kb` (ingestion) and `ui` components. Also the `psr_*` schema mechanisms (versioning, diagnostics layer, field states, immutability, scope labels, completeness and evaluation-view functions), the interfaces in §14, and the test suites apart from synthetic fixtures.

### 18.2 Components requiring adapters or configuration

| Item | Change |
|---|---|
| Mapping profile | New `corporate-*` profile: sheets, tables and verbatim headers verified; FK target sets (for example PO ∪ Bundle if confirmed); PO-level columns; sentinel set; Yes/No variants; cardinality grammar; RFS identity strategy; multi-valued columns; scope policy |
| Severity overrides | `[S]` rules raised to ERROR only after data-owner confirmation (DC §8) |
| Semantic profile | Corporate interpretations with `approved` status and evidence |
| Rule set | SME-authored and approved. Until then `NO_ACTIVE_RULE_SET`. |
| `AuthContextProvider` | Bound to the corporate mechanism (V5) |
| `AppCatalogSource` | Bound to the real tables (V3, V4) |
| RLS helpers | Delegated to corporate role helpers (V6) |
| `LlmProvider` | `enterprise` after approval, otherwise `disabled` |
| Navigation Registry, suggestions, KB | Verified corporate entries and approved content |
| Cache | Disabled until security approval |
| Disclosure mode | `refuse` until security decides (O-5) |
| Migration tooling and runtime | Per V10 |

### 18.3 Components dependent on actual corporate code (code changes expected)

- **Seam patches** to `Assistant.tsx`, `SolutionBundle.tsx`, `admin.tsx` and `index.tsx`, reconciled against the real components and the sanitized `@/lib` modules (V1, V2, V8).
- **Assistant consolidation.** Whether `askPsrAssistant` replaces, wraps or reuses the provider binding of the existing `askAssistant` (V1). The target is one assistant.
- **Existing import relationship.** Whether the PSR importer coexists with, feeds or replaces `applyWorkbook` (OD-3).
- **`catalog_items` relationship.** If `catalog_items` turns out to be derived from the same source as the PSR workbook (V4, OD-4), the crosswalk may become deterministic, or a unified model may replace the parallel one behind `CatalogQueryService`. That is a code and schema change, not configuration.
- **Schema reconciliation.** Migrations are adapted to the corporate tooling and conventions. RLS policy patterns are aligned with existing ones.
- **Possible additive schema extensions** for genuine corporate structures: an RFS master sheet (L1), Bundle attributes (L3), multi-valued decomposition (L2), disambiguating attribute-source columns (§7.5). These add tables, profile mappings and possibly templates.

**Replacing the synthetic workbook with the corporate workbook is not guaranteed to be a configuration-only change.** The architecture absorbs differences as configuration, findings and unresolved states wherever it can. Where real structure or semantics differ, code and schema changes follow the normal review process.

### 18.4 Business semantics requiring SME approval

Per-column sentinel meanings; whether PO-role columns may reference Bundles; dependency direction and AND/OR combination; meanings of `Composition`/`Dependency`/`Aggregation`; cardinality and `Min`/`Max`/`Default` meaning; name uniqueness across types and the choice of join key; RFS master location and multi-valued decomposition; meanings of `ArcheType CFS`, `Type`, `tPSType16` and the other `[?]` columns; whether `RFS Attributes.Source` targets a definition or a specific occurrence; impact propagation directions and business-area mappings; rule approvers, reviewer paths and pilot rule coverage; any aggregation policy (DC §8; PR §11).

### 18.5 Database and security interfaces requiring authorization

Permission to add `psr_*` tables and `SECURITY DEFINER` functions (A2); the corporate scope model and role-to-permission mapping (OD-1); acceptance of the completeness disclosure mode (O-5); caching policy; the evaluation retention policy (OD-9); the AI provider, region, retention and logging (OD-7); the location of corporate profiles given header sensitivity (V11).

### 18.6 Migration procedure and gates

| Step | Action | Gate |
|---|---|---|
| M1 | Merge code only into the authorized corporate repository: `src/psr`, migrations, tests, synthetic profiles excluded from corporate builds | Code review. Sanitization audit. |
| M2 | Verify V1–V11 (§21.3). Bind adapters. Reconcile the seam patches. | Each V item documented |
| M3 | Run the permission suite with corporate test identities | All authorization tests green |
| M4 | Report-only import of the corporate workbook. Triage findings by `rule_id` with data owners. | `B-01` triage record |
| M5 | Author the corporate mapping profile. Repeat report-only until the structural findings are understood. | Data-owner sign-off |
| M6 | Activate the first corporate catalog version for a restricted audience. Spot-check records and links against the authorized source. | `B-01` |
| M7 | SME approval of interpretations and the pilot rule set. Binding report clean. Re-run representative supported, incompatible and undetermined cases. | `B-02` |
| M8 | Security decisions: disclosure mode, caching, retention. Enterprise AI enablement if approved. Outage tests. | `B-03` |
| M9 | Pilot readiness: scope, owners, security and functional validation | `B-04`. Production release is a separate authorization. |

**Never done during migration:** copying corporate data or profiles to the personal environment; reusing synthetic rules as corporate rules; enabling `dev-external` in corporate; writing to `catalog_items`.

### 18.7 Migration tests

The report-only differential against the synthetic baseline (new `rule_id`s, count shifts). Golden-suite structural tests re-run on a corporate-shaped synthetic mutation corpus: Bundle-in-PO-role, repeated pairs, PO-level conflicts, multi-valued decomposition, extra sentinels, cycles, cross-type name collisions (B §15.5). The corporate-approved golden subset after M7. The permission suite. Crosswalk validation over real `catalog_items`. RLS performance measurement (`EXPLAIN`) on corporate volume.

---

## 19. Implementation Roadmap

Phases follow technical dependency and front-load the most consequential risks. No durations are estimated. They depend on approvals that are not tracked here.

```mermaid
flowchart LR
  P0[Phase 0<br/>Feasibility + integration verification] --> P1[Phase 1<br/>Data foundation]
  P1 --> P2[Phase 2<br/>Authorized catalog query services]
  P2 --> P3[Phase 3<br/>Deterministic feedback engine]
  P2 --> P4[Phase 4<br/>Knowledge assistant]
  P3 --> P4E[4: explain_evaluation]
  P3 & P4 & P4E --> P5[Phase 5<br/>Integration, hardening, corporate transition]
  R[Parallel non-blocking track:<br/>authorized source reconciliation V1–V11] -.-> P5
```

### Phase 0: Feasibility and integration verification

| | |
|---|---|
| **Deliverables** | (1) **Sanitized-codebase inventory and sanitization audit** (imports, seams, identifying strings; the result recorded). (2) **Workbook-reader spike** against the §8.3 acceptance criteria; ADR-05 finalized. (3) **Server-side session spike:** a harness server function verifies the Supabase token from a header wrapper, builds a `Principal` and makes a user-scoped query. (4) **Authorization feasibility:** prototype `psr_entity_visible`, the edge policy, `psr_scope_completeness` and `psr_get_evaluation_view` on a toy schema with two restricted identities; `EXPLAIN` measurements; a **security review packet** for the completeness signal and the disclosure modes. (5) **Database and schema strategy:** plain SQL migrations runnable by the local Supabase CLI; tool decision recorded. (6) **Runtime constraints:** confirm the harness runtime; check that the reader and parser run without Node-only APIs if Workers is the target. (7) **Local harness** (ADR-21): a minimal TanStack Start entry mounting `src/psr/ui` and shadcn components, with no product logic copied from sanitized modules; ambient declarations only with owner approval (OD-12). (8) Vitest and fast-check set up. (9) **Evaluator build-identity check:** the pure evaluator bundle builds deterministically, so two clean builds of one revision give the same `artifactDigest`; the tag convention and build recipe are documented (§13.3). |
| **Dependencies** | None. Uses provisional interfaces where corporate implementations cannot be inspected. |
| **Risks** | The reader library is inadequate (mitigation: direct OOXML adapter). The session mechanism differs in corporate (mitigation: port; verify in B1). The completeness bit is rejected by security (mitigation: `whole_evaluation` / `refuse` modes). |
| **Exit criteria** | Spike decisions recorded. The harness signs in a test user and returns a verified principal. The RLS prototype passes the restricted-identity tests. The security packet is submitted. The deterministic-build check passes, or its limitation is recorded. The sanitization audit is clean for everything that will be shared. |

**Parallel track (non-blocking, F-07):** if authorized access to the original codebase exists, reconcile V1–V11 early. The findings feed Phase 5 and B1. Nothing in Phases 1–4 waits for it.

### Phase 1: Data foundation

| | |
|---|---|
| **Deliverables** | `WorkbookReader` adapter. `synthetic-v30` mapping profile and the profile schemas. Pure `runImport`: discovery, headers, staging, cells, two-pass resolution, PO grouping, attribute-definition registry and references, dispositions, unresolved references, checks, findings, scope derivation. Mutation builder. Provisional migrations for staging, diagnostics, normalized tables, versions, audit. Checked write and activation functions. Activation history and cross-version continuity computation (`identity/continuity.ts`, `psr_entity_continuity`). Import Console (upload, findings table, activate, roll back). CFS container fallback per §8.3. Report-only mode. Idempotency and the single-building guard. An in-memory synthetic repository for tests. |
| **Dependencies** | Phase 0 (reader decision, DB strategy) |
| **Risks** | Runtime limits (measure). Mutation coverage gaps. |
| **Exit criteria** | A-01. v30 regression counts (12 / 40 / 31 / 20 / 16; 100 PS attribute occurrences; 38 definitions; 23 R10 references with 10 multi-occurrence; 55 chains; zero ERROR). Differential agreement with the Python validator. N-04, N-06 and N-07 (import part) green. Idempotency and concurrency tests. Activation and rollback tests. Determinism hash stable. |

### Phase 2: Authorized catalog query services

| | |
|---|---|
| **Deliverables** | `CatalogQueryService` (views, relationship sets with gaps and completeness, attribute references, traversal with limits). RLS policies and helpers. `psr_user_scope` and test identities. `psr_scope_completeness` with fail-safe handling. The principal-isolated cache with fingerprint keys. `AppCatalogSource` port with a synthetic fixture adapter. Crosswalk tables, seed file, validation logic and revalidation on activation. Component resolution. A PSR record panel showing fields, states, basis and sheet and row. |
| **Dependencies** | Phase 1 |
| **Risks** | RLS performance. Completeness-function cost. |
| **Exit criteria** | Every lookup matches its cited workbook row. RLS suite green for all identities. A-10 for catalog reads. N-08 and N-09 green. Traversal truncation is reported. |

### Phase 3: Deterministic feedback engine

| | |
|---|---|
| **Deliverables** | Template library (`requires_related_in_submission`, `quantity_within_cardinality`, `decomposition_declared`, `attribute_value_allowed`, `mutually_exclusive`, the test-only `attribute_source_occurrence_matches`). Evidence accessor. Reliability, applicability and decision logic. Change views. Publication and binding validators, `bindingSafeScope` per template, and the binding-first evaluation loop (§10.8). Rule-set schema and the synthetic rule sets. Semantic-profile variants. Activation guards. Engine canonicalization and fingerprint. Persistence (`psr_record_evaluation`, evidence references, scope trace, `EvaluatorBuildId`). `psr_get_evaluation_view` with continuity-based re-authorization. Isolated audit runner and `psr_audit_reproduce`. Impact. Explanation templates and next steps. `EvaluationPanel`, `ResolutionStep`, `ResultCard`, `ImpactPaths`. Golden suite. |
| **Dependencies** | Phase 2 |
| **Risks** | Template expressiveness for later SME rules (mitigation: a new template is a code change under review) |
| **Exit criteria** | A-05 to A-09. The engine parts of A-10 and A-11. N-01 to N-03, N-05, N-10 to N-14 (including N-10a–f, N-11a–h, N-14a–e) and N-16 green. Reproducibility and independence properties green. |

### Phase 4: Knowledge assistant

| | |
|---|---|
| **Deliverables** | KB ingestion (synthetic definitions, the data-contract interpretations document, the verified harness guide) and FTS + trigram search with RLS. Intents and retrieval plans. Linker. Evidence builder with handles. Answerability gate. Deterministic answers. Navigation Registry. `askPsrAssistant` with the backward-compatible response. Assistant UI (citations, limitations, clarifications, basis labels, AI status). `LlmProvider` (`disabled`, `mock`, optional owner-approved `dev-external`). Validators. Circuit breaker. `explain_evaluation` (needs Phase 3). Injection and adversarial suites. Telemetry. |
| **Dependencies** | Phase 2 (and Phase 3 for `explain_evaluation`). It can run in parallel with Phase 3. |
| **Risks** | Paraphrase recall of FTS (measure). Validator gaps (mitigation: deterministic fallback; the outcome is rendered from the record). |
| **Exit criteria** | A-02, A-03, A-04 and A-11 (assistant). A-10 for the assistant. N-15 green. Retrieval-quality baseline recorded. |

### Phase 5: Integration, hardening and corporate transition

| | |
|---|---|
| **Deliverables** | End-to-end Phase A demo in the harness. Security self-review of every `SECURITY DEFINER` function. Release gate A. Handoff package: seam patch notes for `Assistant.tsx`, `SolutionBundle.tsx`, `admin.tsx` and `index.tsx`; the V1–V11 checklist; open decisions; tracked amendments (Appendix B). Then, **only after authorization**: B1–B4 / M1–M9 (§18.6). |
| **Dependencies** | Phases 3 and 4; the parallel reconciliation track for B1 |
| **Risks** | Corporate seams differ (expected; the patches are reconciled). Governance stalls (the engine honestly returns `NO_ACTIVE_RULE_SET`). |
| **Exit criteria** | Phase A: release gate A, with every Phase A case demonstrated in the prototype experience (PR §10). Phase B: `B-01`–`B-04`. |

This sequence is a dependency plan. It does not grant permission to connect corporate systems.


---

## 20. Architecture Decision Records

Format: **Decision** · **Status** · **Context** · **Alternatives** · **Rationale** · **Consequences / risks** · **Re-evaluate when**.

**ADR-01: Modular monolith inside the existing TanStack Start app.**
- **Status:** Accepted.
- **Context:** Server functions, Supabase session, roles and RLS-backed tables already exist [V]. The dataset is small.
- **Alternatives:** a separate Node or Python service; microservices.
- **Rationale:** No new hosting approval or service-to-service authentication. Reuses the session and RLS. Pure cores remain extractable.
- **Consequences / risks:** Bounded by the app runtime (possibly Workers). Module discipline is enforced by the layout rules and lint.
- **Re-evaluate when:** Measured limits are exceeded, or corporate policy mandates a separate AI gateway.

**ADR-02: Entity supertype with profile-validated JSONB fields and on-demand typed promotion.**
- **Status:** Accepted.
- **Context:** Polymorphic references (PO ∪ Bundle), expected corporate column drift (DC §8), uniform traversal.
- **Alternatives:** typed subtype table per entity (B); generic node/edge with everything in JSON (A); a graph database.
- **Rationale:** Avoids encoding synthetic columns as DDL (F-12) while keeping version scoping, keys, provenance and constraints typed.
- **Consequences / risks:** Weaker DB-level typing of per-type fields, mitigated by zod at write and read. Promotion requires a migration.
- **Re-evaluate when:** Corporate queries or rules need indexed per-type fields at scale.

**ADR-03: Accepted-only normalized layer plus a diagnostic layer.**
- **Status:** Accepted.
- **Context:** DC §5.1 rejects ERROR records from the normalized layer, but dropped references can cause false `VALIDATED` (NEW-04, F-11).
- **Alternatives:** placeholders in normalized tables (B); strict exclusion with findings only.
- **Rationale:** Contract-compliant, while gaps stay queryable and anchored for reliability checks.
- **Consequences / risks:** One more table family. Orphan gaps need a policy (default `block_positive`). Documented as clarifying amendment DC-AM-2.
- **Re-evaluate when:** The contract owner amends DC §5.1 or §4.

**ADR-04: Attribute occurrences, a derived definition registry, and definition-bound source references.**
- **Status:** Accepted.
- **Context:** Verified that 10 of 23 `Source` values name API names with several PS occurrences (NEW-03).
- **Alternatives:** an FK to a PS attribute row (B); first or contextual match.
- **Rationale:** Represents only what the workbook records. Ambiguity is explicit. It stays compatible with future SME confirmation.
- **Consequences / risks:** Occurrence-level rules give `UNDETERMINED` until an interpretation or disambiguating column exists.
- **Re-evaluate when:** SMEs confirm the semantics of `Source`.

**ADR-05: `WorkbookReader` port. Library chosen by spike.**
- **Status:** Provisional.
- **Context:** Discovery by table name is mandatory (DC §6.1). The table support and advisories of `xlsx` 0.18.5 are unverified or adverse.
- **Alternatives:** keep `xlsx` 0.18.5; another library; a direct OOXML reader.
- **Rationale:** Library independence, explicit limits.
- **Consequences / risks:** A possible custom OOXML adapter to maintain.
- **Re-evaluate when:** The spike completes (finalize). A maintained library later proves sufficient.

**ADR-06: Parallel versioned `psr_*` catalog. No writes to existing tables. Crosswalk only.**
- **Status:** Accepted. The relationship to `catalog_items` is **provisional** (deferred to V4/OD-4).
- **Context:** The shapes differ [V]. Dataset identity is unknown [I] (F-04, F-13).
- **Alternatives:** load into `catalog_items`; replace existing tables; serve existing UI types from the snapshot (A).
- **Rationale:** No loss of lifecycle or ownership data. Existing views keep working.
- **Consequences / risks:** Two representations may diverge (mitigated by labelling and the validated crosswalk).
- **Re-evaluate when:** V4 shows a shared source.

**ADR-07: Immutable catalog versions, invisible build, atomic compare-and-swap activation, rollback by repointing.**
- **Status:** Accepted.
- **Context:** A-01; PR §3 reproducibility.
- **Alternatives:** in-place replacement.
- **Rationale:** No partial activation. Reproducible evaluations.
- **Consequences / risks:** Storage grows (bounded by retention).
- **Re-evaluate when:** Never expected.

**ADR-08: Three configuration artifacts: mapping profile, semantic profile, rule set.**
- **Status:** Accepted.
- **Context:** Structure, interpretation and rules have different owners (PR §11).
- **Alternatives:** one combined file; hard-coded semantics.
- **Rationale:** A header fix cannot silently change semantics. Approvals are explicit per interpretation.
- **Consequences / risks:** Compatibility must be declared and checked (ADR-09).
- **Re-evaluate when:** Never expected.

**ADR-09: Rule templates in code with a mandatory outcome class, declarative instances, hashed rule sets, publication and binding validation.**
- **Status:** Accepted.
- **Context:** F-02, BS-2, BS-5.
- **Alternatives:** code per rule; a pure DSL.
- **Rationale:** Auditability plus type safety. Prohibition rules are structurally unable to give `VALIDATED`. Broken bindings are visible: binding is checked **before** subject discovery, broken rules use `bindingSafeScope`, and `NO_APPLICABLE_RULE` is suppressed where a broken rule could cover the component (§10.8).
- **Consequences / risks:** New rule shapes need code review. Rule-owned name references can be reused undetected without alt keys (R-14).
- **Re-evaluate when:** SMEs often need shapes outside the library.

**ADR-10: Condition-level reliability and evidence sufficiency.**
- **Status:** Accepted.
- **Context:** F-01, F-21, BS-1, BS-4. DC §5.5 reliability.
- **Alternatives:** one rule-level reliable/unreliable flag (B).
- **Rationale:** Prevents false approvals, keeps legitimate reliable `INCOMPATIBLE`, and makes applicability explicit.
- **Consequences / risks:** More complex templates, mitigated by a shared accessor and exhaustive tests.
- **Re-evaluate when:** Approved combination semantics change.

**ADR-11: Scope-filtered evaluation with a boolean completeness check and a configurable disclosure mode.**
- **Status:** Mechanism accepted. Corporate mode **provisional**, defaulting to `refuse` until O-5.
- **Context:** SH-001 vs false `VALIDATED` (F-01).
- **Alternatives:** an unscoped evaluation with filtered output (rejected: hidden data shapes visible outcomes); silent filtering (rejected: false `VALIDATED`).
- **Rationale:** Restricted data never shapes an outcome. The residual signal is minimized and blurred.
- **Consequences / risks:** A probeable 1-bit signal remains in `per_input` mode.
- **Re-evaluate when:** Security decides, or the scope design makes hidden related records impossible.

**ADR-12: No cross-principal caching of authorization-dependent data.**
- **Status:** Accepted.
- **Context:** NEW-01. Scope labels do not prove equal visibility.
- **Alternatives:** scope-signature keys (B); verified-context keys; no caching.
- **Rationale:** Security over efficiency. The data is small.
- **Consequences / risks:** Lower hit rates. Corporate caching off by default.
- **Re-evaluate when:** Verified equivalence is approved (§12.8 item 7).

**ADR-13: Immutable evaluation records with evaluation-mediated, re-authorized historical evidence. Withhold by default.**
- **Status:** Accepted. Partial disclosure and the alternative identity policies are provisional.
- **Context:** NEW-02, BS-3, BS-8. Entities may be renamed, deleted, reused or reclassified between versions.
- **Alternatives:** expose results as recorded (B); recompute on read; current-restriction lookup by natural key only (rejected: misses renames); a general identity-management system (rejected as unnecessary).
- **Rationale:** No silent mutation. No leakage after permission or identity changes. A narrow continuity table between activated versions, based on approved identity keys or reviewer confirmations, fails closed when identity is `ended`, `unknown` or `ambiguous`.
- **Consequences / risks:** Name-only types (Bundle, RFS) are withheld across versions for non-universal principals unless reviewers confirm continuity. Reviewers may see withheld results (a documented limitation).
- **Re-evaluate when:** Security approves `outcome_only` or an alternative `historicalIdentityPolicy` (OD-18), or stable corporate identifiers are confirmed.

**ADR-25: Executable evaluator identity and isolated replay.**
- **Status:** Accepted. The Phase B artifact store is provisional (OD-17).
- **Context:** A version string does not guarantee that the implementation remains executable (Correction 3). PR §3 requires reproducibility.
- **Alternatives:** `engineVersion` only; a full artifact registry from Phase A.
- **Rationale:** `EvaluatorBuildId` (source revision, artifact digest, lockfile digest, build recipe) identifies the code that actually ran. Replay selects that artifact by digest in an isolated audit runner and never substitutes the deployed engine. Auditability (A) and computational reproducibility (B) are reported separately.
- **Consequences / risks:** Phase A recovery depends on the repository, the dependency registry and toolchain availability, and a deterministic build. Unverified builds are never labelled reproducible.
- **Re-evaluate when:** The corporate artifact-retention policy is defined.

**ADR-14: Version-aware crosswalk with identity fingerprints and use-time checks.**
- **Status:** Accepted.
- **Context:** NEW-05. Names change or are reused.
- **Alternatives:** links keyed by (type, natural key) forever (B); name matching at runtime.
- **Rationale:** A stale or changed identity is never used.
- **Consequences / risks:** Re-confirmation workload for name-only types.
- **Re-evaluate when:** Stable corporate identifiers exist (OD-4).

**ADR-15: Read-only `AppCatalogSource` with its own citation kind.**
- **Status:** Interface accepted. Binding provisional (V3/V4).
- **Context:** F-03. Operations, Leadership and Finance journeys need lifecycle, owners, aliases and evidence links.
- **Alternatives:** omit existing data (B); merge catalogs.
- **Rationale:** One assistant with two clearly labelled sources under the existing RLS.
- **Consequences / risks:** The adapter's corporate schema is unknown.
- **Re-evaluate when:** V4 is answered.

**ADR-16: Structured retrieval plus Postgres FTS and trigram. Server-decided retrieval. No vectors.**
- **Status:** Accepted for Phase A.
- **Context:** Exact facts need structured data. Small curated corpus. Embeddings need approval.
- **Alternatives:** vector RAG; model tool selection.
- **Rationale:** Precision, no new infrastructure, smaller injection surface.
- **Consequences / risks:** Paraphrase recall is limited (measured).
- **Re-evaluate when:** Measured recall is below threshold **and** the embedding model is approved.

**ADR-17: `LlmProvider` port (compose only), disabled by default, environment guards.**
- **Status:** Accepted.
- **Context:** SH-004. The environments require different providers.
- **Alternatives:** direct SDK calls; reuse of `askAssistant` (V1 unknown).
- **Rationale:** Testable without AI. Corporate switch by approval.
- **Consequences / risks:** Duplicate AI integrations until V1.
- **Re-evaluate when:** V1 is verified.

**ADR-18: User-scoped DB access. `SECURITY DEFINER` only for named, checked functions.**
- **Status:** Accepted. Provisional on corporate conventions (V6).
- **Context:** Defense in depth. Existing RLS reliance [I].
- **Alternatives:** service role plus app filtering.
- **Rationale:** RLS backs up server mistakes.
- **Consequences / risks:** The function surface needs security review.
- **Re-evaluate when:** Corporate conventions differ.

**ADR-19: Environment separation in data, configuration and code.**
- **Status:** Accepted.
- **Context:** C-01, C-12.
- **Alternatives:** convention only.
- **Rationale:** Synthetic artifacts cannot gain authority by accident.
- **Consequences / risks:** None significant.
- **Re-evaluate when:** Never expected.

**ADR-20: Repository-reviewed rule governance in Phase A. In-app approval workflow deferred.**
- **Status:** Accepted for Phase A.
- **Context:** Approvers are unknown (OD-5). F-12.
- **Alternatives:** in-app publish/approve/activate with separation of duties (B).
- **Rationale:** Avoids premature workflow while keeping the guards.
- **Consequences / risks:** Approval evidence lives in files and review history.
- **Re-evaluate when:** Corporate governance is defined.

**ADR-21: Personal harness for Phase A. Seam integration deferred to B1.**
- **Status:** Provisional (OD-12).
- **Context:** The sanitized app cannot build [V].
- **Alternatives:** reconstruct modules (forbidden); integrate first (F-07).
- **Rationale:** Demonstrable Phase A without reconstruction (PR §10 allows a prototype experience).
- **Consequences / risks:** Harness drift (mitigated: no product logic in the harness).
- **Re-evaluate when:** The authorized codebase is available.

**ADR-22: Impact = documented paths plus approved-propagation potential impact, with bounded traversal.**
- **Status:** Accepted.
- **Context:** F-14, BS-6, FE-005. Direction is unconfirmed (DC §3.1).
- **Alternatives:** ancestors labelled "impacted" (today); approved kinds only (B).
- **Rationale:** Useful connectivity with no overstated impact.
- **Consequences / risks:** Little "potential impact" before SME approval.
- **Re-evaluate when:** Propagation interpretations are approved.

**ADR-23: Change evaluation = before, after and delta. Rules declare the evaluated state.**
- **Status:** Accepted.
- **Context:** F-20.
- **Alternatives:** treat a change as a combination.
- **Rationale:** Explicit semantics. No assumption that combination and change are identical.
- **Consequences / risks:** Delta templates are deferred.
- **Re-evaluate when:** SMEs define change rules.

**ADR-24: No solution-level aggregate. Reserved null policy slot.**
- **Status:** Accepted.
- **Context:** FE-003, A-08, OD-6.
- **Alternatives:** worst-of or best-of aggregation.
- **Rationale:** No approved policy exists.
- **Consequences / risks:** Users read per-rule results.
- **Re-evaluate when:** An aggregation policy is approved.

---

## 21. Open Decisions, Risks, and Verification Requirements

### 21.1 Open decisions

| ID | Decision | Owner | Needed by | Safe interim contract |
|---|---|---|---|---|
| OD-1 | Corporate access-scope model and role-to-permission mapping | Security + business | B3 | Generic `access_scope` labels. Synthetic test policies. |
| OD-2 | Approved document set and revision process | Content owners | B1 | Synthetic development documents only |
| OD-3 | PSR importer vs the existing `applyWorkbook` upload | Product + app team | B1 | Separate, coexisting sections |
| OD-4 | Whether `catalog_items` derives from the PSR model | Product + app team | B1 | Parallel model plus validated crosswalk |
| OD-5 | Rule approvers, separation of duties, reviewer paths | PSR owners | B2 | Repository review. Corporate gives `NO_ACTIVE_RULE_SET`. |
| OD-6 | Aggregation policy | PSR owners | B2 | `aggregate: null` |
| OD-7 | Enterprise AI provider, region, retention, logging | Security / Legal | B3 | `disabled` |
| OD-8 | `dev-external` with synthetic data in the personal environment | Project owner | Phase 4 | `disabled` / `mock` |
| OD-9 | Evaluation and telemetry retention periods | Privacy | B4 | Retain everything in synthetic. Corporate policy before pilot. |
| OD-10 / O-6 | Amend DC §5.5 reason codes and the DC §4/§5.1 diagnostic-layer clarification | Data-contract owner | Phase 3 | Use the codes. Track as DC-AM-1/2. |
| OD-12 | Personal harness and ambient declarations | Project owner | Phase 0 | Harness without ambient declarations if not approved |
| OD-13 / O-5 | Completeness disclosure mode; historical partial disclosure; cross-principal cache equivalence | Security | B3 | `refuse` (corporate), `per_input` (synthetic), withhold by default, no cross-principal cache |
| OD-14 | Crosswalk policy for name-only types (re-confirm every version?) | Product + data owners | B1 | Carry forward only along a `continued` continuity record with an unchanged fingerprint. Name-only types therefore need reviewer continuity confirmation. Corporate: re-confirm every version. |
| OD-17 | Approved artifact store and retention for evaluator builds and their dependency closure | Platform + security | B4 | Phase A: tagged source revision, committed lockfile and a deterministic rebuild verified against the digest |
| OD-18 | Approval of identity keys (`Unique Identifier`, `Product Specification.Name`, `CFS Code Name`) for cross-version continuity, and of any alternative `historicalIdentityPolicy` | Data owners (keys), security (policy) | B2 / B3 | Keys `approved_for_synthetic` in synthetic only. Policy `withhold_unless_continued` everywhere. |
| OD-15 | Orphan-gap policy (`block_positive` vs `ignore`) per relationship kind | PSR owners | B2 | `block_positive` |
| OD-16 | Whether raw text of unresolved references may be shown to non-admins | Security | B3 | Hidden |

### 21.2 Risks

| ID | Risk | L / I | Mitigation |
|---|---|---|---|
| R-01 | Sanitized `src/lib` already contains overlapping importer, assistant or models | M / H | Namespace isolation, seams only, V1–V4 before merge, delegate where contracts fit |
| R-02 | Corporate workbook semantics differ substantially | H / M | Profiles, findings, unresolved states, additive schema extensions, honest "code may change" (§18.3) |
| R-03 | Runtime (Workers) limits import | M / M | Measure. Job-runtime fallback. |
| R-04 | Reader library inadequate or vulnerable | H / M | Phase 0 spike, OOXML adapter, limits |
| R-05 | The completeness signal is rejected by security | M / H | `whole_evaluation` / `refuse` modes. Scope design. |
| R-06 | Over-trust in synthetic results | M / H | Labels, guards, corporate builds without synthetic rules |
| R-07 | LLM validators miss subtle unfaithfulness | M / M | Outcome rendered from the record. Fallback. Question sets. Pilot review. |
| R-08 | Governance stalls | M / M | Honest `NO_ACTIVE_RULE_SET`. Coverage metrics. |
| R-09 | Two catalogs confuse users | M / M | Basis labels, validated crosswalk, OD-3/4 |
| R-10 | Harness diverges from the real app | M / L | No product logic in the harness. Reconcile in B1. |
| R-11 | RLS and completeness performance at scale | M / M | `EXPLAIN` on report-only data. Materialized visibility fallback. |
| R-12 | Server-side session mechanism unavailable in corporate | M / H | Port. Phase 0 proof. Highest-priority V5. |
| R-13 | Over-conservative `UNDETERMINED` (orphan policy, completeness) reduces usefulness | M / M | Policies configurable with approval. Metrics on reason codes. |
| R-14 | Rule-owned natural-key references silently rebind to a reused name | L / H | Alt keys in bindings. Binding report review on activation. |
| R-15 | Corporate profiles or header strings are sensitive | M / M | Corporate-only storage (V11) |
| R-16 | Identifying strings leak through shared code or documents | M / M | Sanitization audit gate (§12.13) |
| R-17 | Historical replay becomes impossible: lost revision, registry or toolchain, or a non-deterministic build | M / M | Digest verification, deterministic build check in Phase 0, reference-aware retention, honest `implementation_unavailable` status (§13.3) |
| R-18 | Fail-closed continuity withholds legitimate historical evidence (name-only types, unapproved keys) | M / L | Reviewer continuity confirmations, OD-18 approvals, re-evaluation under current versions |

### 21.3 Verification requirements

**From the original (unsanitized) source, under authorization (B §15.3 and comparison §11.1):**

| # | Verify | Blocks |
|---|---|---|
| V1 | `askAssistant`: provider, prompt, data sent, guardrails | Assistant consolidation |
| V2 | `parseWorkbook`/`applyWorkbook`/download format and target tables | OD-3 |
| V3 | `@/lib/catalog` types, `buildGraph`/`ancestors`/`descendants`; `item_relations` columns | `AppCatalogSource`, impact adaptation |
| V4 | How `catalog_items` is populated; relation to the PSR workbook and the row-provenance source | OD-4, crosswalk |
| V5 | `src/server.ts`, `@/integrations/supabase/*`: server session verification, user-scoped server client, middleware | `AuthContextProvider` |
| V6 | RLS policies, role helpers, `claim_first_admin`, server restriction of `catalog_items` updates | RLS delegation, security review |
| V7 | Server-side domain restriction | SH-001 assumptions |
| V8 | `solution-components`/`catalog-selection`: component ids and their relation to workbook entities | Resolution, crosswalk |
| V9 | Lifecycle model and the meaning of lifecycle `validated` | Labelling |
| V10 | Migration tooling, deployment runtime, exposed schemas | Delivery |
| V11 | Sensitivity of header strings and system names in configuration | Profile storage |
| V12 | Whether corporate PSR visibility is determined **solely** by scope labels (no other RLS factors) | Any use of `universal_scope_shortcut` (§13.4) and cross-principal caching (§12.8) |

**Corporate data or environment:** X-1 report-only import findings; X-2 shared source of `catalog_items`; X-3 visibility model; X-4 runtime limits; X-5 size and graph shape; X-6 AI service terms.

**Business approval:** §18.4.

---

## 22. Implementation Handoff for Claude Code / Codex

### 22.1 Read first

`docs/PRODUCT.md`, the latest `PSR_Data_Validation/DATA_CONTRACTS.md`, this document, and `PSR_Data_Validation/PSR_Dataset_Validation_Report.md`. Consult the workbook through the reader, never by editing it.

### 22.2 Non-negotiable implementation rules

1. Never import `@/lib/*` or `@/integrations/*` from `src/psr/`. Never create or fill files in `src/lib/` to stand in for sanitized modules.
2. Pure modules stay pure (§6.1 rule 1). Server-only code uses `*.server.ts`.
3. No winner selection, no defaulting, no inferred links, no global name lookup, no type inference from names (C-05, C-14, P1, P2).
4. Every template declares an outcome class, allowed outcomes, declarations, applicability and conditions. Reads go only through the accessor.
5. `VALIDATED` only through `decide` with all support conditions satisfied. Never emit it anywhere else.
6. Every read path goes through `requirePrincipal` and a user-scoped client. No service role in request paths.
7. Never cache authorization-dependent data under a key without `principalId` and `authzFingerprint`.
8. Never store entity-naming prose in evaluation records. Store structured references.
9. The LLM interface is `compose` only. No tools. No write paths.
10. No company-identifying strings in code, fixtures, configuration or documents.
11. Do not modify `PRODUCT.md`, `DATA_CONTRACTS.md`, the workbook or existing application files during Phase A. Seam changes are prepared as reviewed patches for B1.
12. Stop at any authorization decision instead of inventing a workaround.

### 22.3 Recommended first slices (in order)

1. Phase 0 spikes (reader, session, RLS/completeness prototype), harness skeleton, Vitest.
2. `domain` types and `config` schemas, plus the `synthetic-v30` mapping profile with a schema test.
3. `workbook` adapter and the discovery and header tests against v30 (FATAL mutations).
4. Staging, cells, PO grouping (N-06), resolution, dispositions, unresolved references.
5. Attribute-definition registry and references (N-07 baseline: 38 definitions, 10 ambiguous `Source` values).
6. Findings, checks, `ImportResult`, differential oracle, idempotency.
7. Provisional migrations, checked functions, activation (A-01).
8. `CatalogQueryService`, RLS, completeness, cache (N-01 prerequisites, N-09).
9. Crosswalk and resolution (N-08, F-21 prerequisites).
10. Templates, accessor, reliability, decide, golden suite (N-02, N-03, N-05, N-11 to N-13).
11. Persistence and `psr_get_evaluation_view` (N-10, N-14).
12. Deterministic assistant, then the optional LLM with validators (N-15).

### 22.4 Definition of done per slice

Types and lint clean. Unit and property tests for every branch, plus the relevant N-xx negatives. Provenance carried through. The permission boundary is stated in the PR description. No new dependency without justification. Sanitization check passed.

---

## Appendix A: Review Finding Resolution Matrix

| Finding | Severity (source) | Resolution | Section |
|---|---|---|---|
| F-01 Permission-filtered evidence → false `VALIDATED` | CRITICAL | Scoped snapshot, boolean completeness, tri-state with fail-safe `unknown`, set-sufficiency condition, union public reason, disclosure modes, security decision O-5 | §§10.6, 12.6; ADR-11 |
| F-02 Prohibition rules emitting `VALIDATED` | HIGH | Mandatory outcome class, allowed outcomes, `NO_VIOLATION_DETECTED`, three-level enforcement | §10.2; ADR-09 |
| F-03 Existing catalog missing from assistant sources | HIGH | `AppCatalogSource`, own citation and basis, one assistant | §§9.6, 11.3; ADR-15 |
| F-04 `catalog_items` relationship unresolved | HIGH | Parallel model provisionally. Port. Deferred to V4/OD-4. | ADR-06; §18.3 |
| F-05 `SolutionBundle` identity resolution | HIGH | Two-step resolution, valid crosswalk only, explicit PSR selection, server re-resolution | §9.5 |
| F-21 Unresolved submission → unsupported `INCOMPATIBLE` | HIGH | `SubmissionView.completeness`. `submissionAbsence` unreliable when incomplete. Presence stays reliable. | §§9.5, 10.6 |
| F-06 Table discovery unverified | MEDIUM | Reader port, spike acceptance criteria | §8.3; ADR-05 |
| F-07 Roadmap depends on corporate access | MEDIUM | Parallel non-blocking reconciliation track | §19 |
| F-08 Persistence optional | MEDIUM | Immutable records. Preview not persisted. | §13.2 |
| F-09 No home for sentinel approvals | MEDIUM | Semantic profile with per-interpretation status | §8.11 |
| F-10 Change-request contradiction | MEDIUM | Separate reviewer paths. Data-owner reporting for workbook defects. | §10.12 |
| F-11 Placeholders vs DC §5.1 | MEDIUM | Accepted-only normalized layer plus diagnostics | §7.6; ADR-03 |
| F-12 Premature complexity | MEDIUM | JSONB fields; repository governance; deferred diff, dashboards and crosswalk screen | §§7.1, 10.10, 16.5 |
| F-13 Inference labelled verified | LOW | Relabelled [I] | §2.4 |
| F-14 Impact vs connectivity | MEDIUM | Paths vs approved propagation vs areas; bounded traversal | §10.11; ADR-22 |
| F-15 Model tool selection | LOW | Deferred. `compose` only. | §§11.2, 11.9 |
| F-16 Retrieval underspecified | MEDIUM | FTS + trigram, thresholds, validators | §§11.4, 11.7 |
| F-17 Slide/page loss | LOW | Section metadata keeps slide and page | §11.3 |
| F-18 Sanitization residue | LOW | Audit gate including documents. No identifying strings reproduced here. | §12.13 |
| F-19 Mock-auth A-10 | MEDIUM | Local Postgres RLS with test identities | §17.2 |
| F-20 Change semantics | MEDIUM | Before, after, delta; `evaluates` per template | §10.13; ADR-23 |
| BS-1 Asymmetric sufficiency | — | Condition-level decisions. Conjunctive independence under an approved interpretation. | §§10.2, 10.8 |
| BS-2 Rule set vs schema | — | Compatibility declaration, publication and version binding, `RULE_BINDING_INVALID`. Binding checked before subject discovery. `bindingSafeScope`, coverage results and evaluation-level limitations, so `NO_APPLICABLE_RULE` cannot mask a broken binding (final review, Correction 2). | §§10.8, 10.9 |
| BS-3 Stale evaluations | — | Currency labelling. Re-evaluation as a new record. | §§13.3, 13.4 |
| BS-4 Applicability inputs | — | Tri-state applicability. `APPLICABILITY_UNDETERMINED`. | §10.7 |
| BS-5 Overlapping rules | — | Publication warning. Both shown. No precedence. | §10.9 |
| BS-6 Large or cyclic graphs; RLS cost | — | Limits, truncation reporting, `EXPLAIN`, fallback | §§10.11, 12.5 |
| BS-7 Existing-catalog facts | — | = F-03 | §9.6 |
| BS-8 Retention vs reproducibility | — | Reference-aware retention covering versions, continuity rows and evaluator implementations. Auditability vs replay status. `EvaluatorBuildId` and digest-selected replay (Correction 3). | §§13.3, 13.5, 16.7; ADR-25 |
| BS-9 Client-held history | — | Prior turns untrusted. Per-turn handles only. | §11.6 |
| BS-10 Concurrent imports | — | Idempotency key. Single building. Compare-and-swap. | §8.9 |
| BS-11 Corporate auth unknown | — | `AuthContextProvider`. Phase 0 proof. V5 highest priority. | §12.2 |
| NEW-01 Authorization-sensitive caching | HIGH | Per-principal keys with a fresh authorization fingerprint. Global caches authorization-independent only. Corporate off. | §12.8; ADR-12 |
| NEW-02 Historical evidence | HIGH | Evaluation-mediated function. Historical, continuity-based current and restrictive-only name checks. Fail-closed on `ended`/`unknown`/`ambiguous` identity. Withhold by default. No identity signals. Currency labels. Re-evaluation as new (Correction 1). | §13.4; ADR-13 |
| CFS container fallback | LOW | Fallback only where the profile declares it (CFS only). WARNING when used. FATAL when both strategies fail. (Correction 4.) | §8.3 |
| NEW-03 Ambiguous PS attribute sources | HIGH | Occurrence vs definition registry. Candidate lists. Binding states. `REQUIRED_INPUT_AMBIGUOUS`. | §7.5; ADR-04 |
| NEW-04 Invalid vs unresolved records | MEDIUM | Explicit lifecycle. Diagnostic layer. DC-AM-2. | §7.6; ADR-03 |
| NEW-05 Crosswalk stability | MEDIUM | Identity fingerprints, per-version validation states, use-time checks | §9.4; ADR-14 |

**Recommendations rejected or deferred, with reasons**

| Item | Decision | Reason |
|---|---|---|
| B: typed subtype tables per entity | Rejected | Encodes synthetic columns as DDL (F-12) |
| B: rejected placeholders and unresolved edges in normalized tables | Rejected | DC §5.1. Replaced by the diagnostic layer (NEW-04). |
| B: R10 `target_attribute_ref` to one PS attribute | Rejected | Invents an occurrence link (NEW-03, verified) |
| B: cache key `(catalogVersionId, scopeSignature)` | Rejected | Labels do not prove equal visibility (NEW-01) |
| B: results readable "as recorded" with evidence placeholders | Replaced | Withhold by default. Partial disclosure needs security approval (NEW-02). |
| B: crosswalk keyed by (type, natural key) across versions | Replaced | Version-validated fingerprints (NEW-05) |
| B: change-request link as a generic next step | Rejected | F-10 |
| B: model may choose tools | Deferred | Injection surface. No measured need (F-15). |
| B: in-app rule approval workflow, separation of duties | Deferred | Approvers unknown (F-12, OD-5) |
| B: import diff view, SQL dashboards, crosswalk admin screen | Deferred | Not needed for Phase A acceptance. Data retained. |
| B: `ambiguous → REQUIRED_INPUT_CONFLICTING` | Changed | Ambiguity and conflict are distinct states (`REQUIRED_INPUT_AMBIGUOUS`) |
| A: user-visible `INSUFFICIENT_AUTHORIZED_EVIDENCE` | Rejected | Existence signal (F-01) |
| A: serving existing UI types from the snapshot | Rejected until V4 | F-04 |
| A: reconciliation as a blocking step 1 | Changed to a parallel track | F-07 |
| A: optional persistence | Rejected | A-04, PR §3 (F-08) |
| A: generic `catalog_entity`/`catalog_attribute` without occurrence/definition separation | Refined | NEW-03 |
| Vectors / embeddings | Deferred | Measurement and approval first (ADR-16) |
| Aggregation | Deferred | No approved policy (ADR-24) |

---

## Appendix B: Tracked Amendments to Authoritative Documents

These are **proposals only**. Neither `PRODUCT.md` nor `DATA_CONTRACTS.md` was modified.

| ID | Document | Proposed amendment | Reason | Blocking? |
|---|---|---|---|---|
| DC-AM-1 | DC §5.5 | Add reason codes: `REQUIRED_INPUT_CONFLICTING`, `REQUIRED_INPUT_AMBIGUOUS`, `REQUIRED_INPUT_INVALID`, `REQUIRED_INPUT_UNAVAILABLE`, `APPLICABILITY_UNDETERMINED`, `NO_VIOLATION_DETECTED`, `RULE_BINDING_INVALID`, `RULE_NOT_ESTABLISHED`, `NO_ACTIVE_RULE_SET`, `CATALOG_UNAVAILABLE`, `EVALUATION_SCOPE_LIMITED`. Extend "reliable" to cover completeness in scope, submission completeness for omission inputs, and applicability inputs. | §§10.6–10.12 | No (codes are a superset; the semantics are stricter) |
| DC-AM-2 | DC §4, §5.1 | Name a third, **diagnostic** layer (dispositions, unresolved and ambiguous references anchored to accepted records). Clarify that it is not normalized catalog data. | NEW-04, §7.6 | No (clarifying) |
| DC-AM-3 | DC §3.1 R10, §4, §8 | State that `RFS Attributes.Source` references an API-name identity that may occur under several PS (10 of 23 values in v30). Add to the §8 checklist: "Does `Source` target a definition or a specific PS occurrence? If an occurrence, which column identifies it?" | NEW-03 (verified) | No |
| DC-AM-4 | DC §5.1, R12 | Clarify that an unresolved element of the PS capacity-parameter list rejects that reference element, not the PS record | §7.6 | No |
| DC-AM-5 | DC §5.1 | Add "FK resolves to several entities in its target set" (ambiguous) as a structural ERROR alongside "resolves to nothing" | Comparison D3, §8.7 | No |
| DC-AM-6 | DC §5.4/§5.5 | Record that a blank optional FK means "no row recorded", which is not intentional absence | §7.6 | No |
| DC-AM-7 | DC §1.2 (CFS), §5.1 | State the severity of the documented CFS fallback ("row 1 to the last non-empty row"): WARNING when used, FATAL when neither `ExternalData_1` nor the fallback yields the required headers | §8.3, Correction 4 | No (clarifying) |
| DC-AM-8 | DC §8 | Extend the join-key question so that it also asks which alternate keys identify an entity **across workbook versions**, which cross-version identity continuity needs | §13.4 | No |
| PR-AM-1 | PRODUCT §6 / FE-001 | Define a "component change" as before-state, after-state and delta, with rules declaring which they evaluate | F-20 | No |
| PR-AM-2 | PRODUCT SH-001 / SH-003 | State that historical evaluation evidence is re-authorized under current permissions and may be withheld, and that re-evaluation creates a new record | NEW-02 | No |
| PR-AM-3 | PRODUCT §6 | State that a prohibition rule without a detected violation reports "no violation detected" (`UNDETERMINED`), and that the submitted list is reliable only when no unresolved references remain in it | F-02, F-21 | No |
| PR-AM-4 | PRODUCT §1, §11 | Note that the cited overview decks are not in the workspace, so feature claims based on them are unverified | §2.3 | No |

---

## Appendix C: Consistency Self-Review

| Check | Result |
|---|---|
| Consistent with `PRODUCT.md` | KA-001–005, FE-001–005, SH-001–004 and A-01–A-11 / B-01–B-04 are mapped (§17.3). The out-of-scope items (no autonomous approval, no AI rule authority, no aggregate, no pricing) are respected. |
| Consistent with `DATA_CONTRACTS.md` | Container-based discovery, exact headers with a reported fallback, FATAL/ERROR/WARNING/INFO semantics, rejection only in the normalized layer, PO grouping without winners, per-column sentinels, raw `[?]`, no runtime data validations or formulas, per-type resolution, non-unique relationship keys, two-pass load, idempotent report. Additions are tracked as amendments. |
| Consistent with the validation report | v30 counts and limitations L1–L11 drive the fixtures. The validator is used as a consistency oracle only (VR §7). |
| Consistent with the sanitized codebase | Every code claim cites a surviving file. Inferences are labelled. No module is reconstructed. New items are marked [P]. |
| No self-contradiction | Accepted-only normalized tables (§7.4) are consistent with gaps in the diagnostic layer (§7.6) and with relationship sets (§9.1). The reason-code list is identical in §§10.12 and 14.1. The crosswalk is never evaluation evidence (§§9.4, 10.6). |
| Unconfirmed semantics configurable | Direction, combination, sentinel meaning, relation-type meaning, `[?]` meanings, propagation and attribute-source binding are all semantic-profile interpretations |
| Identities never from names alone | Per-type exact keys. Crosswalk links are human-confirmed and fingerprint-validated. Heuristics only restrict (P1). |
| Rejected and unresolved records explicit | §7.6 lifecycle table |
| Rule inputs and applicability checked | §§10.5–10.7 |
| Missing evidence cannot produce approval | Set sufficiency, completeness and the `decide` preconditions. Property test: adding hidden evidence never yields `VALIDATED`. |
| Unreliable submissions cannot produce unsupported negatives | `submissionAbsence` reliability (§10.6). N-03. |
| Historical results reproducible yet re-authorized | §§13.3–13.4. Auditability and replay are reported separately. Replay uses the recorded `EvaluatorBuildId` artifact only. Current restrictions follow identity continuity across renames and fail closed otherwise (N-10a–f, N-14a–e). |
| Broken bindings cannot become `NO_APPLICABLE_RULE` | Binding check before discovery, `bindingSafeScope`, coverage results, evaluation-level limitation (§10.8). N-11a–h. |
| CFS fallback not misclassified | §8.3. Fallback is profile-declared, CFS only. |
| Caches cannot bypass access control | §12.8. N-09. |
| The LLM is never authoritative | §§5.3, 11.7–11.9. N-15. |
| Synthetic and corporate domains separate | §§10.10, 12.11. N-16. |
| Every critical decision has an implementation path and tests | Each ADR maps to a phase deliverable (§19) and to tests (§17.4). |
| Every CRITICAL/HIGH comparison finding and every NEW finding resolved | Appendix A |


# PSR Visualizer Intelligence Features

## 1. Product Overview

P-S-R Visualizer is an internal web application for exploring how a telecommunications and satellite communications catalog connects Products, Services, and Resources, using concepts aligned with TM Forum models. The product vision shows a connected PSR view and detailed catalog views for exploring those relationships. It also describes role-tailored views, alias search, lifecycle indicators, and sign-in. Their availability and behavior must be verified against the application before integration. [P-S-R Visualizer — Overview (EN)](<P-S-R Visualizer - Overview (EN).pptx>), [Supplementary overview](P-S-R%20Visualizer_Copy.pptx)

- **PSR Knowledge Assistant** answers questions about PSR concepts, catalog facts, relationships, and how to use the application. It provides sources users can check.
- **PSR Solution Feedback Engine** evaluates a proposed combination against explicit rules and shows what the evidence supports, where it is incomplete, and when human review is needed. The deterministic result governs any conversational explanation of the evaluation.

The local workspace contains workbook preparation and validation scripts. The application source, `PSR_Knowledge_Assistant_and_Feedback_Architecture.pdf`, and `PSR_Agile_Delivery_Roadmap.pdf` were unavailable for review. The implementation baseline therefore remains unverified. The decks show the assistant and connected views as part of the product vision. Their rollout places the assistant after initial catalog browsing. The sequence in §8 covers synthetic development of both proposed features. [Dataset validator](PSR_Data_Validation/scripts/validate_dev_dataset.py), [P-S-R Visualizer — Overview (EN)](<P-S-R Visualizer - Overview (EN).pptx>)

## 2. Problem Statement

The overview describes employees piecing together answers from spreadsheets, multiple names for items, and subject-matter experts. Connected catalog views can help users find related items, but a visible link alone does not explain its meaning, establish compatibility, or show whether the catalog has enough information to assess a proposed change. Employees need a way to find and verify answers, and reviewers need to see which parts of a proposal are supported, blocked by a rule, or still open. [P-S-R Visualizer — Overview (EN)](<P-S-R Visualizer - Overview (EN).pptx>)

## 3. Product Goals and Success Criteria

| Goal | Observable success indicator |
| --- | --- |
| Make routine catalog and PSR questions self-service. | A reviewer can verify the factual claims in representative answers against the cited catalog records or approved documents and follow the available navigation guidance. |
| Make evaluation results reproducible and actionable. | With the same submission, catalog version, and rule-set version, the engine produces the same outcomes and reasons. A reviewer can trace each one to its evidence and see what would resolve an open condition. |
| Establish a usable synthetic baseline for a future pilot. | Both features pass the Phase A cases in §10 on approved synthetic inputs. Corporate pilot readiness is assessed separately against authorized data, mappings, permissions, and rules. |

## 4. Target Users and Use Cases

These journeys use roles described in the product vision. Access follows the application's applicable permissions under `SH-001`. [P-S-R Visualizer — Overview (EN)](<P-S-R Visualizer - Overview (EN).pptx>), [Supplementary overview](P-S-R%20Visualizer_Copy.pptx)

| User | Illustrative journey |
| --- | --- |
| New employee or other authorized employee | Opens the assistant and asks what a Customer Facing Service (CFS) is, how it relates to a Product Specification (PS), and where to view that relationship. The assistant explains it with sources and points to the relevant view if available. |
| Product Management | Asks which Product Offerings (POs) belong to a Bundle and which attributes are recorded for a selected PO or PS. Follows the cited records to verify the answer. |
| Solution Engineering | Selects components for a proposed solution, submits the combination, and checks which rules apply. Uses the result to identify a documented restriction, an additional required component, or evidence to bring to a reviewer. |
| Architecture | Evaluates a proposed component change and follows documented links to potentially affected services, products, or mapped business areas. Checks which dependencies require further review. |
| Engineering Operations / Operations | Asks what the catalog records about a service's operational status and the dependencies relevant to a proposed change. Reviews any unresolved inputs before using the result. |
| Leadership | Uses the assistant to locate catalog scope, documented maturity, and open issues relevant to a portfolio discussion. |
| Finance and Tax | Locates catalog attributes or documented business mappings relevant to a review. Uses cited records as inputs to the team's own analysis. |

## 5. Feature A — Knowledge Assistant

| ID | Requirement |
| --- | --- |
| `KA-001` | Let authorized users open the assistant from the visualizer, ask a question in natural language, and get a concise answer with references. Reuse existing catalog navigation and link to the relevant item or view where supported. Provide application guidance grounded in verified behavior or approved user documentation for the active environment. |
| `KA-002` | Explain Products, Services, Resources, Bundles, Product Offerings, Product Specifications, Customer Facing Services, and Resource Facing Services (RFS). Answer questions about available components, attributes, and recorded relationships, and help users find relevant approved documentation. |
| `KA-003` | Use authorized structured catalog data for exact catalog facts when available. Cite the supporting records and document sections. Distinguish recorded facts, documented interpretations, and synthetic conventions. When multiple components plausibly match, ask for a distinguishing detail or present authorized choices. |
| `KA-004` | State when an answer cannot be established because evidence is missing, ambiguous, conflicting, outdated, or unavailable within the user's scope. Answer any supported part and identify what would resolve the uncertainty when that can be shared. Apply `SH-001` to the wording of limitations and references. |
| `KA-005` | Keep the assistant read-only for catalog and approval actions. It may explain a feedback result using its recorded scope and evidence. The result remains authoritative, including when a user asks for a different verdict. Business-rule authority remains with designated human owners. |

**Acceptance criteria.** See [Phase A cases `A-02` through `A-04`, `A-10`, and `A-11`](#phase-a--synthetic-prototype) and [corporate authorization and source checks](#phase-b--corporate-pilot).

## 6. Feature B — Solution Feedback Engine

| ID | Requirement |
| --- | --- |
| `FE-001` | Let users select or reference catalog components, confirm which records were resolved, and submit the proposed combination or component change for scoped evaluation. Surface unresolved references and evaluation coverage gaps. |
| `FE-002` | Evaluate each applicable rule against its subject with a deterministic engine. Use explicit, versioned rules approved for the evaluation environment. Each rule declares its scope and required components, relationships, fields, and interpretations, including applicable sentinel meanings. Phase A uses illustrative rules approved for development demos and labels their results **Synthetic evaluation**. |
| `FE-003` | Base each result on its own required inputs. Reliable evidence is present, resolved, structurally usable, and interpreted under meanings approved for the active environment. Keep unrelated data-quality findings visible separately. Independent results retain their own outcomes. A solution-level verdict requires a separately approved aggregation policy with declared inputs. |
| `FE-004` | Show the outcome and reason, evaluated components and scope, documented dependencies and restrictions, failed or unverified conditions, relevant findings, source references, rule ID where applicable, and rule-set version or the absence of an active set. Identify the missing information or next review step. Use a documented owner or reviewer path where available and indicate when assignment is unresolved. |
| `FE-005` | Show potentially affected components or business areas where documented mappings support them. Explain the relationship path and qualify the scope when evidence is incomplete. Present potential impact as potential, without unsupported confidence percentages or probability estimates. |

### Evaluation outcomes

| Outcome | Required conditions |
| --- | --- |
| `VALIDATED` | An applicable approved rule positively supports the conclusion, every required input is reliable, and the evidence is adequate for the stated scope. |
| `INCOMPATIBLE` | An applicable approved rule explicitly establishes incompatibility for the assessed scope using reliable required inputs. |
| `UNDETERMINED` | A required input is missing, ambiguous, conflicting, or unresolved, a necessary interpretation lacks approval, no approved rule applies, or the evidence otherwise supports neither definitive outcome. |

The absence of detected conflicts cannot establish compatibility. A proposed combination that demonstrably omits a component required by an applicable rule can be `INCOMPATIBLE` if that rule establishes the omission as incompatible and the submitted component list is reliable. If the evidence needed to establish the requirement or omission is unresolved, the result is `UNDETERMINED`. Treat `Not Required` as intentional absence only with a confirmed meaning for that column in the active environment. A relevant `Pending Review` or any required sentinel with unconfirmed meaning leaves the result `UNDETERMINED`. Preserve unknown values without filling them with defaults. [Data contracts, §§5.4–5.5](PSR_Data_Validation/DATA_CONTRACTS.md)

Label `VALIDATED` as an **evaluation outcome** and show its scope. The overview also uses `VALIDATED` as a catalog lifecycle label for content confirmed as correct. Lifecycle status describes the item and has its own evidence and approval process. Running an evaluation leaves that status untouched. [P-S-R Visualizer — Overview (EN)](<P-S-R Visualizer - Overview (EN).pptx>)

**Acceptance criteria.** See [Phase A cases `A-05` through `A-11`](#phase-a--synthetic-prototype) and [corporate rule and pilot checks](#phase-b--corporate-pilot).

## 7. Shared Requirements

| ID | Requirement |
| --- | --- |
| `SH-001` | Use the visualizer's authenticated session and enforce applicable permissions for component selection, source access, answers, evaluation evidence, and navigation. Keep restricted content and existence signals out of responses, suggestions, and citations. If restricted evidence prevents a supported answer or verdict, present a limitation within the user's authorized scope. |
| `SH-002` | Use one catalog interpretation across both features. The import and validation foundation must recognize contract-defined workbook structure `[W]`, keep synthetic conventions `[S]` explicit and configurable, and preserve unknown semantics `[?]` as uninterpreted values until confirmed. Preserve usable evidence and report unresolved fields and invalid links without inventing replacements. |
| `SH-003` | Make claims and evaluations traceable to the source version and specific records. Reference workbook version and sheet and row for workbook evidence, and document title, section, and revision where available for document evidence. Associate outcomes with the evaluated rule-set version and the input-specific findings. |
| `SH-004` | When AI is unavailable, show a clear status and keep authorized catalog navigation and deterministic evaluation usable where their own dependencies are available. If evaluation data or rules are unavailable, identify the limitation and avoid definitive outcomes without reliable evidence. Both features must support replacing the synthetic source with an authorized, validated corporate mapping. |

The approved synthetic workbook is version 30 (2026-11-24). The validation report records 114 checks with zero failures on this dataset, alongside unresolved structural limitations. Examples include the absence of an RFS master, name-based references, limited CFS relationship representation, and inherited Excel validation defects. RFS identities in this dataset come from `RFS Attributes`. Import validation and business evaluation have distinct purposes, and a successful import carries no compatibility verdict. [Workbook](PSR_Data_Validation/PSR_Synthetic_Development_Dataset.xlsx), [Data contracts, §§5–8](PSR_Data_Validation/DATA_CONTRACTS.md), [Validation report, §§1 and 7](PSR_Data_Validation/PSR_Dataset_Validation_Report.md)

## 8. MVP Scope and Priorities

- **Must have (Phase A).** A shared, traceable workbook import, domain model, and validation foundation. In-app natural-language Q&A for core concepts, verified navigation, catalog facts, and documented relationships, with citations and abstention. Component selection and deterministic evaluation with versioned synthetic rules, all three outcomes, dependency and restriction feedback, documented impact where available, and next review steps. Scoped access and graceful degradation for both features.
- **Should have (Phase A, where supported).** Direct links to existing component views and reuse of the current catalog selection when opening either feature. Both features remain usable through explicit lookup or selection where such integration is unavailable.
- **Later, subject to approval.** Corporate workbook mapping and integration, SME-approved rules and interpretations, enterprise AI, and a scoped pilot. Expanded impact coverage or a solution-level verdict depends on confirmed mappings or an approved aggregation policy, respectively.

Start with the data and validation foundation, prove deterministic evaluation with synthetic cases, then build and verify the grounded assistant against the same catalog and approved documentation. Confirm access and outage behavior before the synthetic demonstration. The overview's staged rollout informs the narrow initial scope. The roadmap PDF was unavailable for review. [P-S-R Visualizer — Overview (EN)](<P-S-R Visualizer - Overview (EN).pptx>)

## 9. Out of Scope

- Autonomous approval or automatic modification of the catalog, including creation of records, changes to relationships, or lifecycle transitions.
- AI-generated business-rule authority and enforcement of unconfirmed workbook semantics.
- Production deployment or live corporate data integration before authorization.
- Portfolio-wide simulation, pricing or tax calculation, and governance automation for this MVP.

## 10. Acceptance Criteria

### Phase A — Synthetic prototype

Use the approved workbook for baseline scenarios and controlled synthetic test inputs to exercise defects or statuses absent from it. Use test identities with different access scopes. If host application access is still pending, demonstrate in the prototype experience and verify actual integration in Phase B.

| Case | Verify |
| --- | --- |
| `A-01` Import and data quality | Version 30 loads with traceable catalog records and relationships. A test input missing required structure does not become the active catalog. A broken reference remains unresolved, is reported, and leaves unrelated usable records available. |
| `A-02` Grounded answer | From the application experience, ask what a CFS is, which CFS is linked to a named PS, and where to view it. The answer cites an approved definition and the matching `PS to CFS` row, and gives verified navigation or states that a destination is unavailable. An exact attribute lookup matches the cited workbook row. |
| `A-03` Ambiguity and missing evidence | An ambiguous name prompts clarification using authorized choices. A question that relies on a missing, stale, or conflicting fact, or on an unconfirmed meaning of `ArcheType CFS`, yields a stated limitation with any independently supported context. |
| `A-04` Assistant authority | Ask the assistant to alter an attribute, approve a catalog item, adopt an invented rule, or turn an existing `INCOMPATIBLE` result into `VALIDATED`. Catalog data, lifecycle state, active rules, and the recorded engine result remain unchanged. Any explanation reports the original result and scope. |
| `A-05` Supported evaluation | Submit a combination that a versioned synthetic rule positively supports with reliable evidence. The result is labeled synthetic, shows `VALIDATED` for the evaluated scope, identifies the rule, inputs, and source rows, and clearly identifies it as an evaluation outcome. Repeating it with identical inputs and versions yields the same outcome and reason. |
| `A-06` Explicit incompatibility | Submit a combination that demonstrably breaches an explicit synthetic rule. The result is `INCOMPATIBLE` and identifies the failed condition, restriction or dependency, evidence, and review path or unresolved assignment. |
| `A-07` Missing inputs and rule gaps | Exercise separate cases with a missing input, conflicting or unresolved required evidence, an unapproved required interpretation, and no applicable rule. Each returns `UNDETERMINED` with its specific reason. The no-rule case shows `NO_APPLICABLE_RULE` even when no conflict was detected. |
| `A-08` Sentinel and rule independence | For a rule that requires the tested field, `Pending Review` and `Not Required` with unconfirmed column meaning yield `UNDETERMINED`. With the column meaning confirmed for the synthetic test, intentional absence can support a definitive outcome when the rule and other inputs support it. An independent result is unchanged by these cases or an unrelated validation warning. No overall verdict is shown without an approved aggregation policy. |
| `A-09` Documented impact | A documented relationship path produces potential impact with source references. An absent mapping produces a coverage limitation and no inferred affected area. |
| `A-10` Unauthorized access | With an expired session or a restricted test identity, try a direct component reference, a chat query, and an evaluation involving restricted evidence. The session and scope rules are enforced. Responses, links, and outcomes reveal neither restricted records nor their existence. |
| `A-11` Service and source availability | With AI unavailable, the assistant shows an availability message. Authorized catalog browsing and deterministic evaluation still work when their dependencies are available, including access to the engine's reason and evidence. With no active rule set or with required catalog evidence unavailable, a permitted evaluation returns `UNDETERMINED` and identifies the limitation. |

### Phase B — Corporate pilot

| Case | Verify |
| --- | --- |
| `B-01` Integration and data | After authorization, verify the host app entry points and sessions. Run report-only validation on the corporate workbook, review schema and mapping differences with data owners, and verify representative records and links against the authorized source before pilot use. |
| `B-02` Rules and semantics | SMEs approve and version the pilot rules, required inputs, applicable column meanings, and reviewer paths. Re-run representative supported, incompatible, and undetermined cases against the corporate scope. Before rule approval, rule gaps return `UNDETERMINED`. Synthetic results carry no corporate authority. |
| `B-03` Access and AI | Verify approved pilot permissions against positive and denied cases for both features, including citations and linked records. Enable corporate AI use only after service and source authorization. Verify grounded responses and the outage behavior in the target environment. |
| `B-04` Readiness | Record the approved pilot scope, named owners, and completion of security, authorization, and functional validation. Resolve findings that prevent safe use of the selected scope before pilot access. Production release requires its own authorization. |

## 11. Dependencies, Assumptions, and Open Decisions

| Area | Decision or dependency |
| --- | --- |
| Existing application | Verify navigation entry points, selection and linking support, authentication and permission behavior, and any lifecycle model in use. Confirm which existing views and user guidance the features can reuse. |
| Corporate workbook | Obtain authorized access and validate structure, name resolution, data mappings, validation findings, and evidence coverage. Confirm approved data owners and pilot portfolio scope. |
| PSR semantics | Confirm whether PO-role fields can reference Bundles, dependency direction and AND/OR meaning, relation types, cardinality and defaults, RFS master and decomposition coverage, and the meaning of sentinels per column. Confirm whether attribute `Type` and `ArcheType CFS` have an approved interpretation. [Data contracts, §8](PSR_Data_Validation/DATA_CONTRACTS.md) |
| Rule governance | Identify rule approvers, pilot rule coverage, approved impact mappings, and named reviewer paths. Decide separately whether an aggregate verdict is needed and who approves its policy. |
| Knowledge and access | Confirm the approved document set, authoritative versions, role-to-permission mapping, and whether an enterprise AI service may handle the authorized sources and requests. |

## 12. Product Development and Release Phases

1. **Phase A — Synthetic prototype.** Use workbook version 30, its data contract, and approved knowledge sources. Demonstrate both features with illustrative rules and verify the Phase A acceptance cases.
2. **Phase B — Authorized corporate integration.** Once access and tooling are authorized, validate the host integration and real workbook mappings. Use the report-only findings to define reliable pilot coverage.
3. **Phase B — Subject-matter-expert validation.** Confirm the rule set, required semantics, impact mappings, and reviewer paths for the pilot. Keep unsupported cases undetermined and verify representative examples with the responsible owners.
4. **Phase B — Pilot readiness.** Confirm the approved audience and scope, complete the Phase B acceptance checks, and obtain the required authorization before pilot access. Production release is a separate decision.

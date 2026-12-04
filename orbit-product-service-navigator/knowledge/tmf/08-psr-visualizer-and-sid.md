---
id: tmf-app-mapping
title: PSR Visualizer and the SID
source: tmf
version: 1
reviewed_by: pending
---

# PSR Visualizer and the SID

How the app's concepts map to TM Forum concepts. Use it to translate between the two vocabularies.

## Layers and kinds
| PSR Visualizer | TM Forum (SID / Open APIs) | Notes |
|---|---|---|
| Layer "product" (Standard Products) | Product domain: product specifications / offerings (TMF620) | The app does not separate offering from specification |
| Kind commercial / functional | — | App-specific classification of products |
| Kind equivalent | — | App-specific: same product under another name |
| Designed Solution | Bundle offering or composite specification | Assembled from standard components |
| Layer "service", kind cfs | Customer-Facing Service specification (TMF633) | Same meaning |
| Kind rfs | Resource-Facing Service specification (TMF633) | Same meaning |
| Kind shared | — | App-specific: service used across domains |
| Layer "resource", kind physical | Physical resource specification (TMF634) | Same meaning |
| Kind logical | Logical resource specification (TMF634) | Same meaning |
| Kind function | Resource function (TMF664) | Same meaning |

## Relations
| PSR Visualizer | TM Forum |
|---|---|
| product → CFS | Product specification realized by service specifications |
| CFS → RFS | CFS realized by RFS |
| RFS → resource | RFS realized by resource specifications |
| physical → logical / function | Resource composition / hosting |
| product → physical resource | Product specification needing a resource directly |

The app stores one generic parent → child link. The SID has several typed relationships (realizes, composed of, depends on).

## Catalog, not inventory
The app is a **catalog**: it describes specifications (types), not instances in the network or customer products. Inventory questions ("how many customers have X?") are outside its scope.

## Maturity vs lifecycle status
| PSR Visualizer maturity | Nearest SID / TMF620 lifecycle idea |
|---|---|
| Simulated | In study / in design |
| Reviewed | In design |
| Validated | In test / approved |
| Implemented | Launched / active in the target system |
| Operational | Active and in use |

The mapping is approximate: the app's scale measures **governance maturity** of the catalog entry (owner engaged, content accepted, built, used), while the SID lifecycle tracks the entity's commercial or technical state. The app has no "retired" stage.

## Domains
The app's business domains (Media, Fixed Data, Mobility, Government, Future) are company-specific groupings. They are not SID domains; SID domains are Product, Service, Resource, Customer and so on.

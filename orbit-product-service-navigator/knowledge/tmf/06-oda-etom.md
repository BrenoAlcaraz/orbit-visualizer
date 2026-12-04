---
id: tmf-oda-etom
title: ODA and eTOM
source: tmf
version: 1
reviewed_by: pending
---

# ODA and eTOM

*Original summary written for this app. For authoritative definitions, see tmforum.org.*

## Open Digital Architecture (ODA)
ODA is TM Forum's reference architecture for operator IT. Its goals: replace large monolithic systems with interchangeable components, integrate them through standard Open APIs, and run them on cloud-native platforms.

Key ideas:
- **ODA Component:** a deployable software module with a defined business function, exposing and consuming standard Open APIs.
- **ODA Canvas:** the runtime platform (typically Kubernetes-based) that deploys components and handles shared concerns such as security, API exposure and observability.
- **Functional blocks:** the architecture is divided into blocks. Commonly cited ones:
  - **Party Management:** customers, partners, accounts.
  - **Core Commerce Management:** product catalog, ordering, pricing, billing.
  - **Production:** service and resource management: catalogs, inventories, orchestration, activation.
  - **Intelligence Management:** analytics and AI.
  - **Engagement Management:** channels and user experience.
  - **Decoupling and Integration:** the integration fabric between components.

In the P-S-R model, products sit mainly in Core Commerce Management, while services and resources sit in Production.

## eTOM: the Business Process Framework
eTOM is a map of an operator's business processes, organised in levels (L0 to L5+, more detail at each level).

Top-level areas:
- **Strategy, Infrastructure and Product:** planning, building and launching products and infrastructure.
- **Operations:** fulfilment, assurance and billing for customers in service.
- **Enterprise Management:** finance, HR, risk and other corporate processes.

The process areas are also split horizontally by domain: market/sales, product, customer, service, resource, and partner. These match the SID domains, so the same layering appears in data and in processes.

## How they fit together
- SID: the **data** (what entities exist and how they relate).
- eTOM: the **processes** that create and use those entities.
- ODA: the **components** that implement the processes over the data.
- Open APIs: the **interfaces** between components.

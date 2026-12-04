---
id: tmf-sid
title: SID - the Information Framework
source: tmf
version: 1
reviewed_by: pending
---

# SID: the Information Framework

*Original summary written for this app. For authoritative definitions, see tmforum.org.*

## What SID is
SID (Shared Information/Data model) is TM Forum's common information model. It defines business entities, their attributes and how they relate, so different systems describe the same thing the same way.

## Domains
SID groups entities into domains. The main ones:
- **Market/Sales:** markets, campaigns, sales channels.
- **Product:** product offerings, product specifications, prices, product instances.
- **Customer:** customers, accounts, orders, bills, interactions.
- **Service:** service specifications (CFS and RFS) and service instances.
- **Resource:** resource specifications and instances, physical and logical.
- **Engaged Party / Partner:** suppliers and partners.
- **Enterprise** and **Common** entities shared by all domains (for example, party, location, agreement).

The **Product, Service and Resource** domains are the core of the P-S-R model.

## Specification, offering and instance
SID separates the *definition* of something from its *real occurrence*:
- **Specification:** the reusable definition, such as a product, service or resource "type" in a catalog.
- **Instance:** a real occurrence for a customer or in the network (an installed product, an active service, a deployed device). Instances live in inventories.
- For products there is a third level, the **Product Offering**: how a product specification is sold (price, terms, channel, market).

## How the layers link
- A **product specification** is realized by one or more **service specifications** (customer-facing).
- A **CFS specification** is realized by one or more **RFS specifications**.
- An **RFS specification** is realized by **resource specifications**.
- Each layer can also be composed of other entities of the same layer (bundles, composite services, composite resources).

## Lifecycle status in SID
Catalog entities carry a lifecycle status (for example: in design, in test, active, retired). It describes where a definition is in its catalog lifecycle. The PSR Visualizer uses its own maturity scale instead (see "PSR Visualizer and the SID").

---
id: tmf-open-apis
title: TM Forum Open APIs for P-S-R
source: tmf
version: 1
reviewed_by: pending
---

# TM Forum Open APIs for P-S-R

*Original summary written for this app. Check numbers and versions in the Open API table on tmforum.org.*

## What the Open APIs are
REST APIs with standard resource models (based on the SID) and standard operations (create, read, update, delete, notifications). Vendors and operators implement them so systems can be swapped or connected without custom integration.

## Catalog APIs (definitions)
| API | Name | Manages |
|---|---|---|
| TMF620 | Product Catalog Management | Product offerings, product specifications, prices, categories |
| TMF633 | Service Catalog Management | Service specifications (CFS, RFS) and service candidates |
| TMF634 | Resource Catalog Management | Resource specifications and resource candidates |

## Ordering APIs (requests)
| API | Name | Manages |
|---|---|---|
| TMF622 | Product Ordering | Customer orders for products |
| TMF641 | Service Ordering | Orders for services, usually from product order handling |
| TMF652 | Resource Ordering | Orders for resources |

## Inventory APIs (instances)
| API | Name | Manages |
|---|---|---|
| TMF637 | Product Inventory | Products owned by customers |
| TMF638 | Service Inventory | Active service instances |
| TMF639 | Resource Inventory | Deployed resource instances |

## Other related APIs
- **TMF664 Resource Function Activation:** lifecycle of resource functions (for example, virtual network functions).
- **TMF632 Party Management** and **TMF629 Customer Management:** who the parties and customers are.

## Typical flow
1. A product offering is defined in the product catalog (TMF620), linked to service and resource specifications (TMF633, TMF634).
2. A customer orders it (TMF622).
3. The order is broken down into service orders (TMF641) and resource orders (TMF652).
4. The result is recorded in the product, service and resource inventories (TMF637, TMF638, TMF639).

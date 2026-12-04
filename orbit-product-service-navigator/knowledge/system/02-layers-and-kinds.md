---
id: system-layers
title: Catalog layers, kinds and relations
source: system
version: 1
reviewed_by: pending
---

# Catalog layers, kinds and relations

## The three layers
| Layer | Label in the app | Meaning |
|---|---|---|
| product | Standard Products | What we offer to customers |
| service | Standard Services | What delivers the products |
| resource | Standard Resources | What the services are built on |

## Product kinds
- **Commercial:** a product as sold to customers.
- **Functional:** a product defined by the function it provides.
- **Equivalent:** an item that stands for another item (for example, the same product under another name); it points to the item it is equivalent to.

The catalog also separates **Standard Products** from **Designed Solutions** (a solution assembled from standard components for a customer need). This comes from the "Catalog Type" attribute.

## Service kinds
- **CFS (Customer-Facing Service):** a service the customer is aware of, delivered as part of a product.
- **RFS (Resource-Facing Service):** an internal service that realizes CFS using resources; the customer does not see it.
- **Shared:** a service used across several domains.

In the Services tab they appear as "All CFS", "All RFS" and "Shared Services".

## Resource kinds
- **Physical:** equipment and other tangible assets (for example, a terminal or an antenna).
- **Logical:** non-physical resources such as configurations, numbers or capacity.
- **Function:** a capability a resource performs (for example, a network function).

## Relations
- Relations go from **parent to child**: the parent depends on the child.
- Typical chain: product → CFS → RFS → resource. A physical resource can also have logical resources and functions as children.
- Products can also link straight to physical resources when the source data says so.
- **"What is X made of"** = all descendants of X (children, their children, and so on).
- **"What depends on X"** = all ancestors of X (parents, their parents, and so on). This is the impact of a change to X.
- Only relationships supplied by the source data are stored. Mappings at domain level (for example, "this product uses Satellite services") are kept as attributes, never turned into links.
- When a mapping is missing, the app shows a neutral placeholder instead of guessing.

## Item identifiers
- Each item has a permanent id, prefixed by layer: `p--` for products, `cfs-` and `rfs-` for services, `res-` for resources.
- The id never changes; names and aliases can.

## Domains
Products (and some services and resources) belong to one or more business domains: **Media, Fixed Data, Mobility, Government, Future**. Items used across domains are marked **Shared**.

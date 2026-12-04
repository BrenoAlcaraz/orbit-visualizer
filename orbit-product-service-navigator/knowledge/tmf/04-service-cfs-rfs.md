---
id: tmf-service
title: Service - CFS and RFS
source: tmf
version: 2
reviewed_by: pending
---

# Service: CFS and RFS

*Original summary written for this app. For authoritative definitions, see tmforum.org.*

## Service in the SID
A service is what the operator delivers to make a product work. SID splits service specifications into two kinds.

## Customer-Facing Service (CFS)
- A service the customer is aware of and that is part of a product.
- Described in terms the customer understands (for example, "Internet access", "Voice", "Static IP").
- Technology-neutral: the same CFS can be delivered over different technologies.
- Sits below products: a product is realized by one or more CFS (the CFS does not realize the product's commercial terms, only the service part).

## Resource-Facing Service (RFS)
- An internal service needed to deliver a CFS. The customer does not see it.
- Technology-specific (for example, "GPON access", "VLAN", "MPLS VPN", "DNS").
- Realized by resources (devices, ports, configurations, network functions).

## CFS vs RFS
| | CFS | RFS |
|---|---|---|
| Visible to the customer | Yes | No |
| Depends on technology | No | Yes |
| Linked upwards to | Products | CFS |
| Linked downwards to | RFS (or other CFS) | Resources (or other RFS) |
| Typical owner | Product / service management | Network and engineering |

## Why split them
- Change the technology (RFS and resources) without changing what is sold (CFS and products).
- Reuse an RFS for several CFS, and a CFS for several products.
- Trace impact: an RFS outage shows which CFS and products are affected.

## Service catalog and inventory
- Service specifications are managed through the Service Catalog Management API (TMF633).
- Active services are tracked in the service inventory (TMF638) and ordered through Service Ordering (TMF641).

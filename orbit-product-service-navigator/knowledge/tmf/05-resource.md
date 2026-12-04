---
id: tmf-resource
title: Resource - physical, logical and functions
source: tmf
version: 1
reviewed_by: pending
---

# Resource: physical, logical and functions

*Original summary written for this app. For authoritative definitions, see tmforum.org.*

## Resource in the SID
A resource is anything that the operator uses to deliver services: equipment, software, capacity, numbers, configurations. Resources realize RFS.

## Physical resources
- Tangible things you can locate and touch: devices, cards, ports, antennas, cables, terminals, racks.
- Have attributes such as model, serial number, manufacturer and location.

## Logical resources
- Non-physical resources that exist in software or configuration: IP addresses, phone numbers, VLAN ids, licences, capacity, software images.
- Often hosted on or assigned to physical resources.

## Resource functions
- A capability performed by resources, typically a network function (for example, routing, firewall, a 5G core function).
- In ODA and the Open APIs this is modelled as a **resource function**, which can be virtualised and managed through the Resource Function Activation API (TMF664).

## Composition
- Resources can be composed of other resources (a device has cards, a card has ports).
- A physical resource can host logical resources and functions.

## Resource catalog and inventory
- Resource specifications: Resource Catalog Management API (TMF634).
- Deployed resources: Resource Inventory Management API (TMF639).
- Requests for resources: Resource Ordering API (TMF652).

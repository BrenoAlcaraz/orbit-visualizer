---
id: system-overview
title: What the PSR Visualizer is
source: system
version: 1
reviewed_by: pending
---

# What the PSR Visualizer is

## Purpose
The PSR Visualizer is a web workspace for the company's Product-Service-Resource (P-S-R) catalog. It shows which products are offered to customers, which services deliver them and which resources those services are built on, and how mature each item is.

It is used to:
- browse the catalog by layer and by business domain;
- trace dependencies in both directions (what an item is made of, and what depends on it);
- follow the maturity of each item through five stages;
- give each role (leadership, product, solution, finance, operations, program) a view that fits its work;
- keep the catalog up to date through change requests, reviews and workbook uploads;
- answer questions through the assistant.

## Who uses it
- **Any signed-in user:** browses the catalog, opens items, uses the role views, exports data and asks the assistant.
- **Item owner:** requests changes to the items they own and tracks those requests.
- **P-S-R team member (reviewer):** approves or rejects change requests, edits items directly, records gate reviews, adds evidence and attributes.
- **Administrator:** downloads and uploads the master workbook and manages the P-S-R team.

## Sign-in
- Access requires a company account (email and password, or Google). Only company email addresses can create an account.
- Catalog data can be read only by signed-in company users.

## Main parts of the screen
- **Header:** logo (returns to the home view), role view selector, **Requests** page, **Admin** page, assistant button, light/dark theme toggle, sign out.
- **Catalog tabs:** P-S-R (combined), Products, Services, Resources.
- **Domain filter:** All, Media, Fixed Data, Mobility, Government, Future.
- **Highlight box:** search by name or alias.
- **Landscape:** groups and tiles of items for the current scope.
- **Item sheet:** opens when an item is clicked, with all its details.
- **Assistant:** side panel for questions in plain language.

## Where the data comes from
- The catalog lives in a database (items, relations, attributes, evidence, status history).
- The master copy can be exchanged as an Excel workbook: administrators download it, edit it offline and upload it again.
- Only relationships present in the source data become links between items. The app never guesses dependencies.

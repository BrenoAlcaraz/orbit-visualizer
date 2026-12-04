# PSR Visualizer: Feature User Cases

This document describes the use cases of three blocks:

1. PSR Visualizer features (implemented)
2. Knowledge Assistant (partially implemented)
3. Feedback Engine features (planned, not yet implemented)

---

## Block 1: PSR Visualizer Features

### A. Anyone (browsing the catalog)

1. The PSR Visualizer lets the user browse the product, service and resource catalog in one workspace, organized as P-S-R (Products, Services, Resources), with tabs for the combined view and for each layer.
2. The PSR Visualizer lets the user filter the catalog by business domain (Media, Fixed Data, Mobility, Government, Future), or see all domains at once.
3. The PSR Visualizer lets the user search for an item by name or alias and highlights the matching items and their related items across all tabs.
4. The PSR Visualizer lets the user select a group or tile and see only the connected products, services and resources for that selection.
5. The PSR Visualizer lets the user open any item and see its description, aliases, maturity status, owner, next action, notes, evidence links, attributes, the items that use it, the items it depends on, and its status history with gate reviews.
6. The PSR Visualizer lets the user follow dependencies by clicking a linked item, which moves the whole workspace to that item.
7. The PSR Visualizer lets the user follow an item's maturity through five stages: Simulated, Reviewed, Validated, Implemented and Operational.
8. The PSR Visualizer lets the user switch between role-based views:
   - **Leadership View:** shows totals, the percentage of items implemented or live, items missing an owner, and drill-down by group.
   - **Product View:** shows what a chosen product is made of, from features to services to resources, with a composition summary and a downloadable bill of materials.
   - **Solution View:** shows the components available for a selected product and lets the user assemble a designed solution bundle.
   - **Finance View:** shows an illustrative monthly cost-to-serve per product, with own cost, allocated shared cost and tax category, and lists items missing tax information.
   - **Operations View:** shows only implemented and operational items.
   - **Program View:** shows a work queue of gaps (missing owner, not validated, no evidence) and lets the user claim an unowned item.
9. The PSR Visualizer lets the user assemble a solution bundle by dragging components or clicking to add them, then save it under a unique name, reopen it later, or download it as a JSON file.
10. The PSR Visualizer lets the user download the current view as a CSV or JSON file (with relations), or download the full catalog as CSV.
11. The PSR Visualizer lets the user download an executive report in HTML format.
12. The PSR Visualizer lets the user switch between light and dark themes.

### B. Signed-in user (owner of an item)

13. The PSR Visualizer lets the user sign in with a company account, using email and password or Google. Creating an account requires a company email address.
14. The PSR Visualizer lets the user request a change to an item or to one of its attributes (for example, its status, name, description, aliases, owner, next action, notes, cost, tax category, or an attribute value), with the current value, the proposed value and a reason.
15. The PSR Visualizer lets the user track their own change requests and see whether each one is pending, approved or rejected, with the reviewer's note.
16. The PSR Visualizer lets the user see that a change is not published until the P-S-R team approves it.

### C. P-S-R team member (reviewer)

17. The PSR Visualizer lets the reviewer approve or reject change requests from owners, with an optional review note. Approved changes are published to the catalog.
18. The PSR Visualizer lets the reviewer edit an item directly, including its maturity status, owner, next action and notes, without a change request.
19. The PSR Visualizer lets the reviewer record a status change against a gate milestone (for example, an IPDP gate), which then appears in the item's history.
20. The PSR Visualizer lets the reviewer attach evidence to an item, by giving a label and a web link.
21. The PSR Visualizer lets the reviewer add or update attributes of an item, and set the maturity status of each attribute.
22. The PSR Visualizer lets the reviewer claim an item to take responsibility for it.

### D. Administrator

23. The PSR Visualizer lets the administrator download the master data workbook (every item, attribute and relation, with status and owner) as an Excel file, edit it offline, and upload it again.
24. The PSR Visualizer lets the administrator check an uploaded workbook for errors before publishing. Publishing is blocked while errors remain.
25. The PSR Visualizer lets the administrator publish a workbook to the catalog. The upload replaces the catalog with the contents of the file, and the system reports how many items, status changes, attributes and relations were applied.
26. The PSR Visualizer lets the administrator add people to the P-S-R team by email, and remove them. The person must have signed in at least once.
27. The PSR Visualizer lets the first signed-in user claim the administrator role when no administrator exists yet.

---

## Block 2: Knowledge Assistant

*Planned. Not all in the current code implements this block. These cases come from the requirements as described by the product owner*

### A. Asking questions

1. The Catalog Assistant lets the user ask questions about the catalog in business language, such as "Which items lack an owner?" or "What depends on the selected gateway?".
2. The Catalog Assistant lets the user start with suggested questions when no conversation has begun, such as "Show unvalidated services" or "What is the first standard product made of?".
3. The Catalog Assistant lets the user ask about dependencies in both directions. It finds what depends on an item and what an item is made of, following the chain of relations transitively.
4. The Catalog Assistant lets the user ask about maturity. It understands the five stages and treats Simulated and Reviewed items as "unvalidated".
5. The Catalog Assistant answers only from the catalog. It does not use outside knowledge, and its answers are kept short (up to 90 words) and written in business language.

### B. Acting on answers

6. The Catalog Assistant lets the user see the items behind an answer, listed with their status and layer, and shows how many linked items were found.
7. The Catalog Assistant lets the user open any linked item from its answer to see the full item details.
8. The Catalog Assistant lets the user move the workspace to one item when the question is about a single item, which selects that item in the catalog.

### C. Availability

9. The Catalog Assistant tells the user when it cannot answer, with a clear message for each case: not configured, too many requests, AI credits exhausted, or an unreadable answer.
10. The Catalog Assistant is available to every visitor from the catalog page, whether or not they are signed in.

---

## Block 3: Feedback Engine Features

*Planned. Nothing in the current code implements this block. These cases come from the requirements as described by the product owner.*

### A. Simulating a new solution

1. The Feedback Engine lets the user simulate the creation of a new solution by combining products, services and resources from the catalog, in the same way as a designed bundle.
2. The Feedback Engine lets the user check how the simulated solution maps to the architecture, using the existing dependencies and mappings of the catalog.

### B. Receiving feedback

3. The Feedback Engine lets the user receive feedback on the simulated solution. The feedback is generated by AI and is based on the combination of the architecture mapping and the solution the user created.
4. The Feedback Engine gives the user a grade of the solution created, based on how good the solution was architectured, based on the mappings of the catalog.
5.The Feedback Engine gives the user suggestions on how getting a better grade on the solution thats being simulated, by offering a better combination of components.
6. The Feedback Engine provides explanations of why his suggestions would make a better solution. 

import { ArrowRight, Info, Link2Off } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LAYERS, missingMappingLayers, type Attribute, type Graph, type Item, type Layer } from "@/lib/catalog";
import { catalogPageSections, catalogSectionCounts, catalogSections } from "@/lib/catalog-groups";
import { StatusDot } from "./StatusBadge";
import type { CatalogSelection } from "@/lib/catalog-selection";
import { commercialComponents } from "@/lib/catalog-components";
import productSource from "@/lib/catalog-product-source.json";
import { LeadershipItemDetails, LeadershipMetrics } from "./LeadershipMetrics";
import { psrCatalog } from "@/lib/catalog-presentation";

type Props = { items: Item[]; attributes: Attribute[]; graph: Graph; byId: Map<string, Item>; highlight?: Set<string> | null; onSelect: (id: string) => void; onOpen: (id: string) => void; onGroup: (selection: CatalogSelection) => void; selectionKey?: string | undefined; hasSelection?: boolean; showItems?: boolean; activeLayer?: Layer | undefined; solutionView?: boolean; domain?: string | null; leadership?: boolean; showAttributes?: boolean };

export function GroupedLandscape({ items, attributes, graph, byId, highlight, onSelect, onOpen, onGroup, selectionKey, hasSelection, showItems, activeLayer, solutionView, domain = null, leadership, showAttributes }: Props) {
  return <div className={`grid gap-4 ${activeLayer ? "" : "lg:grid-cols-3"}`}>
    {LAYERS.filter((layer) => !activeLayer || layer.key === activeLayer).map((layer) => {
      const visible = activeLayer ? items : psrCatalog(items, attributes);
      const sections = activeLayer ? catalogPageSections(layer.key, visible, attributes, domain) : catalogSections(layer.key, visible, attributes, domain);
      const rows = visible.filter((i) => i.layer === layer.key);
      const title = solutionView && layer.key === "product" ? "Designed Solution Products" : layer.label;
      return <section key={layer.key} aria-label={title} className="min-w-0 space-y-3">
        <header className={`relative flex items-center justify-between gap-2 rounded-lg px-4 py-3 text-on-layer ${layer.key === "product" ? "bg-layer-product" : layer.key === "service" ? "bg-layer-service" : "bg-layer-resource"}`}>
          <div className="flex flex-wrap items-baseline gap-x-2"><h2 className="text-base font-semibold uppercase">{title}</h2>{!solutionView && <span className="text-xs opacity-80">({layer.sub})</span>}<span className="text-2xl font-bold leading-none">{rows.length}</span></div>
          {!activeLayer && layer.key !== "resource" && <ArrowRight className="absolute -right-4 z-10 hidden size-4 text-muted-foreground lg:block" aria-label={layer.key === "product" ? "Products to Services" : "Services to Resources"} />}
        </header>
        {leadership && <LeadershipMetrics items={rows} />}
        <div className={activeLayer ? "grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3" : "space-y-3"}>
        {sections.filter((section) => section.groups.length > 0).map((section) => {
          const sectionKey = `${layer.key}:${section.key}`;
          const counts = !activeLayer && layer.key === "product" && !solutionView ? catalogSectionCounts(section) : null;
          const selectSection = () => onGroup({ key: sectionKey, label: layer.key === "product" ? `Vertical: ${section.label}` : section.label, ids: [...new Set(section.groups.flatMap((group) => group.items.map((item) => item.id)))], domain: layer.key === "product" && section.key !== "unassigned" ? section.key : undefined });
          return <div key={section.key} data-domain={layer.key === "product" ? section.key : undefined} data-layer={layer.key} className={`catalog-tile min-w-0 cursor-pointer space-y-2 rounded-lg p-3 ${selectionKey === sectionKey ? "ring-2 ring-primary" : ""}`} onClick={(event) => { if (!(event.target instanceof Element) || event.target.closest("button, .catalog-subtile")) return; selectSection(); }}>
          <div><Button variant="ghost" className="h-auto max-w-full justify-start gap-2 whitespace-normal px-0 py-1 text-left text-sm font-bold hover:bg-transparent" aria-pressed={selectionKey === sectionKey} onClick={selectSection}><span>{layer.key === "product" ? `Vertical: ${section.label}` : section.label}</span>{counts && <span className="shrink-0 tabular-nums" aria-label={`${counts.products} products`}>{counts.products}</span>}</Button>{(layer.key === "product" || activeLayer) && <p className="flex items-baseline gap-2 text-xs text-muted-foreground"><span>{layer.key === "product" ? "product lines" : layer.key === "service" ? "Service types by domain" : "Resource types by domain"}</span>{counts && <span className="shrink-0 tabular-nums" aria-label={`${counts.productLines} product lines`}>{counts.productLines}</span>}</p>}</div>
          {leadership && <LeadershipMetrics items={[...new Map(section.groups.flatMap((group) => group.items).map((item) => [item.id, item])).values()]} />}
          <div className="flex flex-wrap items-start gap-2">
          {section.groups.map((group) => {
            const key = `${layer.key}:${section.key}:${group.key}`;
            const open = Boolean(activeLayer || showItems);
            const selectGroup = () => onGroup({ key, label: `${section.label} · ${group.label}`, ids: group.items.map((item) => item.id), domain: layer.key === "product" && section.key !== "unassigned" ? section.key : undefined });
            const dim = highlight && !group.items.some((i) => highlight.has(i.id));
            return <div key={key} className={`catalog-subtile w-fit max-w-full cursor-pointer overflow-hidden rounded-md border ${group.missing ? "border-mapping-border bg-mapping text-mapping-foreground" : ""} ${open ? "basis-full" : ""} ${dim ? "opacity-35" : ""} ${selectionKey === key ? "ring-2 ring-primary" : ""}`} onClick={(event) => { if (!(event.target instanceof Element) || event.target.closest("button")) return; selectGroup(); }}>
              <Button variant="ghost" className="h-auto min-h-10 max-w-full justify-start gap-2 whitespace-normal rounded-none px-3 py-2 text-left" aria-pressed={selectionKey === key} onClick={selectGroup}>
                {group.missing && <Link2Off className="size-4 shrink-0" />}
                <span className="min-w-0 flex-1 break-words font-semibold">{group.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{group.items.length}</span>
              </Button>
              {leadership && <LeadershipMetrics items={group.items} />}
              {open && <div className="space-y-1 border-t px-2 py-2">
                {group.items.map((item) => {
                  const missing = missingMappingLayers(item, graph, byId);
                  const components = activeLayer === "product" && !solutionView && !leadership ? commercialComponents(attributes, item.id) : [];
                  return <div key={item.id} className="text-card-foreground">
                    <div className="flex items-center gap-2">
                    <StatusDot status={item.status} />
                    <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start whitespace-normal px-1 py-2 text-left" onClick={() => onSelect(item.id)}>{item.name}</Button>
                    {missing.length > 0 && <Link2Off className="size-3.5 shrink-0 text-mapping-foreground" aria-label={`Mapping not provided: ${missing.join(", ")}`} />}
                    <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label={`Open ${item.name}`} onClick={() => onOpen(item.id)}><Info className="size-4" /></Button>
                    </div>
                    {leadership && <LeadershipItemDetails item={item} attributes={attributes} showAttributes={showAttributes} onOpen={onOpen} />}
                    {components.length > 0 && <section aria-label={`Commercial Product components of ${item.name}`} className="mb-3 ml-3 border-l pl-3">
                      <h3 className="py-2 text-xs font-semibold text-muted-foreground">Commercial Product components ({components.length})</h3>
                      {components.map((component) => <div key={component.attribute?.id ?? `source:${component.sourceRow}`} className="flex items-start gap-2 py-1">
                        {component.attribute && <StatusDot status={component.attribute.status} className="mt-2 shrink-0" />}
                        <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start whitespace-normal px-1 py-1 text-left text-xs" onClick={() => onOpen(item.id)} title={`Products2Services · row ${component.sourceRow}`}>{component.name}</Button>
                        {component.cardinality && <span className="shrink-0 py-1 text-xs text-muted-foreground">{component.cardinality}</span>}
                      </div>)}
                    </section>}
                  </div>;
                })}
              </div>}
            </div>;
          })}
          </div>
        </div>; })}
        </div>
        {activeLayer === "product" && !solutionView && !leadership && !domain && !hasSelection && <section aria-label="Commercial components with product mapping not provided" className="border-t pt-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-mapping-foreground"><Link2Off className="size-4" />Commercial Product components · Product mapping not provided ({productSource.unmappedComponents.length})</h3>
          <div className="space-y-2">{productSource.unmappedComponents.map((component) => <div key={component.sourceRow} className="flex flex-wrap items-baseline gap-2 border-b py-2 text-xs text-muted-foreground" title={`Products2Services · row ${component.sourceRow}`}>
            <span className="font-semibold">{component.sourceProduct}</span><span className="min-w-0 break-words">{component.name}</span><span className="ml-auto">{component.cardinality}</span>
          </div>)}</div>
        </section>}
        {!rows.length && <p className={`flex items-center gap-2 rounded-md px-3 py-4 text-sm ${hasSelection ? "border border-dashed border-mapping-border bg-mapping text-mapping-foreground" : "text-muted-foreground"}`}>{hasSelection && <Link2Off className="size-4 shrink-0" />}{hasSelection ? "Mapping not provided for this selection" : "No items in scope"}</p>}
      </section>;
    })}
  </div>;
}
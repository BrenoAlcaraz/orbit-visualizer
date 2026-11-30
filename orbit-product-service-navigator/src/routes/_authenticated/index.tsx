import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, Download, LogOut, Moon, Sun } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useCatalog, useRefresh } from "@/hooks/use-catalog";
import { DOMAINS, inDomain, buildGraph, exportCSV, exportJSON, exportReport } from "@/lib/catalog";
import { GroupedLandscape } from "@/components/psr/GroupedLandscape";
import { ItemSheet } from "@/components/psr/ItemSheet";
import { Assistant } from "@/components/psr/Assistant";
import { FinanceView, LeadershipView, ProductTrace, ProgramView } from "@/components/psr/Personas";
import { StatusLegend } from "@/components/psr/StatusLegend";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { catalogItemSelection, catalogScope, catalogSearchMatches, itemsInSearch, itemsInSelection, productSelectionDomain, psrShowsItems, selectCatalogGroup, type CatalogSelection } from "@/lib/catalog-selection";
import { standardCatalog } from "@/lib/catalog-solutions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { solutionComponents, solutionComponentScope } from "@/lib/solution-components";
import { SolutionBundle } from "@/components/psr/SolutionBundle";
import sesLogo from "@/assets/ses-logo.png.asset.json";
import orbieAvatar from "@/assets/orbie-avatar.png.asset.json";
import { psrCatalog } from "@/lib/catalog-presentation";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "SES Products, Services, Resources (P-S-R) Visualizer" },
      { name: "description", content: "Explore SES Products, Services and Resources, track maturity from simulated to operational, and analyse change impact." },
      { property: "og:title", content: "SES Products, Services, Resources (P-S-R) Visualizer" },
      { property: "og:description", content: "One workspace for the SES product, service and resource catalog — from concept to operational reality." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Workspace,
});

const PERSONAS = [
  { key: "leadership", label: "Leadership View" },
  { key: "product", label: "Product View" },
  { key: "architecture", label: "Solution View" },
  { key: "finance", label: "Finance View" },
  { key: "operations", label: "Operations view" },
  { key: "program", label: "Program view" },
] as const;
type Persona = "overview" | (typeof PERSONAS)[number]["key"];

function Workspace() {
  const { data, isLoading, error } = useCatalog();
  const user = useAuth();
  const refresh = useRefresh();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [persona, setPersona] = useState<Persona>("overview");
  const [selected, setSelected] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [domain, setDomain] = useState<string | null>(null);
  const [catalogTab, setCatalogTab] = useState("psr");
  const [tileSelection, setTileSelection] = useState<CatalogSelection | null>(null);
  const [bundleIds, setBundleIds] = useState<string[]>([]);
  const [bundleName, setBundleName] = useState("Designed solution bundle");
  const [solutionSelection, setSolutionSelection] = useState<CatalogSelection | null>(null);
  const [search, setSearch] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [aiHighlight, setAiHighlight] = useState<Set<string> | null>(null);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const d = localStorage.getItem("psr-theme") === "dark";
    setDark(d);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("psr-theme", dark ? "dark" : "light");
  }, [dark]);

  const items = useMemo(() => standardCatalog(data?.items ?? [], data?.attributes ?? []), [data]);
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const graph = useMemo(() => buildGraph((data?.relations ?? []).filter((relation) => byId.has(relation.parent_id) && byId.has(relation.child_id))), [data, byId]);
  const allById = useMemo(() => new Map((data?.items ?? []).map((item) => [item.id, item])), [data]);
  const allGraph = useMemo(() => buildGraph(data?.relations ?? []), [data]);
  const isSolutions = persona === "architecture";
  const searchMatches = useMemo(() => catalogSearchMatches(items, data?.attributes ?? [], search), [items, data?.attributes, search]);
  const scoped = useMemo(() => {
    const selection = tileSelection ?? (selected ? { key: selected, label: selected, ids: [selected] } : null);
    let list = catalogScope(items, graph, domain, selection, searchMatches, data?.attributes);
    if (persona === "operations") list = list.filter((i) => i.status === "implemented" || i.status === "operational");
    return list;
  }, [items, persona, domain, selected, graph, tileSelection, searchMatches, data?.attributes]);

  const highlight = useMemo(() => {
    return searchMatches ? new Set(itemsInSearch(items, graph, searchMatches, data?.attributes).map((item) => item.id)) : aiHighlight;
  }, [searchMatches, graph, items, aiHighlight, data?.attributes]);

  const claim = async (id: string) => {
    if (!user) { toast.error("Sign in to claim items."); return; }
    const { error } = await supabase.from("catalog_items").update({ owner: user.email ?? null }).eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Claimed"); refresh(); }
  };

  const showTabs = persona === "leadership" || persona === "overview" || persona === "operations" || isSolutions;
  const showLandscape = persona === "overview" || persona === "operations" || isSolutions;
  const layer = catalogTab === "products" ? "product" : catalogTab === "services" ? "service" : "resource";
  const allSolutionComponents = useMemo(() => solutionComponents(data?.items ?? [], data?.attributes ?? [], allGraph, null), [data, allGraph]);
  const availableSolutions = useMemo(() => {
    const selectedProducts = tileSelection || selected || searchMatches ? scoped.filter((item) => item.layer === "product").map((item) => item.id) : null;
    const rows = solutionComponents(data?.items ?? [], data?.attributes ?? [], allGraph, selectedProducts);
    return domain ? rows.filter((item) => inDomain(item, domain)) : rows;
  }, [data, allGraph, scoped, domain, tileSelection, selected, searchMatches]);
  const solutions = useMemo(() => {
    if (!solutionSelection) return availableSolutions;
    // A vertical selection scopes components to that domain only.
    if (solutionSelection.domain && solutionSelection.key.split(":").length <= 2) return availableSolutions.filter((item) => inDomain(item, solutionSelection.domain!));
    const scope = new Set(itemsInSelection(data?.items ?? [], allGraph, solutionSelection).map((item) => item.id));
    return availableSolutions.filter((item) => scope.has(item.id));
  }, [availableSolutions, solutionSelection, data, allGraph]);
  const solutionScope = useMemo(() => solutionComponentScope(solutions, data?.items ?? [], data?.attributes ?? [], allGraph), [solutions, data, allGraph]);
  const tabItems = isSolutions ? solutionScope.filter((item) => item.layer === layer) : scoped.filter((i) => i.layer === layer);
  const viewItems = catalogTab === "psr" ? psrCatalog(isSolutions ? solutionScope : scoped, data?.attributes ?? []) : tabItems;
  const choosePersona = (next: Persona) => {
    if (next === "architecture") { setCatalogTab("psr"); setSolutionSelection(null); }
    else if (isSolutions) setCatalogTab("psr");
    setPersona(next);
  };
  const selectGroup = (selection: CatalogSelection) => {
    setTileSelection((current) => selectCatalogGroup(current, selection));
    setSelected(null);
    if (selection.domain) setDomain(selection.domain);
    else {
      const selectedItems = selection.ids.flatMap((id) => { const item = byId.get(id); return item ? [item] : []; });
      if (selectedItems.some((item) => item.layer === "product")) setDomain(productSelectionDomain(selectedItems, domain));
    }
  };
  const openItem = (id: string) => {
    const item = byId.get(id);
    if (item) {
      if (item.layer === "product") setDomain(productSelectionDomain([item], domain));
      setTileSelection(catalogItemSelection(item));
      setSelected(null);
    }
    setOpenId(id);
  };
  const activeSelection = isSolutions ? solutionSelection : tileSelection;
  const selectVisibleGroup = isSolutions ? (selection: CatalogSelection) => setSolutionSelection((current) => selectCatalogGroup(current, selection)) : selectGroup;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3 px-4 py-3">
          <div className="visualizer-brand">
            <Button variant="ghost" className="ses-logo-button" aria-label="SES home" onClick={() => { setPersona("overview"); setCatalogTab("psr"); setDomain(null); setTileSelection(null); setSelected(null); }}>
              <img src={sesLogo.url} alt="SES" width={213} height={73} className="ses-logo-image" />
            </Button>
            <div className="visualizer-heading">
              <h1>Products, Services, Resources (P-S-R) Visualizer</h1>
              <p>Understand the existing, Design the future.</p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant={persona === "overview" ? "ghost" : "secondary"} size="sm">{PERSONAS.find((p) => p.key === persona)?.label ?? "Views"} <ChevronDown className="size-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => choosePersona("overview")}>Catalog view</DropdownMenuItem>
                {PERSONAS.map((p) => <DropdownMenuItem key={p.key} onClick={() => choosePersona(p.key)}>{p.label}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
            {user && <Button asChild variant="ghost" size="sm"><Link to="/review">Requests</Link></Button>}
            {user && <Button asChild variant="ghost" size="sm"><Link to="/admin">Admin</Link></Button>}
            <Button variant="ghost" size="icon" className="size-11 shrink-0 p-0" aria-label="Ask AI" title="Ask AI" onClick={() => setAiOpen(true)}><img src={orbieAvatar.url} alt="" width={44} height={44} className="size-11 object-contain" /></Button>
            <Button variant="ghost" size="icon" onClick={() => setDark(!dark)} aria-label="Toggle theme">{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}</Button>
            {user ? (
              <Button variant="ghost" size="sm" onClick={async () => { await queryClient.cancelQueries(); queryClient.clear(); await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); }} title={user.email ?? ""}><LogOut className="size-4" /> Sign out</Button>
            ) : (
              <Button asChild size="sm"><Link to="/auth">Sign in</Link></Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] space-y-5 px-4 py-6">
        {isLoading && <p className="text-muted-foreground">Loading catalog…</p>}
        {error && <p className="text-destructive">Could not load the catalog.</p>}
        {data && (
          <>
            <div className="catalog-page-toolbar">
              {showTabs && <Tabs value={catalogTab} onValueChange={setCatalogTab}>
                <TabsList aria-label="Catalog views" className="catalog-page-tabs">
                  <TabsTrigger value="psr" data-layer="psr" className="catalog-tab">P-S-R</TabsTrigger>
                  <TabsTrigger value="products" data-layer="product" className="catalog-tab">Products</TabsTrigger>
                  {!isSolutions && <TabsTrigger value="services" data-layer="service" className="catalog-tab">Services</TabsTrigger>}
                  {!isSolutions && <TabsTrigger value="resources" data-layer="resource" className="catalog-tab">Resources</TabsTrigger>}
                </TabsList>
              </Tabs>}
              {<div className="catalog-domains">
                <span className="text-xs font-bold uppercase text-muted-foreground">Domains</span>
                <Button size="sm" variant="outline" className="domain-button" data-domain="all" aria-pressed={domain === null} onClick={() => { setDomain(null); setTileSelection(null); setSelected(null); setSolutionSelection(null); if (persona !== "leadership" && !isSolutions) setPersona("overview"); }}>All</Button>
                {DOMAINS.map((d) => <Button key={d.key} size="sm" variant="outline" className="domain-button" data-domain={d.key} aria-pressed={domain === d.key} onClick={() => { setDomain(d.key); setTileSelection(null); setSelected(null); setSolutionSelection(null); if (persona !== "leadership" && !isSolutions) setPersona("overview"); }}>{d.label}</Button>)}
                {aiHighlight && <Button size="sm" variant="ghost" onClick={() => setAiHighlight(null)}>Clear AI highlight</Button>}
                {showTabs && <Input className="catalog-highlight h-9 w-56 bg-card" aria-label="Highlight catalog" placeholder="Highlight by name or alias…" value={search} onChange={(e) => setSearch(e.target.value)} />}
              </div>}
            </div>
            <div className={showTabs ? "catalog-page space-y-5" : "space-y-5"} data-layer={catalogTab === "psr" ? "psr" : layer}>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b pb-3">
                <h2 className="text-xl font-semibold text-primary">{persona === "leadership" ? `Leadership View · ${catalogTab === "psr" ? "P-S-R" : catalogTab === "products" ? "Products" : catalogTab === "services" ? "Services" : "Resources"}` : showLandscape ? `${isSolutions ? "Solution View" : persona === "operations" ? "Operations view" : domain ? DOMAINS.find((entry) => entry.key === domain)?.label : "All domains"} · ${catalogTab === "psr" ? "P-S-R" : catalogTab === "products" ? "Products" : catalogTab === "services" ? "Services" : "Resources"}` : PERSONAS.find((entry) => entry.key === persona)?.label}</h2>
                <StatusLegend items={showTabs ? viewItems : scoped} />
              </div>
            {showLandscape && (
              <>
                {catalogTab !== "psr" && <>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button variant="outline" size="sm" className="ml-auto" onClick={() => exportCSV(layer, tabItems)}><Download className="size-4" /> Download {catalogTab}</Button>
                  </div>
                  {isSolutions && catalogTab === "products" ? <SolutionBundle components={solutions} allComponents={allSolutionComponents} onOpen={setOpenId} ids={bundleIds} name={bundleName} onIdsChange={setBundleIds} onNameChange={setBundleName} /> : <GroupedLandscape key={isSolutions ? "solutions" : layer} domain={isSolutions ? null : domain} activeLayer={layer} solutionView={isSolutions} items={tabItems} attributes={data.attributes} graph={isSolutions ? allGraph : graph} byId={isSolutions ? allById : byId} highlight={isSolutions ? null : highlight} onSelect={isSolutions ? setOpenId : openItem} onOpen={isSolutions ? setOpenId : openItem} onGroup={selectVisibleGroup} selectionKey={activeSelection?.key} hasSelection={Boolean(activeSelection || selected || searchMatches)} />}
                  {isSolutions && !tabItems.length && <p className="border border-dashed border-mapping-border bg-mapping p-4 text-sm text-mapping-foreground">No supplied designed solution mapping for the selected products.</p>}
                </>}
                {catalogTab === "psr" && (isSolutions ? <GroupedLandscape items={solutionScope} attributes={data.attributes} graph={allGraph} byId={allById} solutionView showItems onSelect={(id) => { const item = allById.get(id); if (item) setSolutionSelection(catalogItemSelection(item)); }} onOpen={setOpenId} onGroup={selectVisibleGroup} selectionKey={solutionSelection?.key} hasSelection /> : <GroupedLandscape domain={domain} items={scoped} attributes={data.attributes} graph={graph} byId={byId} highlight={highlight} onSelect={(id) => selectGroup({ key: `item:${id}`, label: byId.get(id)?.name ?? id, ids: [id] })} onOpen={openItem} onGroup={selectGroup} selectionKey={tileSelection?.key} showItems={psrShowsItems(tileSelection, selected)} hasSelection={Boolean(domain || tileSelection || selected || searchMatches)} />)}
                <div className="flex justify-end border-t pt-3">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="ghost" className="ml-auto font-bold uppercase text-primary"><Download className="size-4" /> Download</Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => exportCSV("view", viewItems)}>Current view (CSV)</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => exportJSON("view", viewItems, data.relations)}>Current view with relations (JSON)</DropdownMenuItem>
                      {!isSolutions && <DropdownMenuItem onClick={() => exportCSV("full-catalog", items)}>Full catalog (CSV)</DropdownMenuItem>}
                      {!isSolutions && <DropdownMenuItem onClick={() => exportReport(items, data.evidence)}>Executive report (HTML)</DropdownMenuItem>}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </>
            )}
            {persona === "leadership" && <LeadershipView items={scoped} layer={catalogTab === "psr" ? undefined : layer} attributes={data.attributes} evidence={data.evidence} onOpen={openItem} onSelect={(id) => { const item = byId.get(id); if (item) selectGroup(catalogItemSelection(item)); }} onGroup={selectGroup} selection={tileSelection} domain={domain} graph={graph} byId={byId} />}
            {persona === "product" && <ProductTrace items={items} graph={graph} byId={byId} onOpen={setOpenId} />}
            {persona === "finance" && <FinanceView items={items} graph={graph} byId={byId} onOpen={setOpenId} />}
            {persona === "program" && <ProgramView items={items} evidence={data.evidence} onOpen={setOpenId} onClaim={claim} />}
            </div>
          </>
        )}
      </main>

      {data && (
        <>
          <ItemSheet
            item={openId ? (isSolutions ? allById : byId).get(openId) ?? null : null}
            onClose={() => setOpenId(null)}
            user={user}
            graph={isSolutions ? allGraph : graph}
            byId={isSolutions ? allById : byId}
            evidence={data.evidence}
            history={data.history}
            attributes={data.attributes}
            onNavigate={isSolutions ? setOpenId : openItem}
          />
          <Assistant
            open={aiOpen}
            onOpenChange={setAiOpen}
            items={items}
            relations={data.relations.filter((relation) => byId.has(relation.parent_id) && byId.has(relation.child_id))}
            evidence={data.evidence}
            byId={byId}
            onFocus={(id) => { setPersona("overview"); setCatalogTab("psr"); setDomain(null); setTileSelection(null); setSelected(id); }}
            onOpen={setOpenId}
          />
        </>
      )}
    </div>
  );
}


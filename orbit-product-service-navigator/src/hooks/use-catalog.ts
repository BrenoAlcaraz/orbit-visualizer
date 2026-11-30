import { useEffect, useMemo, useState } from "react";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { buildGraph } from "@/lib/catalog";

export const catalogQuery = queryOptions({
  queryKey: ["catalog"],
  queryFn: async () => {
    async function allRows<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
      const rows: T[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await fetchPage(from, from + 999);
        if (error) throw new Error(error.message);
        const page = data ?? [];
        rows.push(...page);
        if (page.length < 1000) return rows;
      }
    }
    const [items, relations, evidence, history, attributes] = await Promise.all([
      allRows((from, to) => supabase.from("catalog_items").select("*").order("id").range(from, to)),
      allRows((from, to) => supabase.from("item_relations").select("*").order("parent_id").order("child_id").range(from, to)),
      allRows((from, to) => supabase.from("item_evidence").select("*").order("id").range(from, to)),
      allRows((from, to) => supabase.from("status_history").select("*").order("id").range(from, to)),
      allRows((from, to) => supabase.from("item_attributes").select("*").order("id").range(from, to)),
    ]);
    items.sort((a, b) => a.name.localeCompare(b.name));
    return { items, relations, evidence, history, attributes };
  },
});

export function useCatalog() {
  const q = useQuery(catalogQuery);
  const graph = useMemo(() => buildGraph(q.data?.relations ?? []), [q.data]);
  const byId = useMemo(() => new Map((q.data?.items ?? []).map((i) => [i.id, i])), [q.data]);
  return { ...q, graph, byId };
}

export function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["catalog"] });
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}

export function useRoles(user: User | null) {
  return useQuery({
    queryKey: ["roles", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return { admin: false, reviewer: false };
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
      const roles = (data ?? []).map((r) => r.role as string);
      return { admin: roles.includes("admin"), reviewer: roles.includes("admin") || roles.includes("psr_team") };
    },
  });
}

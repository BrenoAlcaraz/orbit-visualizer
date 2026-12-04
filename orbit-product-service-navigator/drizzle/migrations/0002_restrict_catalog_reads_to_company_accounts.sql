CREATE OR REPLACE FUNCTION public.is_company_user()
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT coalesce(lower(auth.jwt() ->> 'email') ~ '^[^@[:space:]]+@example\.com$', false)
$$;
REVOKE EXECUTE ON FUNCTION public.is_company_user() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_company_user() TO authenticated, service_role;

DROP POLICY IF EXISTS "Signed-in read" ON public.catalog_items;
DROP POLICY IF EXISTS "Signed-in read" ON public.item_attributes;
DROP POLICY IF EXISTS "Signed-in read" ON public.item_relations;
DROP POLICY IF EXISTS "Signed-in read" ON public.item_evidence;
DROP POLICY IF EXISTS "Signed-in read" ON public.status_history;

CREATE POLICY "Company read" ON public.catalog_items FOR SELECT TO authenticated USING ((select public.is_company_user()));
CREATE POLICY "Company read" ON public.item_attributes FOR SELECT TO authenticated USING ((select public.is_company_user()));
CREATE POLICY "Company read" ON public.item_relations FOR SELECT TO authenticated USING ((select public.is_company_user()));
CREATE POLICY "Company read" ON public.item_evidence FOR SELECT TO authenticated USING ((select public.is_company_user()));
CREATE POLICY "Company read" ON public.status_history FOR SELECT TO authenticated USING ((select public.is_company_user()));
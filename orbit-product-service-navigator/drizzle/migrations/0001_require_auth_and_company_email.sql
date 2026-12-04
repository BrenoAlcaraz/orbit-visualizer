CREATE OR REPLACE FUNCTION public.enforce_company_email()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email IS NULL OR lower(NEW.email) !~ '^[^@\s]+@example\.com$' THEN
    RAISE EXCEPTION 'Registration is restricted to company email addresses only.';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.enforce_company_email() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_company_email ON auth.users;
CREATE TRIGGER enforce_company_email BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.enforce_company_email();

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['catalog_items','item_attributes','item_relations','item_evidence','status_history'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Public read" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "Signed-in read" ON public.%I', t);
    EXECUTE format('REVOKE SELECT ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('CREATE POLICY "Signed-in read" ON public.%I FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL)', t);
  END LOOP;
END $$;
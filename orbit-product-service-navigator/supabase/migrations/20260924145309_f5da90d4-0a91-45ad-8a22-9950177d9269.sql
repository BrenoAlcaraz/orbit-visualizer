create type public.maturity_status as enum ('simulated','reviewed','validated','implemented','operational');

create table public.catalog_items (
  id text primary key,
  layer text not null check (layer in ('product','service','resource')),
  kind text not null,
  domain text not null,
  name text not null,
  description text,
  aliases text[] not null default '{}',
  equivalent_of text references public.catalog_items(id) on delete set null,
  status public.maturity_status not null default 'simulated',
  owner text,
  next_action text,
  notes text,
  monthly_cost numeric,
  tax_category text,
  updated_at timestamptz not null default now()
);
create table public.item_relations (
  parent_id text not null references public.catalog_items(id) on delete cascade,
  child_id text not null references public.catalog_items(id) on delete cascade,
  primary key (parent_id, child_id)
);
create table public.item_evidence (
  id uuid primary key default gen_random_uuid(),
  item_id text not null references public.catalog_items(id) on delete cascade,
  label text not null,
  url text not null,
  created_by text,
  created_at timestamptz not null default now()
);
create table public.status_history (
  id uuid primary key default gen_random_uuid(),
  item_id text not null references public.catalog_items(id) on delete cascade,
  from_status public.maturity_status,
  to_status public.maturity_status not null,
  gate text,
  note text,
  changed_by text,
  created_at timestamptz not null default now()
);
create table public.item_attributes (
  id uuid primary key default gen_random_uuid(),
  item_id text not null references public.catalog_items(id) on delete cascade,
  name text not null,
  value text,
  status public.maturity_status not null default 'simulated',
  owner text,
  created_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['catalog_items','item_relations','item_evidence','status_history','item_attributes'] loop
    execute format('grant select on public.%I to anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Public read" on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy "Signed-in insert" on public.%I for insert to authenticated with check (auth.uid() is not null)', t);
    execute format('create policy "Signed-in update" on public.%I for update to authenticated using (auth.uid() is not null)', t);
    execute format('create policy "Signed-in delete" on public.%I for delete to authenticated using (auth.uid() is not null)', t);
  end loop;
end $$;

create type public.app_role as enum ('admin','psr_team');
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id=_user_id and role=_role) $$;

create or replace function public.is_reviewer(_user_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id=_user_id and role in ('admin','psr_team')) $$;

create policy "Own roles or admin" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "Admin insert roles" on public.user_roles for insert to authenticated with check (public.has_role(auth.uid(),'admin'));
create policy "Admin delete roles" on public.user_roles for delete to authenticated using (public.has_role(auth.uid(),'admin'));

create or replace function public.claim_first_admin()
returns boolean language plpgsql security definer set search_path = public
as $$ begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from public.user_roles where role='admin') then return public.has_role(auth.uid(),'admin'); end if;
  insert into public.user_roles(user_id, role) values (auth.uid(),'admin');
  return true;
end $$;

create or replace function public.grant_role_by_email(_email text, _role app_role)
returns boolean language plpgsql security definer set search_path = public
as $$ declare uid uuid; begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'Forbidden'; end if;
  select id into uid from auth.users where lower(email)=lower(_email);
  if uid is null then raise exception 'No account with that email has signed in yet'; end if;
  insert into public.user_roles(user_id, role) values (uid,_role) on conflict do nothing;
  return true;
end $$;

create or replace function public.list_role_members()
returns table(user_id uuid, email text, role app_role) language sql stable security definer set search_path = public
as $$ select r.user_id, u.email::text, r.role from public.user_roles r join auth.users u on u.id=r.user_id
  where public.has_role(auth.uid(),'admin') order by u.email $$;

-- Tighten direct writes to reviewers
do $$ declare t text; begin
  foreach t in array array['catalog_items','item_attributes','item_evidence','item_relations','status_history'] loop
    execute format('drop policy if exists "Signed-in insert" on public.%I', t);
    execute format('drop policy if exists "Signed-in update" on public.%I', t);
    execute format('drop policy if exists "Signed-in delete" on public.%I', t);
    execute format('create policy "Reviewer insert" on public.%I for insert to authenticated with check (public.is_reviewer(auth.uid()))', t);
    execute format('create policy "Reviewer update" on public.%I for update to authenticated using (public.is_reviewer(auth.uid()))', t);
    execute format('create policy "Reviewer delete" on public.%I for delete to authenticated using (public.is_reviewer(auth.uid()))', t);
  end loop;
end $$;

create type public.request_status as enum ('pending','approved','rejected');
create table public.change_requests (
  id uuid primary key default gen_random_uuid(),
  item_id text not null references public.catalog_items(id) on delete cascade,
  attribute_id uuid references public.item_attributes(id) on delete cascade,
  field text not null,
  old_value text,
  new_value text,
  reason text,
  requested_by uuid not null default auth.uid(),
  requester_email text,
  status request_status not null default 'pending',
  reviewed_by text,
  review_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
grant select, insert on public.change_requests to authenticated;
grant all on public.change_requests to service_role;
alter table public.change_requests enable row level security;
create policy "See own or reviewer" on public.change_requests for select to authenticated
  using (requested_by = auth.uid() or public.is_reviewer(auth.uid()));
create policy "Submit own pending" on public.change_requests for insert to authenticated
  with check (requested_by = auth.uid() and status = 'pending');

create or replace function public.review_change_request(_id uuid, _approve boolean, _note text)
returns void language plpgsql security definer set search_path = public
as $$ declare r public.change_requests; actor text; begin
  if not public.is_reviewer(auth.uid()) then raise exception 'Only the P-S-R team can review requests'; end if;
  select * into r from public.change_requests where id=_id for update;
  if r.id is null or r.status <> 'pending' then raise exception 'Request is not pending'; end if;
  select email into actor from auth.users where id=auth.uid();
  if _approve then
    if r.attribute_id is not null then
      if r.field not in ('name','value','status','owner') then raise exception 'Invalid attribute field'; end if;
      if r.field='status' then update item_attributes set status=r.new_value::maturity_status where id=r.attribute_id;
      else execute format('update item_attributes set %I=$1 where id=$2', r.field) using nullif(r.new_value,''), r.attribute_id; end if;
    else
      if r.field not in ('name','description','aliases','status','owner','next_action','notes','monthly_cost','tax_category') then raise exception 'Invalid field'; end if;
      if r.field='status' then
        insert into status_history(item_id, from_status, to_status, note, changed_by)
          select id, status, r.new_value::maturity_status, 'Approved change request', actor from catalog_items where id=r.item_id;
        update catalog_items set status=r.new_value::maturity_status, updated_at=now() where id=r.item_id;
      elsif r.field='aliases' then
        update catalog_items set aliases=coalesce(array(select trim(x) from unnest(string_to_array(r.new_value,';')) x where trim(x)<>''),'{}'), updated_at=now() where id=r.item_id;
      elsif r.field='monthly_cost' then
        update catalog_items set monthly_cost=nullif(r.new_value,'')::numeric, updated_at=now() where id=r.item_id;
      else
        execute format('update catalog_items set %I=$1, updated_at=now() where id=$2', r.field) using nullif(r.new_value,''), r.item_id;
      end if;
    end if;
  end if;
  update change_requests set status = case when _approve then 'approved'::request_status else 'rejected'::request_status end,
    reviewed_by=actor, review_note=_note, reviewed_at=now() where id=_id;
end $$;
-- Knowledge base for the assistant: chunks of knowledge/**/*.md with embeddings.
-- Filled by scripts/build_kb_index.ts (service role). Read by signed-in company users.
-- Decisions D-12, D-13, D-14, D-32 (psrVisualizerChatBotDecisions.md).

create extension if not exists vector with schema extensions;

create table public.kb_chunks (
  id              text primary key,                -- <doc_id>#<section-slug>[-<part>]
  doc_id          text not null,
  doc_title       text not null,
  section         text not null,
  source          text not null check (source in ('system', 'tmf')),
  doc_version     integer not null default 1,
  content         text not null,
  content_hash    text not null,                   -- sha256 of embedding model + content
  embedding_model text not null,                   -- "<provider>:<model>"
  embedding       extensions.vector(1536) not null,
  tsv             tsvector generated always as (
                    to_tsvector('english', doc_title || ' ' || section || ' ' || content)
                  ) stored,
  updated_at      timestamptz not null default now()
);

create index kb_chunks_embedding_idx on public.kb_chunks
  using hnsw (embedding extensions.vector_cosine_ops);
create index kb_chunks_tsv_idx on public.kb_chunks using gin (tsv);
create index kb_chunks_doc_idx on public.kb_chunks (doc_id);

alter table public.kb_chunks enable row level security;

-- Same rule as the catalog tables: only signed-in company accounts read.
-- No insert/update/delete policies: only the service role (indexing script) writes.
create policy "Company read" on public.kb_chunks
  for select to authenticated using ((select public.is_company_user()));

revoke all on public.kb_chunks from anon;

-- Hybrid search: vector similarity + full-text, merged with Reciprocal Rank Fusion (k = 60).
-- SECURITY INVOKER, so the caller's RLS applies.
create or replace function public.match_kb_chunks(
  query_embedding extensions.vector(1536),
  query_text      text,
  match_count     integer default 6,
  source_filter   text default null
)
returns table (
  id         text,
  doc_id     text,
  doc_title  text,
  section    text,
  source     text,
  content    text,
  similarity double precision,   -- cosine similarity, 0..1 (higher = closer)
  score      double precision    -- RRF score used for ordering
)
language sql stable
security invoker
set search_path = public, extensions
as $$
  with params as (
    select greatest(least(coalesce(match_count, 6), 20), 1) as k,
           websearch_to_tsquery('english', coalesce(query_text, '')) as q
  ),
  semantic as (
    select c.id, row_number() over (order by c.embedding <=> query_embedding) as rank
    from public.kb_chunks c
    where source_filter is null or c.source = source_filter
    order by c.embedding <=> query_embedding
    limit (select k * 4 from params)
  ),
  lexical as (
    select c.id, row_number() over (order by ts_rank_cd(c.tsv, p.q) desc) as rank
    from public.kb_chunks c, params p
    where c.tsv @@ p.q and (source_filter is null or c.source = source_filter)
    order by ts_rank_cd(c.tsv, p.q) desc
    limit (select k * 4 from params)
  ),
  fused as (
    select coalesce(s.id, l.id) as id,
           coalesce(1.0 / (60 + s.rank), 0) + coalesce(1.0 / (60 + l.rank), 0) as score
    from semantic s
    full outer join lexical l on l.id = s.id
  )
  select c.id, c.doc_id, c.doc_title, c.section, c.source, c.content,
         1 - (c.embedding <=> query_embedding) as similarity,
         f.score
  from fused f
  join public.kb_chunks c on c.id = f.id
  order by f.score desc
  limit (select k from params);
$$;

revoke execute on function public.match_kb_chunks(extensions.vector, text, integer, text) from public, anon;
grant execute on function public.match_kb_chunks(extensions.vector, text, integer, text)
  to authenticated, service_role;

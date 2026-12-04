# PSR Visualizer: arquitetura integrada (app + chatbot)

Decisões: [psrVisualizerChatBotDecisions.md](psrVisualizerChatBotDecisions.md) · Caminhos relativos a `orbit-product-service-navigator/`.

Estado: **alvo** (decisões tomadas, código do chatbot ainda não implementado). Marcado *novo* = a criar.

## 1. Visão geral

```mermaid
flowchart LR
  subgraph Browser["Navegador"]
    UI["React SPA<br/>rotas TanStack + shadcn/ui"]
    AS["Assistant.tsx<br/>(drawer do chat)"]
  end

  subgraph App["App TanStack Start (servidor)"]
    SSR["SSR + roteamento"]
    MW["Middlewares<br/>errorMiddleware · csrfMiddleware<br/>attachSupabaseAuth"]
    SF["askKnowledgeAssistant<br/>(server fn, requireSupabaseAuth) — novo"]
    ENG["engine.server.ts<br/>loop de ferramentas — novo"]
    TOOLS["Ferramentas — novo<br/>catálogo · conhecimento"]
    PROV["ChatProvider → FoundryProvider<br/>(fetch) — novo"]
  end

  subgraph SB["Supabase"]
    AUTH["Auth (JWT)"]
    PG["Postgres + RLS<br/>catálogo · roles · change_requests"]
    KB["kb_chunks<br/>pgvector + tsvector — novo"]
  end

  subgraph AZ["Microsoft Foundry (tenant Azure)"]
    CHAT["Deployment chat<br/>(ex.: gpt-4.1-mini)"]
    EMB["Deployment embeddings<br/>text-embedding-3-small"]
  end

  UI -- "supabase-js (JWT)" --> AUTH
  UI -- "supabase-js (JWT, RLS)" --> PG
  AS -- "POST server fn<br/>question · history · uiContext" --> MW --> SF --> ENG
  ENG --> TOOLS
  TOOLS -- "client do usuário (RLS)" --> PG
  TOOLS -- "match_kb_chunks" --> KB
  ENG --> PROV
  PROV -- "HTTPS api-key" --> CHAT
  PROV -- "HTTPS api-key" --> EMB
  PROV -. "dev: HTTPS Bearer<br/>(só dados sintéticos)" .-> GEM["Google Gemini<br/>(desenvolvimento)"]
```

### Pipelines offline

```mermaid
flowchart LR
  WB["PSR-Synthetic_Catalog.xlsx"] --> CC["scripts/convert_catalog.py"]
  CC --> UP["data/psr-upload.xlsx"] --> ADM["Admin → upload"] --> PG["Postgres (catálogo)"]
  CC --> JS["src/lib/*.json (snapshots)"]
  MD["knowledge/**/*.md — novo"] --> IDX["scripts/build_kb_index.ts — novo"]
  IDX -- "embeddings" --> EMB["Foundry embeddings"]
  IDX -- "service role" --> KB["kb_chunks"]
```

## 2. App existente

| Parte | Onde | Função |
|---|---|---|
| Shell | `src/routes/__root.tsx` | QueryClient, Toaster, erros |
| Login | `src/routes/auth.tsx` | Email/senha (domínio da empresa) + Google |
| Guarda | `src/routes/_authenticated/route.tsx` | Redireciona para `/auth` sem sessão |
| Workspace | `src/routes/_authenticated/index.tsx` | Abas P-S-R, filtros, busca, personas, exportação, bundle, ItemSheet, Assistant |
| Admin | `src/routes/_authenticated/admin.tsx` | Upload/download do workbook, equipe, papéis |
| Revisão | `src/routes/_authenticated/review.tsx` | Aprovar/rejeitar change requests |
| Componentes | `src/components/psr/*` | Landscape, DetailTabs, ImpactGraph, ItemSheet, RequestChange, Personas, SolutionBundle, StatusBadge |
| Lógica de catálogo | `src/lib/catalog*.ts`, `solution-components.ts`, `excel.ts` | Grafo, seleção, métricas, apresentação, parse do workbook (roda no browser) |
| Leitura de dados | `src/hooks/use-catalog.ts` | `catalogQuery`: 5 tabelas, paginado 1000/stable order |
| Middlewares | `src/start.ts` | `attachSupabaseAuth` (Bearer em server fns), CSRF, erros |
| Supabase | `src/integrations/supabase/*` | `client.ts` (browser), `client.server.ts` (service role), `auth-middleware.ts` (`requireSupabaseAuth`) |
| Legado Lovable | `vite.config.ts`, `integrations/lovable`, `assistant.functions.ts` | Mantido, não estendido |

## 3. Componentes novos do chatbot

| Arquivo | Responsabilidade |
|---|---|
| `src/lib/ai/provider.ts` | Tipos e interface `ChatProvider` (`chat`, `embed`), erros tipados |
| `src/lib/ai/openai-compatible.server.ts` | Cliente `fetch` comum: chat, ferramentas, json_schema, embeddings, timeout, retry, erros |
| `src/lib/ai/foundry.server.ts` | Foundry: URL `/openai/v1`, header `api-key` (Entra ID depois) |
| `src/lib/ai/gemini.server.ts` | Gemini (só desenvolvimento): endpoint compatível do Google, `Bearer` |
| `src/lib/ai/index.server.ts` | `getProvider()`: lê `AI_PROVIDER` e as variáveis, escolhe o provider |
| `scripts/ai_smoke.ts` | Teste de fumaça: chat, ferramenta, json_schema, embeddings |
| `src/lib/assistant/prompts.ts` | System prompt + `PROMPT_VERSION` |
| `src/lib/assistant/catalog-tools.server.ts` | `search_catalog`, `get_item`, `get_dependencies`, `catalog_stats` (reusa `buildGraph`) |
| `src/lib/assistant/knowledge-tools.server.ts` | `search_knowledge` → embed + `match_kb_chunks` |
| `src/lib/assistant/engine.server.ts` | Loop de ferramentas (máx. 6 chamadas ao modelo), grounding dos marcadores `[kb:…]`/`[item:…]` |
| `src/lib/assistant/chat.functions.ts` | Server fn `askKnowledgeAssistant` (auth, validação de entrada, mapeamento de erros) |
| `src/components/psr/Assistant.tsx` | Edição pequena: nova server fn, histórico, citações, sugestões em 3 grupos |
| `src/components/psr/AssistantText.tsx` | Mostra a resposta com parágrafos, listas, negrito e números de fonte, sem HTML cru |
| `knowledge/system/*.md` | Docs do sistema (telas, camadas, status, fluxos, glossário) |
| `knowledge/tmf/*.md` | Primer TMF original (SID, CFS/RFS, ODA, eTOM, APIs TMF, mapeamento SID ↔ app) |
| `supabase/migrations/<ts>_knowledge_base.sql` | `vector`, `kb_chunks`, índices, RLS, `match_kb_chunks` |
| `src/lib/assistant/kb-chunker.ts` | Lê o frontmatter e divide cada doc em trechos por seção `##` |
| `scripts/build_kb_index.ts` | Trechos → hash → embeddings → upsert; remove órfãos; `--dry-run`, `--force` |
| `scripts/kb_search.ts` | Testa a busca híbrida no terminal |
| `scripts/ask.ts` | Faz uma pergunta ao motor pelo terminal (só Supabase local, chave de serviço) |
| `evals/assistant-golden.jsonl` + `scripts/run_assistant_evals.ts` | Golden set e medição |

## 4. Fluxo de uma pergunta

```mermaid
sequenceDiagram
  participant U as Usuário
  participant A as Assistant.tsx
  participant S as askKnowledgeAssistant
  participant E as engine
  participant T as Ferramentas
  participant DB as Supabase (RLS)
  participant F as Foundry

  U->>A: pergunta
  A->>S: POST {question, history≤8, uiContext} + Bearer JWT + CSRF
  S->>S: requireSupabaseAuth · zod
  S->>E: run(question, history, supabase do usuário)
  loop até 5 voltas
    E->>F: chat (system + histórico + tools)
    F-->>E: tool_calls
    E->>T: executar
    T->>DB: catálogo / match_kb_chunks
    T->>F: embeddings (só search_knowledge)
    T-->>E: resultados compactos + handles
  end
  F-->>E: texto final com marcadores [kb:…] [item:…]
  E->>E: grounding: só marcadores vistos nas ferramentas → {answer, citations, item_ids, focus_id}
  E-->>S: resposta validada
  S-->>A: resposta ou erro mapeado
  A-->>U: texto + citações + itens clicáveis + foco
```

## 5. Modelo de dados

| Tabela | Origem | Uso pelo chatbot |
|---|---|---|
| `catalog_items` | existente | `search_catalog`, `get_item`, `catalog_stats` |
| `item_relations` | existente | `get_dependencies` (parent → child) |
| `item_attributes` | existente | `get_item` |
| `item_evidence` | existente | `get_item` (resumo) |
| `status_history` | existente | `get_item` (opcional) |
| `user_roles`, `change_requests` | existente | não usadas |
| `kb_chunks` | **nova** | `search_knowledge` |

`kb_chunks`: `id`, `doc_id`, `doc_title`, `section`, `source` (`system`\|`tmf`), `doc_version`, `content`, `content_hash`, `embedding_model`, `embedding vector(1536)`, `tsv` (gerado), `updated_at`.
- Trocar o modelo de embeddings muda o hash de todos os trechos: o script reindexa tudo sozinho.
- Índices: HNSW (cosine) em `embedding`, GIN em `tsv`.
- RLS: leitura `is_company_user()`; escrita só pela service role.
- `match_kb_chunks(query_embedding, query_text, match_count, source_filter)`: vetor + `websearch_to_tsquery`, fusão RRF.

## 6. Comunicação

| Origem → destino | Protocolo | Auth | Dados |
|---|---|---|---|
| Browser → Supabase Auth | HTTPS | email/senha, OAuth Google | credenciais → JWT |
| Browser → Supabase Postgres | HTTPS (PostgREST) | JWT do usuário + RLS | catálogo, roles, change requests |
| Browser → server fn | HTTPS POST | Bearer JWT + CSRF | pergunta, histórico curto, item selecionado |
| Server fn → Supabase | HTTPS (PostgREST/RPC) | JWT do usuário (RLS) | leituras do catálogo, `match_kb_chunks` |
| Server fn → Foundry chat | HTTPS `/openai/v1/chat/completions` | `api-key` (futuro: Entra token) | prompt, histórico, resultados de ferramentas |
| Server fn → Foundry embeddings | HTTPS `/openai/v1/embeddings` | `api-key` | texto da pergunta |
| Server fn → Google Gemini (dev) | HTTPS `/v1beta/openai/*` | `Bearer` API key | igual ao Foundry; só dados sintéticos |
| `build_kb_index` → Foundry | HTTPS `/openai/v1/embeddings` | `api-key` | chunks dos docs |
| `build_kb_index` → Supabase | HTTPS | service role | upsert de `kb_chunks` |
| Admin (browser) → Supabase | HTTPS | JWT + role reviewer/admin | upload do workbook |

## 7. Segurança e configuração

**Onde roda**
- Browser: UI, lógica de catálogo de apresentação. Sem segredos.
- Servidor do app: server fns, ferramentas, chamadas ao Foundry. Único lugar com chaves.
- Máquina local/CI: scripts de conversão e indexação.
- Azure: modelos. Supabase: auth, dados, índice.

**Fronteiras**
- Catálogo nunca sai do servidor em bloco; só fragmentos que as ferramentas retornam ao modelo.
- Modelo só vê o que as ferramentas retornam; conteúdo de ferramentas e histórico entram como dados.
- RLS aplicado em toda leitura do chatbot (client do usuário, não service role).
- Service role só no script de indexação.

**Env vars**

| Variável | Onde | Status |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `VITE_*` | browser + servidor | existentes |
| `SUPABASE_SERVICE_ROLE_KEY` | servidor/scripts | existente |
| `AZURE_FOUNDRY_ENDPOINT` | servidor/scripts | nova |
| `AZURE_FOUNDRY_API_KEY` | servidor/scripts | nova |
| `AZURE_FOUNDRY_CHAT_DEPLOYMENT` | servidor | nova |
| `AZURE_FOUNDRY_EMBED_DEPLOYMENT` | servidor/scripts | nova |
| `AZURE_FOUNDRY_AUTH_MODE` (`key`\|`entra`) | servidor | nova, padrão `key` |
| `AI_PROVIDER` (`foundry`\|`gemini`) | servidor/scripts | nova, padrão `foundry` |
| `GEMINI_API_KEY`, `GEMINI_CHAT_MODEL`, `GEMINI_EMBED_MODEL` | servidor/scripts | nova, só desenvolvimento |
| `LOVABLE_API_KEY` | — | não usada pelo código novo |

## 8. Pontos que dependem das pendências (S-01…S-06)

| Pendência | Se restritiva |
|---|---|
| S-01 região | Deployments em Data Zone/regional; conferir modelos disponíveis |
| S-02 rede | Foundry com private endpoint → servidor do app no Azure (Container Apps/App Service com VNet); hospedagem atual sai |
| S-03 auth | `AZURE_FOUNDRY_AUTH_MODE=entra`, token client-credentials ou managed identity |
| S-04 Supabase | Postgres + pgvector em Azure Database for PostgreSQL; mesmo SQL |
| S-05 logs | Logs só com métricas; golden set alimentado manualmente |
| S-06 abuse monitoring | Pedido de dispensa na assinatura Azure; sem mudança de código |

# PSR Visualizer: decisões do chatbot

Arquitetura correspondente: [psrVisualizerChatBotArchitecture.md](psrVisualizerChatBotArchitecture.md)

**Status:** decidido · pendente (aguarda o time de segurança) · fase 2 (depois)

## Ponto de partida
- Assistente atual: `src/lib/assistant.functions.ts` + `src/components/psr/Assistant.tsx`.
- Responde só sobre o catálogo.
- Envia o catálogo inteiro no prompt: ~297K caracteres contra um limite de 100K. Com os dados sintéticos, toda pergunta falha.
- Usa o gateway Lovable (`LOVABLE_API_KEY`, Gemini).
- Sem histórico, sem citações, sem auth no servidor.

## Decisões

| ID | Decisão | Motivo | Status | Descartado |
|---|---|---|---|---|
| D-01 | Escopo: catálogo + sistema + framework PSR do TM Forum, num único chat | Um ponto de entrada; mantém o que já existe | decidido | Chat só sobre sistema/TMF |
| D-02 | LLM no Microsoft Foundry | Exigência de segurança: processamento dentro do tenant Azure | decidido | Gateway Lovable, APIs públicas |
| D-03 | Foundry Models (chat + embeddings), com orquestração e RAG próprios | Mesma segurança, sem lock-in, menor custo | decidido | Foundry Agent Service, Azure AI Search |
| D-04 | Interface `ChatProvider` agnóstica, só `fetch` | Regra do CLAUDE.md; permite trocar de provedor ou de runtime | decidido | SDK do Azure/OpenAI |
| D-05 | Auth no Foundry por API key, só no servidor | Simples, funciona em qualquer runtime | decidido (revisável, ver S-03) | Entra ID agora |
| D-06 | Provider com `authMode` (`key` / `entra`) | Troca para Entra ID sem refatorar | decidido | — |
| D-07 | Catálogo consultado no servidor por ferramentas | Remove o catálogo do prompt; corrige o limite de 100K; escala para o catálogo real | decidido | Catálogo inteiro no prompt, embeddings do catálogo |
| D-08 | Ferramentas de catálogo: `search_catalog`, `get_item`, `get_dependencies`, `catalog_stats` | Busca exata por nome/ID/estrutura; o texto sintético é ruim para embeddings | decidido | Busca vetorial no catálogo |
| D-09 | Ferramentas sem inferência de edges | Regra do `AGENTS.md` | decidido | — |
| D-10 | Base de conhecimento em Markdown no repo (`knowledge/system`, `knowledge/tmf`) | Versionada, revisável por PR | decidido | Wiki externa, PDFs |
| D-11 | Primer TMF com texto original + links públicos | Documentos oficiais do TM Forum têm direitos autorais | decidido | Copiar GB922/specs TMF |
| D-12 | Índice da base no Supabase: `kb_chunks` com pgvector + full-text, fusão RRF | Postgres já existe; portável; busca híbrida | decidido | Azure AI Search, vector store do Foundry |
| D-13 | Embeddings: `text-embedding-3-small` (1536) no Foundry | Barato, multilíngue (pergunta em PT, docs em PT/EN) | decidido | — |
| D-14 | Indexação offline (`scripts/build_kb_index.ts`), incremental por hash | Sem custo no runtime; reindexa só o que mudou | decidido | Indexação em runtime |
| D-15 | Server fn nova `askKnowledgeAssistant` com `requireSupabaseAuth` | Bloqueia uso anônimo; RLS do usuário vale nas consultas | decidido | Server fn sem auth |
| D-16 | Cliente envia só `question`, `history`, `uiContext` | O cliente não injeta contexto nem dados | decidido | — |
| D-17 | Histórico: até 8 turnos, tratado como não confiável | Contexto de conversa sem abrir brecha para injection | decidido | Histórico ilimitado ou salvo no banco |
| D-18 | Resposta em texto com marcadores `[kb:…]` e `[item:…]`; o servidor converte em `{answer, citations, item_ids, focus_id}` | Funciona igual no Gemini e no Foundry; sem chamada extra; o contrato da UI se mantém | decidido (revisado: substitui json_schema) | Structured output (json_schema) na resposta final |
| D-19 | Grounding no servidor: só IDs e citações vindos das ferramentas | Evita itens e fontes inventados | decidido | Confiar no modelo |
| D-20 | Resposta "não encontrei na base" quando faltar evidência; recusar temas fora do escopo | Evita respostas sem fonte | decidido | — |
| D-21 | Loop de ferramentas: máx. 5 voltas, teto de tokens, timeout, retry só em 429/5xx | Custo e latência previsíveis | decidido | — |
| D-22 | Content filters do Foundry ativos e tratados na UI | Política padrão de segurança | decidido (ver S-06) | — |
| D-23 | Sem streaming na fase 1 | Loop de ferramentas mais simples de validar | fase 2 | Streaming já na fase 1 |
| D-24 | Prompt e base versionados (`PROMPT_VERSION`, `version` no frontmatter) | Rastreabilidade de respostas | decidido | — |
| D-25 | Golden set `evals/assistant-golden.jsonl` (33 casos: catálogo, sistema, TMF, recusa, injeção, continuação) rodado antes de trocar modelo, prompt ou provedor | Evita regressões; respostas de catálogo conferidas no banco | decidido (Gemini: 33/33 em 04/12/2026) | Só teste manual |
| D-26 | Sem dependências novas (fetch + zod); vitest só com OK do owner | Regra do CLAUDE.md | decidido | — |
| D-27 | `assistant.functions.ts` antigo mantido sem uso | Edições pequenas; remover junto com a saída da Lovable | decidido | Apagar agora |
| D-28 | Camada `src/lib/ai/` compartilhada com o futuro Feedback Engine | Um motor de IA para as duas features | decidido | — |
| D-29 | Respostas no idioma do usuário, ~200 palavras | Perguntas conceituais precisam de mais espaço que 90 palavras | decidido | Manter 90 palavras |
| D-30 | Provedor de desenvolvimento: Gemini (plano grátis, API do Google direto) via `AI_PROVIDER=gemini` | Testar antes das respostas sobre o Foundry, sem custo | decidido | Gateway Lovable, esperar o Foundry |
| D-31 | Gemini só com dados sintéticos; produção sempre `AI_PROVIDER=foundry` | O plano grátis pode usar os dados enviados para melhorar produtos do Google | decidido | — |
| D-32 | Embeddings fixos em 1536 dimensões nos dois provedores; reindexar ao trocar | Mesma tabela `kb_chunks`; vetores de modelos diferentes não são compatíveis | decidido | Tabela por provedor |
| D-33 | Gemini e Foundry compartilham um cliente "OpenAI-compatível" | Mesmo formato de API; trocar = mudar variáveis de ambiente | decidido | Um cliente por provedor |
| D-34 | Filtro de domínio nas ferramentas = mesma regra da tela: itens do domínio + serviços e recursos ligados abaixo dos produtos dele | No catálogo os serviços têm domínio "shared"; o filtro literal dava 0 | decidido | Filtrar só pelo campo domain |
| D-35 | Trechos da base com semelhança < 0,55 são descartados antes de ir ao modelo | Golden set: relevantes ≥ 0,61, fora do assunto ≤ 0,48; 0,55 fica no meio | decidido (recalibrar ao trocar de provedor) | 0,5 (perto demais do fora do assunto) |
| D-36 | Catálogo carregado só quando uma ferramenta de catálogo é chamada; cache de 60 s por usuário | Perguntas sobre sistema/TMF não leem o catálogo; RLS continua por usuário | decidido | Carregar sempre |
| D-37 | `focus_id` = o item citado, só quando a resposta cita exatamente um item | Mantém o comportamento atual de focar no item sem mover a tela em respostas com listas | decidido | Modelo escolher o foco |

## Pendências com o time de segurança

| ID | Pergunta | Impacto se a resposta for restritiva |
|---|---|---|
| S-01 | Residência de dados: Global Standard, Data Zone ou Standard regional? | Muda a região e o tipo de deployment; disponibilidade de modelos por região |
| S-02 | Endpoint público com key, ou private endpoint/VNet obrigatório? | Se for privado, o app precisa rodar no Azure (ex.: Container Apps/App Service na VNet); a hospedagem atual não alcança o endpoint |
| S-03 | API key permitida, ou só Entra ID/managed identity? | Ativa `authMode: entra` (D-06) |
| S-04 | O projeto Supabase atual está aprovado? | Se não, Postgres e pgvector migram para Azure Database for PostgreSQL; o código não muda |
| S-05 | Pode logar o texto das perguntas, ou só métricas? | Define o conteúdo dos logs e como o golden set é alimentado |
| S-06 | Abuse monitoring padrão, ou pedir modified abuse monitoring? | Retenção de prompts pela Microsoft |

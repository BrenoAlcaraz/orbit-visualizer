# Base de conhecimento do assistente

Textos que o chatbot usa para responder sobre o sistema e sobre o framework PSR do TM Forum.
Indexados por `scripts/build_kb_index.ts` (a criar) na tabela `kb_chunks`.

## Estrutura
- `system/`: como o PSR Visualizer funciona (telas, camadas, status, fluxos).
- `tmf/`: primer original sobre o TM Forum (SID, CFS/RFS, ODA, eTOM, Open APIs) e a ponte com o app.

## Regras
- Idioma: inglês (mesmo idioma do app e do catálogo). O assistente responde no idioma do usuário.
- Sem dados reais do catálogo. Exemplos usam nomes genéricos.
- `tmf/`: texto próprio. Não copiar trechos de documentos do TM Forum (GB922, specs TMF). Links só para páginas públicas.
- Um arquivo por tema; seções `##` curtas e autocontidas (cada seção vira um ou mais chunks).
- Ao mudar um texto: subir `version`. Ao revisar: preencher `reviewed_by`.

## Frontmatter
```yaml
id: system-overview          # único, estável; usado nas citações [kb:id#seção]
title: What the PSR Visualizer is
source: system               # system | tmf
version: 1
reviewed_by: pending         # nome de quem revisou
```

## Checklist de revisão
- [ ] Fatos do sistema batem com o app atual.
- [ ] Fatos do TM Forum batem com as páginas públicas do TM Forum.
- [ ] Nenhum dado real; nenhum trecho copiado.

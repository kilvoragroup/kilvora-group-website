# WEB-PREMIUM-02 (+ R1) — Website PREMIUM ENTERPRISE V2.0

Estado: **implementação local encerrada** (sem commit, push, deploy nem alterações alojadas).
DP-WEB-01…16 aprovadas para o bloco WEB-PREMIUM-02 e DP-WEB-17…24 para o WEB-PREMIUM-02.R1.
Os textos originais de DP-WEB-01…15 não constam dos pedidos nem de `Docs/` e não são inventados:
a matriz (§1) usa o âmbito das secções do pedido aprovado.

## 1. Matriz DP-WEB-01…24

| Decisão                                    | Âmbito (fonte)                                                                                                                                                               | Estado                                         | Evidência                                             | Dependência                                                                                 |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| DP-WEB-01…15 (texto original indisponível) | Pedido WEB-PREMIUM-02 §1–7, §9–11: referências, design system, páginas de produto, avaliações, campanhas, Media & Academy, relacionamento, administração central, engenharia | Concluído (local)                              | §3; E2E WP-01…07; pgTAP m10                           | Imagens HCM ilustrativas até capturas homologadas; Core/POS com funcionalidades por validar |
| DP-WEB-16 — FAQ Enterprise                 | Pedido §8                                                                                                                                                                    | Concluído                                      | 196 entradas (141/55); `faq.test.ts`; E2E WP-01       | Validação editorial dos 55 rascunhos                                                        |
| DP-WEB-17 — C9-R                           | Leitura anónima só de publicado                                                                                                                                              | Concluído (M11)                                | m11 A1–A4, P1–P4; m2 C9; E2E WP-01/WP-01B             | M11 por aplicar no alojado                                                                  |
| DP-WEB-18 — C9-W                           | Impressões/cliques anónimos                                                                                                                                                  | Concluído (M11)                                | m11 W1–W3, I1–I2; `tracking.test.ts`; E2E WP-01→WP-05 | Valores indicativos (sem garantia contra fraude distribuída)                                |
| DP-WEB-19 — FAQ paginada                   | 12 por página, pesquisa/filtros globais, `?area=`                                                                                                                            | Concluído                                      | E2E WP-01 (páginas, MFA/TOTP, `?area=seguranca`)      | —                                                                                           |
| DP-WEB-20 — Anexos seguros                 | Anexos em reclamações                                                                                                                                                        | **Bloqueado** (conforme a própria decisão)     | Aviso no website e no MY KILVORA; sem upload          | Antimalware/quarentena e Storage privado inexistentes (DP-G2-08, R-G3-02) — §5              |
| DP-WEB-21 — Service Desk                   | Encaminhamento automático e sincronização                                                                                                                                    | **Parcial**: sincronização de estado (leitura) | m11 D1–D3; E2E WP-06                                  | Criação em nome do cliente exige RPC própria do SD (contrato §4)                            |
| DP-WEB-22 — Media & Academy                | Ficheiros `/media` + ligações de fornecedores admitidos                                                                                                                      | Concluído                                      | `src/config/media-providers.ts`; `premium.test.ts`    | Confirmação dos canais oficiais KILVORA (YouTube/Vimeo) pelo proprietário                   |
| DP-WEB-23 — Matriz                         | Esta tabela, CLAUDE.md                                                                                                                                                       | Concluído                                      | Este documento                                        | —                                                                                           |
| DP-WEB-24 — Validação final                | Testes dirigidos + portão global                                                                                                                                             | Concluído                                      | §3                                                    | —                                                                                           |

## 2. Funcionalidades

| Área                                                                                    | Funcional                                      | Depende de decisão/integração                     |
| --------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------- |
| Design system (navy/dourado/branco, `--ds-gold`, ícones SVG)                            | ✔                                              |                                                   |
| Páginas de produto premium (HCM com galeria de 4 imagens, Core, POS em desenvolvimento) | ✔                                              | Imagens ilustrativas até capturas homologadas     |
| Avaliações (submissão, moderação, média só sobre publicadas, anti-abuso, consentimento) | ✔ MY KILVORA, consola e website público (C9-R) |                                                   |
| Campanhas (posições, mercado, datas, prioridade, parceiro, pré-visualização)            | ✔ consola e website; impressões/cliques (C9-W) |                                                   |
| Media & Academy (público vs clientes, legendas, fornecedores admitidos)                 | ✔                                              | Sem conteúdos publicados ainda                    |
| Relacionamento (protocolo RL, estados, prioridade, responsável, histórico, resolução)   | ✔ + estado do pedido SD associado              | Anexos (DP-WEB-20); criação SD em nome do cliente |
| FAQ Enterprise (pesquisa, filtros, paginação, relacionadas, voto, camada administrável) | ✔                                              |                                                   |
| Administração central (`/interno/conteudos/*`, `/interno/relacionamento/*`)             | ✔                                              |                                                   |

## 3. Base de dados e evidências

- **M10** `20261226120000_web_premium_02.sql`: 7 tabelas `private.web_*`, 24 RPCs `web_*`.
- **M11** `20261227120000_web_premium_02_r1.sql`:
  - excepção anónima **nominal** (exactamente 5 funções: `web_public_reviews/campaigns/media/faq`
    e `web_track_campaign`), concedida pelo dono `portal_definer` (o `postgres` do Supabase não é
    superutilizador; uma concessão sua sobre objecto alheio é ignorada sem erro);
  - `private.web_campaign_stats` (agregados diários; cliques ≤ impressões; tecto diário) e
    `private.web_track_buckets` (anel de 120 janelas de um minuto por campanha e tipo, sem
    `DELETE`); limites 600 impressões/120 cliques por minuto e por campanha;
  - `web_admin_campaign_stats` (comercial aal2) e `web_feedback_sd_link` (autor ou suporte; leitura
    sujeita à visibilidade do SD).
- Reversões locais `.down.sql` de M10 e M11 ensaiadas (up → down → up PASS). **Nenhuma aplicada
  no alojado.** O website lê o conteúdo público com o portal activo; `KILVORA_WEB_DYNAMIC_CONTENT=false`
  desliga-o (ex.: ambiente alojado ainda sem a M11).
- Contagem pública: rota `/campanhas/registo` (204 sempre, só mesma origem, JSON validado, limite
  em memória por hash não persistido) e `CampaignTracker` (`IntersectionObserver` + `sendBeacon`,
  uma vez por sessão do separador, sem cookies). A pré-visualização da consola não conta.

| Verificação                                                       | Resultado                                         |
| ----------------------------------------------------------------- | ------------------------------------------------- |
| pgTAP completo (instância pgTAP isolada)                          | **1027/1027** (m10: 83, m11: 20); BS-0 preservado |
| Verificação de catálogo da CI (local, M1–M11)                     | PASS                                              |
| Reversões M10 e M11                                               | up → down → up PASS                               |
| E2E local `e2e-portal-wc/web-premium.spec.ts` (`kilvora_e2e_m4h`) | **8/8 PASS** (inclui WP-01B confidencialidade)    |
| Portão global `npm run verify`                                    | PASS — Vitest 995/995, build 93/93                |

Confidencialidade (WP-01B): texto visível, HTML e todos os bundles JavaScript das páginas públicas
sem percentagem reservada em contexto de comissão (o `%25` das ligações do simulador é codificação
URL legítima); API anónima sem e-mail, autor, contactos, consentimentos ou moderação; RPCs
administrativas e de relacionamento recusadas (42501); tabelas privadas inacessíveis.

## 4. Contrato preparado — criação de pedido SD em nome do cliente (DP-WEB-21)

Não implementado nem simulado. O SD (M6) só cria pedidos pelo próprio requerente
(`sd_create_ticket`, política `portal_definer_insert`: `requester_id = jwt_sub()`). Proposta para
decisão própria do domínio SD:

- RPC `sd_create_on_behalf(p_source text, p_source_id uuid, p_service_code, p_kind, p_category,
p_impact, p_urgency)`, só agentes aal2; `p_source = 'web_feedback'`; requerente e organização
  lidos do registo de origem (autor activo e membro); idempotência por
  `(requester_id, idempotency_key = p_source_id)`; evento SD «criado pelo suporte», auditoria
  `sd_ticket_created` com a origem; nova política de inserção restrita a esta RPC.
- Do lado WEB: preencher `sd_reference` e estado `encaminhado` na mesma transacção; erros
  mapeados (serviço inactivo, organização inactiva, limites).
- Testes: pgTAP (idempotência, isolamento, segregação), delta GraphQL e E2E.

Até lá: o cliente abre o pedido no SD, o suporte associa a referência e o estado do pedido é
apresentado ao suporte e ao autor (WP-06).

## 5. Dependência real — anexos (DP-WEB-20)

Falta o mecanismo indispensável: não existe Storage privado nem verificação antimalware/quarentena
no projecto (DP-G2-08, R-G3-02). O envio continua bloqueado e assinalado. A activação exige: bucket
privado com RLS, upload para quarentena, verificação de tipo real/tamanho/quantidade, análise
antimalware antes de disponibilizar, URLs assinadas temporárias e auditoria — e decisão sobre o
serviço de análise (sem custos novos não autorizados).

## 6. Inventário FAQ (publicadas / rascunhos)

grupo 16/1 · hcm 46/5 · core 9/20 · pos 6/24 · my-kilvora 16/0 · service-desk 15/1 ·
parceiros 10/0 · subscricoes 9/1 · seguranca 9/2 · formacao 5/1 (total 141/55). R1: só
palavras-chave «MFA», «TOTP» e «dois passos» acrescentadas a 2 entradas (pesquisa); nenhum texto
alterado. Rascunhos nunca são apresentados; Core/POS com disponibilidade «planeado».

## 7. Limitações reais

- M10 e M11 não aplicadas no alojado.
- Contagens C9-W indicativas (sem identificação, uma fraude distribuída não é totalmente evitável).
- Anexos bloqueados (§5); criação SD em nome do cliente por decidir (§4).
- Lista de fornecedores de vídeo admitidos por confirmar pelo proprietário.
- Media & Academy sem conteúdos publicados; imagens HCM ilustrativas.

## 8. Guia curto de homologação visual (local)

1. `/` — avaliações publicadas e campanha em exibição; faixa «Apoio»; sem conteúdo fictício.
2. `/produtos/kilvora-hcm` — galeria com lightbox (setas, Esc); FAQ; relacionados.
3. `/perguntas-frequentes` — 12 por página, números de página; pesquisar «MFA»/«TOTP»;
   `/perguntas-frequentes?area=seguranca` abre filtrado; «relacionadas» abre a página certa.
4. `/academia`, `/relacionamento`, `/produtos/kilvora-pos`.
5. MY KILVORA → Avaliações / Relacionamento (protocolo RL); após associação SD, «Estado no
   Service Desk».
6. Consola → Conteúdos (indicadores com impressões/cliques; campanhas com taxa de clique) e
   Relacionamento (associar referência SD; estado sincronizado).
7. Repetir 1–4 em claro/escuro/automático e em mobile.

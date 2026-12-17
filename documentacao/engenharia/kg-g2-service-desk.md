# KILVORA SERVICE DESK — G2 (G2-A + G2-B): Service Desk, Agent Workspace, SLA e conhecimento

**Estado:** implementado e validado **localmente**, em instâncias Supabase descartáveis, com dados sintéticos; integrado em `main` por PR squash no G2.INT (branch `feat/g2-service-desk`, deploy automático bloqueado). Homologado no alojado no G2.H (§7): M6 aplicada só no Supabase de homologação e Preview `homologacao` em `56ac7ad`; sem deploy de Production. `vercel.json` mantém `"main": false`.
**Base:** `main` em `cde4499` (G1 + G1.R + G1.H encerrados).
**Fontes:** `Docs/KILVORA_SERVICE_DESK_Plano_Director_v2.docx` (RF01–RF19, SLA, papéis N1–N4, testes obrigatórios) e `Docs/KILVORA_Ecossistema_Plano_Director_v3.docx`.
**Fontes de verdade técnicas:** [`supabase/migrations/20261217120000_kg_g2_service_desk.sql`](../../supabase/migrations/20261217120000_kg_g2_service_desk.sql) (M6) e [`supabase/tests/database/m6_kg_g2.test.sql`](../../supabase/tests/database/m6_kg_g2.test.sql). Se este documento divergir delas, prevalecem a migração e os testes.

## 1. Decisões (DP-G2-01…27)

**Estado dos textos originais (G2.INT, 2026-12-16):** o titular aprovou conjuntamente DP-G2-01…15 (G2) e DP-G2-16…27 (G2.INT). Os textos individuais **não foram fornecidos** e não existem no repositório, em `Docs/` (incluindo os Planos Directores do Ecossistema v3 e do Service Desk v2) nem nos pedidos G2 e G2.INT. Para não inventar decisões:

- **DP-G2-01…15:** a tabela seguinte mantém a **redacção derivada do âmbito aprovado do G2**, implementada e testada. Não é o texto original. Se o original divergir, prevalece o original e esta tabela deve ser corrigida.
- **DP-G2-16…27:** ficam registadas como aprovadas, com o texto original por fornecer (§1.1). Não lhes é atribuído conteúdo.
- **Pendência documental:** juntar os textos originais DP-G2-01…27 a este documento quando forem disponibilizados. Não bloqueia o código.

| ID       | Decisão                                                                                                                                                                                 | Referência |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| DP-G2-01 | Domínio de suporte (`sd_*`) independente dos pedidos comerciais (`tickets`, M1–M5). O suporte encaminha para o pedido comercial e não altera contratos.                                 | §2, §3     |
| DP-G2-02 | Reutilização integral da fundação G1: organizações, membros e G1.R, papéis granulares (`role_assignments`), equipas, MFA `aal2` do pessoal, auditoria imutável.                         | §2.2       |
| DP-G2-03 | Tipos incidente e solicitação. Prioridade P1–P4 = impacto × urgência. A P1 aberta pelo cliente fica por validar até um agente a confirmar. Um desvio da matriz exige motivo.            | §2.2       |
| DP-G2-04 | Ciclo aberto → triagem → atribuído → em tratamento ⇄ em espera → resolvido → encerrado; reabertura (novo ciclo) e cancelamento com motivo; nada se apaga.                               | §2.2       |
| DP-G2-05 | Conversa pública cronológica e notas internas em tabela segregada, nunca expostas ao cliente (RPC, API, eventos e notificações).                                                        | §2.2       |
| DP-G2-06 | Filas por produto/equipa e níveis efectivos N1–N4. A resolução exige N2+. O escalonamento só sobe e devolve à triagem se o responsável não for elegível.                                | §2.2       |
| DP-G2-07 | Agent Workspace só para pessoal com papel de suporte activo e sessão `aal2`. A gestão (`sd_manager`/`sd_admin`/admin) e a configuração são separadas.                                   | §2.2, §3   |
| DP-G2-08 | Anexos bloqueados: sem colunas, Storage nem upload, até haver validação de segurança (quarentena/antimalware).                                                                          | §5         |
| DP-G2-09 | SLA versionado por nível contratual (Standard/Priority/Premium) e calendário AO/BR. A política fica fixada na abertura. Metas indicativas, «em validação».                              | §2.3       |
| DP-G2-10 | A primeira resposta humana pública pára o relógio e nunca é reescrita. Não há pausa na v1. A violação é preservada.                                                                     | §2.3       |
| DP-G2-11 | Monitorização SLA manual (gestão) com alertas a 80 % e 100 %, deduplicados por pedido, métrica, limiar e ciclo. Sem agendador.                                                          | §2.3, §5   |
| DP-G2-12 | Base de conhecimento rascunho → revisão por outra pessoa (N2+/gestão) → publicado, com visibilidade público/interno e nova versão ao editar.                                            | §2.2       |
| DP-G2-13 | Notificações só na caixa interna, sem e-mail, push nem WhatsApp, e sem conteúdo sensível.                                                                                               | §2.2       |
| DP-G2-14 | Indicadores com denominadores explícitos (backlog, primeira resposta, resolução, cumprimento SLA e CSAT por ciclo), no âmbito visível do utilizador.                                    | §2.4       |
| DP-G2-15 | Migração aditiva com reversão local ensaiada. Tabelas só em `private`, acesso só por RPC SECURITY DEFINER e nenhuma política nova para a API. Sem tocar em HCM, Core, POS ou Simulador. | §2, §4     |

### 1.1 DP-G2-16…27 e âmbito aprovado do G2.INT

| ID                  | Estado                                          |
| ------------------- | ----------------------------------------------- |
| DP-G2-16 … DP-G2-27 | Aprovadas (G2.INT); texto original por fornecer |

Directrizes do pedido G2.INT, aplicadas sem correspondência atribuída a identificadores DP:

- Validar só o delta GraphQL da M6: exposição das 48 funções, permissões, MFA, isolamento multiempresa, revogação e segregação de notas internas (§4.3).
- Branch `feat/g2-service-desk` com deploy automático bloqueado (`vercel.json`), commit, push e PR. Squash merge só após CI PASS e sincronização de `main` sem deployment.
- Reutilizar as evidências aprovadas: Vitest 797/797, pgTAP 655/655, E2E G2 8/8 e reversão local M6 PASS.
- Preservar `"main": false`, Production, a homologação G1 e o administrador institucional.
- Sem gastos, sem migração alojada da M6 e sem deployment.
- Manter os anexos bloqueados e as limitações SLA documentadas (§5).

## 2. Modelo de dados (M6)

### 2.1 Superfície

- **Tabelas privadas (14):**
  - configuração: `sd_calendars`, `sd_calendar_holidays`, `sd_sla_policies`, `sd_sla_targets`, `sd_services`, `sd_account_support`;
  - pedidos: `sd_tickets`, `sd_messages`, `sd_internal_notes`, `sd_events`;
  - monitorização e retorno: `sd_sla_alerts`, `sd_notifications`, `sd_surveys`;
  - conhecimento: `sd_kb_articles`.
- **Segurança das tabelas:** todas têm RLS, sem privilégios para `anon`, `authenticated` ou `service_role`. O número de políticas para papéis da API mantém-se em 12.
- **48 RPCs públicas `sd_*`:** SECURITY DEFINER, dono `portal_definer`, `search_path` vazio, EXECUTE só para `authenticated`.
  - Cliente: `sd_service_catalog`, `sd_create_ticket`, `sd_my_tickets`, `sd_client_ticket`, `sd_public_messages`, `sd_client_events`, `sd_client_reply`, `sd_client_cancel`, `sd_client_confirm`, `sd_client_reopen`, `sd_submit_survey`.
  - Notificações: `sd_my_notifications`, `sd_mark_notifications_read`.
  - Conhecimento: `sd_kb_search`, `sd_kb_article`, `sd_kb_staff_list`, `sd_kb_save`, `sd_kb_submit`, `sd_kb_review`, `sd_kb_archive`.
  - Agente:
    - leitura: `sd_agent_context`, `sd_teams`, `sd_queue`, `sd_staff_ticket`, `sd_staff_timeline`, `sd_assignable_agents`;
    - tratamento: `sd_triage`, `sd_assign`, `sd_set_status`, `sd_resolve`, `sd_close`, `sd_escalate`, `sd_agent_reply`, `sd_add_note`, `sd_staff_reopen`, `sd_staff_cancel`, `sd_link_incident`.
  - Gestão: `sd_sla_scan`, `sd_dashboard`.
  - Configuração: `sd_admin_services`, `sd_admin_upsert_service`, `sd_sla_policies`, `sd_admin_publish_sla_policy`, `sd_calendars_overview`, `sd_admin_add_holiday`, `sd_admin_remove_holiday`, `sd_admin_account_support`, `sd_admin_set_account_support`.
- **Guardas `portal_guard` (8):** `sd_is_agent`, `sd_is_manager`, `sd_is_config_admin`, `sd_has_level`, `sd_in_team`, `sd_can_view`, `sd_can_work`, `sd_is_eligible`. Há também 10 auxiliares internos.
- **Políticas `portal_definer` (defesa em profundidade):**
  - novas: `role_assignments` e `team_members` (`portal_definer_select_sd`, para o encaminhamento de notificações);
  - de leitura das guardas: `teams` e `team_members`.
- **Gatilho `sd_protect_ticket`:** colunas imutáveis (organização, referência, autor, criação), violação SLA, primeira resposta e ciclo preservados.
- **Auditoria:** `private.audit_log` aceita as entidades `sd_*`; cada operação sensível regista actor, entidade, motivo e estado antes e depois.

### 2.2 Regras relevantes

- **Isolamento por organização e G1.R:**
  - o cliente só vê pedidos da organização activa;
  - o membro vê só os seus pedidos, salvo autorização expressa do titular, e mesmo autorizado não cancela pedidos de outros;
  - a organização de um pedido é imutável.
- **Pessoal:**
  - vê os pedidos das suas equipas e da triagem geral, até ao seu nível, mais os que lhe estão atribuídos;
  - a gestão vê tudo;
  - um técnico de outra equipa ou produto não vê o pedido.
- **Atribuição:**
  - só para agentes elegíveis (pessoal activo, papel de suporte com nível suficiente e membro da equipa);
  - um agente não atribui pedidos a outros, só a gestão o faz;
  - a transferência para uma equipa de outro produto é recusada.
- **Mudanças concorrentes:** concorrência optimista por `version`; uma versão desactualizada dá PT409.
- **Abertura:**
  - idempotente pela chave do cliente;
  - limitada a 5 pedidos por hora e por utilizador (PT429);
  - serviço inactivo recusado;
  - a solicitação exige categoria e o incidente não a tem.
- **Cliente:**
  - não vê equipa, responsável, nível, versão nem indicadores internos;
  - as respostas do pessoal surgem como «Equipa KILVORA».
- **Conhecimento:**
  - o autor não revê o próprio artigo (verificado também pela tabela);
  - o cliente vê só artigos públicos publicados;
  - o slug é único.
- **Notificações:**
  - derivadas das operações e encaminhadas a equipa, gestão, responsável ou requerente;
  - deduplicadas;
  - deixam de ser visíveis após a revogação do acesso.
- **Revogação:** membro removido, papel de suporte revogado ou perfil suspenso perdem o acesso de imediato e a elegibilidade para atribuição.

### 2.3 SLA e tempo útil

- **Calendários:**
  - `ao_luanda`: 08–17, Africa/Luanda;
  - `br_sao_paulo`: 09–18, America/Sao_Paulo;
  - feriados AO e BR de 2026–27 (indicativos).
  - Um dia útil é a duração do calendário, não 24 h.
- **Política v1 por nível**, metas de primeira resposta do plano KSD:

  | Nível    | P1  | P2  | P3  | P4  |
  | -------- | --- | --- | --- | --- |
  | Standard | 8h  | 1d  | 2d  | 3d  |
  | Priority | 4h  | 8h  | 1d  | 2d  |
  | Premium  | 2h  | 4h  | 8h  | 1d  |

  A meta de resolução fica nula na v1. A pausa na espera está desligada.

- **Versões:** a publicação de uma nova versão (configuração) não altera pedidos já abertos.
- **Remoção de feriados:**
  - só lógica (`active`, `removed_by`, `removed_at`), sem DELETE;
  - um feriado passado não se remove;
  - um feriado removido pode ser reactivado.

### 2.4 Indicadores

`sd_dashboard` devolve, no âmbito visível do utilizador:

- backlog, atrasados e distribuição por prioridade;
- primeira resposta e resolução (n, mediana, P90);
- cumprimento SLA (cumpridos sobre elegíveis concluídos);
- CSAT: respostas, positivas (4–5), percentagem e taxa de resposta sobre os **ciclos resolvidos** no período.

## 3. Aplicação

- **Domínio** — `src/domain/portal/support.ts`: constantes, matriz de prioridade e parsers Zod. `src/domain/portal/errors.ts` traz 36 motivos novos.
- **Serviços:**
  - `src/services/portal/support.ts` (cliente);
  - `src/services/portal/support-agent.ts` (agente, gestão e configuração).
  - Os opcionais usam `nullableArg`.
- **Server Actions:**
  - `src/app/cliente/support-actions.ts`: a organização activa é resolvida no servidor e um `accountId` enviado no formulário é ignorado;
  - `src/app/interno/support-actions.ts`: exige sessão `aal2`, caso contrário redirecciona para a verificação TOTP.
- **Cliente (`/cliente/suporte`):**
  - lista, pesquisa na base de conhecimento e notificações;
  - `/novo`: aviso de anexos bloqueados e encaminhamento para o pedido comercial;
  - `/[id]`: conversa, solução, confirmação, reabertura, cancelamento e CSAT;
  - `/conhecimento/[slug]`.
- **Agent Workspace (`/interno/suporte`):**
  - filas (`?vista=`), indicadores e monitorização SLA (gestão);
  - `/[id]`: triagem, atribuição, estados, escalonamento, resolução, ligação a incidente principal, resposta, nota interna e cronologia;
  - `/conhecimento`;
  - `/configuracao`: catálogo, políticas SLA, calendários e feriados, nível contratual por organização.
- **Conteúdo** — `src/content/support.ts`: pt-AO/pt-BR, `status: provisorio`. Metas e feriados aparecem «em validação».
- **Identidade visual:** só tokens semânticos, sem valores literais.

## 4. Validação local (G2)

| Camada                   | Resultado                                                                                                                                  | Instância                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| pgTAP (M1–M6)            | `Files=6, Tests=655, Result: PASS` (477 anteriores + 178 da M6)                                                                            | `kilvora_e2e_m4` (BS-0, sem arranque D13)              |
| Reversão M6              | ciclos down → up repetidos; após o down, M1–M5 com 477/477 PASS                                                                            | `kilvora_e2e_m4`                                       |
| Verificações de catálogo | SECURITY DEFINER só nos papéis do portal, `search_path` vazio, sem EXECUTE para PUBLIC/anon/service_role, RLS/FORCE nas 8 tabelas públicas | `kilvora_e2e_m4` (só leitura)                          |
| Vitest                   | 48 ficheiros, 797/797 (+65 do G2: domínio, serviços e acções)                                                                              | —                                                      |
| E2E G2 (Playwright)      | 8/8 (cliente, isolamento, pessoal sem papel, N1, N2, gestor, conhecimento, indicadores)                                                    | `kilvora_e2e_m4h` (isolada, D13, M6 aplicada por psql) |
| `npm run verify`         | ver o relatório do portão G2                                                                                                               | —                                                      |

**Preparação E2E:**

- [`e2e-portal-g2/prepare.ts`](../../e2e-portal-g2/prepare.ts) renova as credenciais sintéticas do admin D13 da instância descartável. As credenciais anteriores não são guardadas.
- Provisiona os agentes N1 e N2 da equipa, o gestor e um operador sem papel de suporte pelo procedimento normal (convite, TOTP, `grant_role`).
- Encaminha `hcm_suporte` para a equipa da execução.
- Execução: `npm.cmd run test:e2e:portal:g2` com `E2E_PORTAL_RUN=1`, `E2E_A4_FIXTURES`, `E2E_ISOLATED_PROJECT_ID` e `E2E_ISOLATED_API_URL`.

**CI:** `.github/workflows/ci.yml` exige 6 migrações, o histórico M1–M6 e `Files=6, Tests=655`.

**Tipos BD:** regenerados a partir de `kilvora_e2e_m4` (M1–M6), só com acréscimos.

### 4.1 Cobertura dos requisitos (MVP: RF01–15 e RF19)

| RF      | Requisito                                        | Estado                                                                                   | Evidência                                          |
| ------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------- |
| RF01    | Organizações, vínculo e revogação                | Coberto                                                                                  | pgTAP X1–X10, R1; E2E G2-02                        |
| RF02    | Catálogo configurável e serviço inactivo         | Coberto (campos obrigatórios por tipo; sem campos dinâmicos)                             | pgTAP G15–G16, S9; `/interno/suporte/configuracao` |
| RF03    | Ticket, identificador, submissão idempotente     | Coberto                                                                                  | pgTAP C1–C14; E2E G2-01                            |
| RF04    | Incidente, P1–P4, solução, incidente principal   | Coberto (diagnóstico e evidência como notas ou mensagens; sem anexos)                    | pgTAP H9, A3–A5, P1–P3, A35, L1–L3                 |
| RF05    | Solicitação e encaminhamento comercial           | Coberto: categorias e ligação ao pedido comercial, sem alterar o contrato                | pgTAP C5, C10; E2E G2-01                           |
| RF06    | Conversação pública e notas segregadas           | Coberto                                                                                  | pgTAP A10–A17, A49; E2E G2-04/05                   |
| RF07    | Atribuição, filas, transferência e elegibilidade | Coberto                                                                                  | pgTAP A6–A8, A25–A27, X11–X12, R5–R6; E2E G2-04/06 |
| RF08    | Anexos                                           | **Bloqueado por decisão** (DP-G2-08)                                                     | pgTAP S6; E2E G2-01/04 (`anexos-bloqueados`)       |
| RF09    | Ciclo de vida                                    | Coberto                                                                                  | pgTAP A4–A47, K1–K4                                |
| RF10    | SLA versionado e calendários                     | Coberto (primeira resposta; resolução por definir)                                       | pgTAP H1–H8, G3–G14, A15–A16, A31                  |
| RF11    | Escalonamento e alertas                          | Coberto (monitorização manual)                                                           | pgTAP A19–A24, M1–M8; E2E G2-06/08                 |
| RF12    | Dashboard                                        | Coberto (agregados por prioridade; envelhecimento através de atrasados e prazos na fila) | pgTAP D1–D5; E2E G2-08                             |
| RF13    | Conhecimento                                     | Coberto                                                                                  | pgTAP B1–B19; E2E G2-07                            |
| RF14    | Satisfação                                       | Coberto                                                                                  | pgTAP A38–A41, A46, D1; E2E G2-06                  |
| RF15    | Notificações internas                            | Coberto (caixa interna; sem outbox de e-mail)                                            | pgTAP A24, A27, A37, B4, M7, N1–N4, R3             |
| RF16–18 | Problemas, alterações, integrações               | Fora do MVP (Enterprise; exige autorização própria)                                      | —                                                  |
| RF19    | Auditoria                                        | Coberto                                                                                  | pgTAP S8, G6; `private.audit_log` imutável         |

### 4.2 Testes obrigatórios do plano KSD

| Teste                                         | Evidência                                                   |
| --------------------------------------------- | ----------------------------------------------------------- |
| Empresa A vs B                                | pgTAP X1–X4, C8, A38; E2E G2-02 (interface e API)           |
| Utilizador sem vínculo                        | pgTAP X5                                                    |
| Técnico de equipa diferente                   | pgTAP X11–X12                                               |
| Cliente a tentar ler notas internas           | pgTAP A11–A13; E2E G2-05 (interface e `sd_public_messages`) |
| URL de anexo de outro tenant                  | Não aplicável: não há anexos nem URLs (pgTAP S6)            |
| Escalonamento indevido                        | pgTAP A19–A20, A23; E2E G2-06                               |
| Revogação de perfil                           | pgTAP R1–R6                                                 |
| Alteração de organização pela API             | pgTAP X16–X17                                               |
| Agente sem MFA / pessoal sem papel de suporte | pgTAP X13–X14; E2E G2-03                                    |

### 4.3 Delta GraphQL da M6 (G2.INT)

[`e2e-portal-g2/graphql/m6-graphql-delta.sql`](../../e2e-portal-g2/graphql/m6-graphql-delta.sql) corre em `kilvora_e2e_gql` (`pg_graphql` 1.6.2, M1–M5 e dados sintéticos da A6). A M6 é aplicada na mesma transacção e tudo termina em ROLLBACK, por isso a instância fica inalterada. Resultado: **18/18 PASS**.

- **Controlo positivo:** uma função com EXECUTE aparece no GraphQL.
- **Exposição:** inventário por sondagem (snake e camel), porque a introspecção está desligada.
  - Mutation: exactamente as 28 RPCs voláteis escalares.
  - Query: exactamente as 4 estáveis `jsonb`.
  - Não aparecem as 16 RPCs `TABLE`, as 26 auxiliares privadas nem as 14 tabelas `sd_*` (cliente e admin `aal2`). `anon` não vê nenhuma RPC `sd_*`.
- **MFA e papéis:**
  - agente `aal1` recusado em Query e Mutation, sem efeito;
  - pessoal `aal2` sem papel de suporte recusado;
  - admin `aal1` não configura.
- **Paridade positiva:** o agente N1 `aal2` da equipa lê o pedido e regista uma nota interna pelo GraphQL.
- **Isolamento multiempresa:**
  - a organização BR não lê, não responde, não avalia nem abre pedidos na organização AO;
  - a recusa é neutra (`not_found_or_forbidden`), sem fuga de dados e sem efeito.
- **Segregação:**
  - o cliente não usa funções do agente;
  - o cliente lê o seu pedido sem notas internas, identidade do agente, equipa, nível nem versão.
- **Revogação:** o papel `sd_n1` revogado retira de imediato a leitura e a escrita pelo GraphQL.
- **Método:** as verificações «sem efeito» contam numa instrução separada, depois da chamada, porque a ordem de avaliação dentro de uma expressão SQL não é garantida.

## 5. Limitações declaradas

1. **Anexos bloqueados.** Não há colunas, Storage nem upload. A activação exige validação de segurança (quarentena, antimalware, limites de tipo e tamanho) e decisão própria.
2. **Sem agendador.**
   - A monitorização SLA (`sd_sla_scan`) é manual e só da gestão.
   - Não há encerramento automático de pedidos resolvidos; o encerramento é feito pelo cliente ou pelo agente.
3. **Metas SLA e feriados indicativos** («em validação»). A meta de resolução não está definida na v1 e a pausa na espera está desligada.
4. **Notificações só internas.** Não há outbox de e-mail, push nem WhatsApp.
5. **Superfície GraphQL** (verificada no G2.INT, §4.3):
   - 28 RPCs voláteis são `Mutation` e 4 estáveis com retorno `jsonb` (`sd_agent_context`, `sd_client_ticket`, `sd_staff_ticket`, `sd_dashboard`) são campos de `Query`, com as mesmas guardas de `/rest/v1/rpc`;
   - as 16 RPCs `TABLE`, as auxiliares privadas e as 14 tabelas não aparecem;
   - o `pg_graphql` trata todos os argumentos como obrigatórios, por isso os opcionais SQL não podem ser `null` pelo GraphQL. É uma limitação funcional, não de segurança, e a aplicação usa `/rest/v1/rpc`;
   - o `pg_graphql` não está activo no alojado (G1.H). Se for activado, repetir o delta.
6. **Ambiente alojado.**
   - A M6 está aplicada só na homologação alojada (G2.H, §7). No Supabase definitivo, se for outro projecto, exige autorização própria, backup e ensaio da reversão, como no G2.H.
   - A reversão local (`supabase/rollback/20261217120000_kg_g2_service_desk.down.sql`) elimina dados do suporte; é só para instâncias locais. No alojado usa-se `…hosted.down.sql` (§7.1).
7. **Equipas sem desactivação.** Não há RPC para desactivar uma equipa (`private.teams.active`); só se removem membros. Uma equipa criada por engano ou para testes fica activa, sem membros. Em G3 ou num passe de manutenção, avaliar `admin_set_team_active` com auditoria.
8. **Histórico de migrações local.** Nas instâncias `kilvora_e2e_m4` e `kilvora_e2e_m4h` a M6 foi aplicada por `psql`, por isso o histórico mostra M1–M5. A CI aplica-a pela CLI e verifica o histórico completo.
9. **Envelhecimento e produto no dashboard.** São agregados por prioridade e por prazos; não há gráfico de envelhecimento nem quebra por produto.
10. **Ciclos de vida da interface.** Formulários de transição desaparecem após a mudança de estado (o efeito é visível no estado e na cronologia, não numa mensagem).
11. **Avisos `Date.now()` em pré-renderização.** São anteriores ao G2 (DP-G1R-10) e não bloqueiam.

## 6. Caminho mínimo para a integração e publicação do G2

1. ~~Commit, PR e CI~~ — concluído no G2.INT (PR #22, `56ac7ad`).
2. ~~Reversão alojada da M6 ensaiada numa cópia restaurada~~ — concluído no G2.H (§7.1).
3. ~~M6 na homologação alojada e E2E G2 alojado~~ — concluído no G2.H (§7.2–7.3).
4. Validar metas SLA, feriados e textos provisórios com o negócio antes de qualquer publicação.
5. Manter `"main": false` até à decisão de publicação.

## 7. Homologação alojada (G2.H, 2026-12-16)

Projecto de homologação `kxuxsmsqlbjpiccugquq` (a CLI rotula-o «production», mas é a homologação). DP-G2-28…44 (G2.H) e DP-G2-45…56 (G2.H.INT) aprovadas conjuntamente pelo proprietário; textos originais por fornecer (não reconstituídos aqui). Evidências reutilizadas sem repetição: Vitest 797/797, pgTAP 655/655, E2E G2 local 8/8, delta GraphQL M6 18/18, CI do PR #22, D13 e G1.H.

### 7.1 Backup, restauro e reversão (bloco A)

- **Backup pré-M6** (fora do repositório): `C:\Users\FSCS\Kilvora_Backups\website-homologacao\20261216-pre-M6\` com `roles.sql`, `schema.sql`, `data.sql` e `SHA256SUMS`, todos verificados.
- **Restauro isolado** numa instância local própria (`kilvora_g2h_restore`, depois parada), com `postgres` sem superutilizador e membro dos `portal_*` com `INHERIT false, SET true`, como no alojado. A impressão digital ficou idêntica à do alojado.
- **Ensaio**: aplicar a M6, aplicar `supabase/rollback/20261217120000_kg_g2_service_desk.hosted.down.sql` (estado pré-M6 exacto, dados G1 intactos) e reaplicar a M6. PASS.
- A reversão alojada usa `SET LOCAL ROLE` para cada dono (`portal_definer`, `postgres`, `portal_guard`), valida a pré-condição e a ausência de alterações aos dados G1, e anuncia quantos pedidos de suporte descarta. **Não foi executada no alojado.**

### 7.2 Migração e Preview (blocos B e C)

- `db push --remote`: só `20261217120000` pendente; aplicada. Histórico M1–M6.
- Catálogo só de leitura: 0 funções definer fora dos `portal_*`, 0 sem `search_path`, 0 `EXECUTE` indevidos; 14 tabelas `sd_*` com RLS e sem grants de API; `pg_graphql` ausente; 4 serviços, 3 políticas SLA e 2 calendários. Tipos gerados do alojado iguais aos versionados (salvo o bloco `__InternalSupabase`).
- Dados G1 e administrador institucional inalterados.
- `homologacao` avançou de `2178d68` para `56ac7ad` (fast-forward, push autorizado, sem force). Implementação Preview concluída; protecção Vercel activa (`noindex`, SSO sem bypass). Production devolve 404 nas rotas do portal; `"main": false` mantido.

### 7.3 E2E G2 alojado (bloco D)

Actores sintéticos `e2e-g2h-*@e2e.example.test`: `ta` (admin de teste, provisionado e promovido pelo administrador institucional), `ag1`/`ag2` (N1/N2, provisionados pelo `ta`), `cl`/`cx` (clientes de duas organizações). Preparação com `e2e-portal-hosted/prepare-staff.ts` (`E2E_HOSTED_PREFIX=g2h`) e `e2e-portal-hosted/g2-admin.ts setup`.

`e2e-portal-hosted/g2-service-desk.spec.ts`: **6/6 PASS** (57 s) contra a Preview `homologacao`.

| Teste | Cobertura                                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------- |
| H2-01 | Cliente abre incidente; anexos bloqueados; encaminhamento comercial; referência SD-                                                   |
| H2-02 | Isolamento multiempresa: 404 na interface e ≥400 nas RPCs `sd_client_ticket`/`sd_staff_ticket`                                        |
| H2-03 | Agente N1 (aal2): fila, triagem, atribuição, tratamento, nota interna, resposta                                                       |
| H2-04 | Cliente vê a resposta como «Equipa KILVORA», sem nota interna                                                                         |
| H2-05 | N1 não resolve; escalonamento; N2 resolve; cliente confirma; CSAT único; artigo KB rascunho→revisão→aprovação e pesquisa pelo cliente |
| H2-06 | Regressão G1: pedido comercial, organização, consola sem o pedido comercial; Production 404                                           |

### 7.4 Limpeza e revogação (bloco E)

- `g2-admin.ts cleanup`: artigo KB sintético arquivado; `hcm_suporte` reposto sem equipa por omissão; atribuições N1/N2 revogadas; membros removidos; papel `operador` de `ag1`/`ag2` revogado; `ag1`, `ag2`, `cl`, `cx` suspensos.
- Sessão 3 (humana): o administrador institucional revogou o `admin` do `ta` e suspendeu-o; o proprietário eliminou a chave secreta temporária `g2h_e2e` e revogou o bypass de automação da Vercel.
- Verificação: chave secreta → 401; Preview com o bypass antigo → 302 (SSO); único admin activo é o institucional; os cinco actores `g2h` suspensos e sem papéis activos; nenhum provisionamento `g2h` pendente.
- Variáveis temporárias de `.env.local` esvaziadas; fixtures e script local de introdução de chaves eliminados.

**Resíduo sintético inerte** (sem RPC de eliminação; registos de auditoria; donos suspensos):

- 5 utilizadores/perfis `e2e-g2h-*` (suspensos) e as organizações de `cl` e `cx`;
- 1 pedido `sd_tickets` encerrado, com eventos, mensagens, nota interna e 1 inquérito CSAT;
- 1 pedido comercial G1 (H2-06);
- 1 artigo KB `e2e-g2h-*` arquivado;
- 1 equipa `e2e-g2h-*` **activa, sem membros e sem serviço**, por não existir RPC de desactivação (§5.11) — **desactivada no G3.H** com `admin_set_team_active` (R-G3-01; §7.4 de `kg-g3-partner-portal.md`);
- registos de auditoria correspondentes.

### 7.5 Ficheiros do G2.H (integrados no G2.H.INT, branch `chore/g2h-int`, deploy automático bloqueado)

- `supabase/rollback/20261217120000_kg_g2_service_desk.hosted.down.sql` e nota no cabeçalho do `.down.sql`;
- `e2e-portal-hosted/prepare-staff.ts` (prefixo configurável, `--client`, `--provision-by-ta`);
- `e2e-portal-hosted/g2-admin.ts` e `e2e-portal-hosted/g2-service-desk.spec.ts`;
- esta secção e a linha de estado em `CLAUDE.md`.

As specs alojadas carregam as fixtures ao serem recolhidas: correr **uma spec de cada vez**, por exemplo `npx.cmd playwright test -c playwright.portal-hosted.config.ts e2e-portal-hosted/g2-service-desk.spec.ts`, com `E2E_PORTAL_RUN=1`, `E2E_HOSTED_STAFF` (fixtures fora do repositório), `E2E_HOSTED_PUBLISHABLE_KEY` e `VERCEL_AUTOMATION_BYPASS_SECRET` temporário. Sequência: `prepare-staff.ts` (`ta` provisionado e promovido na consola; `--provision-by-ta --totp` para `ag1`/`ag2`; `--client` para `cl`/`cx`), `g2-admin.ts setup`, spec, `g2-admin.ts cleanup` e revogações humanas (admin do `ta`, chave secreta, bypass).

## 8. Continuidade para G3 — Partner Portal (preparação, sem implementação)

Fonte: `Docs/KILVORA_Ecossistema_Plano_Director_v3.docx` (§05 Partner Portal, §06 Control Center, §07 Segurança e perfis, blocos KG-B04/KG-B05, prompts P04/P05, §14 Homologação). O G3 corresponde ao **KG-B04 — Partner Portal núcleo**: PP01 (registo e aprovação do parceiro: pendente/activo/suspenso), PP02 (NDA e contrato só em metadados, versão e aprovação; assinatura não presumida), PP03 (prospectos e oportunidades só da carteira atribuída, com deduplicação e resolução de conflito), PP04 (propostas com preçário autorizado só de leitura, rascunho e aprovação central) e PP08 (cessação: revogação de acesso com preservação do histórico). PP05–PP07 (comissões, biblioteca/formação, demo) são KG-B05.

- **Vedado ao parceiro por defeito:** activar licenças, alterar preços, receber pagamentos sem mandato, consultar RH, margens, código, segredos, preços oficiais fora do autorizado e dados de outros clientes.
- **Reutilizar** a identidade existente (utilizadores, organizações, vínculos, papéis, auditoria, guardas `portal_*`, erro neutro PT404); domínio conceptual `partner` em `private`, sem duplicar estruturas. Rota reservada: `/parceiro`.
- **Testes exigidos pelo plano (P04):** conflito de carteira, transições, acesso cruzado parceiro/cliente/parceiro e revogação.

### 8.1 Requisitos herdados do G2 para G3

- **R-G3-01 — Desactivação controlada de equipas.** Criar uma RPC administrativa (por exemplo `admin_set_team_active`) com aal2, motivo obrigatório, auditoria, recusa enquanto houver membros activos, atribuições activas ou serviços que a usem como equipa por omissão, e reactivação simétrica. Fecha a limitação §5.11 e permite desactivar a equipa sintética `e2e-g2h-*` do G2.H. Necessária antes de equipas comerciais/de parceiros (CC01/CC02). **Implementada localmente no G3** (`admin_set_team_active`, M7; ver [`kg-g3-partner-portal.md`](kg-g3-partner-portal.md)); a equipa sintética do G2.H foi desactivada no G3.H (M7 alojada).
- **R-G3-02** — Manter anexos bloqueados também para documentos de parceiro (PP02 fica em metadados) até à decisão própria sobre Storage.
- **R-G3-03** — Textos originais das DP-G2-01…56 e as decisões próprias do G3 fornecidos antes da implementação; não se reconstituem.
- **R-G3-04** — Mesma disciplina do G1/G2: migração M7 com reversão local e alojada ensaiada numa cópia restaurada, pgTAP, E2E local isolado, delta GraphQL, e só depois homologação alojada com autorização própria; `"main": false` até decisão de publicação.

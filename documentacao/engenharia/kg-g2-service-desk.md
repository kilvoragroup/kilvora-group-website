# KILVORA SERVICE DESK — G2 (G2-A + G2-B): Service Desk, Agent Workspace, SLA e conhecimento

**Estado:** implementado e validado **localmente**, em instâncias Supabase descartáveis, com dados sintéticos; integrado em `main` por PR squash no G2.INT (branch `feat/g2-service-desk`, deploy automático bloqueado). Sem deploy e sem alterações em ambientes alojados: a M6 **não** está aplicada no Supabase alojado. `vercel.json` mantém `"main": false`.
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
   - A M6 não está aplicada no alojado e não há reversão alojada (`…hosted.down.sql`) preparada.
   - A aplicação alojada exige autorização própria, backup e ensaio da reversão numa cópia restaurada, como no G1.H.
   - A reversão local (`supabase/rollback/20261217120000_kg_g2_service_desk.down.sql`) elimina dados do suporte; é só para instâncias locais.
7. **Histórico de migrações local.** Nas instâncias `kilvora_e2e_m4` e `kilvora_e2e_m4h` a M6 foi aplicada por `psql`, por isso o histórico mostra M1–M5. A CI aplica-a pela CLI e verifica o histórico completo.
8. **Envelhecimento e produto no dashboard.** São agregados por prioridade e por prazos; não há gráfico de envelhecimento nem quebra por produto.
9. **Ciclos de vida da interface.** Formulários de transição desaparecem após a mudança de estado (o efeito é visível no estado e na cronologia, não numa mensagem).
10. **Avisos `Date.now()` em pré-renderização.** São anteriores ao G2 (DP-G1R-10) e não bloqueiam.

## 6. Caminho mínimo para a integração e publicação do G2

1. Rever e autorizar o commit numa branch `feat/g2-service-desk` e abrir o PR para `main`. A CI exige M1–M6 e 655 asserções pgTAP.
2. Preparar a reversão alojada da M6 e ensaiá-la numa cópia restaurada do alojado.
3. Aplicar a M6 na homologação alojada (autorização própria) e correr o E2E G2 alojado com dados sintéticos.
4. Validar metas SLA, feriados e textos provisórios com o negócio antes de qualquer publicação.
5. Manter `"main": false` até à decisão de publicação.

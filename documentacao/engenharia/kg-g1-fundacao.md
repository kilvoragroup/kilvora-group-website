# MY KILVORA — G1 (KG-B01 + KG-B02): fundação comum e Client Portal

**Estado:** implementado, estabilizado (G1.R, 2026-12-16) e validado **localmente**, em instâncias Supabase descartáveis. Sem commit, push, deploy nem alterações em ambientes alojados.
**G1.R:** os documentos DP-G1-01…10 citados no pedido não existem no repositório, em `Docs/` nem na memória do projecto. O âmbito aplicado é o do próprio pedido G1.R.
**Base:** `main` em `8789c23` (A6) + KG-B00 («GO condicionado»).
**Fontes de verdade:** [`supabase/migrations/20261215120000_kg_g1_foundation.sql`](../../supabase/migrations/20261215120000_kg_g1_foundation.sql) (M5) e [`supabase/tests/database/m5_kg_g1.test.sql`](../../supabase/tests/database/m5_kg_g1.test.sql). Se este documento divergir delas, prevalecem a migração e os testes.

## 1. Decisões aplicadas

| ID  | Decisão                                                                                            | Aplicação no G1                                                                                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1 | Domínio de suporte independente; os pedidos comerciais mantêm-se.                                  | `tickets` (M1–M4) não muda. A página `/cliente/suporte` (CP05) só orienta para o pedido comercial. O Service Desk é o G2.                                                                                                    |
| D-2 | Várias organizações por utilizador, convites, revogação e organização activa validada no servidor. | `account_members` ganha a revogação (`revoked_at`/`revoked_by`) e a origem do convite (`invited_by`). Há convites privados e a RPC `my_organizations()`. O cookie `kg-org` é só uma preferência. Contas existentes intactas. |
| D-3 | Papéis granulares, equipas e perfil parceiro, sem dependência rígida de enums.                     | `role_catalog` com códigos de **texto**, mais `teams`, `team_members`, `role_assignments` e `private.has_role(text)`. O âmbito `parceiro` existe no catálogo, mas a sua atribuição é recusada até ao G3.                     |
| D-4 | Anexos privados; upload externo bloqueado sem validação segura.                                    | `account_documents` guarda **só o registo**. A restrição `storage_object_key is null` impede qualquer ficheiro. O Storage continua desligado (`config.toml`).                                                                |
| D-5 | Rotas existentes preservadas; «MY KILVORA» como designação.                                        | As rotas novas ficam sob `/cliente/*` e `/interno/admin/*`. Nenhuma rota é renomeada. A marca «MY KILVORA» aparece na navegação.                                                                                             |

### 1.1 Registo de decisões ratificadas (G1.INT)

Ratificadas no encerramento G1.INT (2026-12-16) com as evidências 732/732 (Vitest), 477/477 (pgTAP), 23/23 (GraphQL/REST) e 9/9 (E2E). Os identificadores DP não existiam antes deste registo: cada um corresponde a uma decisão implementada e testada, rastreável à secção indicada.

| ID        | Decisão                                                                                                                              | Referência   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| DP-G1-01  | Domínio de suporte independente; os pedidos comerciais (`tickets`) mantêm-se (D-1).                                                  | §1, §3       |
| DP-G1-02  | Várias organizações por utilizador, com convites, revogação e reentrada só por novo convite (D-2).                                   | §2.2         |
| DP-G1-03  | Organização activa resolvida no servidor (`my_organizations()`); o cookie `kg-org` é só preferência e cada RPC revalida.             | §2.2         |
| DP-G1-04  | Papéis granulares em catálogo de texto, equipas e âmbito parceiro inactivo até ao G3 (D-3).                                          | §2, §6.7–6.8 |
| DP-G1-05  | Documentos só como registo, sem ficheiros nem Storage (D-4).                                                                         | §2, §6.4     |
| DP-G1-06  | Rotas existentes preservadas; «MY KILVORA» é designação de interface (D-5).                                                          | §3           |
| DP-G1-07  | Catálogo, subscrições e decisões de capacidade sintéticos, sem cobrança nem efeito comercial automático.                             | §2.2, §6.5   |
| DP-G1-08  | Convites entregues in-app pelo e-mail verificado do JWT, sem envio de e-mail.                                                        | §2.2, §6.1   |
| DP-G1-09  | Notificações derivadas dos eventos (sem duplicação), só in-app.                                                                      | §2.2, §6.6   |
| DP-G1-10  | Tabelas novas só em `private`, acesso só por RPC SECURITY DEFINER (`portal_definer`), sem políticas novas para a API.                | §2, §2.1     |
| DP-G1R-01 | O membro vê só os pedidos que criou; o titular vê todos os da organização.                                                           | §2, §2.2     |
| DP-G1R-02 | Autorização expressa binária, só pelo titular (`set_member_ticket_access`), auditada e reposta na revogação, saída e reentrada.      | §2.2, §6.3   |
| DP-G1R-03 | Pedidos de ampliação legíveis só pelo titular e pelo admin; a interface não os pede para membros.                                    | §2.2         |
| DP-G1R-04 | RPCs voláteis expostas como `Mutation` no GraphQL aceites por paridade com `/rest/v1/rpc` (mesmas guardas); nenhuma em `Query`.      | §2.1, §5     |
| DP-G1R-05 | Colunas novas de `account_members` legíveis pela API só nas linhas do próprio (desenho M3 mantido, sem alterar as evidências G1–G8). | §2.1         |
| DP-G1R-06 | Tipos BD gerados pela CLI; argumentos anuláveis via `nullableArg`, opcionais omitidos.                                               | §3, §6.11    |
| DP-G1R-07 | Reversão alojada preparada (`…hosted.down.sql`, `SET LOCAL ROLE`), não executada; aplicação alojada da M5 exige autorização própria. | §5, §7       |
| DP-G1R-08 | E2E em instância isolada própria; a instância pgTAP fica sem arranque D13 (BS-0).                                                    | §5           |
| DP-G1R-09 | Utilitários usados por Server Components não vivem em módulos `"use client"` (`_lib/control-classes.ts`).                            | §5           |
| DP-G1R-10 | Avisos `Date.now()` em pré-renderização tratados como seguimento técnico, não bloqueante.                                            | §6.12        |

As decisões do G2 (DP-G2-01…15, Service Desk) estão registadas em [`kg-g2-service-desk.md`](kg-g2-service-desk.md) §1. Também concretizam a limitação 6.7: os papéis granulares passam a autorizar as RPCs do suporte.

### 1.2 Política temporária de publicação controlada (G1.MERGE)

A integração Git da Vercel publica automaticamente cada commit em `main` (ramo de produção). Para que a integração do G1 não publique código que depende da M5 antes de esta ser aplicada no Supabase alojado, `vercel.json` define:

| Branch               | `git.deploymentEnabled` | Efeito                                        |
| -------------------- | ----------------------- | --------------------------------------------- |
| `main`               | `false`                 | Sem deploy automático de produção após merge. |
| `feat/g1-my-kilvora` | `false`                 | Sem Preview da branch de integração G1.       |

- As restantes branches mantêm o comportamento por omissão (Preview automático).
- Enquanto vigorar, a produção só muda por deploy ou promoção manual, explicitamente autorizados; o site público continua a servir o último deploy de produção.
- Levantamento: remover `"main": false` (por PR) só depois de aplicar a M5 no alojado com backup e reversão preparada (G1.H) e de autorizar a publicação.

## 2. Modelo de dados (M5)

Alterações a objectos existentes (aditivas no efeito; nenhum dado é alterado):

- **`public.account_members`:**
  - Colunas novas: `revoked_at`, `revoked_by`, `invited_by` e `can_view_all_tickets` (G1.R; por omissão `false`).
  - Restrições novas: coerência da revogação; o titular nunca é revogado.
  - O índice «um titular por conta» mantém-se.
- **`private.is_account_member` / `is_account_owner`:**
  - Passam a ignorar associações revogadas.
  - O dono continua a ser `portal_guard`.
  - **A revogação tem efeito global:** RLS de pedidos, mensagens, eventos e contas, e todas as RPCs.
- **Visibilidade de pedidos do cliente (G1.R):**
  - Auxiliar novo `private.can_view_account_ticket(conta, requerente)`, de dono `portal_guard`. Exige uma associação activa de cliente activo **e** uma de três condições: ser titular, ter autorização expressa (`can_view_all_tickets`) ou ser o requerente do pedido.
  - `private.can_view_ticket` (M2) e o corpo da política `api_tickets_select` (M3) passam a usar este auxiliar. O nome e a contagem de 12 políticas mantêm-se.
  - **Efeito:** o membro vê só os pedidos que criou, com as mensagens, os eventos e as notificações respectivos. O titular vê todos os pedidos da organização.
- **`private.audit_log`:** a lista de `entity_type` é alargada.

Tabelas novas, todas em `private`, com RLS e **sem privilégios para os papéis da API**:

| Tabela                  | Conteúdo                                                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `account_invitations`   | Convites por e-mail normalizado. Papel `membro`; validade de 7 dias; um pendente por (conta, e-mail).                              |
| `role_catalog`          | Papéis em texto: `sd_n1`–`sd_n4`, `sd_manager`, `sd_admin`, `commercial_admin`, `security_owner` (interno) e `partner` (parceiro). |
| `teams`, `team_members` | Equipas por produto (`hcm`, `core`, `pos`, `websites`, `geral`) e membros internos.                                                |
| `role_assignments`      | Papel granular, opcionalmente por equipa. Um activo por (utilizador, papel, equipa). Sem auto-atribuição.                          |
| `service_catalog`       | Catálogo **sintético**: 5 exemplos, com `check (synthetic)`.                                                                       |
| `account_subscriptions` | Subscrições **sintéticas** (capacidade total e em uso). Uma aberta por (conta, serviço).                                           |
| `capacity_requests`     | Pedidos de ampliação, ligados a um pedido comercial. Um pendente por subscrição.                                                   |
| `account_documents`     | Registo de documentos com visibilidade `organizacao` ou `titular`. Nunca têm ficheiro (D-4).                                       |
| `notification_reads`    | Marcas de leitura (global ou por pedido). As notificações em si são **derivadas**, não duplicadas.                                 |

Auxiliares novos:

- `private.jwt_email()` (invoker): devolve o e-mail verificado do JWT. Os convites são entregues por este e-mail.
- `private.has_role(text)` (dono `portal_guard`): `is_staff()` (com `aal2`) e um papel activo de âmbito interno.
- `private.require_client()`: exige um cliente activo; caso contrário, recusa com `42501 not_a_client`.

### 2.1 Superfície

- **Tabelas e políticas:**
  - Nenhuma política nova para `anon` ou `authenticated`: continuam **12**. Só o corpo de `api_tickets_select` muda.
  - Nenhuma tabela nova é exposta.
  - As colunas novas de `account_members` são legíveis pela API, como as restantes, por causa do SELECT de tabela da M3. A RLS limita-as às linhas do próprio; o admin vê todas.
- **RPCs:** 32 funções `public`, todas com:
  - `SECURITY DEFINER`, dono `portal_definer`, `search_path=''`;
  - EXECUTE só para `authenticated`; nenhum para PUBLIC, anon ou service_role.
- **Lista de RPCs:**
  - **Cliente:**
    - `my_organizations`, `create_organization`;
    - `account_members_overview`, `account_invitations_overview`;
    - `invite_account_member`, `revoke_account_invitation`, `my_account_invitations`;
    - `accept_account_invitation`, `decline_account_invitation`, `remove_account_member`;
    - `set_member_ticket_access` (só o titular; G1.R);
    - `create_account_ticket`;
    - `service_catalog_list`, `account_subscriptions_list`;
    - `request_capacity_increase`, `account_capacity_requests`;
    - `account_documents_list`, `my_notifications`, `mark_notifications_read`.
  - **Administração (admin com `aal2`):**
    - `role_catalog_list` (também disponível ao pessoal com `aal2`);
    - `admin_create_team`, `admin_set_team_member`;
    - `admin_grant_role_assignment`, `admin_revoke_role_assignment`;
    - `admin_teams_overview`, `admin_staff_directory`, `admin_role_assignments_list`;
    - `admin_upsert_subscription`, `admin_capacity_requests`, `admin_decide_capacity_request`;
    - `admin_register_document`, `admin_withdraw_document`.
- **GraphQL (D08):** delta verificado localmente (§5).
  - Nenhuma RPC da M5 nem auxiliar aparece em `Query`.
  - As 17 RPCs voláteis de retorno escalar aparecem em `Mutation`, tal como as da M2. São a mesma função de `/rest/v1/rpc`, com as mesmas guardas.
  - As 10 tabelas privadas não existem no GraphQL.

### 2.2 Regras relevantes

- **Organização activa:**
  - É resolvida no servidor (`getActiveOrganization`) a partir de `my_organizations()` e do cookie `kg-org`.
  - O cookie é httpOnly, `SameSite=Lax`, `path=/cliente` e `Secure` fora do loopback HTTP.
  - Um valor forjado, de outra pessoa ou revogado é ignorado.
  - Cada RPC volta a validar a associação. O selector só grava o cookie depois de confirmar a escolha na base.
- **Associações revogadas:**
  - A política M3 `api_account_members_select` continua a devolver ao próprio as suas linhas revogadas, agora com `revoked_at` (só as do próprio).
  - Por isso, a aplicação **nunca** lê associações pela API: usa sempre `my_organizations()`.
  - A política não foi alterada, para não invalidar as evidências G1–G8.
- **Convites:**
  - Só o titular convida, e só para o papel `membro`.
  - Não há auto-convite.
  - O convite expirado fecha-se quando é feito um novo.
  - A reactivação de um membro revogado só acontece com um novo convite aceite.
  - **Não é enviado nenhum e-mail:** o convite aparece no MY KILVORA da sessão com o e-mail convidado.
- **Saída e remoção:**
  - O membro pode sair.
  - O titular remove outros membros.
  - O titular não sai (`titular_cannot_leave`). Não há transferência de titularidade no G1.
- **Pedidos comerciais (G1.R):**
  - O membro vê só os pedidos que criou.
  - O titular pode autorizá-lo expressamente a ver todos os pedidos da organização, em `/cliente/organizacao` (`set_member_ticket_access`, auditado).
  - A autorização repõe-se a `false` na revogação, na saída e na reentrada por novo convite.
  - A regra aplica-se em todo o lado: API, GraphQL, mensagens, eventos, estados, notificações e marcação de leitura.
  - `create_account_ticket` cria o pedido numa organização explícita, com as mesmas regras e limites de `create_ticket` (M2).
  - `create_ticket` mantém-se e também respeita a revogação.
- **Ampliação de capacidade:**
  - Só o titular pede, sobre uma subscrição activa, sempre com um total superior ao actual.
  - Só o titular, ou o admin, lista os pedidos de ampliação (G1.R), porque cada um é um pedido comercial do titular. A página Serviços nem os pede para um membro.
  - O pedido cria um pedido comercial `pedido_generico`, sem estrutura duplicada.
  - A decisão do admin **só é registada: não altera a subscrição**, porque não há efeito comercial automático.
- **Notificações:**
  - São derivadas das mensagens da equipa e das mudanças de estado ou reaberturas visíveis ao cliente, só nos pedidos que o utilizador pode ver.
  - O evento `message_added` não é contado duas vezes.
  - Não há e-mail, push nem WhatsApp.

## 3. Aplicação

| Camada         | Ficheiros                                                                                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domínio        | `src/domain/portal/my-kilvora.ts` (validação fiel à M5; `chooseActiveOrganization`) e `errors.ts` (+30 motivos, em pt-AO e pt-BR)                                                                         |
| Serviços       | `src/services/portal/my-kilvora.ts`, `my-kilvora-admin.ts`, `active-organization.ts` e `outcome.ts`. `client-portal.ts` foi adaptado à organização activa.                                                |
| Server Actions | `src/app/cliente/my-kilvora-actions.ts` e `src/app/interno/my-kilvora-admin-actions.ts`. Ordem: interruptor → DAL → organização activa → serviço → RPC.                                                   |
| Interface      | `/cliente` (resumo e selector), `/cliente/organizacao`, `/cliente/servicos`, `/cliente/documentos`, `/cliente/notificacoes`, `/cliente/suporte`, `/interno/admin/equipas` e `/interno/admin/organizacoes` |
| Conteúdo       | `src/content/my-kilvora.ts`, em pt-AO e pt-BR, provisório («Em validação»). Os dados sintéticos são sempre assinalados.                                                                                   |
| Tipos          | `src/lib/supabase/database.types.ts`, **regenerado** (G1.R) com a CLI a partir da instância com M1–M5. Os argumentos SQL anuláveis passam por `nullableArg` (`outcome.ts`); os opcionais são omitidos.    |

## 4. Cobertura CP01–07

| CP   | Âmbito (Plano Director v3.0)                             | G1                                                                                                                                                                                                                              | Estado                       |
| ---- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| CP01 | Organização e utilizadores: acesso só por vínculo válido | Várias organizações, convites, aceitação e recusa, revogação, saída, selector validado no servidor. A revogação é efectiva em toda a RLS e em todas as RPCs. O membro vê só os seus pedidos, salvo autorização expressa (G1.R). | **Coberto (MVP)**            |
| CP02 | Produtos e serviços                                      | Catálogo sintético e subscrições da organização                                                                                                                                                                                 | **Coberto (sintético)**      |
| CP03 | Pedidos comerciais sem duplicação                        | Pedidos existentes mantidos, agora por organização activa. A ampliação reutiliza o pedido comercial.                                                                                                                            | **Coberto**                  |
| CP04 | Subscrição e capacidade                                  | Licenças ocupadas e disponíveis (sintéticas); pedido de ampliação; decisão do admin registada                                                                                                                                   | **Coberto (sintético)**      |
| CP05 | Suporte                                                  | Só uma página de orientação. Não existe domínio de suporte.                                                                                                                                                                     | **Preparado → G2**           |
| CP06 | Documentos                                               | Registo privado com visibilidade organização ou titular; registo e retirada pelo admin. **Sem ficheiros.**                                                                                                                      | **Parcial (D-4)**            |
| CP07 | Notificações                                             | Derivadas dos eventos, por ler e lidas, sem duplicação. Só na aplicação.                                                                                                                                                        | **Coberto (MVP, só in-app)** |

## 5. Validação local

Todas as validações correram só em instâncias locais descartáveis, com dados sintéticos. A instância principal não foi usada, nem em leitura.

- **pgTAP:** 477/477 em `kilvora_e2e_m4` (M1–M5, sem arranque D13).
  - M1: 42. M2: 143. M3: 77. M4: 51. M5: 164.
  - A secção V da M5 (G1.R) cobre a visibilidade do membro: pedidos, eventos, mensagens, cancelamento e notificações; a autorização só pelo titular (nunca o próprio, outra organização, pessoal, anon ou a API directa); a auditoria; a reposição na reentrada; e os pedidos de ampliação só para o titular.
  - Com a M5 revertida, as suítes M1–M4 dão 313/313.
- **Reversões:**
  - Local, [`…down.sql`](../../supabase/rollback/20261215120000_kg_g1_foundation.down.sql): ciclo reversão → 313 → reaplicação → 477.
  - Alojada, [`…hosted.down.sql`](../../supabase/rollback/20261215120000_kg_g1_foundation.hosted.down.sql): **preparada, não executada em nenhum ambiente alojado**. Usa `SET LOCAL ROLE` para `portal_definer`/`portal_guard` e verifica antes do COMMIT que os dados fora do âmbito não mudaram.
    - Exercitada localmente sem dados: 313/313 depois.
    - Exercitada com dados sintéticos G1, numa transacção revertida: apagou só a associação revogada, manteve o titular e o membro autorizado e repôs a restrição da auditoria como NOT VALID.
    - Limite: localmente o postgres é superutilizador, por isso a falta de privilégios do postgres alojado só é reproduzida pelo desenho (`SET LOCAL ROLE`), não por teste.
- **GraphQL/REST (delta G1–G8 da M5):** [`e2e-portal-g1/graphql/m5-graphql-delta.sql`](../../e2e-portal-g1/graphql/m5-graphql-delta.sql), em `kilvora_e2e_gql` (`pg_graphql` 1.6.2, M1–M5, dados sintéticos da A6, tudo em ROLLBACK): **23/23 PASS**.
  - Controlo positivo: uma função com EXECUTE aparece no GraphQL.
  - Nenhuma RPC da M5 nem auxiliar aparece em `Query` (148 sondas).
  - 17 RPCs voláteis de retorno escalar aparecem em `Mutation`. É a mesma superfície da `/rest/v1/rpc`, como já acontecia na M2 (ver `portal-m3-app.md` §9.8). A paridade foi verificada: outra organização, o próprio membro, o cliente em RPCs de administração e o admin `aal1` recebem a mesma recusa neutra, e o estado fica inalterado.
  - As 10 tabelas privadas não existem.
  - Em `account_members`, só as linhas do próprio são visíveis.
  - Pela GraphQL, o membro vê só o seu pedido, também por `nodeId`, eventos e mensagens. Passa a ver todos com autorização expressa e nada depois de revogado.
  - O isolamento AO/BR mantém-se.
  - `anon` não tem tabelas nem RPCs. O admin `aal1` não vê pedidos.
  - A REST usa os mesmos papéis e claims que a pgTAP simula (`set role` + `request.jwt.claims`).
- **E2E G1:** [`e2e-portal-g1/my-kilvora.spec.ts`](../../e2e-portal-g1/my-kilvora.spec.ts), em `kilvora_e2e_m4h` (M1–M5, preparada com `e2e-portal-a4/prepare.ts`): **9/9 PASS**.
  - Cenários: várias organizações; convite; visibilidade G1.R com autorização e retirada; cookie forjado; ampliação (titular sim, membro sem formulário nem erro); documentos (2 contra 1, sem ficheiros); notificações; equipas e papéis (parceiro recusado na RPC, operador com 404); revogação.
  - O portal desligado (cenário 9) é coberto pelos testes dos layouts `/cliente` e `/interno`, que dão 404 em todas as rotas novas.
  - Executar: `npm.cmd run test:e2e:portal:g1`, com `E2E_PORTAL_RUN=1`, `E2E_ISOLATED_PROJECT_ID`, `E2E_ISOLATED_API_URL` e `E2E_A4_FIXTURES`.
- **Defeitos encontrados e corrigidos na G1.R:**
  1. Os membros viam todos os pedidos da organização. Passaram a ver só os próprios ou os expressamente autorizados.
  2. A página Serviços falharia para membros depois da restrição dos pedidos de ampliação. O serviço passou a não os pedir para membros.
  3. `/interno/admin/organizacoes` falhava ao abrir, porque chamava a função de cliente `controlClasses()` num Server Component. A função passou para um módulo partilhado, `_lib/control-classes.ts`. Uma verificação estática não encontrou mais casos.
- **CI** (`.github/workflows/ci.yml`): 5 migrações e `Files=5, Tests=477`. As verificações de catálogo correram localmente em M1–M5 sem erros.
- **Vitest e restantes verificações:** ver o portão final no relatório G1.R (`npm run verify`).

## 6. Limitações declaradas

1. **Convites sem e-mail:** o convidado tem de ter conta e entrar com o e-mail convidado.
2. **Titularidade:** não há transferência de titularidade nem vários titulares.
3. **Visibilidade de pedidos:** a autorização é binária, por membro: os próprios ou todos. Não há autorização por pedido nem por tipo; isso fica para o domínio de suporte (G2).
4. **Documentos:** só registo, sem download. O Storage privado e a validação de anexos estão por decidir (D-4).
5. **Catálogo, subscrições e decisões são sintéticos:** não há cobrança, facturação, licenças reais nem integração com HCM, Core ou POS.
6. **Notificações:** só in-app; sem e-mail, push nem WhatsApp.
7. **Papéis granulares:** `has_role` já existe, mas **nenhuma RPC o usa ainda** para autorizar. A aplicação dos papéis granulares chega com o G2.
8. **Âmbito parceiro:** está no catálogo, mas inactivo, e a interface nem o oferece. A identidade de parceiro é tratada no G3.
9. **Contrato de `create_account_ticket`:** usa `require_user` e não `require_client`, tal como `create_ticket`. Na prática, só clientes membros passam a guarda.
10. **Limpeza E2E principal:** `e2e-portal/sql/cleanup.sql` falha de forma segura se houver dados G1 nas contas sintéticas da instância principal. Os E2E do G1 correm numa instância isolada própria e não precisam dela.
11. **Tipos gerados:** a CLI tipa como obrigatórios os argumentos SQL anuláveis e como não-nulas as colunas de `RETURNS TABLE`. Os serviços usam `nullableArg` ou omitem os opcionais, e os tipos de domínio mantêm `string | null`.
12. **Avisos `Date.now()` em pré-renderização** nas rotas `/cliente/*` (no `next start`): também aparecem em rotas que a G1 não alterou (`/cliente/pedidos/[id]`) e não afectam o funcionamento. Ficam como seguimento técnico.

## 7. Caminho mínimo para disponibilizar o Client Portal

Cada passo exige autorização própria:

1. **Revisão e integração:** branch e PR. A CI tem de passar com 477 testes pgTAP.
2. **E2E A3–A6 no ambiente alojado:** a pendência real do KG-B00. **Concluído no G1.H (§8 e §8.1).**
3. **Aplicar a M5 no Supabase alojado** (feito na homologação no G1.H; falta só no Supabase definitivo, se for outro projecto):
   - janela própria;
   - cópia de segurança;
   - reversão alojada preparada (`…hosted.down.sql`);
   - regeneração dos tipos a partir do alojado.
   - Se a `pg_graphql` for activada no alojado, repetir o delta GraphQL.
4. **Decisões de produto:** SMTP (D09) para a autenticação, e a política de convites por e-mail, que pode ficar para mais tarde.
5. **Activação:** `NEXT_PUBLIC_PORTAL_ENABLED` num ambiente de pré-produção e, só depois de validado, em Produção.

## 8. Homologação alojada (G1.H, 2026-12-16)

Ambiente: Supabase de homologação `kxuxsmsqlbjpiccugquq` (plano Free) e Preview da branch `homologacao` (`2178d68`). Production, `"main": false` e os restantes projectos não foram alterados.

| Etapa              | Resultado                                                                                                                                                                                                                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Isolamento         | Production sem variáveis nem referências Supabase (HTML e bundles); `/cliente/*` e `/interno/*` com 404. Só o Preview `homologacao` aponta para o projecto de homologação.                                                                                                                                                                                         |
| Cópia de segurança | `supabase db dump` (papéis, esquema, dados) fora da plataforma, com `SHA256SUMS`. Guardada fora do repositório, no perfil do proprietário.                                                                                                                                                                                                                         |
| Restauro           | Instância local descartável: contagens estruturais e linhas de todas as tabelas iguais ao alojado. Ajustes necessários: papéis e esquema como superutilizador; pertenças `portal_*` de `postgres` (INHERIT false, SET true); tabelas `storage` vazias omitidas.                                                                                                    |
| Reversão           | Na cópia restaurada, como `postgres` não superutilizador: M5 → `…hosted.down.sql` → M5. A reversão devolve exactamente o estado pré-M5 (15/23 funções, 50 políticas), com dados intactos.                                                                                                                                                                          |
| M5                 | `db push` aplicou só `20261215120000`: 47/27 funções, 82 políticas; utilizador existente intacto; `pg_graphql` ausente. Tipos gerados do alojado iguais aos versionados (só formatação).                                                                                                                                                                           |
| Preview            | `homologacao` → `2178d68`, deploy Vercel `success`. CSP, `X-Frame-Options: DENY`, HSTS e `noindex` confirmados.                                                                                                                                                                                                                                                    |
| E2E alojado        | **11/11** (`e2e-portal-hosted/`, `playwright.portal-hosted.config.ts`): Auth e cookies (Secure, Lax), credenciais erradas, várias organizações, convite e aceitação, autorização G1.R, cookie forjado, ampliações só do titular, isolamento API/RPC (PT404), GraphQL sem dados, consola recusada a clientes, revogação de membro, cabeçalhos e Production isolada. |
| Limpeza            | Procedimento derivado de `e2e-portal/sql/cleanup.sql`, alargado às tabelas M5, ensaiado com `ROLLBACK` e executado: 12 utilizadores e 16 organizações sintéticos removidos; utilizador existente preservado. Resíduo imutável: 34 linhas de `audit_log` (ids e domínio `e2e.example.test`, sem e-mails nem nomes).                                                 |

**Fora deste passe, por serem irreversíveis no alojado** (ambos resolvidos depois no G1.H.FINAL, §8.1):

- **Arranque D13 (A4/A5 e G1-05..08 do lado da equipa):** `private.system_bootstrap` é imutável e o perfil do admin fica preso por `ON DELETE RESTRICT`. Um admin sintético consumiria o D13 da homologação de forma definitiva. Exige decisão: primeiro admin real (procedimento `supabase/ops`) ou aceitação expressa de um admin sintético permanente.
- **Pedidos:** eventos e mensagens são imutáveis; pedidos sintéticos ficariam como resíduo permanente. A lógica está provada localmente (pgTAP 477, E2E A3 e G1).

**SMTP (D09):** os E2E alojados criam utilizadores já confirmados e não precisam de SMTP. O SMTP da homologação (Mailtrap Sandbox) só serve para testes; o fornecedor definitivo continua por decidir.

**Domínio:** `kilvoragroup.com` **não está registado** (NXDOMAIN no registo `.com`; RDAP 404, com controlo positivo). Não há DNS a corrigir: o domínio tem de ser adquirido, o que exige decisão e despesa.

### 8.1 G1.H.FINAL — decisões e procedimento D13 alojado

O proprietário aprovou conjuntamente **DP-G1HF-01 a DP-G1HF-10** (2026-12-16). O texto individual de cada DP não foi transcrito para este repositório; o âmbito aprovado é:

- primeiro administrador **institucional e permanente**, com MFA TOTP obrigatório;
- recuperação administrativa, revogação de privilégios e preservação do histórico;
- arranque D13 só com autorização específica, por ser irreversível;
- testes internos A4/A5 e pendências administrativas G1 automatizados no alojado, reutilizando as evidências anteriores;
- Production bloqueada, `"main": false`, sem investimento e sem tocar em HCM, Core, POS ou Simulador.

**Procedimento D13 no alojado.** Os scripts `supabase/ops` usam comandos do psql; no alojado correm pela CLI (`db query --remote`) com o e-mail já substituído e sem `\set`/`\echo`. A lógica é a mesma.

1. Fase A (`bootstrap_admin_1_provision.sql`) pelo operador: provisionamento de arranque, válido 72 h.
2. Convite pelo Dashboard (Authentication → Users → Invite user), para que o perfil seja classificado `interno` (F2).
3. A pessoa abre o convite e define a palavra-passe pelo fluxo de recuperação do portal. O callback `/cliente/auth/confirmar` não aceita `type=invite`.
4. Inscrição TOTP: a página `/interno/mfa` só serve staff com papel e a fase B exige TOTP verificado antes do papel. Por isso a pessoa usa `supabase/ops/bootstrap_admin_mfa_enroll.ts` no seu terminal: só chave publishable, palavra-passe sem eco, segredo apenas no terminal dela.
5. Fase B (`bootstrap_admin_2_grant.sql`) pelo operador: papel `admin`, `system_bootstrap` e auditoria numa só transacção.

**Recuperação administrativa:**

- **Palavra-passe:** fluxo de recuperação do portal (e-mail; na homologação, Mailtrap Sandbox).
- **TOTP perdido:** o proprietário remove o factor no Dashboard (Authentication → Users → utilizador → MFA). Com o papel já atribuído, a pessoa volta a inscrever-se em `/interno/mfa`.
- **Segundo admin:** recomendado logo após o arranque, pela consola (`admin_provision_staff` + `grant_role`). Não existe segundo arranque, e `last_admin` (PT409) impede revogar ou suspender o único admin activo.

**Revogação e histórico:** `revoke_role` e `admin_set_profile_status` (por outro admin) marcam `revoked_at`/estado, sem apagar. `audit_log`, `system_bootstrap`, eventos, mensagens e notas são imutáveis, e os perfis referenciados ficam protegidos por `ON DELETE RESTRICT`. O pessoal sintético dos testes fica, por isso, **permanente, mas inerte**: papéis revogados e perfil suspenso.

**Execução (2026-12-16):** a fase A foi executada no alojado para um primeiro endereço. Antes de qualquer convite, o proprietário autorizou a mudança de endereço. O provisionamento pendente anterior foi removido com auditoria (`bootstrap_provision_replaced`, sem e-mail), porque `cancelled_by` exige um perfil e ainda não há admin. Na mesma transacção, com guardas, ensaio prévio com `ROLLBACK` e verificação final, correu a fase A para o endereço definitivo, válida até 2026-12-19 11:10 UTC. O endereço é provisório: a transferência futura para uma conta institucional faz-se com um segundo admin e a revogação deste, sem tocar no histórico.

**D13 concluído (2026-12-16):** convite pelo Dashboard (perfil `interno`, provisionamento consumido), confirmação do e-mail, palavra-passe pelo fluxo de recuperação PKCE e TOTP inscrito pela própria pessoa com `bootstrap_admin_mfa_enroll.ts`. A primeira versão da ferramenta corrompia texto colado no terminal do VS Code (marcadores de colagem), o que deu `invalid_credentials`; a captura em modo raw corrigiu-o. A fase B foi ensaiada com `ROLLBACK` e depois executada: `system_bootstrap` = 1, um admin activo, TOTP verificado e auditoria `bootstrap_admin_granted`. Production e `"main": false` ficaram inalterados.

**A4/A5 e G1 administrativo no alojado (2026-12-16).** Correu num único passe no Preview `homologacao` (`2178d68`) com o Supabase de homologação, usando apenas a chave publishable. Ferramentas: `e2e-portal-hosted/admin.spec.ts`, que adapta X-01..X-16 a partir das suites locais A4, A5 e G1, e `prepare-staff.ts`. Actores sintéticos:

- um admin de teste, a quem o admin institucional deu o papel pela consola;
- um operador, provisionado pelo admin de teste (com aal2) e convidado por API, o que o classifica como `interno` (F2);
- um cliente;
- três pedidos.

Resultado: **15/16 automatizados** verdes, numa só execução; **X-16 confirmado por BD/API**. O X-16 falhou só pela asserção (a RPC `void` devolve 204, não 200); a acção foi aplicada e a asserção corrigida. As verificações restantes do X-16 foram feitas sem repetir o passe, que não é idempotente:

- leitura na base: o operador tem os dois papéis `operador` revogados (`revoked_at`), perfil suspenso e TOTP; o cliente está suspenso;
- API: os dois ficam sem pedidos e recebem 403 `not_a_…` nas organizações.

Coberto:

- **Acesso:** sem sessão, o pedido vai para a página de entrada; o cliente não acede à consola.
- **Base de dados:** com aal1 nega a atribuição; o operador sem MFA fica bloqueado na UI e na API (PT404) e inscreve o TOTP pela UI, com o código errado recusado.
- **Trabalho do operador no pedido:** transições com evidência obrigatória, mensagem e nota.
- **Isolamento:** o operador não vê o T2 nem administra (UI e RPC); o admin vê tudo.
- **Lado do cliente:** vê o progresso e a mensagem «Equipa KILVORA», nunca notas, evidência ou ids; recebe a notificação «Nova» e marca-a como lida.
- **Ciclo do pedido:** o cliente cancela e o admin reabre, com motivo obrigatório.
- **Gestão de papéis e perfis:** revogar o papel retira a atribuição do pedido; suspender bloqueia e reactivar repõe; auto-protecção (`self_revoke_forbidden`, `self_status_change_forbidden`).
- **Provisionamento:** registo, duplicado recusado, cancelamento e resposta neutra.
- **Organização do cliente:** subscrição sintética, pedido de ampliação do titular e decisão do admin; documento registado («Ficheiro indisponível»).
- **Equipas e papéis granulares:** equipa, membro, papel `sd_n1`, `partner` recusado (`role_scope_unavailable`) e revogação.
- **Auditoria:** completa, com filtro `user_role`.

Resíduo sintético permanente e inerte (imutabilidade e `ON DELETE RESTRICT`): 3 utilizadores `e2e-g1hf-*@e2e.example.test`, uma organização, 3 pedidos, uma subscrição e um registo documental sem ficheiro, uma equipa e um papel granular revogado.

**Lote 3 — revogação (2026-12-16).** O admin institucional retirou o papel ao admin de teste e suspendeu-o pela consola; o proprietário revogou a chave secreta `g1hf_e2e` e o segredo de bypass da Vercel. Confirmação técnica:

- Leitura na base:
  - o admin de teste está suspenso, com 0 papéis activos;
  - há 1 admin activo, o institucional (`interno`/`activo`/`admin`);
  - `system_bootstrap` = 1;
  - nenhum perfil sintético está activo;
  - a auditoria tem 79 linhas, mais 2 da revogação.
- Pedidos HTTP com as chaves revogadas, sem imprimir valores:
  - a chave secreta recebe 401 no Auth admin e no REST;
  - o bypass já não abre o Preview (302 para o login Vercel, como sem bypass).
- Limpeza local: valores de `.env.local` esvaziados (ficam só os nomes); apagados os fixtures sintéticos, o carregador de ambiente, os registos de Auth temporários e os resultados Playwright alojados.

## 8.2 Encerramento do G1.H (2026-12-16)

**Decisão: GO — G1.H encerrado e ratificado pelo proprietário (G1.H.INT, 2026-12-16).**

O proprietário aprovou conjuntamente **DP-HF-01 a DP-HF-10**. O texto individual de cada DP não foi transcrito para este repositório. O âmbito aprovado:

- ratificar o G1.H;
- integrar em `main` a documentação, os testes alojados (`e2e-portal-hosted/`, `playwright.portal-hosted.config.ts`) e a ferramenta MFA (`supabase/ops/bootstrap_admin_mfa_enroll.ts`);
- fazê-lo por branch dedicada com deploy automático bloqueado, CI obrigatória e squash merge;
- sem novos testes, deploys, migrações alojadas nem gastos;
- preservar `"main": false`, Production, a homologação e o admin institucional.

| Requisito                          | Estado                                                                |
| ---------------------------------- | --------------------------------------------------------------------- |
| Isolamento de Production           | Confirmado; portal com 404 em Production; `"main": false` mantido     |
| Backup, restauro e reversão        | Verificados (§8)                                                      |
| M5 na homologação                  | Aplicada; tipos iguais aos versionados                                |
| E2E do cliente no alojado          | 11/11                                                                 |
| D13 — primeiro admin institucional | Concluído, com TOTP e recuperação documentada                         |
| A4/A5 + G1 administrativo alojado  | 15/16 automatizados; X-16 confirmado por BD/API                       |
| Privilégios e chaves temporárias   | Revogados e confirmados; credenciais locais limpas                    |
| Dados sintéticos                   | Inertes (nenhum perfil activo); resíduo imutável documentado          |
| Gastos                             | Nenhum (Supabase Free, Vercel sem alterações pagas, Mailtrap Sandbox) |

## 8.3 Caminho mínimo para o G1.P (publicação do portal)

Cada passo exige autorização própria. A ordem é a recomendada:

1. **Segundo admin real** pela consola (provisionar → convite pelo Dashboard → TOTP em `/interno/mfa` → «Dar papel»). Elimina o ponto único de falha (`last_admin`).
2. **Chaves legadas** `anon`/`service_role` desactivadas no Supabase, depois de confirmar que nada as usa (a aplicação usa só publishable/secret).
3. **Segunda cópia do backup**, num suporte distinto do perfil local, com verificação `SHA256SUMS`.
4. **Domínio:** registar `kilvoragroup.com` (com despesa) e, só depois, configurar o DNS e associá-lo à Vercel.
5. **SMTP definitivo (D09):** escolher o fornecedor, verificar o domínio (SPF/DKIM/DMARC) e substituir o Mailtrap Sandbox. Depende do passo 4.
6. **Ambiente definitivo:** decidir se a homologação passa a produção ou se se cria um projecto próprio (neste caso, repetir a M5 com backup e reversão e um novo D13).
7. **Activação:** retirar `"main": false` do `vercel.json` (PR próprio), definir as variáveis Supabase e `NEXT_PUBLIC_PORTAL_ENABLED` em Production, fazer um deploy autorizado e um teste de fumo.

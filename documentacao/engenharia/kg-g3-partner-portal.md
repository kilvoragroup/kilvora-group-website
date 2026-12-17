# KILVORA PARTNER PORTAL — G3 (KG-B04: PP01–PP04 e PP08) e R-G3-01

**Estado:** G3.INT — implementado e validado **localmente** em instâncias Supabase descartáveis e isoladas (pgTAP `kilvora_e2e_m4` sem arranque D13; E2E `kilvora_e2e_m4h`; GraphQL `kilvora_e2e_gql` em ROLLBACK), só com dados sintéticos, e integrado em `main` por PR squash com deploy automático bloqueado (`vercel.json`: `"main": false`). **Sem deploy nem migração alojada da M7.** A homologação alojada (G3.H) exige autorização própria.
**Base:** `main` em `a97c033` (G1, G2 e G2.H encerrados).
**Fontes:** `Docs/KILVORA_Ecossistema_Plano_Director_v3.docx` (KG-B04 — Partner Portal núcleo: PP01–PP04 e PP08; rota reservada `/parceiro`; testes de conflito de carteira, transições, acesso cruzado e revogação) e §8 de [`kg-g2-service-desk.md`](kg-g2-service-desk.md) (R-G3-01…04).
**Fontes de verdade técnicas:** [`supabase/migrations/20261219120000_kg_g3_partner_portal.sql`](../../supabase/migrations/20261219120000_kg_g3_partner_portal.sql) (M7), [`supabase/rollback/20261219120000_kg_g3_partner_portal.down.sql`](../../supabase/rollback/20261219120000_kg_g3_partner_portal.down.sql) e [`supabase/tests/database/m7_kg_g3.test.sql`](../../supabase/tests/database/m7_kg_g3.test.sql). Se este documento divergir delas, prevalecem a migração e os testes.

## 1. Decisões

### 1.1 DP-G3-01…39

| ID                  | Estado                                                       |
| ------------------- | ------------------------------------------------------------ |
| DP-G3-01 … DP-G3-25 | Aprovadas pelo titular (G3); texto original por fornecer     |
| DP-G3-26 … DP-G3-39 | Aprovadas pelo titular (G3.INT); texto original por fornecer |

Os textos individuais **não foram fornecidos** e não existem no repositório nem em `Docs/`. Não lhes é atribuído conteúdo nem correspondência com as escolhas da §1.2. **Pendência documental:** juntar os textos originais a este documento; se algum divergir da implementação, prevalece o texto original e a implementação é revista no G3.INT.

### 1.2 Escolhas técnicas da implementação (não são textos DP)

Derivadas do âmbito do pedido G3 e do Plano Director (KG-B04), sem novos enums e reutilizando a fundação G1/G2.

| ID   | Escolha                                                                                                                                                                                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-01 | O parceiro é uma **conta individual** já existente (perfil `cliente`, activo) com um registo `pt_partners` aprovado centralmente. A aprovação concede a atribuição M5 `partner` (âmbito `parceiro`), que a cessação revoga. O admin M5 continua a recusar conceder `partner` fora deste fluxo. |
| T-02 | Estados do parceiro: pendente → activo ⇄ suspenso → cessado (terminal); pendente → recusado (nova candidatura só 24 h depois). Acesso comercial = estado activo **e** papel `partner` activo (fail-closed).                                                                                    |
| T-03 | Pessoal comercial = `admin` ou atribuição `commercial_admin` (catálogo M5), sempre com `aal2`. Sem papel comercial → PT404 neutro.                                                                                                                                                             |
| T-04 | NDA e contrato só como **metadados** (tipo, versão, referência, vigência, estado). Assinatura nunca presumida: aprovação exige confirmação explícita. Segregação: quem regista não aprova. Uma versão aprovada substitui a anterior do mesmo tipo.                                             |
| T-05 | Portões documentais: aprovação/reactivação do parceiro e criação de oportunidades exigem NDA vigente; criação, submissão e aprovação de propostas exigem contrato vigente.                                                                                                                     |
| T-06 | Deduplicação por país + nome normalizado (minúsculas, sem acentos nem pontuação) **ou** NIF/CNPJ normalizado. Duplicado na própria carteira → devolve o existente; noutra carteira → conflito registado **sem revelar o detentor**.                                                            |
| T-07 | Conflitos decididos pelo pessoal comercial: **mantido** (fica com o detentor) ou **transferido** (prospecto passa ao requerente; o trabalho aberto do anterior detentor nesse prospecto é cancelado; ganhos e histórico mantêm-se). Motivo obrigatório; decisão final.                         |
| T-08 | Oportunidade: identificada → qualificada → em negociação → ganha; perdida/cancelada a qualquer momento aberto, com motivo. Ganha exige proposta aprovada. Uma oportunidade aberta por prospecto e produto; moeda pelo país (AOA/BRL).                                                          |
| T-09 | Preçário oficial em versões imutáveis por serviço e moeda. O parceiro só lê; as linhas de proposta levam serviço e quantidade e usam sempre o preço em vigor. Preço substituído → `price_outdated` na submissão e na aprovação.                                                                |
| T-10 | Proposta: rascunho → submetida → aprovada/recusada; cancelável pelo parceiro com motivo. Aprovação central; quem criou não decide. Submeter coloca a oportunidade em negociação.                                                                                                               |
| T-11 | Cessação (PP08) em cascata e atómica: cancela oportunidades e propostas abertas, liberta a carteira, anula conflitos (do requerente e sobre a carteira), revoga o contrato e o papel `partner`. Nada se apaga; histórico append-only (`pt_events`) e auditoria.                                |
| T-12 | Prospectos libertados podem ser atribuídos centralmente a um parceiro activo (com motivo).                                                                                                                                                                                                     |
| T-13 | Parceiros operam com `aal1`, como os clientes, só em ambiente local e de homologação. **MFA (TOTP) de parceiro é obrigatório antes de qualquer piloto** (requisito R-G3-05, §5).                                                                                                               |
| T-14 | R-G3-01: `admin_set_team_active` (admin, `aal2`, motivo 3–300) recusa desactivar com membros activos, atribuições activas, serviço de suporte que a use por omissão ou pedidos de suporte abertos; reactivação simétrica; histórico próprio (`team_status_changes`) e auditoria.               |

## 2. Modelo de dados (M7)

### 2.1 Superfície

- **Tabelas (todas em `private`, RLS activa, sem privilégios para `anon`/`authenticated`/`service_role`):** `pt_partners`, `pt_agreements`, `pt_prospects`, `pt_conflicts`, `pt_opportunities`, `pt_price_list`, `pt_proposals`, `pt_proposal_lines`, `pt_events` (append-only) e `team_status_changes` (append-only). Políticas para papéis da API continuam **12** (nenhuma tabela nova na REST/GraphQL).
- **RPCs (`public`, SECURITY DEFINER, dono `portal_definer`, `search_path` vazio, EXECUTE só `authenticated`):** 29 `pt_*` (15 do parceiro, 14 comerciais) e `admin_set_team_active`.
- **Auxiliares (`portal_guard`, boolean):** `pt_is_commercial`, `pt_owns_partner`, `pt_is_active_partner`, `pt_is_partner`, `pt_can_view`, `pt_prospect_taken`.
- **Internas (`portal_definer`, invoker, sem EXECUTE da API):** `pt_require_partner`, `pt_require_commercial`, `pt_add_event`, `pt_agreement_valid`, `pt_cancel_open_work`, `pt_conflict_target`, `pt_recalc_proposal`, `pt_prices_current`.
- **Aditivo noutras tabelas:** lista de entidades de `audit_log` alargada (`partner`, `pt_*`); 3 políticas `portal_definer_*_pt` em `role_assignments`, limitadas ao papel `partner` e ao pessoal comercial. `pg_default_acl` inalterado.

### 2.2 Regras relevantes

- **Defesa em profundidade:** mesmo dentro das RPCs, a RLS de `portal_definer` limita linhas ao parceiro activo titular ou ao pessoal comercial (provado nos testes I2/I3).
- **Integridade fora das RPCs:** gatilhos impedem alterar colunas imutáveis, sair de estados terminais, apagar histórico e alterar linhas de propostas que já não estão em rascunho; versões de preço imutáveis.
- **Auditoria:** sem nomes, empresas, motivos nem referências de documentos (teste U2); decisões comerciais com `aal2` (U3).
- **Erros:** PT404 neutro para inexistente/sem acesso; motivos fechados traduzidos em `src/domain/portal/errors.ts` (teste que lê a M7 e garante o mapeamento de todos os motivos). `self_review_forbidden` usa PT422, como na M6.

## 3. Aplicação

- **Domínio:** [`src/domain/portal/partner.ts`](../../src/domain/portal/partner.ts) — validação espelho das RPCs (a base é a autoridade), normalização de empresa/NIF, montantes com até 2 casas.
- **Serviços:** [`src/services/portal/partner.ts`](../../src/services/portal/partner.ts) (parceiro) e [`partner-admin.ts`](../../src/services/portal/partner-admin.ts) (comercial e R-G3-01). PT404 nas leituras → `null`.
- **Partner Portal (`/parceiro`, rota do Plano Director):** início (candidatura, estado, indicadores, pedidos em conflito), carteira, oportunidades e detalhe, proposta, preçário e documentos. Layout com interruptor do portal (404) e `noindex`; proxy, `route-guard` e `robots.txt` (`Disallow: /parceiro/`) alargados. DAL: `requireClient`; a base decide o acesso de parceiro.
- **Consola comercial (`/interno/parceiros`):** lista por estado, ficha (decisão, documentos com segregação e assinatura explícita, suspensão/reactivação/cessação, carteira, oportunidades, propostas, histórico), conflitos e atribuição de prospectos libertados, fila e decisão de propostas, preçário. DAL: `requireConsoleStaff` (aal2); papel comercial decidido pela base.
- **R-G3-01:** formulário de desactivação/reactivação com motivo em `/interno/admin/equipas` (só admin).
- **Identidade visual:** a mesma da G1/G2 (tokens semânticos, `ActionForm`, aviso «Em validação», anexos bloqueados sempre indicados). Conteúdos pt-AO/pt-BR em [`src/content/partner.ts`](../../src/content/partner.ts), estado `provisorio`.

## 4. Validação local (G3)

### 4.1 Evidências

| Verificação                                            | Resultado                                                                                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Ensaio da M7 em transacção revertida + autoverificação | PASS                                                                                                                                 |
| Ciclo M7 up → down → up (`kilvora_e2e_m4`)             | PASS; após o `down` nenhum objecto M7 resta e a lista de auditoria volta à M6                                                        |
| pgTAP M1–M6 após o `down`                              | 655/655                                                                                                                              |
| pgTAP M1–M7 após o `up`                                | 794/794 (m7: 139); M1/M2/M4 só com listas de expectativa alargadas condicionalmente à M7                                             |
| Verificações de catálogo da CI                         | PASS (0 SECURITY DEFINER fora dos papéis, 0 sem `search_path`, 0 EXECUTE indevido, 8 tabelas FORCE)                                  |
| Tipos BD regenerados (M1–M7)                           | só adições                                                                                                                           |
| Portão global `npm run verify`                         | PASS: tipos, lint, formatação, Vitest 856/856 (53 ficheiros; base G2 797), build com as rotas `/parceiro/*` e `/interno/parceiros/*` |

A CI foi actualizada para 7 migrações, histórico até `20261219120000` e `Files=7, Tests=794`.

### 4.1.1 Evidências G3.INT

| Verificação                                                                                                                                                                    | Resultado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E2E local do Partner Portal ([`e2e-portal-g3/`](../../e2e-portal-g3/), `npm run test:e2e:portal:g3`, instância `kilvora_e2e_m4h` com M1–M7 e D13)                              | **7/7 PASS**: G3-01 candidatura pendente sem acesso comercial e anexos bloqueados; G3-02 NDA e contrato como metadados, segregação (sem formulário para quem registou; recusa `self_review_forbidden` na API), assinatura nunca presumida, aprovação central; G3-03 preço oficial publicado, carteira, oportunidade, proposta só com serviço e quantidade (linha ao preço oficial), submissão; G3-04 conflito sem revelar o detentor, isolamento parceiro/parceiro, parceiro/cliente e pessoal sem papel comercial (interface e API); G3-05 conflito mantido e proposta aprovada; G3-06 cessação revoga o acesso de imediato e preserva o histórico; G3-07 R-G3-01 só admin aal2, motivo obrigatório, histórico `false,true` |
| Delta GraphQL da M7 ([`e2e-portal-g3/graphql/m7-graphql-delta.sql`](../../e2e-portal-g3/graphql/m7-graphql-delta.sql), `kilvora_e2e_gql`, M6+M7 na mesma transacção, ROLLBACK) | **24/24 PASS**: inventário (30 RPCs; Mutation só com 18 voláteis escalares, Query só com 4 estáveis escalares; 8 RPCs TABLE, incluindo `pt_price_list`, e 19 auxiliares privadas ausentes); 10 tabelas ausentes (leitura e `insertInto…`); anon sem RPCs; MFA (comercial e admin `aal1` recusados); permissões (pessoal sem papel comercial, parceiro e cliente recusados); isolamento parceiro/parceiro sem fuga; conflito sem revelar o detentor e resolução só pelo comercial `aal2`; preços (argumento de preço inexistente, linha ao preço oficial, versões imutáveis, `price_outdated`); cessação revoga papel e contrato e retira leitura e escrita; R-G3-01 com dependências e motivo                                |
| Instâncias após a validação                                                                                                                                                    | `kilvora_e2e_gql` inalterada (ROLLBACK); `kilvora_e2e_m4h` com M7 aplicada por `psql` e resíduo sintético inerte; `kilvora_e2e_m4` BS-0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

Nota GraphQL: o `pg_graphql` exige todos os argumentos sem valor por omissão (por exemplo `p_expected_version`); a app usa só `/rest/v1/rpc`, sem impacto.

### 4.2 Matriz de cobertura

| Requisito  | Âmbito                                                                     | Base (M7)                                                                | pgTAP (m7)                              | Aplicação                                                                               |
| ---------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------- | --------------------------------------------------------------------------------------- |
| PP01       | Registo, aprovação central, recusa, nova candidatura, estados              | `pt_apply`, `pt_admin_decide_partner`, `pt_admin_set_partner_status`     | P1–P21, X1–X5                           | `/parceiro`, `/interno/parceiros/[id]`                                                  |
| PP02       | NDA e contrato como metadados; segregação; assinatura explícita            | `pt_admin_register/decide/revoke_agreement`, `pt_my_agreements`          | A1–A7, S10                              | `/parceiro/documentos`, ficha comercial                                                 |
| PP03       | Carteira, deduplicação, conflitos, oportunidades e transições              | `pt_register_prospect`, `pt_admin_resolve_conflict`, `pt_*_opportunity*` | R1–R11, O1–O12, K1–K7, X13, X15–X16     | `/parceiro/carteira`, `/parceiro/oportunidades`, `/interno/parceiros/conflitos`         |
| PP04       | Preçário oficial só leitura; propostas; aprovação central                  | `pt_price_list`, `pt_admin_publish_price`, `pt_*_proposal*`              | Q1–Q27                                  | `/parceiro/propostas/[id]`, `/interno/parceiros/propostas`, `/interno/parceiros/precos` |
| PP08       | Cessação em cascata, revogação do papel, histórico preservado              | `pt_admin_set_partner_status('cessado')`                                 | X6–X14                                  | ficha comercial                                                                         |
| Isolamento | Parceiro/parceiro, parceiro/cliente, staff sem papel comercial, anon, aal1 | RLS `portal_definer` + RPCs                                              | I1–I6, P6, P8, P9, S5, O9, Q13, Q20, X7 | PT404 → «não encontrado» neutro; E2E G3-04; GQL GQ8–GQ14                                |
| R-G3-01    | Desactivação/reactivação de equipas                                        | `admin_set_team_active`, `team_status_changes`                           | T1–T10                                  | `/interno/admin/equipas`                                                                |
| Auditoria  | Sem dados pessoais/texto livre; aal2 nas decisões                          | `write_audit`                                                            | U1–U4                                   | —                                                                                       |
| G1/G2      | Preservação                                                                | sem alteração de objectos M1–M6 (só aditivo)                             | m1–m6 655/655; P16, T8                  | —                                                                                       |

## 5. Limitações declaradas

1. **DP-G3-01…39 sem texto:** registadas como aprovadas; a correspondência com a implementação fica por confirmar (§1.1).
2. **MFA de parceiro (R-G3-05, obrigatório antes do piloto):** hoje os parceiros usam `aal1` (como clientes). Nenhum piloto nem publicação do Partner Portal sem exigir TOTP (`aal2`) a parceiros activos nas RPCs `pt_*` de parceiro e na interface `/parceiro/*`, com testes pgTAP, E2E e GraphQL correspondentes.
3. **Anexos bloqueados:** NDA e contratos só como metadados; sem Storage nem upload (R-G3-02).
4. **Sem notificações de parceiro:** estados e decisões vêem-se no portal; sem e-mail, push ou WhatsApp.
5. **Preçário sem fonte homologada:** valores publicados pelo pessoal comercial; nenhum preço real foi carregado. Sem descontos, impostos nem condições comerciais (fora do âmbito).
6. **Partilha da conta:** um parceiro é uma conta individual; equipas de parceiro (vários utilizadores por parceiro) não estão no âmbito.
7. **Reversão:** o `down` local remove todos os objectos M7; atribuições `partner` e estados de equipas alterados ficam como dados inertes. A variante alojada (`…hosted.down.sql`) fica para o G3.H, ensaiada numa cópia restaurada.
8. **Sem homologação alojada:** E2E local (7/7) e delta GraphQL (24/24) executados no G3.INT; a M7 não foi aplicada no alojado.
9. **PP05–PP07** (comissões, biblioteca/formação, demonstração) não implementados (KG-B05).

## 6. Integração (G3.INT) e caminho para a homologação (G3.H)

G3.INT: E2E local 7/7 e delta GraphQL 24/24 (§4.1.1), branch `feat/g3-partner-portal` (deploy automático bloqueado em `vercel.json`), PR com CI (Verify + Database 794) e squash merge em `main`, sem deployment.

G3.H (autorização própria):

1. Fornecer os textos DP-G3-01…39 e confirmar a correspondência com a §1.2.
2. Backup do alojado com SHA256, restauro isolado e ensaio da reversão alojada (`…hosted.down.sql`, a criar) numa cópia restaurada.
3. M7 só no Supabase de homologação; Preview `homologacao`; E2E G3 alojado sintético; revogação de actores, chaves e bypass.
4. Desactivar a equipa sintética do G2.H com `admin_set_team_active` (R-G3-01), já disponível após a M7 alojada.
5. R-G3-05 (MFA de parceiro) implementado antes de qualquer piloto.

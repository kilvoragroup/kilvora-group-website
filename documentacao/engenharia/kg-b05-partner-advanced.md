# KG-B05 — Partner Portal avançado (PP05–PP07) e MFA obrigatório de parceiros (R-G3-05)

**Estado:** implementado e validado **só localmente, com dados sintéticos** (2026-12-17), sobre `main` `41df159`. Sem commit, push, deploy nem alterações na cloud. Migração M8 `20261221120000` **não** aplicada no alojado. Production intocada (`"main": false`).

## 1. Decisões

### 1.1 DP-G3-71…100

Aprovadas conjuntamente pelo proprietário. **Os textos originais não foram fornecidos**: não foram inventados. A implementação segue o pedido KG-B05 e o Plano Director v3 §05:

- PP05 — «Regra versionada e cálculo demonstrativo; sem pagamento automático».
- PP06 — «Materiais externos aprovados; sem documentos restritos».
- PP07 — «Dados sintéticos e pedidos próprios».
- P05 — comissões por regra versionada com valores fictícios, biblioteca aprovada, formação, suporte e referência a demo sintética; sem pagamentos, assinatura real ou publicação externa.

Os textos DP-G3-71…100 têm de ser confrontados com a implementação antes da integração.

### 1.2 Escolhas técnicas (não são textos DP)

| #    | Escolha                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-01 | Prefixo `pb_` para todos os objectos da M8: a superfície `pt_*` da M7 fica intacta (29 RPCs, reversão M7 inalterada).                                                                                                                                                                                                                                                                                                               |
| B-02 | **R-G3-05:** `private.pt_is_active_partner` passa a exigir `aal2`; o corpo da M7 passa a `private.pb_is_entitled_partner`. Bloqueia de uma só vez todas as RPCs `pt_*`/`pb_*` de parceiro e as políticas RLS. Com `aal1` só ficam a candidatura, `pb_mfa_status` e `pb_request_mfa_recovery`. A interface redirecciona para `/parceiro/mfa` (portão `requirePartnerSession` e Server Actions).                                      |
| B-03 | Recuperação controlada: pedido do parceiro (aal1) → decisão do **admin aal2** → remoção do factor pela ferramenta `supabase/ops/partner_mfa_reset.ts` (API Admin do Auth, chave secreta temporária) que confirma **zero factores** → `pb_admin_complete_mfa_recovery`. Revogação: o admin abre uma reposição já aprovada (`pb_admin_revoke_partner_mfa`). A base não lê o esquema `auth` (privilégios do `postgres` local/alojado). |
| B-04 | Comissão = valor líquido elegível da proposta aprovada (total sem impostos); por linha, a regra mais específica (serviço > produto > genérica) e o maior escalão ≤ valor líquido; linhas sem regra → 0 %. Gatilho cria a comissão «por apurar» quando a proposta é aprovada.                                                                                                                                                        |
| B-05 | Estados `por_apurar → apurada → aprovada`, `anulada` a partir de qualquer estado não anulado. Quem prepara (rascunho de regras, apuramento, material) **não aprova** (`segregation_required`). Valor só visível ao parceiro depois de apurado. Sem tabelas nem RPCs de pagamento.                                                                                                                                                   |
| B-06 | Regras por moeda (AOA e BRL independentes), versionadas: um rascunho e um conjunto em vigor por moeda; aprovar substitui o anterior. Valores **fictícios** até aprovação comercial.                                                                                                                                                                                                                                                 |
| B-07 | Biblioteca: só ligações `https` externas, ≤ 500 caracteres, nunca `/storage/v1/`; segmentação por produto e perfil (`todos` / `com_contrato`); cursos com perguntas (2–6 opções), nota mínima e conclusão registada. Sem certificação oficial.                                                                                                                                                                                      |
| B-08 | Demonstrações: pedido próprio (produto, oportunidade própria aberta opcional, data ≤ 1 ano, máx. 10 em aberto); agendamento só em ambientes **sintéticos** (`synthetic = true` obrigatório) autorizados por admin; a ligação do ambiente só aparece com a demonstração agendada.                                                                                                                                                    |
| B-09 | Suporte: `pb_open_support` usa `sd_create_ticket` do G2 na organização de que o parceiro é **titular** (nunca escolhida no formulário); `pb_support_links` liga o pedido ao parceiro; cada parceiro só vê os seus.                                                                                                                                                                                                                  |
| B-10 | Cessação (gatilho): cancela demonstrações e reposições de MFA em aberto; comissões, formação e histórico ficam preservados (inacessíveis ao parceiro cessado).                                                                                                                                                                                                                                                                      |
| B-11 | Motivos de erro próprios da M8 para evitar colisões de texto: `segregation_required`, `reason_length`, `invalid_material_kind`, `invalid_env_code`, `invalid_env_name`, `invalid_tier_min`, entre outros (lista em `src/domain/portal/errors.ts`).                                                                                                                                                                                  |

## 2. Modelo de dados (M8)

- 10 tabelas privadas com RLS e sem privilégios para os papéis da API: `pb_mfa_recoveries`, `pb_rule_sets`, `pb_rule_lines`, `pb_commissions`, `pb_materials`, `pb_quiz_questions`, `pb_training`, `pb_demo_envs`, `pb_demos`, `pb_support_links`.
- 38 RPCs `public.pb_*` (`SECURITY DEFINER`, dono `portal_definer`, `search_path ''`, `EXECUTE` só para `authenticated`); 4 funções internas; 2 gatilhos; `pb_is_entitled_partner` (dono `portal_guard`).
- Listas de `audit_log.entity_type` e `pt_events.entity` alargadas. Políticas para os papéis da API continuam em 12.
- Reversão local: `supabase/rollback/20261221120000_kg_b05_partner_advanced.down.sql` (repõe o corpo M7 de `pt_is_active_partner`; listas M7 com `NOT VALID` se houver registos). A variante alojada será preparada e ensaiada na homologação.

## 2.1 Confidencialidade comercial (adenda do proprietário, 2026-12-17)

A regra de comissão dos revendedores é **informação comercial reservada**. O valor real (comunicado pelo proprietário) **não está no código, nos testes nem nesta documentação**: só entra na base pela consola, como regra versionada aprovada.

| Camada          | Protecção                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website público | Sem percentagens, margens nem condições financeiras em HTML, bundles, metadados SEO, `sitemap` ou catálogo. Guarda automática: `src/content/commercial-confidentiality.test.ts` falha se um ficheiro público associar uma percentagem a comissões, margens ou revenda. `/parceiro/*` e `/interno/*` fora do `robots`. A página pública do programa de parceiros (benefícios e candidatura, sem condições) fica para o bloco que a incluir, com textos aprovados. |
| Partner Portal  | `pb_my_commission_terms` devolve as regras **aprovadas** só ao parceiro activo, com `aal2` e **contrato válido** (sem contrato: `contract_required`; sem MFA, cliente ou cessado: «não encontrado» neutro; anónimo sem `EXECUTE`). RLS de `pb_rule_sets`/`pb_rule_lines` com a mesma condição. Comissões: só as próprias (`pb_my_commissions`). Aviso «Informação comercial reservada» na página.                                                                |
| Control Center  | Regras geridas em `/interno/parceiros/comissoes`: versionadas por moeda, só `admin`/`commercial_admin` com `aal2`, segregação preparação/aprovação, auditoria de criação, linhas acrescentadas/removidas e aprovação (`audit_log`, só admin).                                                                                                                                                                                                                    |
| REST e GraphQL  | Mesmas RPCs: pgTAP C10–C15 e delta GraphQL GQ16b (aal1, cliente e anónimo recusados; anónimo não vê a função).                                                                                                                                                                                                                                                                                                                                                   |

## 3. Aplicação

- Domínio `src/domain/portal/partner-b05.ts`; serviços `src/services/portal/partner-b05.ts`; textos `src/content/partner-b05.ts` (pt-AO/pt-BR, «Em validação»).
- Parceiro: `/parceiro/mfa`, `/parceiro/comissoes`, `/parceiro/biblioteca`, `/parceiro/formacao/[id]`, `/parceiro/demonstracoes`, `/parceiro/suporte`; portão MFA aplicado também às 7 páginas G3.
- Consola: `/interno/parceiros/comissoes`, `/biblioteca`, `/demonstracoes`, `/mfa` (esta só admin).
- `MfaPanel` aceita acções próprias (parceiro); `ActionForm` aceita `datetime-local`.

## 4. Validação local

| Evidência                                                                           | Resultado                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pgTAP (`kilvora_e2e_m4`, BS-0, M1–M8 por `psql`)                                    | **880/880** (m8: 86; m1/m2/m4/m7 actualizados para a superfície cumulativa e parceiros `aal2`)                                                                                                                                                                                                                                                                                                                                          |
| Reversão local M8                                                                   | **PASS** up → down → up (M7 139/139 após a reversão; M8 80/80 após reaplicar)                                                                                                                                                                                                                                                                                                                                                           |
| E2E local (`e2e-portal-g3/`, `kilvora_e2e_m4h` com M8 por `psql`)                   | **11/11 em duas execuções consecutivas** (4,5 e 4,2 min): G3-01…07 adaptados ao MFA obrigatório + B05-01 comissões/segregação/**confidencialidade comercial** (condições só ao parceiro com contrato e aal2, anónimo recusado, página inicial sem termos comerciais), B05-02 biblioteca/curso/Storage recusado, B05-03 demonstração sintética e suporte G2 isolados, B05-04 reposição do MFA. Intermitência G3-02 corrigida (ver §5.8). |
| Ferramenta `partner_mfa_reset.ts` (local)                                           | **PASS**: pedido aprovado → `executado`, 0 factores restantes, 1 registo de auditoria                                                                                                                                                                                                                                                                                                                                                   |
| Delta GraphQL M8 (`e2e-portal-b05/graphql/m8-graphql-delta.sql`, `kilvora_e2e_gql`) | **22/22** em ROLLBACK: exposição (38 RPCs, 10 tabelas, auxiliares, anon), MFA aal1/aal2, permissões, segregação, visibilidade própria, Storage recusado, isolamento de demonstrações, cessação                                                                                                                                                                                                                                          |

## 5. Limitações e bloqueios

1. Textos DP-G3-71…100 por fornecer.
2. Sem preçário nem regras de comissão reais: só valores fictícios até aprovação comercial. Sem pagamentos nem reconhecimento de dívida.
3. Anexos continuam bloqueados (biblioteca só com ligações externas).
4. A execução da reposição do MFA exige uma chave secreta temporária e um admin com TOTP (operação manual auditada).
5. `pg_graphql` trata todos os argumentos como obrigatórios: RPCs com argumentos opcionais (`null`) só são chamáveis pela `/rest/v1/rpc` (a app). Não é uma falha de segurança.
6. Notificações a parceiros e certificação oficial fora do âmbito.
7. Reversão alojada: `supabase/rollback/20261221120000_kg_b05_partner_advanced.hosted.down.sql` (compatível com `supabase db query`; `SET LOCAL ROLE` por dono; verificação de dados fora do âmbito antes do COMMIT). Ensaiada numa cópia restaurada do alojado (ver §6).
8. Intermitência E2E G3-02 (decisão de documento recusada com «Alguns dados não são válidos»): depois de uma submissão recusada, a reposição assíncrona do formulário pelo React podia apagar as escolhas seguintes e o alerta antigo ficava visível. Corrigido no teste: recarregar a página após a recusa e confirmar os valores antes de submeter. Validado em duas execuções completas.

## 6. Homologação KG-B05.H (Supabase `kxuxsmsqlbjpiccugquq`)

### 6.1 Backup, restauro e reversão (bloco A) — PASS

- **Backup pré-M8** (fora do repositório): `C:\Users\FSCS\Kilvora_Backups\website-homologacao\20261217-pre-M8\` (`roles.sql`, `schema.sql`, `data.sql`, `SHA256SUMS` verificados); 0 objectos `pb_` no alojado.
- **Restauro isolado** (`kilvora_b05h_restore`, depois parada; restaurado como `supabase_admin` local, com `postgres` membro dos papéis `portal_*` com `SET`): impressão digital idêntica à do alojado pós-M7 (125/72 funções `public`/`private`, 154 políticas, 15 utilizadores, 2 parceiros). Diferenças de versão do Auth local: 3 blocos `auth.*` sem colunas locais omitidos (1 linha de `one_time_tokens`; 0 nas restantes); Storage vazio (0 linhas).
- **Ensaio** como `postgres` (não superutilizador): M8 (163/79 funções, 182 políticas) → reversão alojada → estado pré-M8 exacto (incluindo o corpo de `pt_is_active_partner`) → segunda reversão recusada pela guarda → M8 reaplicada (impressão igual). **Não executada no alojado.**

### 6.2 Integração e migração (blocos B e C) — PASS

- **KG-B05.INT:** PR #26 (`feat/kgb05-partner-advanced`, deploy automático bloqueado), CI «Verify» e «Database» verdes (o workflow passou a exigir M1→M8 e pgTAP 880); squash merge em `main` `7f27cf3`, sem deployment.
- **M8 no alojado:** `supabase db push --remote` (dry-run prévio: só `20261221120000` pendente; destino `kxuxsmsqlbjpiccugquq`). Impressão digital só de leitura igual à do ensaio: 163/79 funções, 182 políticas, 38 RPCs `pb_*`, 10 tabelas `pb_*` com RLS, 0 `EXECUTE` anónimos, `pg_graphql` ausente.
- **Preview:** `homologacao` `3001b16` → `7f27cf3` (fast-forward, sem force); protegida (302 sem bypass). Production: 404 em `/cliente`, `/parceiro`, `/parceiro/comissoes`, `/interno/parceiros`.
- **Nota operacional:** na CLI v3, `supabase db push`/`db query` sem `--remote` visa a instância local principal; usar sempre `--remote` (e `--read-only` nas consultas).

### 6.3 E2E alojado (bloco D) — 9/9 PASS

Spec `e2e-portal-hosted/g3-partner-portal.spec.ts` (prefixo `E2E_HOSTED_PREFIX=b5h`): H3-01…07 com MFA obrigatório dos parceiros (inscrição TOTP na interface; bloqueio `aal1` na API) + HB5-01 (comissão demonstrativa, segregação, condições só ao parceiro com contrato e `aal2`; parceiro sem contrato, `aal1`, cliente e anónimo recusados; página inicial sem termos comerciais) + HB5-02 (reposição do MFA pedida com `aal1`, decidida só pelo admin). Regras de teste com valores **fictícios** (10 %), nunca a regra comercial reservada.

- **Resultado:** 9/9 à primeira (3,7 min) na Preview `homologacao` em `7f27cf3`, sem correcções. Actores sintéticos `b5h`: `ta` (admin por atribuição do admin institucional, TOTP), `com` (operador + `commercial_admin`, provisionado pelo `ta`, TOTP), parceiros `pa`/`pb` (TOTP inscrito no teste) e cliente `cl`.

### 6.4 Limpeza e revogações (blocos E e F) — PASS

- **Automática** (`g3-admin.ts cleanup`): parceiros `B5H` cessados; papéis revogados; `com`, `pa`, `pb`, `cl` suspensos; 0 provisionamentos `b5h` pendentes; M8 intacta (38 RPCs).
- **Humana (Sessão 3):** admin institucional revogou `admin` e suspendeu `e2e-b5h-ta`; proprietário eliminou a chave `b5h_e2e` e revogou o bypass Vercel. Confirmado: API Auth 401 com a chave antiga; Preview 302 com o bypass antigo; 0 papéis `b5h` activos; **1 único admin activo** (institucional); Production 404 em `/parceiro`.
- **Local:** chaves temporárias esvaziadas em `.env.local`; fixtures e scripts temporários apagados.

### 6.5 Resíduo sintético inerte (homologação)

Sem RPC de eliminação, por desenho (histórico e auditoria imutáveis):

- 1 conjunto de regras de comissão **sintético** aprovado (AOA, taxa **fictícia** de 10 %, criado por `com`, aprovado por `ta`) — não é a regra comercial reservada e **não pode ser promovido para produção**;
- 1 comissão demonstrativa aprovada; 1 pedido de reposição de MFA recusado;
- 2 parceiros `B5H` cessados, com acordos, prospecto, oportunidade, proposta, histórico e auditoria;
- factores TOTP de utilizadores suspensos;
- herdado do G3.H: 1 preço sintético `hcm_starter`/AOA.

Antes de qualquer piloto: o preçário real e a regra comercial real são carregados por versão nova aprovada no Control Center; num Supabase de produção distinto, nenhum destes resíduos existe.

### 6.6 Encerramento

KG-B05.H **encerrado (GO)**. DP-G3-121…126 aprovadas, textos por fornecer (não inventados). Piloto do Partner Portal continua dependente de preçário real, regra comercial real carregada pela administração e textos DP.

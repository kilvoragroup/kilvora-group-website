# WC.INT-HCM — Integração comercial, DEMO e avaliação do Kilvora HCM

Estado: WC.FINAL — consolidado na branch `feat/wc-comercial` com o bloco WC-COMERCIAL (`wc-comercial.md`). DP-INT-01…28 aprovadas; **textos originais por fornecer** (não inventados). Integração remota e acesso autónomo **bloqueados** por O-6, RS-2 e RI-8 (textos por fornecer).

## 1. Âmbito entregue

| Requisito                        | Implementação                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formulário DEMO                  | `/cliente/demonstracao` (MY KILVORA, organização activa). A página HCM e o simulador ligam-lhe quando o portal está activo; sem portal mantém o `mailto:` aprovado. Percurso simplificado (WC.FINAL): sem sessão → entrada com regresso ao formulário; país e colaboradores pré-preenchidos (organização activa ou simulador, só listas fechadas); mensagem opcional (vazia → resumo factual do próprio pedido, sem alterar a M9) |
| Gestão na consola comercial      | `/interno/comercial` (lista, filtro por estado, resumo das avaliações, estado da integração) e `/interno/comercial/[id]` (aprovar, agendar, reagendar com motivo, realizar, recusar, cancelar; versão optimista; histórico)                                                                                                                                                                                                       |
| Acompanhamento no MY KILVORA     | Painel «Acompanhamento comercial» em `/cliente/pedidos/[id]` (estado e agendamento da DEMO, simulação enviada, histórico), com a visibilidade do G1.R (`can_view_account_ticket`)                                                                                                                                                                                                                                                 |
| Avaliação (CSAT)                 | Produto, demonstração e atendimento (1–5) + comentário; uma por pedido; só o requerente; DEMO realizada ou proposta enviada/aceite/concluída (padrão `sd_surveys` da M6)                                                                                                                                                                                                                                                          |
| Simulação → proposta             | Botão «Pedir proposta no MY KILVORA» no simulador; o URL só leva escolhas de listas fechadas; `/cliente/proposta` e a Server Action **recalculam** com o catálogo central; a base valida estrutura e coerência (`first_year = renewal + one_off`). Indisponível com o preçário oculto (Production)                                                                                                                                |
| Contrato `integracao-demo-1`     | `src/lib/integrations/hcm-demo/` — contrato Zod estrito, HMAC-SHA256 sobre forma canónica, nonce, janela de 300 s, idempotência por `referência:vN`, validação de pedido e resposta, tratamento de indisponibilidade                                                                                                                                                                                                              |
| Implementação simulada           | `simulated-server.ts` (em memória, só local/testes): verificação HMAC, replay, expiração, idempotência (mesmo corpo → mesma resposta; outro corpo → 409), modos `down`/`rate_limited`/`hang`/`reject`                                                                                                                                                                                                                             |
| Ligação ao ambiente DEMO         | `config.ts`: `https://kilvora-hcm-demo.onrender.com/app` **preparado, não activado**; `isHcmDemoIntegrationEnabled()` é sempre `false` (uma variável de ambiente não a activa); nenhum pedido de rede é feito                                                                                                                                                                                                                     |
| Confidencialidade e G1–G3/KG-B05 | Sem alterações às políticas dos pedidos G1 nem às RPCs M5–M8; nenhuma condição de parceiro no fluxo; guarda `commercial-confidentiality.test.ts` mantida                                                                                                                                                                                                                                                                          |
| Capturas e conteúdos aprovados   | Reutiliza o catálogo v3.1 e a galeria do WC-HCM. Verificado em WC.FINAL: `Docs/` não tem capturas do HCM (a única imagem do pptx e as duas do PDF são o logótipo); a galeria mantém o aviso, sem imagens inventadas e sem bloquear a integração                                                                                                                                                                                   |
| Fusos AO/BR (WC.FINAL)           | A base guarda UTC (`timestamptz`). A consola introduz o agendamento na hora local do país da DEMO (Luanda, UTC+1; Brasília, UTC−3) e o servidor converte para UTC (`zonedLocalToUtc`, via `Intl`); consola e MY KILVORA apresentam no mesmo fuso, com a indicação «hora de Luanda»/«hora de Brasília»                                                                                                                             |

## 2. Migração M9 `20261223120000_wc_int_hcm_demo.sql` (aditiva)

- 4 tabelas `private.wc_*` (DEMO, simulação, avaliação, eventos append-only), RLS activa, sem privilégios para os papéis da API (continuam 12 políticas).
- 8 RPCs `wc_*` SECURITY DEFINER (dono `portal_definer`, `search_path ''`, EXECUTE só `authenticated`); sem RPC anónima (C9/F2).
- O pedido G1 (`create_account_ticket`, tipos `acesso_demo`/`informacoes_hcm`) é o envelope: referência `KG-AAAA-NNNNNN`, limites 5/h e 10 abertos, histórico e consolas existentes. Não há mecanismo paralelo de pedidos.
- Consola: `pt_require_commercial()` (admin ou `commercial_admin`, aal2). O pessoal comercial não ganha leitura dos pedidos G1: referência, conta e requerente ficam copiados (imutáveis) em `wc_demos`.
- Gatilho `wc_on_ticket_closed`: cancelamento/recusa do pedido G1 cancela a DEMO aberta (evento `sistema`).
- Auditoria (`write_audit`) sem dados pessoais nem texto livre; `audit_log_entity_type_valid` alargado com `wc_demo`, `wc_simulation`, `wc_feedback`.
- Reversão local: `supabase/rollback/20261223120000_wc_int_hcm_demo.down.sql` (repõe a lista de auditoria da M8, `NOT VALID` se já houver linhas `wc_`). Ensaio up → down → (down recusado) → up: PASS, repetido após a revisão dos códigos de erro.
- **Não aplicada** em nenhuma instância alojada. Aplicada só na instância pgTAP isolada local.

## 3. Evidências

| Verificação                                                                                                                                        | Resultado                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pgTAP (instância isolada `kilvora_e2e_m4`)                                                                                                         | 924/924 PASS (m9: 44; m1/m2 com inventário M9)                                                                                                                                                                                                                                                                                                                                                                                |
| Reversão local M9                                                                                                                                  | PASS                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Vitest dirigido (domínio, serviço, adaptador, erros, DAL)                                                                                          | PASS                                                                                                                                                                                                                                                                                                                                                                                                                          |
| E2E local diferencial (`e2e-portal-wc/`, `npm run test:e2e:portal:wc`, `kilvora_e2e_m4h` com M9 por `psql`, pessoal de `e2e-portal-g3/prepare.ts`) | **6/6 PASS** (4,5 min): WC-01 percurso simplificado (regresso após entrar, pré-preenchimento, mensagem opcional); WC-02 isolamento cliente/cliente e pessoal sem papel comercial; WC-03 aprovar e agendar na hora de Brasília (UTC confirmado na base); WC-04 acompanhamento no MY KILVORA; WC-05 realizada após a hora marcada e avaliação única; WC-06 simulador → proposta recalculada (catálogo 3.1) e visível na consola |
| Portão global `npm run verify`                                                                                                                     | ver relatório de encerramento                                                                                                                                                                                                                                                                                                                                                                                                 |
| CI (`.github/workflows/ci.yml`)                                                                                                                    | actualizado: 9 migrações, `Tests=924`                                                                                                                                                                                                                                                                                                                                                                                         |

## 4. Bloqueios e limitações

- **O-6, RS-2, RI-8**: bloqueiam a integração remota com o ambiente DEMO e qualquer acesso autónomo. A DEMO é registada e agendada no website e conduzida pela equipa.
- Textos de DP-INT-01…15 por fornecer.
- Visitantes anónimos não usam o formulário (sem RPC anónima): são encaminhados para entrar/criar conta (com regresso ao formulário), ou para o email aprovado se o portal estiver desligado.
- Capturas reais do HCM por fornecer (ambiente homologado com dados fictícios).

## 5. WC.FINAL — integração e homologação (WC.H, Supabase `kxuxsmsqlbjpiccugquq`)

### 5.1 Integração — PASS

PR #28 (`feat/wc-comercial`, deploy automático bloqueado em `vercel.json`), CI «Verify» e «Database» verdes; squash merge em `main` `a9a12f2`, sem deployment de Production (`/parceiros` e `/portfolio` continuam 404 em Production).

### 5.2 Backup, restauro e reversão alojada — PASS

- **Backup pré-M9** (fora do repositório): `C:\Users\FSCS\Kilvora_Backups\website-homologacao\20261223-pre-M9\` (`roles.sql`, `schema.sql`, `data.sql`, `SHA256SUMS` verificados); 0 objectos `wc_` no alojado. Uma primeira tentativa do dump de dados falhou por recusa de ligação IPv6 (transitória); repetida com sucesso.
- **Restauro isolado** (`kilvora_m9h_restore`, descartável, depois parada; restaurado como `supabase_admin`, com `postgres` membro dos papéis `portal_*` com `SET`): impressão digital idêntica à do alojado pré-M9 (163/79 funções `public`/`private`, 182 políticas, 20 utilizadores, 4 pedidos, 4 parceiros, 203 registos de auditoria). Blocos omitidos por diferença de versão local: `auth.custom_oauth_providers` (0 linhas), `auth.one_time_tokens` (1 linha), `auth.saml_providers` (0) e `storage.*` (0 linhas; anexos bloqueados).
- **Reversão alojada** `supabase/rollback/20261223120000_wc_int_hcm_demo.hosted.down.sql` (para `supabase db query --remote`; `SET LOCAL ROLE portal_definer` para as funções desse dono; verificação estrutural e dos dados fora do âmbito antes do `COMMIT`).
- **Ensaio** como `postgres` (não superutilizador): M9 (171/82 funções, 191 políticas) → reversão alojada → estado pré-M9 exacto → segunda reversão recusada pela guarda → M9 reaplicada (impressão igual). **Não executada no alojado.**

### 5.3 Migração e Preview — PASS

- **M9 no alojado:** `supabase db push --remote` (dry-run prévio: só `20261223120000` pendente). Impressão digital só de leitura igual à do ensaio (171/82 funções, 191 políticas); 8 RPCs `wc_*`, 0 `EXECUTE` anónimos, 12 políticas da API, RLS nas 4 tabelas `wc_*`, `pg_graphql` ausente, 9 migrações no histórico.
- **Preview:** `homologacao` `7f27cf3` → `a9a12f2` (fast-forward, sem force); protegida (302 sem bypass). Production: 404 em `/cliente/demonstracao`, `/interno/comercial`, `/parceiros`, `/portfolio`.

### 5.4 E2E alojado — PASS 6/6 (2026-12-23)

Spec `e2e-portal-hosted/wc-int-hcm.spec.ts` (prefixo `wch`, actores `ta`, `com`, `ca`, `cb`; `g3-admin.ts` com `E2E_HOSTED_ACTORS=ta,com,ca,cb`): WCH-01 Production sem portal, anónimo sem RPC, percurso com regresso após entrar; WCH-02 isolamento cliente/cliente e consola sem `aal2`; WCH-03 aprovar e agendar na hora de Brasília; WCH-04 acompanhamento e UTC pela RPC do cliente; WCH-05 realizada e avaliação única; WCH-06 simulador → proposta (catálogo 3.1).

**Resultado:** 6/6 numa única passagem (3,2 min), sem correcções, na Preview `a9a12f2` + Supabase de homologação. Execução: `prepare-staff.ts` (`ta` provisionado na consola, registo n.º 14; `com` provisionado pelo `ta`; clientes `ca`/`cb`), `g3-admin.ts setup`, spec, `g3-admin.ts cleanup`.

### 5.5 Limpeza, revogações e resíduo — PASS

- **Limpeza automática:** `com`, `ca`, `cb` suspensos e sem papéis activos (atribuição `commercial_admin` e `operador` revogados, auditados); 0 provisionamentos `wch` pendentes; M9 intacta (8 RPCs).
- **Sessão 3 (humana), confirmada tecnicamente:** papel admin do `ta` revogado e perfil suspenso; chave temporária `wch_e2e` eliminada (a chave antiga devolve 401; restam só as chaves `default`); bypass da Vercel revogado (Preview 302 com o segredo antigo); 1 único admin activo (institucional, 1 TOTP verificado); `system_bootstrap` (D13) intacto. Chaves esvaziadas em `.env.local`; fixtures e scripts temporários apagados.
- **Resíduo sintético inerte** (imutável por desenho, sem RPC de eliminação): 1 DEMO realizada, 1 simulação, 1 avaliação, os pedidos G1 envelope associados, eventos `wc_events` e auditoria; perfis sintéticos suspensos e os seus factores TOTP.

### 5.6 Recuperação controlada do MFA institucional (2026-12-23)

O proprietário perdeu o registo TOTP da conta de administrador institucional. Procedimento autorizado, só na homologação:

1. Verificação só de leitura: conta única, `interno`, activa, papel `admin`, administrador do `system_bootstrap`, 1 factor TOTP verificado.
2. Remoção **só desse factor** pela API Admin oficial do Auth (`DELETE /auth/v1/admin/users/{id}/factors/{factor}`, chave secreta temporária), com verificação prévia de e-mail, número de factores e identificador; ensaio sem alterações antes da execução. O Auth baixou as sessões dependentes para `aal1`.
3. Invalidação das sessões da conta (4, incluindo as 3 `aal2` do factor perdido) por `delete from auth.sessions` dirigido ao utilizador (os tokens de renovação caem em cascata), com confirmação explícita.
4. Novo TOTP inscrito pelo próprio na consola (`/interno/mfa`, que aceita admin sem MFA); confirmado em leitura.

Preservados: conta, papel admin, D13, auditoria e obrigatoriedade do MFA (sem factor, a consola recusa). Para uma recuperação futura: repetir os passos 1–4 com chave temporária criada e eliminada para o efeito; sem um segundo admin activo, este é o único caminho (requisito PC-02: dois admins institucionais com MFA).

### 5.7 Encerramento WC.H

GO técnico: integração, salvaguardas, M9 na homologação, Preview e E2E alojado 6/6 PASS; revogações confirmadas. A integração remota HCM continua desligada (O-6, RS-2, RI-8). Disponibilização comercial: NO-GO até ao PC-02.

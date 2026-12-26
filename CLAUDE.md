# KILVORA GROUP — Website institucional

@AGENTS.md

Fonte de verdade: `Docs/KILVORA_GROUP_Plano_Director_Website_Institucional_v1.0.md` (local, não versionado).
Este repositório é exclusivo do website institucional. Não confundir com Kilvora Core/HCM.

## Stack

- Next.js (App Router) + React + TypeScript `strict`
- Tailwind CSS v4, ESLint (eslint-config-next), Prettier
- Vitest (unitários, `src/**/*.test.ts(x)`); Playwright reservado em `e2e/` (não instalado)
- Supabase reservado em `src/lib/supabase/` (não integrado)
- i18n: `src/i18n/config.ts` — activos pt-BR e pt-AO; en/es preparados e desactivados
- Design system: tokens em `src/styles/tokens.css` (identidade provisória); decisões em `documentacao/engenharia/design-system.md`
- Configuração: `src/config/` (`site.ts`, `navigation.ts` — fonte única do menu/rodapé/sitemap, `contacts.ts` — fonte única de contactos)
- Conteúdo: `src/content/` — tipado, com `status: aprovado | provisorio` e variantes pt-AO/pt-BR (`v(ao, br)`); provisório é sempre assinalado «Em validação»
- Componentes: `src/components/`; modelos de página em `src/app/**/_components/`
- Next 16 com `cacheComponents`: não usar `dynamicParams`; menus fecham ao ocultar a rota (Activity). Se o CSS parecer desactualizado, apagar `.next` e reconstruir
- CI: `.github/workflows/ci.yml` (`npm ci` + `npm run verify`, Node 24, `contents: read`, telemetria desactivada)

Documentação de engenharia versionada vai em `documentacao/` — nunca em `docs/` (no Windows coincide com `Docs/`, que é protegida e ignorada).

Utilizar `npm.cmd` / `npx.cmd` no PowerShell.

## Comandos

| Objectivo  | Comando                    |
| ---------- | -------------------------- |
| Dev        | `npm.cmd run dev`          |
| Tipos      | `npm.cmd run typecheck`    |
| Lint       | `npm.cmd run lint`         |
| Formatação | `npm.cmd run format:check` |
| Testes     | `npm.cmd test`             |
| Build      | `npm.cmd run build`        |
| Tudo       | `npm.cmd run verify`       |

## Arquitectura

- Estilos só com utilitários semânticos dos tokens (`bg-primary`, `text-muted-foreground`, `rounded-md`); nunca valores literais (`#hex`, `zinc-600`, `[13px]`) nos componentes.
- Separar apresentação (`src/app`, `src/components`), domínio (`src/domain`), serviços (`src/services`), repositórios e integrações (`src/lib`).
- Validação partilhada com Zod (a introduzir quando houver formulários).
- Contactos públicos centralizados num único ficheiro de configuração aprovado; nunca publicar contactos não confirmados.
- Nunca mostrar um idioma sem traduções suficientes.
- Nenhuma confirmação fictícia: só indicar sucesso após persistência/entrega real.
- HTML semântico, acessibilidade (contraste, teclado, formulários rotulados), SEO técnico.
- Vídeos (decisão transversal WEB-PREMIUM-04.R1): só gestores autorizados da KILVORA GROUP (admin ou `commercial_admin`, aal2) gerem vídeos, na consola existente `/interno/conteudos/media`. Um registo `web_media` por vídeo, reutilizado em `/academia`, nas secções de vídeo do produto correspondente (`/produtos/kilvora-hcm`, `-pos`, `-core`) e em `/cliente/academia`, respeitando categoria, publicação e visibilidade. Sem vídeo publicado, os seis cartões da Academia mostram «Ver apresentação» (sem botão de reprodução). Fontes: ficheiro próprio MP4/WebM com áudio ou ligação YouTube aberta por clique. Importação de ficheiros bloqueada onde não há armazenamento aprovado.

## Segurança

- Segredos apenas em `.env.local` (ignorado). `.env.example` nunca contém valores reais.
- `SUPABASE_SERVICE_ROLE_KEY` e outras credenciais administrativas apenas no servidor; nunca com prefixo `NEXT_PUBLIC_`.
- RLS com negação por omissão em todas as tabelas expostas (quando W3 for autorizado).

## Limites de execução (obrigatórios)

- `Docs/` é só de leitura: nunca alterar, mover, eliminar nem versionar.
- Não fazer commit, push nem deploy sem autorização explícita.
- Não modificar Supabase nem Vercel; não executar SQL nem migrações sem autorização explícita e plano de rollback.
- Não activar API oficial de WhatsApp, agentes IA ou serviços pagos.
- Trabalhar por portões W1–W5 do Plano Director; parar no fim de cada etapa e aguardar aprovação.
- Em caso de conflito com ficheiros existentes, parar antes de sobrescrever.

## Estado dos portões

- W1 — Fundação: concluído e publicado (`main`, protegida por ruleset; alterações só por branch + PR).
- W2-A — Análise de identidade e conteúdos: concluída.
- W2-B — Interface institucional: implementada localmente na branch `feat/w2-b-institutional-ui` (sem commit). Aguarda auditoria.
- W3–W5: não iniciados. Rotas `/cliente/*` reservadas para W3.
- G1 (MY KILVORA, KG-B01 + KG-B02) + G1.R (estabilização): integrado em `main` pelo PR #20 (squash; G1.INT encerrado), migração M5 `20261215120000` aplicada só na homologação (G1.H). Membros vêem só os seus pedidos, salvo autorização expressa do titular. Reversões: local `.down.sql` e alojada `.hosted.down.sql` (ensaiada numa cópia restaurada do alojado, não executada no alojado). Ver `documentacao/engenharia/kg-g1-fundacao.md`.
- Publicação controlada (temporária): `vercel.json` desliga o deploy automático de `main`, `feat/g1-my-kilvora` e `chore/g1h-int`; produção só por deploy/promoção manual autorizada, até à M5 alojada (G1.H). Ver §1.2 de `kg-g1-fundacao.md`.
- G1.H (homologação alojada, 2026-12-16): M5 aplicada no Supabase de homologação; Preview `homologacao` em `2178d68`; E2E alojado 11/11 (`e2e-portal-hosted/`); dados sintéticos limpos. G1.H.FINAL: D13 concluído (admin institucional com TOTP); A4/A5 + G1 administrativo alojado 15/16 automatizados e X-16 confirmado por BD/API (`e2e-portal-hosted/admin.spec.ts`); privilégios e chaves temporárias revogados; resíduo sintético inerte. G1.H encerrado (GO); caminho G1.P em §8.3 de `kg-g1-fundacao.md`.
- G2 (KILVORA SERVICE DESK + Agent Workspace, G2-A + G2-B) + G2.INT: integrado em `main` por PR squash (`feat/g2-service-desk`, deploy automático bloqueado em `vercel.json`). Migração M6 `20261217120000` (14 tabelas `private.sd_*`, 48 RPCs `sd_*`). Evidências: Vitest 797/797, pgTAP 655/655, E2E G2 8/8 (`e2e-portal-g2/`, instância `kilvora_e2e_m4h`), delta GraphQL M6 18/18 (`e2e-portal-g2/graphql/`, `kilvora_e2e_gql`, em ROLLBACK). Anexos bloqueados; monitorização SLA manual. Textos originais DP-G2-01…27 por fornecer; ver `documentacao/engenharia/kg-g2-service-desk.md`.
- G2.H (homologação alojada, 2026-12-16): backup pré-M6 com SHA256, restauro isolado e ensaio da reversão alojada (`…hosted.down.sql`, não executada no alojado) PASS; M6 aplicada só no Supabase de homologação; Preview `homologacao` em `56ac7ad`; E2E G2 alojado 6/6 (`e2e-portal-hosted/g2-service-desk.spec.ts`, prefixo `g2h`); actores sintéticos suspensos, chave temporária e bypass revogados; resíduo sintético inerte (inclui 1 equipa activa sem membros: não há RPC de desactivação). G2.H.INT: integrado em `main` por PR squash (`chore/g2h-int`, deploy automático bloqueado); DP-G2-28…56 aprovadas, textos por fornecer. Ver §7 de `kg-g2-service-desk.md`.
- G3 (KILVORA PARTNER PORTAL, KG-B04: PP01–04 e PP08 + R-G3-01) + G3.INT: integrado em `main` por PR squash (`feat/g3-partner-portal`, deploy automático bloqueado em `vercel.json`). Migração M7 `20261219120000` (9 tabelas `private.pt_*` + `team_status_changes`, 29 RPCs `pt_*` + `admin_set_team_active`), reversão local `.down.sql` ensaiada (up → down → up); M7 **não** aplicada no alojado. Rotas `/parceiro/*` (conta individual aprovada centralmente) e `/interno/parceiros/*` (admin ou `commercial_admin`, aal2). Evidências: Vitest 856/856, pgTAP 794/794 (m7: 139), E2E G3 7/7 (`e2e-portal-g3/`, `npm.cmd run test:e2e:portal:g3`, instância `kilvora_e2e_m4h`), delta GraphQL M7 24/24 (`e2e-portal-g3/graphql/`, `kilvora_e2e_gql`, em ROLLBACK). DP-G3-01…39 aprovadas, textos por fornecer; **MFA de parceiro (R-G3-05) obrigatório antes de qualquer piloto**; PP05–07 fora do âmbito; anexos bloqueados. Ver `documentacao/engenharia/kg-g3-partner-portal.md`.
- G3.H (homologação alojada, 2026-12-17): backup pré-M7 com SHA256, restauro isolado e ensaio da reversão alojada (`…20261219120000_kg_g3_partner_portal.hosted.down.sql`, não executada no alojado) PASS; M7 aplicada só no Supabase de homologação; Preview `homologacao` em `3001b16`; E2E G3 alojado 7/7 (`e2e-portal-hosted/g3-partner-portal.spec.ts`, prefixo `g3h`, `g3-admin.ts`); equipa sintética do G2.H desactivada por R-G3-01; actores suspensos, chave temporária e bypass revogados; resíduo inerte inclui 1 preço sintético `hcm_starter`/AOA. DP-G3-40…70 aprovadas, textos por fornecer. Piloto bloqueado até R-G3-05 e preçário real. Ver §7 de `kg-g3-partner-portal.md`.
- KG-B05 (Partner Portal avançado PP05–07 + R-G3-05) + KG-B05.INT: integrado em `main` pelo PR #26 (`7f27cf3`, deploy automático bloqueado); KG-B05.H (2026-12-17): M8 aplicada só na homologação, reversão alojada ensaiada numa cópia restaurada, E2E alojado 9/9 (`e2e-portal-hosted/g3-partner-portal.spec.ts`, `E2E_HOSTED_PREFIX=b5h`), actores suspensos, chave e bypass revogados; resíduo inerte inclui 1 regra de comissão sintética (10 % fictício). Encerrado (GO); DP-G3-121…126 aprovadas, textos por fornecer. Detalhe: migração M8 `20261221120000` (10 tabelas `private.pb_*`, 38 RPCs `pb_*`; parceiros exigem `aal2`), reversões local `.down.sql` e alojada `.hosted.down.sql` ensaiadas. Ferramenta `supabase/ops/partner_mfa_reset.ts` (reposição MFA de parceiro). Evidências: pgTAP 880/880 (m8: 86), E2E local 11/11 (`e2e-portal-g3/`, inclui B05-01…04), delta GraphQL M8 22/22 (`e2e-portal-b05/graphql/`, em ROLLBACK). DP-G3-71…100 aprovadas, textos por fornecer; comissões só demonstrativas (sem pagamentos nem valores reais); condições de comissão são informação reservada (só parceiro com contrato válido e MFA; nunca no website público, guarda `commercial-confidentiality.test.ts`). Ver `documentacao/engenharia/kg-b05-partner-advanced.md`.
- WC-COMERCIAL (WC-HCM + WC-PORTFOLIO + WC-PARTNER): integrado com o WC.INT-HCM por PR squash (`feat/wc-comercial`, deploy automático bloqueado em `vercel.json`). Catálogo central versionado `src/content/catalog/hcm.ts` (v3.1, única fonte de preços), simulador `src/domain/hcm-pricing.ts`, preçário oculto em Production salvo `KILVORA_HCM_PRICING_PUBLIC=true`; `/parceiros` sem condições financeiras; `/portfolio` só com autorização registada (imagens pendentes em `assets-pendentes/`, ignorado). DP-WC-21…30 aprovadas, textos por fornecer. Ver `documentacao/engenharia/wc-comercial.md`.
- WC.INT-HCM (integração comercial, DEMO e avaliação) + WC.FINAL: integrado por PR squash (`feat/wc-comercial`). Agendamento em UTC na base, apresentado e introduzido na hora de Luanda/Brasília; percurso DEMO simplificado (regresso após entrar, pré-preenchimento, mensagem opcional). E2E local 6/6 (`e2e-portal-wc/`, `npm.cmd run test:e2e:portal:wc`, `kilvora_e2e_m4h`). Migração M9 `20261223120000` (4 tabelas `private.wc_*`, 8 RPCs `wc_*`; pedido G1 como envelope; consola `admin`/`commercial_admin` aal2), reversão local ensaiada; **não** aplicada no alojado. Rotas `/cliente/demonstracao`, `/cliente/proposta` (simulação recalculada no servidor) e `/interno/comercial`. Contrato `integracao-demo-1` (`src/lib/integrations/hcm-demo/`, HMAC/nonce/idempotência, servidor simulado) preparado para `kilvora-hcm-demo.onrender.com/app` mas **bloqueado** (O-6, RS-2, RI-8). pgTAP 924/924, Vitest 944/944. DP-INT-01…28 aprovadas, textos por fornecer. Ver `documentacao/engenharia/wc-int-hcm.md`.
- WC.H (homologação alojada, 2026-12-23): backup pré-M9 com SHA256, restauro isolado e ensaio da reversão alojada (`…20261223120000_wc_int_hcm_demo.hosted.down.sql`, não executada no alojado) PASS; M9 aplicada só na homologação; Preview `homologacao` em `a9a12f2`; E2E alojado 6/6 (`e2e-portal-hosted/wc-int-hcm.spec.ts`, prefixo `wch`, `E2E_HOSTED_ACTORS=ta,com,ca,cb`); actores suspensos, chave e bypass revogados; resíduo inerte (1 DEMO, simulação, avaliação). MFA institucional recuperado por remoção do factor perdido (API Admin) e invalidação de sessões (§5.6 de `wc-int-hcm.md`). Encerrado (GO técnico); disponibilização comercial depende do PC-02.
- UX-PREMIUM + UX-PREMIUM.INT (2026-12-23): integrado em `main` por PR squash (`feat/ux-premium`, deploy automático bloqueado); Preview `homologacao` actualizada por fast-forward. Verificação visual 135/135 (3 temas × 3 dispositivos, incl. Partner Portal autenticado em local sintético). Inclui temas claro/escuro/automático sem flash (`src/lib/theme.ts`), registo central de imagens `src/config/media.ts` (AVIF/WebP em `public/media/`; imagens de `Docs/UX-PREMIUM` são ilustrativas com dados fictícios, sempre legendadas, nunca na galeria de capturas reais), `WorkspaceShell` com navegação lateral recolhível para MY KILVORA, consola e Partner Portal. WhatsApp comercial activado em UX-PREMIUM.R1 (aprovação do proprietário; `wa.me`, sem API). Zod importado só de `src/lib/zod.ts` (modo `jitless`, CSP sem eval). DP-UXW-01…35 aprovadas, textos por fornecer. Ver `documentacao/engenharia/ux-premium.md`.
- UX-PREMIUM.R1 (2026-12-23): os 404 de MY KILVORA/Partner Portal na Preview vinham de sessão interna (`wrong_kind`, por desenho). As ENTRADAS `/cliente` e `/parceiro` mostram agora orientação para a consola a staff activo (`requireClientEntry`); todas as outras páginas protegidas mantêm o 404. Percursos locais 15/15 (`kilvora_e2e_m4h`). Ver §8 de `ux-premium.md`. R2 (2026-12-24): entradas sem menus do portal até o perfil ser conhecido; orientação interna em página própria; entrada «Entrar na KILVORA» (§9). R3 (2026-12-25): cabeçalho por sessão («Entrar» / «MY KILVORA» / «Consola interna», só orientação) e `globals.css` a ignorar áreas de trabalho ocultas pelo Activity; E2E `e2e-portal-wc/header-session.spec.ts` (§10).
- WEB-PREMIUM-02 + R1 (2026-12-25, **local, sem commit**): DP-WEB-01…24 aprovadas (01…15 sem texto original disponível). Design system `--ds-gold`; páginas de produto premium; FAQ Enterprise `src/content/faq/` (141/55) paginada (12); `/academia`, `/relacionamento`, `/perguntas-frequentes`; MY KILVORA avaliações/relacionamento/Academy; consola `/interno/conteudos/*` e `/interno/relacionamento/*`. Migrações M10 `20261226120000` (7 tabelas, 24 RPCs `web_*`) e M11 `20261227120000` (C9-R/C9-W: **excepção anónima nominal de exactamente 5 funções**, concedida pelo dono `portal_definer`; contadores sem dados pessoais; `web_feedback_sd_link`), reversões locais ensaiadas; **não** aplicadas no alojado. Conteúdo público ligado com o portal (`KILVORA_WEB_DYNAMIC_CONTENT=false` desliga). Anexos continuam bloqueados (sem Storage/antimalware); criação SD em nome do cliente por decidir (o SD só aceita o próprio requerente). pgTAP 1027/1027, Vitest 995/995, E2E `e2e-portal-wc/web-premium.spec.ts` 8/8. Ver `documentacao/engenharia/web-premium-02.md`.
- WEB-PREMIUM-04 (Premium Transversal, 2026-12-25): aprovado pelo proprietário; integração por PR em rascunho (`feat/web-premium-04`, deploy automático bloqueado em `vercel.json`). Identidade Marfim/Azul-noite aplicada transversalmente (tokens, `premium.css`, ilha `[data-surface="navy"]`, Manrope, ícones dourados, galerias de produto com zoom). Sem alterações de BD, permissões, MFA, RLS ou regras comerciais. Comparativo local fora do repositório. Ver `design-system.md`.
- WEB-PREMIUM-04.R1 (2026-12-25, na mesma integração): Academia conforme aprovado, gestão de vídeos só na consola (vínculo pela capa `thumbnail_key`, sem substituição silenciosa de capa ocupada, YouTube validado no servidor, adaptador local opt-in de ficheiros, importação bloqueada no alojado até haver armazenamento aprovado) e e-mail público `contacto.kilvoragroup@gmail.com`. Vitest 1024/1024, build 94/94. **Pendentes (não PASS):** E2E da gestão com staff/TOTP, teste simultâneo dos dois gestores comerciais, armazenamento alojado aprovado. Ver `design-system.md`.
- Tipos BD (`src/lib/supabase/database.types.ts`): regenerar com `npx.cmd supabase gen types typescript --db-url <instância local isolada com todas as migrações> --schema public`, repor o cabeçalho e formatar. A CLI tipa os argumentos SQL anuláveis como obrigatórios: usar `nullableArg` (`src/services/portal/outcome.ts`) ou omitir os opcionais.
- E2E do portal em instâncias isoladas próprias (`E2E_ISOLATED_PROJECT_ID`, preparadas com `e2e-portal-a4/prepare.ts`; G1: `npm.cmd run test:e2e:portal:g1`). A instância pgTAP tem de ficar sem arranque D13 (BS-0): nunca preparar E2E nela. Delta GraphQL da M5: `e2e-portal-g1/graphql/m5-graphql-delta.sql` (só instância isolada com `pg_graphql`).

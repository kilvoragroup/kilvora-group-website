# UX-PREMIUM — Modernização visual consolidada

Estado: integrado em `main` por PR squash (`feat/ux-premium`, deploy automático bloqueado); Preview `homologacao` actualizada por fast-forward. DP-UXW-01…25 aprovadas; textos por fornecer (não reproduzidos). Sem alterações a regras de negócio, RLS, RPCs, migrações M1–M9, autenticação, MFA, preçário, confidencialidade comercial ou integração HCM.

## 1. Temas claro, escuro e automático

- `src/lib/theme.ts`: preferência em `localStorage` (`kg-theme`), nunca no servidor (as páginas continuam estáticas/PPR). «Automático» remove `data-theme` e segue `prefers-color-scheme`.
- Sem flash: script inline no `<head>` (`themeInitScript`, CSP já admite `'unsafe-inline'`) aplica o tema e o estado da barra lateral antes da primeira pintura; `<html suppressHydrationWarning>`.
- Selector `src/components/theme-toggle.tsx` (grupo de opções acessível, ícones com rótulo) no cabeçalho, em todo o website e áreas de trabalho.

## 2. Recursos visuais

- Registo central `src/config/media.ts` (id, larguras, dimensões, texto alternativo, tipo, origem); componentes `MediaPicture`/`MediaFigure` (`<picture>` AVIF → WebP, dimensões declaradas, carregamento diferido; hero prioritário). Ficheiros em `public/media/` (30–120 KB cada, contra ~1,7 MB dos PNG originais), sem custo de optimização no alojamento.
- As imagens de `Docs/UX-PREMIUM` são **ilustrações com dados fictícios**, não capturas homologadas: são sempre legendadas «Imagem ilustrativa» com nota de dados fictícios e nunca entram na galeria de capturas reais (`hcm-gallery.ts`; teste em `media.test.ts`). O edifício do hero é decorativo (texto alternativo vazio) e não é apresentado como sede.
- Usadas: hero empresarial (início), painel executivo HCM (início e página HCM), recrutamento e simulação HCM (página HCM), painel POS (início), ponto de venda POS (Soluções). Kilvora Core e Websites usam ícones; «Kilvora Center» não tem conteúdo aprovado no repositório (não apresentado).
- Substituir: gerar `<id>-<largura>.avif|webp` em `public/media/` e ajustar a entrada do registo.

## 3. Website público

Hero com imagem sob véu navy (contraste AA), secção «Ecossistema KILVORA» (HCM e POS com figuras ilustrativas; POS assinalado «Em validação»), cartões com superfície elevada, sombra e ícones, botões com elevação, mensagens de formulário com ícone e filete, página de erro global (`src/app/error.tsx`) e esqueletos de carregamento nos portais.

## 4. Áreas de trabalho

`src/components/workspace-shell.tsx` + `workspace-nav.tsx`, partilhados por MY KILVORA, consola interna (pedidos, Service Desk/Agent Workspace, parceiros, comercial) e Partner Portal: navegação lateral própria, recolhível em ecrãs largos (estado persistente, sem flash), faixa deslizável em ecrãs estreitos, ligação activa com `aria-current`. `data-workspace` esconde a navegação pública, o rodapé e o WhatsApp do website. Os painéis continuam a mostrar só os dados já autorizados pelas páginas (sem novos indicadores nem consultas).

## 5. WhatsApp

Botão flutuante modernizado (ligação directa `wa.me`, sem rastreadores). Número comercial `+55 47 98457-5883` aprovado expressamente pelo proprietário em UX-PREMIUM.R1 (`src/config/contacts.ts`, `status: "aprovado"`): botão nas páginas públicas, contactos e rodapé; oculto nas áreas de trabalho. Sem API oficial nem mensagens automáticas.

## 6. Avaliação visual

Capturas antes/depois (fora do repositório): `e2e-portal-results/visual/antes|depois/<página>-<dispositivo>-<tema>.png` — páginas início, HCM, soluções, parceiros, contactos, entrar, MY KILVORA, demonstração, consola, comercial e Agent Workspace; dispositivos desktop (1440), tablet (834) e mobile (390); temas claro, escuro e automático (dispositivo escuro). Actores sintéticos só na instância local `kilvora_e2e_m4h`.

## 7. UX-PREMIUM.INT (2026-12-23)

DP-UXW-26…35 aprovadas (textos por fornecer).

- **Partner Portal autenticado:** avaliado em local com parceiro sintético criado pelas RPCs reais (`pt_apply` → NDA registado por um admin e aprovado por outro, segregação mantida → `pt_admin_decide_partner`), com TOTP (R-G3-05). Só na instância isolada `kilvora_e2e_m4h`.
- **CSP:** o script de temas é compatível com a CSP existente (`script-src 'self' 'unsafe-inline'`, sem alterações). A única violação observada era pré-existente: a sonda `Function("")` do Zod v4 (página HCM, simulador). Corrigida sem enfraquecer a CSP: importação única `src/lib/zod.ts` com `z.config({ jitless: true })` (validação idêntica, sem `eval`).
- **Verificação automática** (135 combinações: 15 páginas públicas e autenticadas × 3 dispositivos × 3 temas): tema efectivo, ausência de deslocamento horizontal, menu visível, ligação activa nas áreas de trabalho, cabeçalho CSP e zero violações — **135/135**.
- **WhatsApp:** nenhum número configurado (`contacts.ts`: `value` vazio, `provisorio`). Candidato encontrado nos documentos para decisão do proprietário: slide 30 de `Docs/Kilvora_HCM_v31.pptx`. Botão oculto até aprovação.
- Selecção antes/depois: `e2e-portal-results/visual/comparacao/` (fora do repositório).

## 8. UX-PREMIUM.R1 (2026-12-23) — 404 nas entradas dos portais

- **Causa comprovada (NC-UXW-01/02):** consulta só de leitura às sessões da homologação — a única sessão activa recente era a da conta institucional (`interno`, admin, `aal2`). MY KILVORA e o Partner Portal exigem `kind = 'cliente'` (o parceiro é uma conta individual de cliente aprovada centralmente); `decideClientAccess` devolve `wrong_kind` e a DAL responde com o 404 neutro **por desenho**. Não era ausência de sessão (o `proxy.ts` redirecciona para a entrada), nem configuração da Preview (a consola funcionava), nem regressão de navegação. A orientação do relatório anterior («os portais usam a sua conta institucional») estava errada.
- **Correcção (só orientação):** `isStaffAtClientEntry` (`src/domain/portal/access.ts`) + `requireClientEntry` (`src/lib/portal/dal.ts`) + `requirePartnerEntry` (`src/app/parceiro/_lib/partner-gate.ts`). Apenas as páginas de entrada `/cliente` e `/parceiro` mostram a uma conta interna **activa** o aviso `StaffAccountNotice` (ligação para a consola, que volta a exigir papel e `aal2`, e «Terminar sessão»). Sem leitura de dados protegidos. Todas as outras páginas e recursos de `/cliente/*` e `/parceiro/*`, contas inactivas e restantes recusas mantêm o 404; RLS, RPCs, MFA e isolamento inalterados.
- **Evidências locais (`kilvora_e2e_m4h`, actores sintéticos `ux-*`):** percursos 15/15 — visitante (entrada com `next`, `/parceiros` sem condições reservadas, WhatsApp visível), cliente (`/cliente`), candidato (formulário de candidatura em `/parceiro`), parceiro aprovado com TOTP (`/parceiro`, `/parceiro/carteira`, `/cliente`) e administrador interno (`/interno`; aviso em `/cliente` e `/parceiro`; 404 mantido em `/cliente/conta` e `/parceiro/carteira`). Testes unitários de `isStaffAtClientEntry` e do contacto WhatsApp.
- **Reteste na Preview:** MY KILVORA com uma conta de cliente (`/cliente/criar-conta`); Partner Portal com uma conta de cliente (candidatura) ou de parceiro aprovado com TOTP; a conta institucional usa `/interno`.

## 9. UX-PREMIUM.R2 (2026-12-24) — NC-UXW-03: navegação contextual por perfil

- **Anomalia:** na Preview `7811691`, a conta interna via o aviso em `/cliente`, mas continuava a ver a navegação lateral do cliente (estática, fora do `<Suspense>`); «Perfil e conta» dava o 404 de segurança.
- **Correcção:** nas entradas `/cliente` e `/parceiro`, o enquadramento do portal (`PortalShell`/`PartnerShell`: menus, título, aviso «Em validação») só é desenhado DEPOIS de o perfil ser conhecido; a espera é neutra (`EntryLoading`, sem menus). Uma conta interna activa recebe uma página própria de orientação (`StaffAccountNotice`, sem menus nem títulos de cliente/parceiro) com «Ir para a consola interna» e «Terminar sessão». A entrada partilhada passa a «Entrar na KILVORA», com subtítulo neutro.
- **Preservado:** 404 de segurança nas restantes rotas protegidas, MFA, RLS, RPCs, isolamento e permissões.
- **Evidências:** percursos locais 15/15 (`kilvora_e2e_m4h`, sintéticos), com verificação da ausência de `data-workspace` na orientação interna e da presença nos percursos de cliente, candidato e parceiro; testes dirigidos 148/148.

## 10. UX-PREMIUM.R3 (2026-12-25) — Cabeçalho inteligente por sessão

- **Atalho de conta:** `src/components/header-account.ts` (servidor) decide só o destino — visitante «Entrar» (`/cliente/entrar`), cliente activo «MY KILVORA» (`/cliente`), staff activo com papel (com ou sem `aal2`) «Consola interna» (`/interno`, que volta a exigir MFA). Staff sem papel, perfis suspensos ou a DAL indisponível → «Entrar». `AccountLink` (cliente) recebe apenas `{ href, label }` dentro de `<Suspense>` com espera neutra (nunca anuncia «Entrar» antes de a sessão ser verificada); o `Viewer` nunca chega ao cliente nem é guardado entre pedidos. Com o portal desligado (P1) a sessão não é consultada e mantém-se «Em breve».
- **Correcção de `globals.css`:** as três regras `:has([data-workspace])` passam a considerar só uma área de trabalho VISÍVEL. Com `cacheComponents`, o Next 16 preserva a rota anterior oculta (Activity, `display: none !important`); antes, ao regressar a uma página pública por navegação suave (incluindo depois de «Terminar sessão»), o cabeçalho público ficava escondido até recarregar. Defeito anterior ao R3 (UX-PREMIUM).
- **Evidências locais (`kilvora_e2e_m4h`, sintéticos):** percursos 23/23 em desktop, tablet e mobile (visitante, cliente, interno `aal2` e `aal1`, terminar sessão com recuar/avançar, sem fugas entre sessões no HTML); portal desligado com o comportamento anterior; Vitest 966/966 e build 77/77 (`verify`); E2E guardado `e2e-portal-wc/header-session.spec.ts` 1/1 (`npm.cmd run test:e2e:portal:wc -- e2e-portal-wc/header-session.spec.ts`, cliente sintético criado pela interface).
- **Observação (anterior ao R3, sem impacto funcional):** o servidor regista o aviso `blocking-prerender-current-time` do Next na leitura de sessão do Supabase (`Date.now()`); já presente nos registos de R1/R2.

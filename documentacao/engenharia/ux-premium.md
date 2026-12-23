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

Botão flutuante modernizado (ligação directa `wa.me`, sem rastreadores). **Pendência:** o número comercial continua `provisorio` em `src/config/contacts.ts`; o botão não aparece até ser confirmado.

## 6. Avaliação visual

Capturas antes/depois (fora do repositório): `e2e-portal-results/visual/antes|depois/<página>-<dispositivo>-<tema>.png` — páginas início, HCM, soluções, parceiros, contactos, entrar, MY KILVORA, demonstração, consola, comercial e Agent Workspace; dispositivos desktop (1440), tablet (834) e mobile (390); temas claro, escuro e automático (dispositivo escuro). Actores sintéticos só na instância local `kilvora_e2e_m4h`.

## 7. UX-PREMIUM.INT (2026-12-23)

DP-UXW-26…35 aprovadas (textos por fornecer).

- **Partner Portal autenticado:** avaliado em local com parceiro sintético criado pelas RPCs reais (`pt_apply` → NDA registado por um admin e aprovado por outro, segregação mantida → `pt_admin_decide_partner`), com TOTP (R-G3-05). Só na instância isolada `kilvora_e2e_m4h`.
- **CSP:** o script de temas é compatível com a CSP existente (`script-src 'self' 'unsafe-inline'`, sem alterações). A única violação observada era pré-existente: a sonda `Function("")` do Zod v4 (página HCM, simulador). Corrigida sem enfraquecer a CSP: importação única `src/lib/zod.ts` com `z.config({ jitless: true })` (validação idêntica, sem `eval`).
- **Verificação automática** (135 combinações: 15 páginas públicas e autenticadas × 3 dispositivos × 3 temas): tema efectivo, ausência de deslocamento horizontal, menu visível, ligação activa nas áreas de trabalho, cabeçalho CSP e zero violações — **135/135**.
- **WhatsApp:** nenhum número configurado (`contacts.ts`: `value` vazio, `provisorio`). Candidato encontrado nos documentos para decisão do proprietário: slide 30 de `Docs/Kilvora_HCM_v31.pptx`. Botão oculto até aprovação.
- Selecção antes/depois: `e2e-portal-results/visual/comparacao/` (fora do repositório).

# Design system

**Estado:** identidade institucional **provisória** (W2-B). A paleta segue a proposta do dossiê e do Plano Director, mas aguarda manual de marca, logótipo vectorial e tipografia oficial.

## Decisões

1. **Fonte única de tokens:** [`src/styles/tokens.css`](../../src/styles/tokens.css). Os componentes não usam cores, raios ou tamanhos literais (`#hex`, `zinc-600`, `[13px]`); usam só utilitários semânticos.
2. **Duas camadas:**
   - As variáveis `--ds-*` em `:root` contêm os valores e mudam por tema.
   - O bloco `@theme inline` expõe-nas ao Tailwind CSS v4 como utilitários (`bg-primary`, `bg-accent`, …).
3. **Temas:** o claro é o padrão e o escuro segue `prefers-color-scheme`. É possível forçar com `data-theme="light|dark"` no `<html>`.
4. **Paleta (hex, provisória):** navy `#0B1F3A` (dominante), verde `#16A34A` (acento), laranja `#F28C28` (chamadas à acção), açafrão `#E5A823` (só no `warning`).
5. **Regras de contraste (WCAG AA, testadas automaticamente):**
   - O laranja (`accent`) leva sempre texto navy (`accent-foreground`, 6,7:1). Com texto branco ficaria em 2,45:1.
   - O verde de marca (`highlight`) usa-se só em elementos gráficos (3,3:1 sobre branco) ou com texto navy.
   - As superfícies navy (`inverse`) levam `data-tone="inverse"`, que muda o anel de foco para laranja.
6. **Marca nominativa provisória** «KILVORA GROUP» (`components/brand-wordmark.tsx`), com filetes verde e laranja. Não se usa o PNG 3D, que não tem transparência. O ícone `app/icon.svg` também é provisório.
7. **Foco acessível:** `:focus-visible` global, com contorno de 2px e afastamento de 2px.
8. **Movimento reduzido:** `prefers-reduced-motion` é respeitado globalmente; o scroll suave só se activa sem essa preferência.
9. **Âncoras:** `scroll-margin-top: var(--spacing-anchor)` compensa o cabeçalho e a navegação contextual fixos.
10. **Sem bibliotecas de UI** e sem elementos visuais de terceiros, incluindo os da SAP.

## Tokens

| Grupo               | Utilitários Tailwind                                                                                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Superfícies e texto | `background`, `foreground`, `surface`, `surface-foreground`, `muted`, `muted-foreground`, `border`, `input`                                                             |
| Marca               | `primary`, `secondary`, `accent` (laranja, chamadas à acção), `highlight` (verde) — todos com `-foreground`                                                             |
| Superfície navy     | `inverse`, `inverse-foreground`, `inverse-muted`                                                                                                                        |
| Feedback            | `success`, `warning`, `danger`, `info` (+ `-foreground`)                                                                                                                |
| Foco                | `ring`; `--ds-ring-width`, `--ds-ring-offset`                                                                                                                           |
| Tipografia          | `font-sans`, `font-mono`; `text-display`, `text-heading`, `text-title`, `text-lead`, `text-body`, `text-caption`, `text-micro`; `tracking-brand`, `tracking-brand-wide` |
| Espaçamento         | `px-gutter`, `py-section`, `--spacing-anchor`, `max-w-content` (76rem), `max-w-prose` (42rem)                                                                           |
| Raios               | `rounded-sm` · `md` · `lg` · `xl` · `full`                                                                                                                              |

## Como evoluir

- **Quando a identidade for aprovada:** alterar apenas os valores `--ds-*` (claro e escuro), a fonte em `layout.tsx`, a marca nominativa e o `icon.svg`. Os componentes não mudam.
- **Novo token de cor:** declará-lo nos três blocos (claro, escuro do sistema e escuro forçado) e no `@theme inline`. O teste `src/styles/tokens.test.ts` verifica a paridade e o contraste AA.

## UX-PREMIUM (2026-12-23)

Ver `documentacao/engenharia/ux-premium.md`. Acréscimos aos tokens: `--ds-elevated` (superfície elevada, com utilitário `bg-elevated`), sombras `--elevation-sm|md|lg` (`shadow-card`, `shadow-raised`, `shadow-float`, variam com o tema), `--hero-overlay` (véu navy do hero, único para os dois temas) e larguras da barra lateral (`--spacing-sidebar`, `--spacing-sidebar-collapsed`). Tokens que não são cores não usam o prefixo `--ds-` (o teste de tokens exige utilitário de cor para cada `--ds-*`).

## WEB-PREMIUM-02 (2026-12-25)

- Novo token semântico `--ds-gold` (utilitários `text-gold`, `bg-gold`, `border-gold`, com
  `--color-gold-foreground`): claro `#956214` (bronze, contraste AA sobre branco) e escuro/automático
  `#f4ce7e` (dourado da proposta premium aprovada). Usado na iconografia SVG de destaque, réguas de
  resolução/resposta e cartões de campanha. Teste `tokens.test.ts` cobre os três temas.
- Componentes partilhados novos: `Stars`, `ReviewsBlock`, `CampaignSlot`/`CampaignCard`,
  `FaqCenter`, `ProductFaq`, `ImageGallery` (lightbox `<dialog>` com teclado), `MediaLibrary`
  (vídeo só após clique, legendas `.vtt`), `RelatedProducts`. Secções sem conteúdo publicado não são
  renderizadas (sem espaços vazios nem conteúdo fictício).

## WEB-PREMIUM-04 — Premium Transversal (2026-12-25, local)

Identidade aprovada pelo proprietário (referência HTML local, SHA-256 `549fe4ae…a4be`, não versionada) aplicada a todo o website:

- Temas **Marfim** (claro) e **Azul-noite** (escuro); política de preferência inalterada (`kg-theme`, sem flash). Tokens revistos em `tokens.css`; tipografia Manrope (`next/font`, OFL).
- **Ilha azul-noite** `[data-surface="navy"]`: redefine os `--ds-*` localmente (cabeçalho, heróis, faixas, rodapé, diálogos, cartões em destaque). Em CSS usar sempre `var(--ds-*)`, nunca `var(--color-*)` (resolvido em `:root`).
- Classes de composição em `src/styles/premium.css` (`kg-card`, `kg-tag`, `kg-heading`, `kg-band`, `kg-picture`, `kg-show-grid`, `kg-tour-grid`, `kg-details`, movimento com `prefers-reduced-motion`).
- Ícones dourados `src/components/premium-icons.tsx` (gerados dos símbolos da referência); componentes `home-hero`, `areas-grid`, `web-plans`, `product-showcase` (galeria com zoom em `<dialog>`), `core-graph` (representação conceptual identificada).
- Novas imagens ilustrativas POS `pos-visao-geral` e `pos-sectores` (registo em `media.ts`).
- Divergências deliberadas: conteúdos, menu e catálogos seguem as fontes aprovadas do projecto (não os textos de exemplo da referência); preços, países e planos da referência são ilustrativos.

### WEB-PREMIUM-04.R1 — Academia e contacto público (2026-12-25, local)

- `/academia`: herói azul-noite com fotografia («Conheça os produtos em acção.»), biblioteca «Apresentações e formação» (`academy-library.tsx`, conteúdo em `src/content/academy.ts`) com separadores Todos/Comercial/Formação e seis apresentações ilustrativas. Academia no cabeçalho e no menu móvel.
- Vínculo estável cartão ↔ vídeo: chave da capa em `web_media.thumbnail_key` (sem migração). Um vídeo publicado com a mesma capa e produto ocupa o lugar do cartão.
- Gestão só na consola (`/interno/conteudos/media`, `academy-manager.tsx`): ficheiro próprio ou YouTube (validado e normalizado também no servidor), rascunho, publicação com confirmação, substituição e retirada, pela Server Action e RPC existentes.
- Ficheiros próprios: adaptador LOCAL opt-in (`src/lib/media-store/academy-local.ts`; `KILVORA_LOCAL_MEDIA_UPLOAD=true` + `KILVORA_LOCAL_MEDIA_DIR` fora do repositório; só `next dev`, nunca na Vercel). Importação em `/media/academia/importar` (fora do `proxy`), leitura com Range em `/media/academia/[file]` autorizada pelo estado do registo. Na versão alojada: importação 503 até existir armazenamento seguro aprovado.
- A CSP global (`default-src 'self'`, sem `media-src blob:`) impede pré-visualizar o ficheiro antes do envio; a pré-visualização é feita após a importação privada. Não alterada.
- E-mail público central: `contacto.kilvoragroup@gmail.com` (`src/config/contacts.ts`).

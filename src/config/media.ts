/**
 * Registo central dos recursos visuais (UX-PREMIUM). Para substituir uma imagem: gerar os
 * ficheiros AVIF/WebP com o mesmo `id` e as larguras indicadas em `public/media/`, ou mudar
 * aqui o `id`, as dimensões e o texto alternativo. Os componentes nunca referem ficheiros.
 *
 * Regras:
 * - `kind: "ilustrativa"`: imagem de apresentação com dados fictícios (Docs/UX-PREMIUM). É sempre
 *   legendada como ilustrativa e NUNCA entra na galeria de capturas reais homologadas
 *   (`src/content/hcm-gallery.ts`).
 * - `kind: "decorativa"`: fundo sem informação (texto alternativo vazio). O edifício do hero
 *   não representa a sede física da KILVORA GROUP.
 */
export type MediaKind = "ilustrativa" | "decorativa";

export type MediaAsset = {
  readonly id: string;
  /** Larguras geradas (px), da maior para a menor; cada uma existe em AVIF e WebP. */
  readonly widths: readonly number[];
  /** Dimensões da maior largura (proporção declarada, sem saltos de layout). */
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly kind: MediaKind;
  /** Origem do ficheiro-fonte (só documentação). */
  readonly source: string;
};

export const media = {
  heroEmpresarial: {
    id: "hero-empresarial",
    widths: [1140, 800],
    width: 1140,
    height: 631,
    alt: "",
    kind: "decorativa",
    source: "Docs/UX-PREMIUM/hero-kilvora-group.webp.png",
  },
  hcmDashboard: {
    id: "hcm-dashboard-executivo",
    widths: [1600, 800],
    width: 1600,
    height: 900,
    alt: "Ilustração de um painel executivo do Kilvora HCM com indicadores de pessoas, assiduidade e folha salarial (dados fictícios).",
    kind: "ilustrativa",
    source: "Docs/UX-PREMIUM/Dashboard Executivo KILVORA HCM-1.png",
  },
  hcmRecrutamento: {
    id: "hcm-recrutamento-simulacao",
    widths: [1600, 800],
    width: 1600,
    height: 900,
    alt: "Ilustração dos ecrãs de recrutamento e de simulação de cenários do Kilvora HCM (dados fictícios).",
    kind: "ilustrativa",
    source: "Docs/UX-PREMIUM/Dashboard HCM_ Recrutamento e Simulação.png",
  },
  hcmColaboradores: {
    id: "hcm-gestao-colaboradores",
    widths: [1600, 800],
    width: 1600,
    height: 900,
    alt: "Ilustração do ecrã de gestão de colaboradores do Kilvora HCM, com lista, filtros e ficha do colaborador (dados fictícios).",
    kind: "ilustrativa",
    source: "Docs/UX-PREMIUM/Gestão de Colaboradores Kilvora HCM-2.png",
  },
  hcmPortalColaborador: {
    id: "hcm-portal-colaborador",
    widths: [1600, 800],
    width: 1600,
    height: 900,
    alt: "Ilustração do portal do colaborador do Kilvora HCM, com férias, assiduidade, formação, documentos e solicitações (dados fictícios).",
    kind: "ilustrativa",
    source: "Docs/UX-PREMIUM/Portal do Colaborador Kilvora HCM.png",
  },
  posDashboard: {
    id: "pos-dashboard",
    widths: [1600, 800],
    width: 1600,
    height: 900,
    alt: "Ilustração de um painel do Kilvora POS com vendas, categorias e alertas (dados fictícios).",
    kind: "ilustrativa",
    source: "Docs/UX-PREMIUM/Dashboard POS Kilvora em Português.png",
  },
  posPontoDeVenda: {
    id: "pos-ponto-de-venda",
    widths: [1600, 800],
    width: 1600,
    height: 900,
    alt: "Ilustração do ecrã de ponto de venda do Kilvora POS com produtos e carrinho (dados fictícios).",
    kind: "ilustrativa",
    source: "Docs/UX-PREMIUM/Painel de Vendas Kilvora POS.png",
  },
  posVisaoGeral: {
    id: "pos-visao-geral",
    widths: [1600, 800],
    width: 1600,
    height: 900,
    alt: "Ilustração da visão geral do Kilvora POS com vendas, categorias, alertas e movimentos de stock (dados fictícios).",
    kind: "ilustrativa",
    source: "Referência WEB-PREMIUM-04 (KILVORA-WEB-Premium-Transversal.html, vista POS 1)",
  },
  posSectores: {
    id: "pos-sectores",
    widths: [1600, 800],
    width: 1600,
    height: 900,
    alt: "Ilustração de exemplos de aplicação do Kilvora POS no comércio, na restauração e nos serviços (conceito, dados fictícios).",
    kind: "ilustrativa",
    source: "Referência WEB-PREMIUM-04 (KILVORA-WEB-Premium-Transversal.html, vista POS 4)",
  },
} as const satisfies Record<string, MediaAsset>;

export type MediaKey = keyof typeof media;

export function mediaSrc(asset: MediaAsset, width: number, format: "avif" | "webp"): string {
  return `/media/${asset.id}-${width}.${format}`;
}

export function mediaSrcSet(asset: MediaAsset, format: "avif" | "webp"): string {
  return asset.widths.map((w) => `${mediaSrc(asset, w, format)} ${w}w`).join(", ");
}

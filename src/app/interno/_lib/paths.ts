/** Caminho do detalhe de um pedido na consola interna (A4). */
export function staffTicketPath(id: string): string {
  return `/interno/pedidos/${encodeURIComponent(id)}`;
}

/** Agent Workspace do Service Desk (KG-G2). */
export const supportPaths = {
  queue: "/interno/suporte",
  knowledge: "/interno/suporte/conhecimento",
  configuration: "/interno/suporte/configuracao",
} as const;

export function staffSupportPath(id: string): string {
  return `/interno/suporte/${encodeURIComponent(id)}`;
}

/** Consola comercial Kilvora HCM (WC.INT-HCM): DEMO, propostas com simulação e avaliações. */
export const commercialPaths = { home: "/interno/comercial" } as const;

export function commercialDetailPath(ticketId: string): string {
  return `/interno/comercial/${encodeURIComponent(ticketId)}`;
}

/** Conteúdos e relacionamento (WEB-PREMIUM-02). */
export const webAdminPaths = {
  home: "/interno/conteudos",
  reviews: "/interno/conteudos/avaliacoes",
  campaigns: "/interno/conteudos/campanhas",
  media: "/interno/conteudos/media",
  faq: "/interno/conteudos/faq",
  relationship: "/interno/relacionamento",
} as const;

export function staffRelationshipPath(id: string): string {
  return `/interno/relacionamento/${encodeURIComponent(id)}`;
}

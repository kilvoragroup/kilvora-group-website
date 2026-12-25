/** Caminhos da área do cliente (A3) e MY KILVORA (KG-G1). */
export const portalPaths = {
  home: "/cliente",
  newTicket: "/cliente/pedidos/novo",
  account: "/cliente/conta",
  // MY KILVORA (KG-G1): rotas novas sob /cliente (D-5: as existentes mantêm-se).
  organization: "/cliente/organizacao",
  services: "/cliente/servicos",
  documents: "/cliente/documentos",
  notifications: "/cliente/notificacoes",
  support: "/cliente/suporte",
  // Service Desk (KG-G2)
  newSupportTicket: "/cliente/suporte/novo",
  // Integração comercial HCM (WC.INT-HCM)
  demo: "/cliente/demonstracao",
  proposal: "/cliente/proposta",
  // WEB-PREMIUM-02
  relationship: "/cliente/relacionamento",
  reviews: "/cliente/avaliacoes",
  academy: "/cliente/academia",
} as const;

/** Detalhe de um registo de relacionamento (reclamação, sugestão, elogio, informação). */
export function relationshipPath(id: string): string {
  return `/cliente/relacionamento/${encodeURIComponent(id)}`;
}

export function ticketPath(id: string): string {
  return `/cliente/pedidos/${encodeURIComponent(id)}`;
}

/** Detalhe de um pedido de SUPORTE (KG-G2; domínio independente dos pedidos comerciais). */
export function supportTicketPath(id: string): string {
  return `/cliente/suporte/${encodeURIComponent(id)}`;
}

/** Artigo publicado da base de conhecimento. */
export function knowledgePath(slug: string): string {
  return `/cliente/suporte/conhecimento/${encodeURIComponent(slug)}`;
}

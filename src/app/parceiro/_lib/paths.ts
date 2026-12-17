/** Caminhos do KILVORA PARTNER PORTAL (KG-G3, rota reservada `/parceiro` no Plano Director). */
export const partnerPaths = {
  home: "/parceiro",
  portfolio: "/parceiro/carteira",
  opportunities: "/parceiro/oportunidades",
  prices: "/parceiro/precos",
  agreements: "/parceiro/documentos",
} as const;

export function opportunityPath(id: string): string {
  return `/parceiro/oportunidades/${encodeURIComponent(id)}`;
}

export function proposalPath(id: string): string {
  return `/parceiro/propostas/${encodeURIComponent(id)}`;
}

/** Gestão comercial de parceiros na consola interna. */
export const partnerAdminPaths = {
  home: "/interno/parceiros",
  conflicts: "/interno/parceiros/conflitos",
  proposals: "/interno/parceiros/propostas",
  prices: "/interno/parceiros/precos",
} as const;

export function adminPartnerPath(id: string): string {
  return `/interno/parceiros/${encodeURIComponent(id)}`;
}

export function adminProposalPath(id: string): string {
  return `/interno/parceiros/propostas/${encodeURIComponent(id)}`;
}

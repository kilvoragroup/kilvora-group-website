/** Caminhos do KILVORA PARTNER PORTAL (KG-G3, rota reservada `/parceiro` no Plano Director). */
export const partnerPaths = {
  home: "/parceiro",
  portfolio: "/parceiro/carteira",
  opportunities: "/parceiro/oportunidades",
  prices: "/parceiro/precos",
  agreements: "/parceiro/documentos",
  // KG-B05 (PP05–PP07) e R-G3-05
  commissions: "/parceiro/comissoes",
  library: "/parceiro/biblioteca",
  demos: "/parceiro/demonstracoes",
  support: "/parceiro/suporte",
  mfa: "/parceiro/mfa",
} as const;

export function coursePath(id: string): string {
  return `/parceiro/formacao/${encodeURIComponent(id)}`;
}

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
  commissions: "/interno/parceiros/comissoes",
  library: "/interno/parceiros/biblioteca",
  demos: "/interno/parceiros/demonstracoes",
  mfa: "/interno/parceiros/mfa",
} as const;

export function adminPartnerPath(id: string): string {
  return `/interno/parceiros/${encodeURIComponent(id)}`;
}

export function adminProposalPath(id: string): string {
  return `/interno/parceiros/propostas/${encodeURIComponent(id)}`;
}

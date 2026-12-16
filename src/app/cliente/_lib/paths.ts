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
} as const;

export function ticketPath(id: string): string {
  return `/cliente/pedidos/${encodeURIComponent(id)}`;
}

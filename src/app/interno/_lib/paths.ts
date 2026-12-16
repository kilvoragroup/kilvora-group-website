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

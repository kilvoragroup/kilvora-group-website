import { describe, expect, it } from "vitest";

import { activeHref } from "./workspace-nav";

const links = [
  { href: "/cliente", label: "Pedidos" },
  { href: "/cliente/pedidos/novo", label: "Novo pedido" },
  { href: "/cliente/organizacao", label: "Organização" },
];

describe("ligação activa da área de trabalho", () => {
  it("escolhe o prefixo mais longo", () => {
    expect(activeHref("/cliente", links)).toBe("/cliente");
    expect(activeHref("/cliente/pedidos/novo", links)).toBe("/cliente/pedidos/novo");
    expect(activeHref("/cliente/organizacao/membros", links)).toBe("/cliente/organizacao");
    expect(activeHref("/cliente/pedidos/abc", links)).toBe("/cliente");
  });

  it("não confunde prefixos parciais", () => {
    expect(activeHref("/clientes", links)).toBeNull();
    expect(activeHref("/interno", links)).toBeNull();
  });
});

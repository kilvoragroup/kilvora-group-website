import { describe, expect, it } from "vitest";

import { rawContent } from "@/content";

import { contacts, isPublic, mailtoHref, publicWhatsapp, whatsappHref } from "./contacts";

describe("contactos", () => {
  it("o email institucional aprovado é público", () => {
    expect(contacts.email.value).toBe("contacto.kilvoragroup@gmail.com");
    expect(isPublic(contacts.email)).toBe(true);
    expect(mailtoHref()).toBe("mailto:contacto.kilvoragroup@gmail.com");
    expect(mailtoHref("Pedido de proposta")).toBe(
      "mailto:contacto.kilvoragroup@gmail.com?subject=Pedido%20de%20proposta",
    );
  });

  it("o WhatsApp comercial aprovado (UX-PREMIUM.R1) é publicado só por ligação directa wa.me", () => {
    expect(contacts.whatsapp.status).toBe("aprovado");
    expect(publicWhatsapp()).toEqual({
      label: "+55 47 98457-5883",
      href: "https://wa.me/5547984575883",
    });
  });

  // Número FICTÍCIO, apenas para testar a lógica de activação futura.
  const fictitious = { value: "+000 00 00000-0000", status: "aprovado", source: "teste" } as const;

  it("activação: só publica quando aprovado e com número preenchido", () => {
    expect(publicWhatsapp(fictitious)).toEqual({
      label: "+000 00 00000-0000",
      href: "https://wa.me/00000000000000",
    });
    expect(publicWhatsapp({ ...fictitious, status: "provisorio" })).toBeNull();
    expect(publicWhatsapp({ ...fictitious, value: " " })).toBeNull();
  });

  it("gera ligação directa wa.me apenas com dígitos (sem API)", () => {
    expect(whatsappHref("+000 00 00000-0000")).toBe("https://wa.me/00000000000000");
  });

  it("não define morada nem contactos não documentados", () => {
    expect(Object.keys(contacts).sort()).toEqual(["email", "whatsapp"]);
  });

  it("o conteúdo não contém emails, telefones ou URLs fora da configuração de contactos", () => {
    const text = JSON.stringify(rawContent);
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(text).not.toMatch(/\+?\d[\d\s-]{7,}\d/);
    expect(text).not.toMatch(/https?:\/\//);
  });
});

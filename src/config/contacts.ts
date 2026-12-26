/**
 * Fonte única de contactos públicos.
 *
 * Só contactos com `status: "aprovado"` são apresentados no site.
 * Nunca acrescentar contactos sem confirmação documental do proprietário.
 *
 * - Email público: substituído por decisão expressa do proprietário (WEB-PREMIUM-04.R1). O endereço
 *   anterior continua a ser apenas a conta de acesso do administrador (não é contacto público).
 * - WhatsApp comercial: aprovado expressamente pelo proprietário em UX-PREMIUM.R1 (2026-12-23).
 *   Ligação directa `wa.me`, sem API oficial, rastreadores nem mensagens automáticas.
 * - Morada: não confirmada para publicação → não incluída.
 */
import type { ContentStatus } from "@/content/types";

export type Contact = {
  readonly value: string;
  readonly status: ContentStatus;
  readonly source: string;
};

export const contacts = {
  email: {
    value: "contacto.kilvoragroup@gmail.com",
    status: "aprovado",
    source: "Aprovação expressa do proprietário (WEB-PREMIUM-04.R1)",
  },
  whatsapp: {
    value: "+55 47 98457-5883",
    status: "aprovado",
    source: "Aprovação expressa do proprietário (UX-PREMIUM.R1, 2026-12-23)",
  },
} as const satisfies Record<string, Contact>;

export function isPublic(contact: Contact): boolean {
  return contact.status === "aprovado";
}

/** Link `mailto:` com assunto e corpo opcionais. */
export function mailtoHref(subject?: string, body?: string): string {
  const base = `mailto:${contacts.email.value}`;
  const params = [
    subject ? `subject=${encodeURIComponent(subject)}` : null,
    body ? `body=${encodeURIComponent(body)}` : null,
  ].filter(Boolean);
  return params.length > 0 ? `${base}?${params.join("&")}` : base;
}

/** Link directo `wa.me` (sem API, sem mensagens automáticas). */
export function whatsappHref(phone: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}`;
}

/** WhatsApp publicável, ou `null` enquanto o número não estiver confirmado e preenchido. */
export function publicWhatsapp(
  contact: Contact = contacts.whatsapp,
): { label: string; href: string } | null {
  if (!isPublic(contact) || contact.value.trim() === "") return null;
  return { label: contact.value, href: whatsappHref(contact.value) };
}

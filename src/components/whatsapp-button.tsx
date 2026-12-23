import { publicWhatsapp } from "@/config/contacts";

import { WhatsAppIcon } from "./icons";

/**
 * Botão flutuante de WhatsApp (UX-PREMIUM): ligação directa `wa.me`, sem API, rastreadores nem
 * dependências pagas. Só é apresentado quando o número comercial estiver confirmado em
 * `config/contacts.ts` (`status: "aprovado"`); até lá não aparece (pendência registada).
 * Fica escondido nas áreas de trabalho (portais e consola).
 */
export function WhatsAppButton() {
  const whatsapp = publicWhatsapp();
  if (!whatsapp) return null;

  return (
    <a
      href={whatsapp.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`WhatsApp: ${whatsapp.label}`}
      className="bg-highlight text-highlight-foreground shadow-float hover:shadow-raised fixed right-4 bottom-4 z-30 inline-flex h-14 items-center gap-2 rounded-full px-4 font-semibold transition-[box-shadow,translate] hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:right-6 sm:bottom-6"
    >
      <WhatsAppIcon className="size-6" />
      <span className="hidden sm:inline">WhatsApp</span>
    </a>
  );
}

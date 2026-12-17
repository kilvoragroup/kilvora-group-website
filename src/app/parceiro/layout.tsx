import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { isPortalEnabled } from "@/config/portal";

/** O Partner Portal nunca é indexado (além do `Disallow: /parceiro/` no robots.txt). */
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
};

/**
 * Layout do KILVORA PARTNER PORTAL (KG-G3). Com o portal desligado, qualquer rota `/parceiro/*`
 * dá 404, antes de qualquer leitura de sessão ou contacto com o Supabase.
 */
export default function ParceiroLayout({ children }: { children: ReactNode }) {
  if (!isPortalEnabled()) notFound();
  return children;
}

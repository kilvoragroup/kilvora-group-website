import type { ReactNode } from "react";

import { getContent } from "@/content";

import { Container } from "./container";
import { type WorkspaceLink, WorkspaceNav } from "./workspace-nav";

/**
 * Enquadramento comum das áreas de trabalho (MY KILVORA, consola interna com Service Desk,
 * Agent Workspace e Control Center, e Partner Portal). Só apresentação: SEM leitura de sessão —
 * cada página continua a verificar o utilizador na DAL dentro do seu `<Suspense>`.
 *
 * `data-workspace` esconde a navegação pública, o rodapé e o WhatsApp do website (globals.css).
 */
export function WorkspaceShell({
  headingId,
  brand,
  navLabel,
  links,
  title,
  intro,
  provisional,
  signOut,
  children,
}: {
  headingId: string;
  brand: string;
  navLabel: string;
  links: readonly WorkspaceLink[];
  title: string;
  intro?: string;
  provisional: boolean;
  /** Formulário de saída (Server Action, só por POST). */
  signOut: ReactNode;
  children: ReactNode;
}) {
  const { common } = getContent();
  return (
    <div data-workspace className="bg-surface min-h-full">
      <Container className="flex flex-col gap-6 py-6 lg:flex-row lg:gap-8 lg:py-10">
        <WorkspaceNav
          brand={brand}
          label={navLabel}
          links={links}
          labels={{ collapse: common.workspace.collapse, expand: common.workspace.expand }}
        />
        <section aria-labelledby={headingId} className="min-w-0 flex-1">
          <header className="border-border mb-8 flex flex-wrap items-start justify-between gap-4 border-b pb-6">
            <div className="max-w-3xl">
              <p className="text-muted-foreground mb-2 text-xs font-semibold tracking-wider uppercase">
                {brand}
              </p>
              <h1 id={headingId} className="text-heading font-semibold text-balance">
                {title}
              </h1>
              {intro && <p className="text-muted-foreground mt-3 text-pretty">{intro}</p>}
              {provisional && (
                <p className="border-warning bg-warning/15 mt-4 inline-flex rounded-full border px-3 py-1 text-xs font-semibold">
                  {common.inValidation}
                </p>
              )}
            </div>
            {signOut}
          </header>
          {children}
        </section>
      </Container>
    </div>
  );
}

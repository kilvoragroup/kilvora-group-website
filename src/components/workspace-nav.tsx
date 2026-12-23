"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { SIDEBAR_STORAGE_KEY } from "@/lib/theme";
import { cx } from "@/lib/cx";

import { SidebarIcon } from "./icons";

export type WorkspaceLink = { readonly href: string; readonly label: string };

/** Ligação activa: a de prefixo mais longo que corresponde ao caminho actual. */
export function activeHref(pathname: string, links: readonly WorkspaceLink[]): string | null {
  let best: string | null = null;
  for (const { href } of links) {
    const match = pathname === href || pathname.startsWith(`${href}/`);
    if (match && (!best || href.length > best.length)) best = href;
  }
  return best;
}

function toggleSidebar() {
  const html = document.documentElement;
  const collapsed = html.getAttribute("data-sidebar") !== "collapsed";
  if (collapsed) html.setAttribute("data-sidebar", "collapsed");
  else html.removeAttribute("data-sidebar");
  try {
    if (collapsed) localStorage.setItem(SIDEBAR_STORAGE_KEY, "collapsed");
    else localStorage.removeItem(SIDEBAR_STORAGE_KEY);
  } catch {
    // Sem armazenamento: vale só para esta página.
  }
}

/**
 * Navegação lateral das áreas de trabalho. Em ecrãs largos é uma barra lateral fixa e
 * recolhível (estado em `<html data-sidebar>`, aplicado antes da pintura); em ecrãs estreitos é
 * uma faixa horizontal deslizável. A ligação activa tem `aria-current="page"`.
 */
export function WorkspaceNav({
  brand,
  label,
  links,
  labels,
}: {
  brand: string;
  label: string;
  links: readonly WorkspaceLink[];
  labels: { collapse: string; expand: string };
}) {
  const pathname = usePathname();
  const current = activeHref(pathname, links);

  return (
    <aside className="ws-sidebar lg:sticky lg:top-20 lg:shrink-0 lg:self-start">
      <nav
        aria-label={label}
        className="border-border bg-elevated shadow-card flex flex-col gap-3 rounded-xl border p-3"
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="ws-label text-primary text-sm leading-tight font-bold tracking-wide text-balance">
            {brand}
          </p>
          <button
            type="button"
            onClick={toggleSidebar}
            className="text-muted-foreground hover:bg-muted hover:text-foreground hidden size-8 shrink-0 items-center justify-center rounded-md lg:inline-flex"
          >
            <SidebarIcon className="size-4" />
            <span className="ws-label sr-only">{labels.collapse}</span>
            <span className="ws-collapsed-only sr-only">{labels.expand}</span>
          </button>
        </div>
        {links.length > 0 && (
          <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {links.map((link) => {
              const active = link.href === current;
              return (
                <li key={link.href} className="shrink-0">
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    title={link.label}
                    className={cx(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none",
                      active
                        ? "bg-primary text-primary-foreground shadow-card"
                        : "text-foreground hover:bg-muted",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="ws-collapsed-only size-5 shrink-0 items-center justify-center text-xs font-bold"
                    >
                      {link.label.charAt(0)}
                    </span>
                    <span className="ws-label">{link.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
    </aside>
  );
}

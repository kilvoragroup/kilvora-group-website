"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { activeState, type ResolvedNavItem } from "@/config/navigation";
import { cx } from "@/lib/cx";

import { ChevronDownIcon } from "./icons";
import { UiIcon } from "./premium-icons";

type MegaMenuProps = {
  items: ResolvedNavItem[];
  label: string;
  overviewLabel: string;
};

const linkBase =
  "inline-flex h-10 items-center gap-1.5 text-sm font-medium transition-colors motion-reduce:transition-none hover:text-gold";

/** Navegação principal desktop com painéis (padrão «disclosure»). */
export function MegaMenu({ items, label, overviewLabel }: MegaMenuProps) {
  const pathname = usePathname();
  const [openId, setOpenId] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const baseId = useId();

  // Com Cache Components, a rota fica oculta (Activity) em vez de desmontada:
  // fechar o painel quando o componente é ocultado.
  useLayoutEffect(() => () => setOpenId(null), []);

  useEffect(() => {
    if (!openId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenId(null);
        buttonRefs.current[openId]?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setOpenId(null);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [openId]);

  const close = () => setOpenId(null);

  return (
    <nav ref={navRef} aria-label={label} className="hidden lg:block">
      <ul className="flex items-center gap-3 xl:gap-8">
        {items.map((item) => {
          const state = activeState(pathname, item.href);
          const children = item.children ?? [];

          if (children.length === 0) {
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  aria-current={state === "page" ? "page" : undefined}
                  className={cx(linkBase, state && "text-gold")}
                >
                  {item.label}
                </Link>
              </li>
            );
          }

          const panelId = `${baseId}-${item.id}`;
          const open = openId === item.id;
          return (
            <li
              key={item.id}
              className="relative"
              // Fecha o painel quando o foco sai do item (botão + painel).
              onBlur={(event) => {
                if (open && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  close();
                }
              }}
            >
              <button
                ref={(el) => {
                  buttonRefs.current[item.id] = el;
                }}
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpenId(open ? null : item.id)}
                className={cx(linkBase, (open || state) && "text-gold")}
              >
                {item.label}
                <ChevronDownIcon
                  className={cx(
                    "text-gold size-3.5 transition-transform motion-reduce:transition-none",
                    open && "rotate-180",
                  )}
                />
              </button>

              <div
                id={panelId}
                hidden={!open}
                className="border-gold/35 bg-background shadow-float absolute top-full -left-6 mt-1 w-80 rounded-2xl border p-2"
              >
                <ul>
                  {children.map((child) => {
                    const childState = activeState(pathname, child.href);
                    return (
                      <li key={child.href}>
                        <Link
                          href={child.href}
                          onNavigate={close}
                          aria-current={childState === "page" ? "page" : undefined}
                          className={cx(
                            "hover:bg-foreground/5 flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-bold transition-colors motion-reduce:transition-none",
                            childState && "bg-foreground/5",
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block">{child.label}</span>
                            {child.description && (
                              <span className="text-muted-foreground mt-0.5 block text-xs font-normal">
                                {child.description}
                              </span>
                            )}
                          </span>
                          <UiIcon name="next" className="text-gold ml-auto size-4" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <Link
                  href={item.href}
                  onNavigate={close}
                  aria-current={state === "page" ? "page" : undefined}
                  className="border-foreground/15 text-gold mt-1 flex items-center justify-between border-t px-3 py-3 text-sm font-bold"
                >
                  {overviewLabel} · {item.label}
                  <UiIcon name="ne" className="size-4" />
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

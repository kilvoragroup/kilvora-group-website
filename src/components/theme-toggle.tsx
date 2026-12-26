"use client";

import { useCallback, useSyncExternalStore } from "react";

import { THEME_STORAGE_KEY, type Theme, isTheme, themeAttribute } from "@/lib/theme";
import { cx } from "@/lib/cx";

import { MonitorIcon, MoonIcon, SunIcon } from "./icons";

type Labels = { label: string; light: string; dark: string; system: string };

const EVENT = "kg-theme-change";

function read(): Theme {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(value) ? value : "system";
  } catch {
    return "system";
  }
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  media?.addEventListener("change", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
    media?.removeEventListener("change", onChange);
  };
}

function systemDark(): boolean {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

/** Aplica e guarda uma preferência de tema (mesma política do selector completo). */
export function applyTheme(next: Theme) {
  try {
    if (next === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Sem armazenamento: aplica-se só a esta página.
  }
  const attribute = themeAttribute(next);
  if (attribute) document.documentElement.setAttribute("data-theme", attribute);
  else document.documentElement.removeAttribute("data-theme");
  window.dispatchEvent(new Event(EVENT));
}

/** Tema efectivo (Marfim/Azul-noite), resolvendo «automático» pelo dispositivo; null no servidor. */
function readEffective(): "light" | "dark" {
  const theme = read();
  if (theme === "system") return systemDark() ? "dark" : "light";
  return theme;
}

export function useEffectiveTheme(): "light" | "dark" | null {
  return useSyncExternalStore(subscribe, readEffective, () => null);
}

/**
 * Botão compacto do cabeçalho (referência Premium Transversal): alterna Marfim ↔ Azul-noite.
 * A opção «automático» continua no selector completo (menu móvel e áreas de trabalho).
 */
export function ThemeSwitch({ labels, className }: { labels: Labels; className?: string }) {
  const effective = useEffectiveTheme();
  const toDark = effective !== "dark";
  const label = `${labels.label}: ${toDark ? labels.dark : labels.light}`;
  return (
    <button
      type="button"
      onClick={() => applyTheme(toDark ? "dark" : "light")}
      aria-label={label}
      title={label}
      className={cx(
        "text-gold hover:bg-foreground/10 inline-grid size-9 shrink-0 place-items-center rounded-full",
        className,
      )}
    >
      {effective === "dark" ? <SunIcon className="size-5" /> : <MoonIcon className="size-5" />}
    </button>
  );
}

/**
 * Selector de tema (claro, escuro, automático) como grupo de opções acessível.
 * No servidor nenhuma opção aparece marcada: evita divergência de hidratação, e o tema
 * efectivo já foi aplicado antes da pintura pelo script do `<head>` (`src/lib/theme.ts`).
 */
export function ThemeToggle({
  labels,
  className,
  "data-workspace-visible": workspaceVisible,
}: {
  labels: Labels;
  className?: string;
  /** Mantém o selector visível nas áreas de trabalho, mesmo em ecrãs estreitos. */
  "data-workspace-visible"?: boolean;
}) {
  const theme = useSyncExternalStore(subscribe, read, () => null);

  const choose = useCallback((next: Theme) => applyTheme(next), []);

  const options: { value: Theme; label: string; Icon: typeof SunIcon }[] = [
    { value: "light", label: labels.light, Icon: SunIcon },
    { value: "dark", label: labels.dark, Icon: MoonIcon },
    { value: "system", label: labels.system, Icon: MonitorIcon },
  ];

  return (
    <div
      role="radiogroup"
      aria-label={labels.label}
      data-workspace-visible={workspaceVisible ? "" : undefined}
      className={cx("border-border bg-surface inline-flex rounded-full border p-0.5", className)}
    >
      {options.map(({ value, label, Icon }) => {
        const checked = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={label}
            title={label}
            onClick={() => choose(value)}
            className={cx(
              "inline-flex size-7 items-center justify-center rounded-full transition-colors motion-reduce:transition-none",
              checked
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
          </button>
        );
      })}
    </div>
  );
}

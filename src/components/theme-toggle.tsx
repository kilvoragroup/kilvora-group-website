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
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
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

  const choose = useCallback((next: Theme) => {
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
  }, []);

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

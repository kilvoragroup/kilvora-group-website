import { cx } from "@/lib/cx";

/**
 * Classes dos controlos de formulário do portal. Função pura, sem `"use client"`: pode ser usada
 * em Server Components (p. ex. o selector GET de `/interno/admin/organizacoes`) e em componentes
 * de cliente (reexportada por `portal-forms.tsx`).
 */
export const controlClasses = (error?: string) =>
  cx(
    "bg-background text-foreground w-full rounded-md border px-3 text-base",
    "focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
    error ? "border-danger" : "border-input",
  );

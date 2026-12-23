/**
 * Temas claro, escuro e automático (UX-PREMIUM).
 *
 * - A preferência vive só no navegador (`localStorage`), nunca no servidor nem em cookies:
 *   as páginas continuam estáticas/PPR e não há leitura de pedidos para o tema.
 * - «Automático» remove `data-theme` e deixa `prefers-color-scheme` decidir (tokens.css).
 * - O script inline corre no `<head>` antes da pintura: sem flash de tema.
 */
export const THEME_STORAGE_KEY = "kg-theme";
/** Barra lateral recolhida das áreas de trabalho (mesmo mecanismo, sem flash). */
export const SIDEBAR_STORAGE_KEY = "kg-sidebar";

export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

export function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

/** Valor de `data-theme` para uma preferência («automático» não fixa atributo). */
export function themeAttribute(theme: Theme): "light" | "dark" | null {
  return theme === "system" ? null : theme;
}

/**
 * Script inline (CSP já admite `'unsafe-inline'`, ver security-headers.ts). Sem dependências,
 * tolerante a `localStorage` indisponível (modo privado, bloqueio de armazenamento).
 */
export const themeInitScript = `(function(){try{var d=document.documentElement;var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(t==="light"||t==="dark"){d.setAttribute("data-theme",t)}if(localStorage.getItem(${JSON.stringify(
  SIDEBAR_STORAGE_KEY,
)})==="collapsed"){d.setAttribute("data-sidebar","collapsed")}}catch(e){}})();`;

import { describe, expect, it } from "vitest";

import {
  SIDEBAR_STORAGE_KEY,
  THEME_STORAGE_KEY,
  isTheme,
  themeAttribute,
  themeInitScript,
} from "./theme";

type Html = { attrs: Record<string, string>; setAttribute(k: string, v: string): void };

function run(stored: string | null, { throws = false, sidebar = null as string | null } = {}) {
  const html: Html = {
    attrs: {},
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
  };
  const storage = {
    getItem: (k: string) => {
      if (throws) throw new Error("bloqueado");
      return k === THEME_STORAGE_KEY ? stored : k === SIDEBAR_STORAGE_KEY ? sidebar : null;
    },
  };
  new Function("localStorage", "document", themeInitScript)(storage, { documentElement: html });
  return html.attrs;
}

describe("temas", () => {
  it("aceita só claro, escuro e automático", () => {
    expect(["light", "dark", "system"].every(isTheme)).toBe(true);
    expect(isTheme("sepia")).toBe(false);
    expect(isTheme(null)).toBe(false);
  });

  it("automático não fixa data-theme", () => {
    expect(themeAttribute("system")).toBeNull();
    expect(themeAttribute("dark")).toBe("dark");
  });

  it("o script inicial aplica só valores válidos e tolera armazenamento indisponível", () => {
    expect(run("dark")["data-theme"]).toBe("dark");
    expect(run("light")["data-theme"]).toBe("light");
    expect(run("system")["data-theme"]).toBeUndefined();
    expect(run("<script>")["data-theme"]).toBeUndefined();
    expect(run(null, { throws: true })).toEqual({});
  });

  it("o script inicial repõe a barra lateral recolhida sem flash", () => {
    expect(run(null, { sidebar: "collapsed" })["data-sidebar"]).toBe("collapsed");
    expect(run(null, { sidebar: "outro" })["data-sidebar"]).toBeUndefined();
  });
});

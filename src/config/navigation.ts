/**
 * Fonte única da navegação (cabeçalho, menu móvel, rodapé e sitemap).
 * Máximo de dois níveis. Inspiração estrutural apenas — sem elementos de terceiros.
 */
import { areaHref, areas, areaSlugs } from "@/content/areas";
import { productHref, products, productSlugs } from "@/content/products";
import { resolve, v, type PtLocale, type Text } from "@/content/types";

import { site } from "./site";

export type NavLink = { label: Text; href: string; description?: Text };
export type NavItem = NavLink & { id: string; children?: NavLink[] };

export const mainNav: NavItem[] = [
  {
    id: "areas",
    label: "Áreas",
    href: "/areas",
    description: v("Áreas de actuação", "Áreas de atuação"),
    children: areaSlugs.map((slug) => ({
      label: areas[slug].name,
      href: areaHref(slug),
      description: areas[slug].summary,
    })),
  },
  {
    id: "produtos",
    label: "Produtos",
    href: "/produtos",
    description: "Produtos da KILVORA GROUP",
    children: productSlugs.map((slug) => ({
      label: products[slug].name,
      href: productHref(slug),
      description: products[slug].category,
    })),
  },
  { id: "solucoes", label: "Soluções", href: "/solucoes" },
  { id: "websites", label: "Websites", href: "/websites" },
  { id: "academia", label: "Academia", href: "/academia" },
  { id: "parceiros", label: "Parceiros", href: "/parceiros" },
  { id: "sobre", label: "Sobre", href: "/sobre" },
  { id: "contactos", label: v("Contactos", "Contato"), href: "/contactos" },
];

/**
 * Recursos de apoio (WEB-PREMIUM-02): rodapé e sitemap. A Academia está também no menu principal
 * desde WEB-PREMIUM-04.R1.
 */
export const resourceNav: NavLink[] = [
  { label: "Perguntas frequentes", href: "/perguntas-frequentes" },
  { label: "Media & Academy", href: "/academia" },
  { label: v("Reclamações e sugestões", "Reclamações e sugestões"), href: "/relacionamento" },
];

/**
 * Rotas da área de clientes — RESERVADAS para W3 (portal de clientes).
 * Não existem páginas nem autenticação nesta fase.
 */
export const clientRoutes = {
  signIn: "/cliente/entrar",
  signUp: "/cliente/criar-conta",
  recover: "/cliente/recuperar",
} as const;

export const navActions = {
  /**
   * Indisponível por omissão: apresentado sem ligação, com a indicação «Em breve». Só fica
   * disponível com o portal activo (P1), decidido no servidor em `getNavigation`.
   */
  signIn: { label: "Entrar", href: clientRoutes.signIn, available: false },
  proposal: { label: "Solicitar proposta", href: "/contactos#proposta", available: true },
} as const;

export type NavigationOptions = {
  /**
   * Estado do interruptor do portal (`isPortalEnabled()`), passado por um componente de
   * servidor. Este módulo não importa `@/config/portal` porque também é usado por componentes
   * de cliente: assim o validador da configuração Supabase não entra no bundle do navegador.
   */
  portalEnabled?: boolean;
};

export function getNavigation(
  locale: PtLocale = site.locale,
  { portalEnabled = false }: NavigationOptions = {},
) {
  const actions = {
    ...navActions,
    signIn: { ...navActions.signIn, available: portalEnabled },
  };
  return { main: resolve(mainNav, locale), resources: resolve(resourceNav, locale), actions };
}

export type ResolvedNavItem = ReturnType<typeof getNavigation>["main"][number];

function normalize(path: string): string {
  const clean = path.split("#")[0]!.split("?")[0]!;
  return clean.length > 1 ? clean.replace(/\/$/, "") : clean;
}

/**
 * Estado activo de uma ligação para o caminho actual:
 * - "page": é a página actual (aria-current="page");
 * - "section": a página actual está dentro desta secção (realce visual);
 * - null: inactiva.
 */
export function activeState(pathname: string, href: string): "page" | "section" | null {
  const current = normalize(pathname);
  const target = normalize(href);
  if (current === target) return "page";
  if (target !== "/" && current.startsWith(`${target}/`)) return "section";
  return null;
}

/** Caminhos públicos do site (sem âncoras nem rotas reservadas), para o sitemap. */
export function publicPaths(): string[] {
  const paths = new Set<string>(["/"]);
  for (const item of mainNav) {
    paths.add(normalize(item.href));
    for (const child of item.children ?? []) paths.add(normalize(child.href));
  }
  for (const link of resourceNav) paths.add(normalize(link.href));
  return [...paths];
}

/** Secções-âncora das páginas de área (navegação contextual). */
export const areaSections = {
  overview: { id: "visao-geral", label: "Visão geral" },
  services: { id: "servicos", label: "Serviços" },
  related: { id: "relacionados", label: "Relacionados" },
  contact: { id: "contacto", label: v("Contacto", "Contato") },
} satisfies Record<string, { id: string; label: Text }>;

export function getAreaSections(hasRelated: boolean, locale: PtLocale = site.locale) {
  const s = resolve(areaSections, locale);
  return [s.overview, s.services, ...(hasRelated ? [s.related] : []), s.contact];
}

/**
 * Portfólio de websites desenvolvidos pela KILVORA GROUP (WC-PORTFOLIO).
 *
 * Regra de publicação: a marca, o nome e as imagens de um cliente só são apresentados com
 * `authorization: "concedida"` (autorização de utilização registada pelo proprietário).
 * Enquanto `pendente`, o projecto não aparece no website, as imagens ficam fora de `public/`
 * (`assets-pendentes/`, ignorado pelo Git) e a página mostra apenas a apresentação genérica.
 *
 * Descrição factual, baseada no próprio website do cliente; sem métricas nem testemunhos.
 * O portfólio de websites é apresentado separadamente do produto Kilvora HCM.
 */
import { v, type Text } from "./types";

export type PortfolioAuthorization = "pendente" | "concedida";

export type PortfolioProject = {
  id: string;
  client: string;
  url: string;
  authorization: PortfolioAuthorization;
  /** Referência da autorização (data e forma), obrigatória quando concedida. */
  authorizationRef: string | null;
  sector: Text;
  market: string;
  description: Text;
  scope: Text[];
  /** Caminhos em `public/` — só preenchidos depois da autorização. */
  images: { src: string; alt: Text; device: "desktop" | "mobile"; width: number; height: number }[];
};

export const portfolioProjects: PortfolioProject[] = [
  {
    id: "yonne-reis",
    client: "YONNE REIS",
    url: "https://yonne-reis.com.br/",
    authorization: "pendente",
    authorizationRef: null,
    sector: v(
      "Beleza, estética e formação profissional",
      "Beleza, estética e formação profissional",
    ),
    market: "Brasil · São Paulo",
    description: v(
      "Website institucional de um estúdio de nail design em Vila Formosa, São Paulo, que reúne os serviços de estúdio, a academia de formação profissional, SPA e estética, e a loja profissional, com agendamento de horário.",
      "Website institucional de um estúdio de nail design na Vila Formosa, São Paulo, que reúne os serviços de estúdio, a academia de formação profissional, SPA e estética, e a loja profissional, com agendamento de horário.",
    ),
    scope: [
      v(
        "Website responsivo para computador e telemóvel",
        "Website responsivo para computador e celular",
      ),
      v(
        "Secções por linha de negócio: estúdio, academia, SPA e estética, loja",
        "Seções por linha de negócio: estúdio, academia, SPA e estética, loja",
      ),
      v("Chamadas para agendamento de horário", "Chamadas para agendamento de horário"),
    ],
    images: [],
  },
];

export const portfolioPage = {
  title: v("Portfólio de websites", "Portfólio de websites"),
  intro: v(
    "Websites desenvolvidos pela KILVORA GROUP para clientes de diferentes sectores. Cada projecto é publicado apenas com a autorização do respectivo cliente.",
    "Websites desenvolvidos pela KILVORA GROUP para clientes de diferentes setores. Cada projeto é publicado apenas com a autorização do respectivo cliente.",
  ),
  empty: v(
    "Os projectos do portfólio serão apresentados após a autorização de utilização de cada cliente.",
    "Os projetos do portfólio serão apresentados após a autorização de utilização de cada cliente.",
  ),
  visit: "Visitar o website",
};

/** Projectos publicáveis: autorização concedida e referência registada. */
export function publishedProjects(projects: PortfolioProject[] = portfolioProjects) {
  return projects.filter(
    (project) => project.authorization === "concedida" && !!project.authorizationRef,
  );
}

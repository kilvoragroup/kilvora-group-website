/**
 * FAQ — Formação e conhecimento. Fontes: `src/content/areas.ts` (área Formação, Dossiê §7.5),
 * `src/content/catalog/hcm.ts`, `src/content/partner-program.ts` e `src/content/support.ts`.
 */
import type { FaqEntry } from "../types";
import { v } from "../../types";

const base = { area: "formacao", reviewedAt: "2026-12-25" } as const;
const owner = "Formação KILVORA GROUP";

export const formacaoFaq: readonly FaqEntry[] = [
  {
    ...base,
    id: "formacao-oferta",
    category: "geral",
    question: v(
      "Que formação oferece a KILVORA GROUP?",
      "Que treinamentos a KILVORA GROUP oferece?",
    ),
    answer: v(
      "A área de Formação abrange formação profissional, cursos e workshops, capacitação tecnológica, gestão e negócios, competências digitais e conteúdos educativos. Este âmbito está em validação.",
      "A área de Formação abrange formação profissional, cursos e workshops, capacitação tecnológica, gestão e negócios, competências digitais e conteúdos educativos. Este escopo está em validação.",
    ),
    availability: "nao-aplicavel",
    status: "publicada",
    source: "src/content/areas.ts (Dossiê §7.5)",
    owner,
    related: ["formacao-certificados"],
  },
  {
    ...base,
    id: "formacao-certificados",
    category: "limitacoes",
    question: v(
      "As formações dão certificado com reconhecimento oficial?",
      "Os treinamentos dão certificado com reconhecimento oficial?",
    ),
    answer:
      "A emissão de qualificações ou certificados com reconhecimento oficial depende dos requisitos legais aplicáveis.",
    availability: "nao-aplicavel",
    status: "publicada",
    source: "src/content/areas.ts (nota da área Formação, Dossiê §7.5)",
    owner,
  },
  {
    ...base,
    id: "formacao-hcm",
    category: "implementacao",
    question: v(
      "Há formação para utilizadores do Kilvora HCM?",
      "Há treinamento para usuários do Kilvora HCM?",
    ),
    answer: v(
      "Sim. A formação remota está prevista como serviço complementar e faz parte da entrada em serviço; a implementação Assistida inclui orientação de utilização.",
      "Sim. O treinamento remoto está previsto como serviço complementar e faz parte da entrada em serviço; a implementação Assistida inclui orientação de utilização.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: "src/content/catalog/hcm.ts (Proposta comercial Kilvora HCM v3.1); src/content/hcm.ts",
    owner,
  },
  {
    ...base,
    id: "formacao-parceiros",
    category: "funcionalidades",
    question: v("Os parceiros têm acesso a formação?", "Os parceiros têm acesso a treinamento?"),
    answer: v(
      "Sim. O portal de parceiros inclui uma biblioteca de materiais comerciais aprovados e percursos de formação sobre as soluções.",
      "Sim. O portal de parceiros inclui uma biblioteca de materiais comerciais aprovados e trilhas de treinamento sobre as soluções.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: "src/content/partner-program.ts",
    owner,
  },
  {
    ...base,
    id: "formacao-base-conhecimento",
    category: "suporte",
    question: v(
      "Onde encontro artigos de ajuda sobre os produtos?",
      "Onde encontro artigos de ajuda sobre os produtos?",
    ),
    answer: v(
      "Na base de conhecimento da área de Suporte do MY KILVORA, onde pode pesquisar os artigos publicados para clientes.",
      "Na base de conhecimento da área de Suporte do MY KILVORA, onde você pode pesquisar os artigos publicados para clientes.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: "src/content/support.ts (base de conhecimento)",
    owner,
    related: ["sd-base-conhecimento"],
  },
  {
    ...base,
    id: "formacao-videos",
    category: "suporte",
    question: "Existem tutoriais em vídeo dos produtos?",
    answer: null,
    availability: "planeado",
    status: "rascunho",
    source: "Sem fonte aprovada",
    owner,
  },
];

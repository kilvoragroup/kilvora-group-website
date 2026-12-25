/**
 * Centro de Perguntas Frequentes (WEB-PREMIUM-02, DP-WEB-16) — tipos do catálogo versionado.
 *
 * Regras editoriais (verificadas em `faq.test.ts`):
 * - Só respostas fundamentadas numa fonte identificada (`source`), com responsável (`owner`) e
 *   data de revisão (`reviewedAt`). Sem fonte suficiente: `status: "rascunho"` e `answer: null`
 *   (a pergunta fica pendente de validação e NUNCA é publicada).
 * - Sem preços, percentagens, certificações, SLA, integrações ou garantias legais inventados.
 *   Valores comerciais vivem só no catálogo central (`src/content/catalog/hcm.ts`).
 * - `availability` distingue o que está disponível, em homologação ou planeado.
 * - A administração pode acrescentar, rever ou despublicar perguntas na consola (camada da base
 *   de dados `web_faq_entries`, quando activa); este catálogo é a base versionada.
 */
import type { Text } from "../types";

export const faqAreas = [
  "grupo",
  "hcm",
  "core",
  "pos",
  "my-kilvora",
  "service-desk",
  "parceiros",
  "subscricoes",
  "seguranca",
  "formacao",
] as const;
export type FaqArea = (typeof faqAreas)[number];

export const faqCategories = [
  "geral",
  "funcionalidades",
  "beneficios",
  "utilizacao",
  "requisitos",
  "mercados",
  "licenciamento",
  "precos",
  "implementacao",
  "migracao",
  "integracoes",
  "suporte",
  "seguranca",
  "limitacoes",
] as const;
export type FaqCategory = (typeof faqCategories)[number];

/** disponivel: em uso real; homologacao: implementado, em homologação; planeado: previsto. */
export type FaqAvailability = "disponivel" | "homologacao" | "planeado" | "nao-aplicavel";
export type FaqEditorialStatus = "publicada" | "rascunho";

export type FaqEntry = {
  /** Identificador estável, minúsculas e hífenes, prefixado pela área (ex.: `hcm-o-que-e`). */
  readonly id: string;
  readonly area: FaqArea;
  readonly category: FaqCategory;
  readonly question: Text;
  /** `null` só em rascunho (pergunta pendente de validação). */
  readonly answer: Text | null;
  readonly availability: FaqAvailability;
  readonly status: FaqEditorialStatus;
  /** Documento ou ficheiro de onde a resposta foi retirada. */
  readonly source: string;
  /** Função responsável pela resposta (nunca nomes de pessoas). */
  readonly owner: string;
  /** Data da última revisão (AAAA-MM-DD). */
  readonly reviewedAt: string;
  readonly keywords?: readonly string[];
  /** Ids de perguntas relacionadas (existentes no catálogo). */
  readonly related?: readonly string[];
};

/**
 * FAQ — Programa de parceiros. Fonte: `src/content/partner-program.ts` e `src/content/partner.ts`.
 * CONFIDENCIALIDADE: nunca condições financeiras nem remuneração de revenda (reservadas ao Partner
 * Portal, para parceiros aprovados com contrato válido e MFA).
 */
import type { FaqEntry } from "../types";
import { v } from "../../types";

const base = { area: "parceiros", reviewedAt: "2026-12-25" } as const;
const owner = "Programa de Parceiros";
const srcProgram = "src/content/partner-program.ts (página do programa de parceiros)";

export const parceirosFaq: readonly FaqEntry[] = [
  {
    ...base,
    id: "parceiros-o-que-e",
    category: "geral",
    question: "O que é o programa de parceiros da KILVORA GROUP?",
    answer: v(
      "É um programa para empresas e profissionais que pretendem apresentar as soluções da KILVORA GROUP, como o Kilvora HCM, aos seus clientes, com acompanhamento comercial e técnico.",
      "É um programa para empresas e profissionais que desejam apresentar as soluções da KILVORA GROUP, como o Kilvora HCM, a seus clientes, com acompanhamento comercial e técnico.",
    ),
    availability: "nao-aplicavel",
    status: "publicada",
    source: srcProgram,
    owner,
    keywords: ["parceiros", "revenda", "programa"],
    related: ["parceiros-aderir", "parceiros-beneficios"],
  },
  {
    ...base,
    id: "parceiros-beneficios",
    category: "beneficios",
    question: "O que oferece o programa aos parceiros?",
    answer: v(
      "Portal de parceiros dedicado, preçário oficial actualizado, protecção da carteira, biblioteca de materiais e formação, demonstrações acompanhadas e suporte integrado no Service Desk.",
      "Portal de parceiros dedicado, tabela oficial atualizada, proteção da carteira, biblioteca de materiais e treinamento, demonstrações acompanhadas e suporte integrado ao Service Desk.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcProgram,
    owner,
  },
  {
    ...base,
    id: "parceiros-aderir",
    category: "utilizacao",
    question: "Como me torno parceiro?",
    answer: v(
      "Crie uma conta individual na área de clientes, submeta a candidatura no portal de parceiros e, após aprovação, formalize o acordo de confidencialidade e o contrato e active a autenticação em dois passos.",
      "Crie uma conta individual na área do cliente, envie a candidatura no portal de parceiros e, após aprovação, formalize o acordo de confidencialidade e o contrato e ative a autenticação em duas etapas.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcProgram,
    owner,
    related: ["parceiros-mfa"],
  },
  {
    ...base,
    id: "parceiros-analise",
    category: "requisitos",
    question: v("Todas as candidaturas são aceites?", "Todas as candidaturas são aceitas?"),
    answer: v(
      "Não automaticamente. A equipa comercial analisa cada candidatura antes de qualquer aprovação.",
      "Não automaticamente. A equipe comercial analisa cada candidatura antes de qualquer aprovação.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcProgram,
    owner,
  },
  {
    ...base,
    id: "parceiros-condicoes",
    category: "precos",
    question: "Quais são as condições comerciais para parceiros?",
    answer:
      "As condições comerciais do programa são reservadas: são apresentadas apenas a parceiros aprovados, com contrato válido, no portal de parceiros.",
    availability: "homologacao",
    status: "publicada",
    source: `${srcProgram} (adenda de confidencialidade comercial)`,
    owner,
  },
  {
    ...base,
    id: "parceiros-mfa",
    category: "seguranca",
    question: v(
      "A autenticação em dois passos é obrigatória para parceiros?",
      "A autenticação em duas etapas é obrigatória para parceiros?",
    ),
    answer: v(
      "Sim. O acesso ao portal de parceiros exige autenticação em dois passos.",
      "Sim. O acesso ao portal de parceiros exige autenticação em duas etapas.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: `${srcProgram}; documentacao/engenharia/kg-b05-partner-advanced.md`,
    owner: "Segurança e Privacidade",
    keywords: ["MFA", "TOTP", "dois passos"],
  },
  {
    ...base,
    id: "parceiros-precos-propostas",
    category: "precos",
    question: v(
      "A que preço apresento as propostas aos meus clientes?",
      "A que preço apresento as propostas a meus clientes?",
    ),
    answer:
      "As propostas são sempre apresentadas ao preço oficial da KILVORA GROUP, com aprovação central.",
    availability: "homologacao",
    status: "publicada",
    source: srcProgram,
    owner,
  },
  {
    ...base,
    id: "parceiros-contrato-propostas",
    category: "requisitos",
    question: v(
      "Posso submeter propostas antes de ter contrato?",
      "Posso enviar propostas antes de ter contrato?",
    ),
    answer: v(
      "Não. Sem contrato de parceria aprovado e vigente não é possível criar nem submeter propostas.",
      "Não. Sem contrato de parceria aprovado e vigente não é possível criar nem enviar propostas.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: "src/content/partner.ts (Partner Portal — propostas)",
    owner,
  },
  {
    ...base,
    id: "parceiros-carteira",
    category: "funcionalidades",
    question: "Como é protegida a minha carteira de oportunidades?",
    answer: v(
      "Através do registo de oportunidades com deduplicação e resolução central de conflitos comerciais.",
      "Por meio do registro de oportunidades com deduplicação e resolução central de conflitos comerciais.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcProgram,
    owner,
  },
  {
    ...base,
    id: "parceiros-demonstracoes",
    category: "funcionalidades",
    question: v(
      "Posso pedir demonstrações para os meus clientes?",
      "Posso solicitar demonstrações para meus clientes?",
    ),
    answer: v(
      "Sim. Os pedidos de demonstração decorrem em ambiente controlado, sempre com dados fictícios.",
      "Sim. Os pedidos de demonstração acontecem em ambiente controlado, sempre com dados fictícios.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcProgram,
    owner,
  },
];

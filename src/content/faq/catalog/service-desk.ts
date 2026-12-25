/**
 * FAQ — KILVORA SERVICE DESK (suporte técnico no MY KILVORA). Fontes: `src/content/support.ts`,
 * `src/content/my-kilvora.ts` e `documentacao/engenharia/kg-g2-service-desk.md`. Implementado e
 * em homologação; metas de serviço indicativas e anexos bloqueados.
 */
import type { FaqEntry } from "../types";
import { v } from "../../types";

const base = { area: "service-desk", reviewedAt: "2026-12-25" } as const;
const owner = "Suporte KILVORA";
const srcSd = "src/content/support.ts (textos do Service Desk)";

export const serviceDeskFaq: readonly FaqEntry[] = [
  {
    ...base,
    id: "sd-o-que-e",
    category: "geral",
    question: "O que é o KILVORA SERVICE DESK?",
    answer: v(
      "É o suporte técnico dos produtos KILVORA, integrado no MY KILVORA: permite pedir ajuda, conversar com a equipa e acompanhar os pedidos de suporte da sua organização.",
      "É o suporte técnico dos produtos KILVORA, integrado ao MY KILVORA: permite pedir ajuda, conversar com a equipe e acompanhar os pedidos de suporte da sua organização.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
    keywords: ["suporte", "ajuda", "service desk"],
    related: ["sd-disponibilidade", "sd-comercial-vs-suporte"],
  },
  {
    ...base,
    id: "sd-disponibilidade",
    category: "limitacoes",
    question: v("O Service Desk já está disponível?", "O Service Desk já está disponível?"),
    answer: v(
      "O Service Desk está implementado e em homologação. Até à sua disponibilização, questões sobre serviços, propostas ou ampliações seguem por pedido comercial no MY KILVORA.",
      "O Service Desk está implementado e em homologação. Até sua disponibilização, questões sobre serviços, propostas ou ampliações seguem por pedido comercial no MY KILVORA.",
    ),
    availability: "homologacao",
    status: "publicada",
    source:
      "src/content/my-kilvora.ts (página Suporte); documentacao/engenharia/kg-g2-service-desk.md",
    owner,
  },
  {
    ...base,
    id: "sd-comercial-vs-suporte",
    category: "utilizacao",
    question: v(
      "Qual é a diferença entre um pedido comercial e um pedido de suporte?",
      "Qual é a diferença entre um pedido comercial e um pedido de suporte?",
    ),
    answer: v(
      "O suporte trata problemas técnicos e solicitações de serviço. Novas licenças, ampliações ou alterações contratuais seguem como pedido comercial; o suporte não altera contratos.",
      "O suporte trata problemas técnicos e solicitações de serviço. Novas licenças, ampliações ou alterações contratuais seguem como pedido comercial; o suporte não altera contratos.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
  },
  {
    ...base,
    id: "sd-abrir-pedido",
    category: "utilizacao",
    question: "Como abro um pedido de suporte?",
    answer: v(
      "No MY KILVORA, em Suporte, indique o produto ou serviço, o tipo de pedido, o impacto e a urgência, e descreva a situação por escrito.",
      "No MY KILVORA, em Suporte, informe o produto ou serviço, o tipo de pedido, o impacto e a urgência, e descreva a situação por escrito.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
    related: ["sd-tipos-pedido", "sd-prioridade"],
  },
  {
    ...base,
    id: "sd-tipos-pedido",
    category: "utilizacao",
    question: "Qual é a diferença entre incidente e solicitação?",
    answer: v(
      "Um incidente é algo que deixou de funcionar. Uma solicitação é um pedido de serviço, por exemplo sobre licenças, formação, configuração, alteração de website ou melhoria.",
      "Um incidente é algo que parou de funcionar. Uma solicitação é um pedido de serviço, por exemplo sobre licenças, treinamento, configuração, alteração de site ou melhoria.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
  },
  {
    ...base,
    id: "sd-prioridade",
    category: "funcionalidades",
    question: "Como é definida a prioridade de um pedido?",
    answer:
      "A prioridade é calculada a partir do impacto e da urgência indicados. Um pedido de prioridade crítica é confirmado por um técnico.",
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
  },
  {
    ...base,
    id: "sd-produtos",
    category: "geral",
    question: v(
      "Para que produtos e serviços posso pedir suporte?",
      "Para quais produtos e serviços posso solicitar suporte?",
    ),
    answer: v(
      "O formulário permite indicar Kilvora HCM, Kilvora Core, Kilvora POS, websites ou um assunto geral. O suporte efectivo depende dos serviços contratados pela organização.",
      "O formulário permite indicar Kilvora HCM, Kilvora Core, Kilvora POS, sites ou um assunto geral. O suporte efetivo depende dos serviços contratados pela organização.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
  },
  {
    ...base,
    id: "sd-anexos",
    category: "limitacoes",
    question: v(
      "Posso anexar ficheiros ou capturas de ecrã?",
      "Posso anexar arquivos ou capturas de tela?",
    ),
    answer: v(
      "Ainda não. O envio de ficheiros está bloqueado até à validação de segurança. Descreva o problema por escrito e não partilhe palavras-passe nem dados pessoais.",
      "Ainda não. O envio de arquivos está bloqueado até a validação de segurança. Descreva o problema por escrito e não compartilhe senhas nem dados pessoais.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
  },
  {
    ...base,
    id: "sd-prazos",
    category: "suporte",
    question: v("Em quanto tempo recebo resposta?", "Em quanto tempo recebo resposta?"),
    answer: v(
      "Os prazos seguem metas de serviço indicativas, em horário útil, ainda em validação, e dependem da prioridade e do nível de suporte contratado. O pedido mostra a data prevista para a primeira resposta.",
      "Os prazos seguem metas de serviço indicativas, em horário útil, ainda em validação, e dependem da prioridade e do nível de suporte contratado. O pedido mostra a data prevista para a primeira resposta.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
  },
  {
    ...base,
    id: "sd-niveis-suporte",
    category: "licenciamento",
    question: v("Que níveis de suporte existem?", "Quais níveis de suporte existem?"),
    answer:
      "Standard, Priority e Premium. As condições de cada nível são definidas na proposta comercial e no contrato.",
    availability: "homologacao",
    status: "publicada",
    source: `${srcSd}; src/content/catalog/hcm.ts (Proposta comercial Kilvora HCM v3.1)`,
    owner,
  },
  {
    ...base,
    id: "sd-encerrar",
    category: "utilizacao",
    question: v(
      "Como confirmo que o problema ficou resolvido?",
      "Como confirmo que o problema foi resolvido?",
    ),
    answer: v(
      "Quando a equipa indica a solução, pode confirmar que resolveu o problema e encerrar o pedido.",
      "Quando a equipe indica a solução, você pode confirmar que resolveu o problema e encerrar o pedido.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
    related: ["sd-reabrir", "sd-avaliar"],
  },
  {
    ...base,
    id: "sd-reabrir",
    category: "utilizacao",
    question: v(
      "Posso reabrir um pedido se o problema voltar?",
      "Posso reabrir um pedido se o problema voltar?",
    ),
    answer: v(
      "Sim, durante um período limitado após a resolução, indicando o motivo.",
      "Sim, durante um período limitado após a resolução, informando o motivo.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
  },
  {
    ...base,
    id: "sd-avaliar",
    category: "suporte",
    question: "Posso avaliar o atendimento?",
    answer:
      "Sim. Após a resolução pode avaliar o atendimento numa escala de muito insatisfeito a muito satisfeito, com comentário opcional.",
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
  },
  {
    ...base,
    id: "sd-base-conhecimento",
    category: "suporte",
    question: "Existe uma base de conhecimento?",
    answer: v(
      "Sim. Na área de Suporte pode pesquisar e ler os artigos publicados para clientes.",
      "Sim. Na área de Suporte você pode pesquisar e ler os artigos publicados para clientes.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcSd,
    owner,
  },
  {
    ...base,
    id: "sd-visibilidade",
    category: "seguranca",
    question: v(
      "Quem vê os pedidos de suporte da minha organização?",
      "Quem vê os pedidos de suporte da minha organização?",
    ),
    answer: v(
      "Cada membro vê os pedidos que abriu; o titular pode autorizá-lo a ver todos os da organização. As notas internas da equipa nunca são mostradas ao cliente.",
      "Cada membro vê os pedidos que abriu; o titular pode autorizá-lo a ver todos os da organização. As notas internas da equipe nunca são mostradas ao cliente.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: `${srcSd}; src/content/portal-client.ts (notas internas)`,
    owner,
  },
  {
    ...base,
    id: "sd-telefone",
    category: "suporte",
    question: "Posso pedir suporte por telefone?",
    answer: null,
    availability: "planeado",
    status: "rascunho",
    source: "Sem fonte aprovada (canais por nível de suporte a confirmar em contrato)",
    owner,
  },
];

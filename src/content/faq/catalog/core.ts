/**
 * FAQ — Kilvora Core. Fonte aprovada mínima: «ERP em modelo SaaS, produto autónomo» (Plano
 * Director §2). Módulos, funcionalidades e disponibilidade comercial estão em validação, pelo que a
 * maioria das perguntas fica em rascunho (sem resposta) até haver fonte aprovada.
 */
import type { FaqCategory, FaqEntry } from "../types";
import type { Text } from "../../types";
import { v } from "../../types";

const base = { area: "core", reviewedAt: "2026-12-25" } as const;
const produto = "Produto Kilvora Core";
const comercial = "Comercial KILVORA GROUP";
const srcProduct = "src/content/products.ts (Plano Director Website v1.0 §2)";

const draft = (id: string, category: FaqCategory, question: Text): FaqEntry => ({
  ...base,
  id,
  category,
  question,
  answer: null,
  availability: "planeado",
  status: "rascunho",
  source: "Sem fonte aprovada (módulos e funcionalidades do Kilvora Core em validação)",
  owner: produto,
});

export const coreFaq: readonly FaqEntry[] = [
  {
    ...base,
    id: "core-o-que-e",
    category: "geral",
    question: "O que é o Kilvora Core?",
    answer: v(
      "O Kilvora Core é o sistema de gestão empresarial (ERP) em modelo SaaS da KILVORA GROUP, concebido como produto autónomo.",
      "O Kilvora Core é o sistema de gestão empresarial (ERP) em modelo SaaS da KILVORA GROUP, concebido como produto autônomo.",
    ),
    availability: "nao-aplicavel",
    status: "publicada",
    source: srcProduct,
    owner: produto,
    keywords: ["erp", "saas", "gestão empresarial"],
    related: ["core-disponibilidade", "core-relacao-hcm"],
  },
  {
    ...base,
    id: "core-saas",
    category: "requisitos",
    question: "O Kilvora Core é instalado localmente?",
    answer: "O Kilvora Core é concebido em modelo SaaS (software como serviço).",
    availability: "nao-aplicavel",
    status: "publicada",
    source: srcProduct,
    owner: produto,
  },
  {
    ...base,
    id: "core-relacao-hcm",
    category: "integracoes",
    question: v(
      "Qual é a relação entre o Kilvora Core e o Kilvora HCM?",
      "Qual é a relação entre o Kilvora Core e o Kilvora HCM?",
    ),
    answer: v(
      "São produtos autónomos e distintos: o Kilvora Core é o ERP e o Kilvora HCM é o produto de gestão de recursos humanos.",
      "São produtos autônomos e distintos: o Kilvora Core é o ERP e o Kilvora HCM é o produto de gestão de recursos humanos.",
    ),
    availability: "nao-aplicavel",
    status: "publicada",
    source: srcProduct,
    owner: produto,
  },
  {
    ...base,
    id: "core-disponibilidade",
    category: "limitacoes",
    question: "O Kilvora Core já está disponível?",
    answer:
      "Os módulos, as funcionalidades e a disponibilidade comercial do Kilvora Core estão em validação e serão publicados após confirmação.",
    availability: "planeado",
    status: "publicada",
    source: srcProduct,
    owner: produto,
    related: ["core-informacao"],
  },
  {
    ...base,
    id: "core-modulos",
    category: "funcionalidades",
    question: v("Que módulos tem o Kilvora Core?", "Quais módulos o Kilvora Core tem?"),
    answer: v(
      "A lista de módulos está em validação e só será publicada após confirmação. Nenhum módulo deve ser considerado comercialmente operacional até essa publicação.",
      "A lista de módulos está em validação e só será publicada após confirmação. Nenhum módulo deve ser considerado comercialmente operacional até essa publicação.",
    ),
    availability: "planeado",
    status: "publicada",
    source: `${srcProduct}; Plano Director Website v1.0 §5`,
    owner: produto,
  },
  {
    ...base,
    id: "core-precos",
    category: "precos",
    question: "Quanto custa o Kilvora Core?",
    answer:
      "Não existe preçário público aprovado. Solicite uma proposta comercial através de Contactos ou do MY KILVORA.",
    availability: "planeado",
    status: "publicada",
    source: "Plano Director Website v1.0 §5 (preços: sem tabela aprovada)",
    owner: comercial,
    related: ["core-informacao"],
  },
  {
    ...base,
    id: "core-demonstracao",
    category: "utilizacao",
    question: v(
      "Posso pedir uma demonstração do Kilvora Core?",
      "Posso solicitar uma demonstração do Kilvora Core?",
    ),
    answer: v(
      "Pode registar o interesse no MY KILVORA, criando um pedido do tipo «Demonstração do Kilvora Core». O pedido é analisado pela equipa e não significa agendamento automático.",
      "Você pode registrar o interesse no MY KILVORA, criando um pedido do tipo «Demonstração do Kilvora Core». O pedido é analisado pela equipe e não significa agendamento automático.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: "src/content/portal-client.ts (tipos de pedido); Plano Director Website v1.0 §6–§7",
    owner: comercial,
  },
  {
    ...base,
    id: "core-informacao",
    category: "suporte",
    question: v(
      "Como obtenho mais informação sobre o Kilvora Core?",
      "Como obtenho mais informações sobre o Kilvora Core?",
    ),
    answer: v(
      "Contacte a KILVORA GROUP através da página Contactos ou crie um pedido no MY KILVORA.",
      "Entre em contato com a KILVORA GROUP pela página de Contato ou crie um pedido no MY KILVORA.",
    ),
    availability: "disponivel",
    status: "publicada",
    source: "src/content/pages.ts; src/config/contacts.ts",
    owner: comercial,
  },
  {
    ...base,
    id: "core-acesso-my-kilvora",
    category: "limitacoes",
    question: v(
      "Uma conta MY KILVORA dá acesso ao Kilvora Core?",
      "Uma conta MY KILVORA dá acesso ao Kilvora Core?",
    ),
    answer:
      "Não. O MY KILVORA é independente do Kilvora Core e não concede acesso automático ao produto.",
    availability: "nao-aplicavel",
    status: "publicada",
    source: "Plano Director Website v1.0 §6 (restrições do portal)",
    owner: produto,
  },
  draft(
    "core-financeiro",
    "funcionalidades",
    "O Kilvora Core inclui gestão financeira e contabilidade?",
  ),
  draft(
    "core-faturacao",
    "funcionalidades",
    v("O Kilvora Core emite facturas?", "O Kilvora Core emite faturas?"),
  ),
  draft(
    "core-stock",
    "funcionalidades",
    v("O Kilvora Core gere stock e inventário?", "O Kilvora Core gerencia estoque e inventário?"),
  ),
  draft("core-compras-vendas", "funcionalidades", "O Kilvora Core cobre compras e vendas?"),
  draft(
    "core-relatorios",
    "funcionalidades",
    "Que relatórios e indicadores oferece o Kilvora Core?",
  ),
  draft("core-multiempresa", "funcionalidades", "O Kilvora Core suporta várias empresas?"),
  draft("core-multimoeda", "funcionalidades", "O Kilvora Core trabalha com várias moedas?"),
  draft(
    "core-sectores",
    "mercados",
    v(
      "Para que sectores de actividade é indicado o Kilvora Core?",
      "Para quais setores de atividade o Kilvora Core é indicado?",
    ),
  ),
  draft(
    "core-mercados",
    "mercados",
    "O Kilvora Core está adaptado às regras fiscais de Angola e do Brasil?",
  ),
  draft("core-licenciamento", "licenciamento", "Como é licenciado o Kilvora Core?"),
  draft("core-periodo-teste", "licenciamento", "Existe período de teste do Kilvora Core?"),
  draft("core-implementacao", "implementacao", "Como decorre a implementação do Kilvora Core?"),
  draft("core-personalizacao", "implementacao", "O Kilvora Core pode ser personalizado?"),
  draft("core-migracao", "migracao", "É possível migrar dados de outro ERP para o Kilvora Core?"),
  draft("core-integracao-hcm", "integracoes", "O Kilvora Core troca dados com o Kilvora HCM?"),
  draft("core-api", "integracoes", "O Kilvora Core disponibiliza API para integrações?"),
  draft(
    "core-dispositivos",
    "requisitos",
    v(
      "Em que dispositivos funciona o Kilvora Core?",
      "Em quais dispositivos o Kilvora Core funciona?",
    ),
  ),
  draft("core-suporte", "suporte", "Que suporte técnico existe para o Kilvora Core?"),
  draft(
    "core-formacao",
    "suporte",
    v(
      "Há formação para utilizadores do Kilvora Core?",
      "Há treinamento para usuários do Kilvora Core?",
    ),
  ),
  draft(
    "core-seguranca",
    "seguranca",
    v(
      "Como são protegidos e alojados os dados no Kilvora Core?",
      "Como os dados são protegidos e hospedados no Kilvora Core?",
    ),
  ),
];

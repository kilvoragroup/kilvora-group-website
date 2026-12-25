/**
 * FAQ — Kilvora POS. Fontes aprovadas mínimas: produto do ecossistema KILVORA com funcionalidades e
 * disponibilidade comercial em validação; imagens ilustrativas com dados fictícios
 * (`src/content/common.ts`, `src/config/media.ts`). Tudo o resto fica em rascunho.
 */
import type { FaqCategory, FaqEntry } from "../types";
import type { Text } from "../../types";
import { v } from "../../types";

const base = { area: "pos", reviewedAt: "2026-12-25" } as const;
const produto = "Produto Kilvora POS";
const comercial = "Comercial KILVORA GROUP";
const srcEcosystem = "src/content/common.ts (ecossistema KILVORA — Kilvora POS)";

const draft = (id: string, category: FaqCategory, question: Text): FaqEntry => ({
  ...base,
  id,
  category,
  question,
  answer: null,
  availability: "planeado",
  status: "rascunho",
  source: "Sem fonte aprovada (funcionalidades do Kilvora POS em validação)",
  owner: produto,
});

export const posFaq: readonly FaqEntry[] = [
  {
    ...base,
    id: "pos-o-que-e",
    category: "geral",
    question: "O que é o Kilvora POS?",
    answer: v(
      "É um produto do ecossistema KILVORA orientado para o ponto de venda e o respectivo painel de gestão. As funcionalidades e a disponibilidade comercial estão em validação.",
      "É um produto do ecossistema KILVORA orientado para o ponto de venda e o respectivo painel de gestão. As funcionalidades e a disponibilidade comercial estão em validação.",
    ),
    availability: "planeado",
    status: "publicada",
    source: `${srcEcosystem}; src/config/media.ts (legendas)`,
    owner: produto,
    keywords: ["pos", "ponto de venda"],
    related: ["pos-disponibilidade", "pos-imagens"],
  },
  {
    ...base,
    id: "pos-disponibilidade",
    category: "limitacoes",
    question: "O Kilvora POS já está disponível?",
    answer:
      "Ainda não. As funcionalidades e a disponibilidade comercial do Kilvora POS estão em validação e serão comunicadas após confirmação.",
    availability: "planeado",
    status: "publicada",
    source: srcEcosystem,
    owner: produto,
    related: ["pos-informacao"],
  },
  {
    ...base,
    id: "pos-imagens",
    category: "limitacoes",
    question: v(
      "As imagens do Kilvora POS no website mostram o produto final?",
      "As imagens do Kilvora POS no site mostram o produto final?",
    ),
    answer:
      "Não. São imagens ilustrativas com dados fictícios; não representam funcionalidades homologadas nem disponibilidade comercial.",
    availability: "planeado",
    status: "publicada",
    source: "src/content/common.ts (aviso de imagem ilustrativa); src/config/media.ts",
    owner: produto,
  },
  {
    ...base,
    id: "pos-relacao-produtos",
    category: "integracoes",
    question: "O Kilvora POS faz parte do Kilvora Core ou do Kilvora HCM?",
    answer: v(
      "Os produtos do ecossistema KILVORA são autónomos e partilham uma identidade comum.",
      "Os produtos do ecossistema KILVORA são autônomos e compartilham uma identidade comum.",
    ),
    availability: "nao-aplicavel",
    status: "publicada",
    source: srcEcosystem,
    owner: produto,
  },
  {
    ...base,
    id: "pos-precos",
    category: "precos",
    question: "Quanto custa o Kilvora POS?",
    answer: v(
      "Não existe preçário público. Para manifestar interesse, contacte a equipa comercial através de Contactos.",
      "Não existem preços públicos. Para manifestar interesse, entre em contato com a equipe comercial pela página de Contato.",
    ),
    availability: "planeado",
    status: "publicada",
    source: "Plano Director Website v1.0 §2 e §5 (sem preços inventados)",
    owner: comercial,
  },
  {
    ...base,
    id: "pos-informacao",
    category: "suporte",
    question: v(
      "Como posso receber informação sobre o Kilvora POS?",
      "Como posso receber informações sobre o Kilvora POS?",
    ),
    answer: v(
      "Contacte a KILVORA GROUP através da página Contactos ou crie um pedido no MY KILVORA a indicar o seu interesse.",
      "Entre em contato com a KILVORA GROUP pela página de Contato ou crie um pedido no MY KILVORA informando seu interesse.",
    ),
    availability: "disponivel",
    status: "publicada",
    source: "src/content/pages.ts; src/config/contacts.ts",
    owner: comercial,
  },
  draft(
    "pos-sectores",
    "mercados",
    v(
      "Para que tipos de negócio se destina o Kilvora POS?",
      "Para quais tipos de negócio o Kilvora POS se destina?",
    ),
  ),
  draft(
    "pos-restauracao",
    "funcionalidades",
    v("O Kilvora POS serve para restauração?", "O Kilvora POS serve para restaurantes?"),
  ),
  draft("pos-vendas", "funcionalidades", "Que operações de venda suporta o Kilvora POS?"),
  draft("pos-pagamentos", "funcionalidades", "Que meios de pagamento aceita o Kilvora POS?"),
  draft(
    "pos-stock",
    "funcionalidades",
    v("O Kilvora POS controla o stock?", "O Kilvora POS controla o estoque?"),
  ),
  draft(
    "pos-produtos-catalogo",
    "funcionalidades",
    v(
      "Como se gere o catálogo de produtos e preços no Kilvora POS?",
      "Como se gerencia o catálogo de produtos e preços no Kilvora POS?",
    ),
  ),
  draft("pos-relatorios", "funcionalidades", "Que relatórios de vendas oferece o Kilvora POS?"),
  draft("pos-alertas", "funcionalidades", "O painel do Kilvora POS emite alertas?"),
  draft(
    "pos-multiloja",
    "funcionalidades",
    "O Kilvora POS suporta várias lojas ou pontos de venda?",
  ),
  draft(
    "pos-utilizadores",
    "funcionalidades",
    v("Como se gerem os operadores de caixa?", "Como se gerenciam os operadores de caixa?"),
  ),
  draft("pos-faturacao", "mercados", "O Kilvora POS emite documentos fiscais em Angola?"),
  draft(
    "pos-fiscal-brasil",
    "mercados",
    "O Kilvora POS está adaptado às regras fiscais do Brasil?",
  ),
  draft(
    "pos-offline",
    "requisitos",
    v(
      "O Kilvora POS funciona sem ligação à internet?",
      "O Kilvora POS funciona sem conexão à internet?",
    ),
  ),
  draft(
    "pos-equipamentos",
    "requisitos",
    "Que equipamentos (impressoras, leitores, gavetas) são compatíveis?",
  ),
  draft(
    "pos-dispositivos",
    "requisitos",
    v(
      "O Kilvora POS funciona em tablet ou telemóvel?",
      "O Kilvora POS funciona em tablet ou celular?",
    ),
  ),
  draft("pos-licenciamento", "licenciamento", "Como é licenciado o Kilvora POS?"),
  draft("pos-periodo-teste", "licenciamento", "Existe período de teste do Kilvora POS?"),
  draft(
    "pos-implementacao",
    "implementacao",
    "Como decorre a instalação e configuração do Kilvora POS?",
  ),
  draft("pos-migracao", "migracao", "Posso importar produtos e clientes de outro sistema?"),
  draft("pos-integracao-core", "integracoes", "O Kilvora POS integra com o Kilvora Core?"),
  draft("pos-integracoes", "integracoes", "O Kilvora POS integra com outros sistemas?"),
  draft("pos-suporte", "suporte", "Que suporte técnico existe para o Kilvora POS?"),
  draft(
    "pos-formacao",
    "suporte",
    v(
      "Há formação para operadores do Kilvora POS?",
      "Há treinamento para operadores do Kilvora POS?",
    ),
  ),
  draft("pos-seguranca", "seguranca", "Como são protegidos os dados de vendas no Kilvora POS?"),
];

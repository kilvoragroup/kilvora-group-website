/** Textos de interface partilhados (navegação, acções, estados). */
import { v, type Text } from "./types";

export const common = {
  skipToContent: v("Saltar para o conteúdo", "Pular para o conteúdo"),
  mainNavigation: "Navegação principal",
  pageNavigation: "Nesta página",
  openMenu: "Abrir menu",
  closeMenu: "Fechar menu",
  menu: "Menu",
  overview: "Visão geral",
  soon: "Em breve",
  clientAreaSoon: v(
    "Área de clientes disponível numa próxima fase",
    "Área de clientes disponível em uma próxima fase",
  ),
  inValidation: "Em validação",
  inValidationHint: "Conteúdo em validação, sujeito a alteração antes da publicação definitiva.",
  cta: {
    requestProposal: "Solicitar proposta",
    exploreAreas: "Conhecer as áreas",
    viewPlans: "Ver planos",
    learnMore: "Saber mais",
    requestInfo: "Solicitar informações",
    contactUs: v("Fale connosco", "Fale conosco"),
    sendEmail: "Enviar email",
  },
  footer: {
    company: "Empresa",
    contact: v("Contacto", "Contato"),
    rights: "KILVORA GROUP",
    provisionalBrand: "Identidade visual provisória, sujeita a aprovação.",
  },
  notFound: {
    title: "Página não encontrada",
    text: v(
      "A página que procura não existe ou ainda não está disponível.",
      "A página que você procura não existe ou ainda não está disponível.",
    ),
    back: "Voltar ao início",
  },
  theme: {
    label: "Tema",
    light: "Marfim",
    dark: "Azul-noite",
    system: v("Automático (dispositivo)", "Automático (dispositivo)"),
  },
  media: {
    illustrative: "Imagem ilustrativa",
    illustrativeHint: v(
      "Imagem ilustrativa com dados fictícios; não representa funcionalidades homologadas nem disponibilidade comercial.",
      "Imagem ilustrativa com dados fictícios; não representa funcionalidades homologadas nem disponibilidade comercial.",
    ),
  },
  ecosystem: {
    eyebrow: "Ecossistema KILVORA",
    title: v(
      "Produtos autónomos, uma identidade comum",
      "Produtos autônomos, uma identidade comum",
    ),
    intro: v(
      "Conheça os produtos e serviços digitais da KILVORA GROUP. As imagens apresentadas são ilustrativas.",
      "Conheça os produtos e serviços digitais da KILVORA GROUP. As imagens apresentadas são ilustrativas.",
    ),
    posName: "Kilvora POS",
    posNote: v(
      "Produto do ecossistema KILVORA. Funcionalidades e disponibilidade comercial em validação.",
      "Produto do ecossistema KILVORA. Funcionalidades e disponibilidade comercial em validação.",
    ),
    hcmCaption: "Kilvora HCM — painel executivo",
    hcmSecondCaption: v(
      "Kilvora HCM — recrutamento e simulação de cenários",
      "Kilvora HCM — recrutamento e simulação de cenários",
    ),
    posCaption: "Kilvora POS — painel de gestão",
    posSaleCaption: "Kilvora POS — ponto de venda",
    discover: "Conhecer o produto",
    hcmIllustrationsTitle: "O Kilvora HCM em imagens",
  },
  workspace: {
    collapse: "Recolher menu lateral",
    expand: "Expandir menu lateral",
    sections: v("Secções", "Seções"),
  },
} satisfies Record<string, Text | Record<string, Text>>;

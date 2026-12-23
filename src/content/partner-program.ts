/**
 * Página pública do programa de parceiros revendedores (WC-PARTNER).
 *
 * CONFIDENCIALIDADE (adenda do proprietário, 2026-12-17): esta página apresenta o programa,
 * os benefícios e a candidatura. NUNCA percentagens, margens, valores de remuneração nem
 * condições financeiras: essas condições são informação reservada, mostradas só no Partner
 * Portal ao parceiro aprovado com contrato válido e MFA, e geridas no Control Center.
 * Guarda automática: `commercial-confidentiality.test.ts`.
 */
import { v, type ContentStatus, type Text } from "./types";

export const partnerProgram = {
  status: "provisorio" as ContentStatus,
  source: "Plano Director v3 (KG-B04/KG-B05); adenda de confidencialidade comercial",
  eyebrow: "Programa de parceiros",
  title: "Cresça com a KILVORA GROUP",
  intro: v(
    "Programa de parceiros para empresas e profissionais que pretendem apresentar as soluções da KILVORA GROUP, como o Kilvora HCM, aos seus clientes, com acompanhamento comercial e técnico.",
    "Programa de parceiros para empresas e profissionais que desejam apresentar as soluções da KILVORA GROUP, como o Kilvora HCM, a seus clientes, com acompanhamento comercial e técnico.",
  ),
  benefitsTitle: "O que o programa oferece",
  benefits: [
    {
      title: v("Portal de parceiros dedicado", "Portal de parceiros dedicado"),
      text: v(
        "Carteira, oportunidades e propostas num portal próprio, com acesso protegido por autenticação em dois passos.",
        "Carteira, oportunidades e propostas em um portal próprio, com acesso protegido por autenticação em duas etapas.",
      ),
    },
    {
      title: v("Preçário oficial actualizado", "Tabela oficial atualizada"),
      text: v(
        "Propostas sempre ao preço oficial da KILVORA GROUP, com aprovação central.",
        "Propostas sempre ao preço oficial da KILVORA GROUP, com aprovação central.",
      ),
    },
    {
      title: v("Protecção da carteira", "Proteção da carteira"),
      text: v(
        "Registo de oportunidades com deduplicação e resolução central de conflitos comerciais.",
        "Registro de oportunidades com deduplicação e resolução central de conflitos comerciais.",
      ),
    },
    {
      title: v("Biblioteca e formação", "Biblioteca e treinamento"),
      text: v(
        "Materiais comerciais aprovados e percursos de formação sobre as soluções.",
        "Materiais comerciais aprovados e trilhas de treinamento sobre as soluções.",
      ),
    },
    {
      title: v("Demonstrações acompanhadas", "Demonstrações acompanhadas"),
      text: v(
        "Pedidos de demonstração em ambiente controlado, sempre com dados fictícios.",
        "Pedidos de demonstração em ambiente controlado, sempre com dados fictícios.",
      ),
    },
    {
      title: "Suporte dedicado",
      text: v(
        "Pedidos de suporte integrados no Service Desk da KILVORA GROUP.",
        "Pedidos de suporte integrados ao Service Desk da KILVORA GROUP.",
      ),
    },
  ],
  stepsTitle: "Como aderir",
  steps: [
    {
      title: "Criar conta",
      text: v(
        "Crie uma conta individual na área de clientes da KILVORA GROUP.",
        "Crie uma conta individual na área de clientes da KILVORA GROUP.",
      ),
    },
    {
      title: v("Submeter candidatura", "Enviar candidatura"),
      text: v(
        "Apresente a candidatura no portal de parceiros. A equipa comercial analisa cada pedido.",
        "Apresente a candidatura no portal de parceiros. A equipe comercial analisa cada pedido.",
      ),
    },
    {
      title: v("Formalizar e activar", "Formalizar e ativar"),
      text: v(
        "Após aprovação, formalização do acordo de confidencialidade e do contrato, e activação da autenticação em dois passos.",
        "Após aprovação, formalização do acordo de confidencialidade e do contrato, e ativação da autenticação em duas etapas.",
      ),
    },
  ],
  conditions: v(
    "As condições comerciais do programa são reservadas: são apresentadas apenas a parceiros aprovados, com contrato válido, no portal de parceiros.",
    "As condições comerciais do programa são reservadas: são apresentadas apenas a parceiros aprovados, com contrato válido, no portal de parceiros.",
  ),
  cta: {
    apply: v("Candidatar-me", "Quero me candidatar"),
    portal: v("Aceder ao portal de parceiros", "Acessar o portal de parceiros"),
    contact: v("Falar com a equipa comercial", "Falar com a equipe comercial"),
    portalUnavailable: v(
      "O portal de parceiros ainda não está disponível neste ambiente. Contacte a equipa comercial para manifestar interesse.",
      "O portal de parceiros ainda não está disponível neste ambiente. Entre em contato com a equipe comercial para manifestar interesse.",
    ),
  },
  emailSubject: "Programa de parceiros — KILVORA GROUP",
} satisfies Record<string, unknown> & { benefits: { title: Text; text: Text }[] };

/**
 * FAQ — Subscrições e licenciamento. Fontes: `src/content/catalog/hcm.ts` (modelo SICC, sem
 * valores), `src/content/my-kilvora.ts` e Plano Director §2 (sem pagamentos nem facturação no
 * website). Nunca valores monetários nem percentagens.
 */
import type { FaqEntry } from "../types";
import { v } from "../../types";

const base = { area: "subscricoes", reviewedAt: "2026-12-25" } as const;
const owner = "Comercial KILVORA GROUP";
const srcCatalog = "src/content/catalog/hcm.ts (Proposta comercial Kilvora HCM v3.1)";
const srcMy = "src/content/my-kilvora.ts (Serviços e subscrições)";

export const subscricoesFaq: readonly FaqEntry[] = [
  {
    ...base,
    id: "subscricoes-modelo",
    category: "licenciamento",
    question: v(
      "Como funcionam as subscrições dos produtos KILVORA?",
      "Como funcionam as assinaturas dos produtos KILVORA?",
    ),
    answer: v(
      "No Kilvora HCM, a subscrição segue o modelo SICC: um escalão fixo pela capacidade de colaboradores activos, com todos os módulos standard homologados incluídos. Para os outros produtos, as condições são definidas em proposta comercial.",
      "No Kilvora HCM, a assinatura segue o modelo SICC: uma faixa fixa pela capacidade de colaboradores ativos, com todos os módulos standard homologados incluídos. Para os outros produtos, as condições são definidas em proposta comercial.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcCatalog,
    owner,
    related: ["subscricoes-incluido", "subscricoes-ciclo"],
  },
  {
    ...base,
    id: "subscricoes-incluido",
    category: "licenciamento",
    question: v(
      "O que está incluído numa subscrição do Kilvora HCM?",
      "O que está incluído em uma assinatura do Kilvora HCM?",
    ),
    answer: v(
      "Todos os módulos standard homologados, Suporte Standard, autosserviço, perfis autorizados sem cobrança individual, configuração empresarial e actualizações standard.",
      "Todos os módulos standard homologados, Suporte Standard, autoatendimento, perfis autorizados sem cobrança individual, configuração empresarial e atualizações standard.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcCatalog,
    owner,
  },
  {
    ...base,
    id: "subscricoes-extras",
    category: "licenciamento",
    question: "Posso acrescentar recursos à subscrição?",
    answer: v(
      "Sim. O catálogo prevê recursos opcionais como armazenamento adicional, suporte Priority ou Premium e ambiente exclusivo de testes, além de serviços únicos de implementação, migração, formação e consultoria.",
      "Sim. O catálogo prevê recursos opcionais como armazenamento adicional, suporte Priority ou Premium e ambiente exclusivo de testes, além de serviços únicos de implementação, migração, treinamento e consultoria.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcCatalog,
    owner,
  },
  {
    ...base,
    id: "subscricoes-ciclo",
    category: "precos",
    question: "Posso escolher entre pagamento mensal e anual?",
    answer: v(
      "Sim. O catálogo prevê pagamento mensal ou anual antecipado, com desconto no anual aplicado só à subscrição base; extras e serviços não têm desconto.",
      "Sim. O catálogo prevê pagamento mensal ou anual antecipado, com desconto no anual aplicado só à assinatura base; extras e serviços não têm desconto.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcCatalog,
    owner,
  },
  {
    ...base,
    id: "subscricoes-impostos",
    category: "precos",
    question: v("Os valores indicados são definitivos?", "Os valores informados são definitivos?"),
    answer:
      "Não. Os valores do catálogo são indicativos, sem impostos e não vinculativos; os valores finais constam da proposta comercial e do contrato.",
    availability: "homologacao",
    status: "publicada",
    source: srcCatalog,
    owner,
  },
  {
    ...base,
    id: "subscricoes-pagamento-online",
    category: "limitacoes",
    question: "Posso pagar a subscrição no website?",
    answer: v(
      "Não. O website não processa pagamentos nem facturação; as condições de pagamento são definidas na proposta comercial e no contrato.",
      "Não. O site não processa pagamentos nem faturamento; as condições de pagamento são definidas na proposta comercial e no contrato.",
    ),
    availability: "nao-aplicavel",
    status: "publicada",
    source: "Plano Director Website v1.0 §2 e §5 (sem cobrança no website)",
    owner,
  },
  {
    ...base,
    id: "subscricoes-my-kilvora-exemplo",
    category: "limitacoes",
    question: v(
      "Porque é que as subscrições no MY KILVORA aparecem como exemplo?",
      "Por que as assinaturas no MY KILVORA aparecem como exemplo?",
    ),
    answer: v(
      "Nesta fase, o catálogo e as subscrições do MY KILVORA são dados de exemplo, sem cobrança nem ligação aos produtos. Os valores reais são confirmados comercialmente.",
      "Nesta fase, o catálogo e as assinaturas do MY KILVORA são dados de exemplo, sem cobrança nem conexão com os produtos. Os valores reais são confirmados comercialmente.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcMy,
    owner,
  },
  {
    ...base,
    id: "subscricoes-alterar",
    category: "utilizacao",
    question: v("Como contrato ou altero um serviço?", "Como contrato ou altero um serviço?"),
    answer: v(
      "Crie um pedido comercial no MY KILVORA. Para mais capacidade, o titular da organização pode pedir a ampliação, que fica registada como pedido comercial.",
      "Crie um pedido comercial no MY KILVORA. Para mais capacidade, o titular da organização pode solicitar a ampliação, que fica registrada como pedido comercial.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcMy,
    owner,
  },
  {
    ...base,
    id: "subscricoes-capacidade",
    category: "licenciamento",
    question: v(
      "Sou cobrado automaticamente se exceder a capacidade?",
      "Sou cobrado automaticamente se exceder a capacidade?",
    ),
    answer:
      "Não. O catálogo prevê avisos à medida que se aproxima do limite e não há cobrança automática inesperada.",
    availability: "homologacao",
    status: "publicada",
    source: srcCatalog,
    owner,
  },
  {
    ...base,
    id: "subscricoes-cancelamento",
    category: "licenciamento",
    question: v("Como cancelo ou renovo uma subscrição?", "Como cancelo ou renovo uma assinatura?"),
    answer: null,
    availability: "planeado",
    status: "rascunho",
    source: "Sem fonte aprovada (condições contratuais por definir)",
    owner,
  },
];

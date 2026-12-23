/**
 * Catálogo comercial central do Kilvora HCM — versão 3.1 (fonte única de preços do website).
 *
 * Fonte: Proposta comercial Kilvora HCM v3.1 (`Docs/Kilvora_HCM_v31.pptx`, diapositivos 4–27).
 * Oferta INDICATIVA, sujeita a homologação e contrato; valores sem impostos.
 *
 * Regras:
 * - Os componentes nunca repetem valores: lêem sempre este catálogo (ou o motor
 *   `src/domain/hcm-pricing.ts`, que o consome).
 * - Uma nova tabela é uma NOVA versão (novo ficheiro/constante), nunca uma edição silenciosa.
 * - Montantes: Angola em kwanzas inteiros (`ao`); Brasil em centavos inteiros (`br`).
 *   `null` significa «sob orçamento».
 * - A publicação no website depende de `isHcmPricingPublic()` (`src/config/commercial.ts`):
 *   em Production fica oculta até à autorização comercial expressa.
 * - Este catálogo não contém condições de parceiros nem regras de remuneração de revenda
 *   (informação reservada, gerida só no Control Center).
 */
import { v, type ContentStatus, type Text } from "../types";

export type Market = "ao" | "br";
export type Money = { ao: number | null; br: number | null };

export type HcmTier = {
  id: string;
  name: string;
  family: "Starter" | "Professional" | "Business" | "Enterprise";
  minEmployees: number;
  maxEmployees: number;
  storageGb: number;
  /** Subscrição base mensal. */
  monthly: { ao: number; br: number };
};

export type CatalogItem = { id: string; label: Text; price: Money; note?: Text };

export const hcmCatalog = {
  product: "kilvora-hcm",
  version: "3.1",
  status: "provisorio" as ContentStatus,
  source: "Proposta comercial Kilvora HCM v3.1 (diapositivos 4–27)",
  model: "SICC — Subscrição Integral por Capacidade de Colaboradores",
  /** Desconto do pagamento anual antecipado, aplicado só à subscrição base (diap. 4 e 25). */
  annualDiscountOnBase: 10,
  legalEntitiesIncluded: 1,
  tiers: [
    {
      id: "starter-25",
      name: "Starter 25",
      family: "Starter",
      minEmployees: 1,
      maxEmployees: 25,
      storageGb: 5,
      monthly: { ao: 30_000, br: 24_900 },
    },
    {
      id: "starter-50",
      name: "Starter 50",
      family: "Starter",
      minEmployees: 26,
      maxEmployees: 50,
      storageGb: 5,
      monthly: { ao: 50_000, br: 44_900 },
    },
    {
      id: "professional-100",
      name: "Professional 100",
      family: "Professional",
      minEmployees: 51,
      maxEmployees: 100,
      storageGb: 10,
      monthly: { ao: 85_000, br: 79_900 },
    },
    {
      id: "professional-150",
      name: "Professional 150",
      family: "Professional",
      minEmployees: 101,
      maxEmployees: 150,
      storageGb: 10,
      monthly: { ao: 115_000, br: 109_900 },
    },
    {
      id: "professional-200",
      name: "Professional 200",
      family: "Professional",
      minEmployees: 151,
      maxEmployees: 200,
      storageGb: 10,
      monthly: { ao: 145_000, br: 139_900 },
    },
    {
      id: "business-300",
      name: "Business 300",
      family: "Business",
      minEmployees: 201,
      maxEmployees: 300,
      storageGb: 25,
      monthly: { ao: 195_000, br: 199_900 },
    },
    {
      id: "business-500",
      name: "Business 500",
      family: "Business",
      minEmployees: 301,
      maxEmployees: 500,
      storageGb: 25,
      monthly: { ao: 295_000, br: 299_900 },
    },
    {
      id: "enterprise-750",
      name: "Enterprise 750",
      family: "Enterprise",
      minEmployees: 501,
      maxEmployees: 750,
      storageGb: 50,
      monthly: { ao: 410_000, br: 419_900 },
    },
    {
      id: "enterprise-1000",
      name: "Enterprise 1000",
      family: "Enterprise",
      minEmployees: 751,
      maxEmployees: 1000,
      storageGb: 50,
      monthly: { ao: 525_000, br: 549_900 },
    },
  ] satisfies HcmTier[],
  corporate: {
    name: "Corporate",
    audience: v(
      "Acima de 1.000 colaboradores ou contratação multiempresa personalizada.",
      "Acima de 1.000 colaboradores ou contratação multiempresa personalizada.",
    ),
    items: [
      "Capacidade de colaboradores e entidades jurídicas acordadas em contrato.",
      v(
        "Armazenamento, ambientes, integrações e infra-estrutura dedicada conforme necessidades e orçamento.",
        "Armazenamento, ambientes, integrações e infraestrutura dedicada conforme necessidades e orçamento.",
      ),
      "Implementação, migração, formação e SLA personalizados.",
      v(
        "Proposta individual após diagnóstico; sem preço público acima de 1.000 colaboradores.",
        "Proposta individual após diagnóstico; sem preço público acima de 1.000 colaboradores.",
      ),
    ] as Text[],
  },
  includedInAllTiers: [
    "Todos os módulos standard homologados",
    "Suporte Standard",
    v("Autosserviço", "Autoatendimento"),
    "Perfis autorizados sem cobrança individual",
    v(
      "Configuração empresarial e actualizações standard",
      "Configuração empresarial e atualizações standard",
    ),
  ] as Text[],
  /** Recursos recorrentes opcionais (mensais), diap. 18. */
  storage: [
    { id: "storage-5", label: "+5 GB de documentos", gb: 5, price: { ao: 5_000, br: 2_900 } },
    { id: "storage-25", label: "+25 GB de documentos", gb: 25, price: { ao: 20_000, br: 11_900 } },
    {
      id: "storage-100",
      label: "+100 GB de documentos",
      gb: 100,
      price: { ao: 65_000, br: 39_900 },
    },
  ],
  support: [
    {
      id: "standard",
      label: "Standard",
      price: { ao: 0, br: 0 },
      channel: "Portal / e-mail",
      window: v("8h–17h em dias úteis", "8h–17h em dias úteis"),
    },
    {
      id: "priority",
      label: "Priority",
      price: { ao: 25_000, br: 14_900 },
      channel: "Portal / e-mail",
      window: v("8h–18h em dias úteis", "8h–18h em dias úteis"),
    },
    {
      id: "premium",
      label: "Premium",
      price: { ao: 75_000, br: 44_900 },
      channel: v("Portal / e-mail / telefone para P1", "Portal / e-mail / telefone para P1"),
      window: v("8h–18h em dias úteis; P1 a acordar", "8h–18h em dias úteis; P1 a acordar"),
    },
  ],
  testEnvironment: {
    id: "test-env",
    label: "Ambiente exclusivo de testes",
    price: { ao: 50_000, br: 29_900 },
  },
  recurringOnRequest: ["Integrações e infra-estrutura dedicada"] as Text[],
  /** Implementação, diap. 19 (serviço único). */
  implementation: [
    {
      id: "self-service",
      label: "Self-Service",
      price: { ao: 0, br: 0 },
      note: v(
        "Activação autónoma, documentação, parâmetros standard e importação pelo cliente.",
        "Ativação autônoma, documentação, parâmetros standard e importação pelo cliente.",
      ),
    },
    {
      id: "assistida",
      label: "Assistida",
      price: { ao: 75_000, br: 49_900 },
      note: "Configuração inicial, estrutura, perfis e parâmetros básicos; orientação de utilização.",
    },
    {
      id: "personalizada",
      label: "Personalizada",
      price: { ao: 150_000, br: 99_900 },
      note: v(
        "Parametrização avançada conforme âmbito acordado.",
        "Parametrização avançada conforme escopo acordado.",
      ),
    },
  ] satisfies CatalogItem[],
  /** Migração, formação e consultoria, diap. 20 (serviço único). */
  services: [
    {
      id: "migration-100",
      label: v("Migração até 100 activos", "Migração até 100 ativos"),
      price: { ao: 50_000, br: 34_900 },
    },
    {
      id: "migration-500",
      label: v("Migração de 101 a 500 activos", "Migração de 101 a 500 ativos"),
      price: { ao: 100_000, br: 69_900 },
    },
    { id: "training-2h", label: "Formação remota · 2 horas", price: { ao: 30_000, br: 19_900 } },
    { id: "training-4h", label: "Formação remota · 4 horas", price: { ao: 50_000, br: 34_900 } },
    {
      id: "workflows",
      label: v("Workflows avançados (serviço)", "Workflows avançados (serviço)"),
      price: { ao: 75_000, br: 49_900 },
    },
    { id: "consulting-hour", label: "Consultoria · por hora", price: { ao: 25_000, br: 16_900 } },
    {
      id: "integration",
      label: "Integrações ou migração acima de 500 colaboradores",
      price: { ao: null, br: null },
    },
  ] satisfies CatalogItem[],
  /** Metas indicativas de resposta inicial, diap. 23. */
  sla: [
    {
      priority: "P1 · Crítica",
      impact: v("Sistema indisponível", "Sistema indisponível"),
      standard: "8h úteis",
      priorityLevel: "4h úteis",
      premium: "2h úteis",
    },
    {
      priority: "P2 · Alta",
      impact: v("Função essencial afectada", "Função essencial afetada"),
      standard: "1 dia útil",
      priorityLevel: "8h úteis",
      premium: "4h úteis",
    },
    {
      priority: "P3 · Normal",
      impact: "Falha com alternativa",
      standard: "2 dias úteis",
      priorityLevel: "1 dia útil",
      premium: "8h úteis",
    },
    {
      priority: "P4 · Baixa",
      impact: "Dúvida ou pedido",
      standard: "3 dias úteis",
      priorityLevel: "2 dias úteis",
      premium: "1 dia útil",
    },
  ],
  availabilityTarget: v(
    "Meta inicial proposta de 99,5% mensal em infra-estrutura partilhada; metas superiores mediante arquitectura e contrato específicos.",
    "Meta inicial proposta de 99,5% mensal em infraestrutura compartilhada; metas superiores mediante arquitetura e contrato específicos.",
  ),
  notices: [
    "Oferta indicativa e não vinculativa, sujeita a homologação e contrato.",
    "Valores sem impostos. O desconto anual aplica-se só à subscrição base; extras e serviços sem desconto.",
    v(
      "Capacidade de colaboradores não equivale a acessos simultâneos. Avisos a 80% e 90% da capacidade; sem cobrança automática inesperada.",
      "Capacidade de colaboradores não equivale a acessos simultâneos. Avisos a 80% e 90% da capacidade; sem cobrança automática inesperada.",
    ),
    v(
      "Metas de SLA indicativas: resposta inicial não equivale a resolução garantida.",
      "Metas de SLA indicativas: resposta inicial não equivale a resolução garantida.",
    ),
  ] as Text[],
} as const;

export type HcmCatalog = typeof hcmCatalog;

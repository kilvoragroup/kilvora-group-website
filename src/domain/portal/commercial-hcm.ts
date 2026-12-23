import type { Market } from "@/content/catalog/hcm";
import {
  type Cycle,
  type PricingCatalog,
  type SimulationInput,
  simulate,
} from "@/domain/hcm-pricing";

import { charLength, pgBtrim, uuidSchema } from "./schemas";
import type { FieldIssues, Parsed } from "./tickets";

/**
 * Domínio da integração comercial Kilvora HCM (M9 / WC.INT-HCM). Sem I/O.
 *
 * - Pedido de DEMO, pedido de proposta com simulação, avaliação (padrão CSAT da M6) e ciclo da
 *   DEMO na consola comercial. Os limites reproduzem as RPCs `wc_*`; a base volta a validar tudo.
 * - A simulação enviada com o pedido de proposta é SEMPRE recalculada no servidor a partir do
 *   catálogo central versionado: totais vindos do navegador nunca são aceites.
 * - Nenhuma organização vem do formulário: o servidor usa a organização activa validada.
 */

type Raw = Record<string, unknown>;

const str = (raw: Raw, key: string): string => {
  const value = raw[key];
  return typeof value === "string" ? value : "";
};
const isUuid = (value: string) => uuidSchema.safeParse(value).success;

function done<T>(issues: FieldIssues, value: T): Parsed<T> {
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, value };
}

export const WC_COUNTRIES = ["AO", "BR"] as const;
export type WcCountry = (typeof WC_COUNTRIES)[number];

/**
 * Fuso de apresentação e de introdução do agendamento por país da DEMO. A base guarda sempre
 * UTC (`timestamptz`); só a consola e o MY KILVORA convertem.
 */
export const WC_TIME_ZONES: Readonly<Record<WcCountry, string>> = {
  AO: "Africa/Luanda",
  BR: "America/Sao_Paulo",
};

export const isWcCountry = (value: unknown): value is WcCountry =>
  typeof value === "string" && (WC_COUNTRIES as readonly string[]).includes(value);

/** Desvio (minutos) do fuso `timeZone` no instante `epochMs`, via `Intl` (sem depender do servidor). */
function zoneOffsetMinutes(epochMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(epochMs));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return Math.round((asUtc - epochMs) / 60_000);
}

/** `AAAA-MM-DDTHH:MM` na hora local do país → ISO UTC; `null` se inválido ou inexistente. */
export function zonedLocalToUtc(value: string, country: WcCountry): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(guess);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute
  ) {
    return null;
  }
  const zone = WC_TIME_ZONES[country];
  let epoch = guess - zoneOffsetMinutes(guess, zone) * 60_000;
  const second = guess - zoneOffsetMinutes(epoch, zone) * 60_000;
  if (second !== epoch) epoch = second;
  return new Date(epoch).toISOString();
}

/** Data e hora no fuso do país da DEMO (sem sufixo; a UI acrescenta o nome do fuso). */
export function formatDemoDateTime(iso: string, country: WcCountry, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: WC_TIME_ZONES[country],
  }).format(date);
}

export const WC_PERIODS = ["manha", "tarde", "indiferente"] as const;
export type WcPeriod = (typeof WC_PERIODS)[number];

export const WC_DEMO_STATUSES = [
  "pedido",
  "aprovado",
  "agendado",
  "realizado",
  "recusado",
  "cancelado",
] as const;
export type WcDemoStatus = (typeof WC_DEMO_STATUSES)[number];

const isOneOf = <T extends string>(list: readonly T[], value: string): value is T =>
  (list as readonly string[]).includes(value);

/** Transições permitidas da DEMO (iguais a `wc_admin_set_demo`; `agendado→agendado` reagenda). */
export const WC_DEMO_TRANSITIONS: Readonly<Record<WcDemoStatus, readonly WcDemoStatus[]>> = {
  pedido: ["aprovado", "recusado", "cancelado"],
  aprovado: ["agendado", "cancelado"],
  agendado: ["agendado", "realizado", "cancelado"],
  realizado: [],
  recusado: [],
  cancelado: [],
};

export function allowedDemoTransitions(status: WcDemoStatus): readonly WcDemoStatus[] {
  return WC_DEMO_TRANSITIONS[status];
}

const MESSAGE_MIN = 10;
const MESSAGE_MAX = 2000;
const HORIZON_DAYS = 180;

function messageOf(raw: Raw, issues: FieldIssues): string {
  const value = pgBtrim(str(raw, "message"));
  if (charLength(value) < MESSAGE_MIN || charLength(value) > MESSAGE_MAX) {
    issues.message = "commercialMessage";
  }
  return value;
}

/** `AAAA-MM-DD` entre hoje e hoje + 180 dias (UTC, como `current_date` da base). */
export function preferredDateOf(value: string, today: Date): string | null | "invalid" {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return "invalid";
  const date = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== trimmed) return "invalid";
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const days = Math.round((date.getTime() - start) / 86_400_000);
  return days < 0 || days > HORIZON_DAYS ? "invalid" : trimmed;
}

// ---------------------------------------------------------------------------------------------
// Cliente: pedido de DEMO
// ---------------------------------------------------------------------------------------------

export type DemoRequestInput = {
  readonly country: WcCountry;
  readonly employees: number;
  readonly period: WcPeriod;
  readonly preferredFrom: string | null;
  readonly message: string;
};

/** Resumo usado quando o cliente não escreve mensagem (só dados do próprio pedido). */
export function defaultDemoMessage(country: WcCountry, employees: number): string {
  return `Pedido de demonstração do Kilvora HCM (${country}, ${employees} colaboradores).`;
}

/** Valores iniciais vindos do simulador (`?mercado=&colaboradores=`): só listas fechadas. */
export function demoDefaultsFrom(params: Record<string, unknown>): {
  country: WcCountry | null;
  employees: string | null;
} {
  const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);
  const marketRaw = first(params.mercado);
  const market = typeof marketRaw === "string" ? marketRaw.toUpperCase() : "";
  const employees = first(params.colaboradores);
  return {
    country: market === "AO" || market === "BR" ? market : null,
    employees:
      typeof employees === "string" && /^\d{1,6}$/.test(employees) && Number(employees) >= 1
        ? String(Number(employees))
        : null,
  };
}

export function parseDemoRequest(raw: Raw, today: Date = new Date()): Parsed<DemoRequestInput> {
  const issues: FieldIssues = {};
  const country = str(raw, "country").trim();
  if (!isOneOf(WC_COUNTRIES, country)) issues.country = "demoCountry";
  const employeesRaw = str(raw, "employees").trim();
  const employees = /^\d{1,6}$/.test(employeesRaw) ? Number(employeesRaw) : 0;
  if (employees < 1 || employees > 100_000) issues.employees = "employees";
  const period = str(raw, "period").trim();
  if (!isOneOf(WC_PERIODS, period)) issues.period = "demoPeriod";
  const preferred = preferredDateOf(str(raw, "preferredFrom"), today);
  if (preferred === "invalid") issues.preferredFrom = "preferredDate";
  // Percurso simplificado: a mensagem é opcional; vazia → resumo factual do próprio pedido.
  const typed = pgBtrim(str(raw, "message"));
  const message =
    typed === "" && !issues.country && !issues.employees
      ? defaultDemoMessage(country as WcCountry, employees)
      : messageOf(raw, issues);
  return done(issues, {
    country: country as WcCountry,
    employees,
    period: period as WcPeriod,
    preferredFrom: preferred === "invalid" ? null : preferred,
    message,
  });
}

// ---------------------------------------------------------------------------------------------
// Cliente: simulação → pedido de proposta
// ---------------------------------------------------------------------------------------------

/**
 * Parâmetros da simulação (nomes curtos, usados no URL do simulador e no formulário). Só
 * escolhas de listas fechadas: os montantes são sempre recalculados pelo motor de domínio.
 */
export const SIMULATION_PARAMS = [
  "mercado",
  "colaboradores",
  "ciclo",
  "armazenamento",
  "suporte",
  "teste",
  "implementacao",
  "migracao",
  "formacao",
] as const;

export function simulationToParams(input: SimulationInput): Record<string, string> {
  return {
    mercado: input.market,
    colaboradores: String(input.employees),
    ciclo: input.cycle,
    armazenamento: input.storageId ?? "",
    suporte: input.supportId,
    teste: input.testEnvironment ? "sim" : "nao",
    implementacao: input.implementationId,
    migracao: input.migration ? "sim" : "nao",
    formacao: input.trainingId ?? "",
  };
}

const ID = /^[a-z][a-z0-9-]{1,39}$/;

/** Lê a simulação dos parâmetros; `null` se algum valor estiver fora das listas fechadas. */
export function simulationFromParams(raw: Raw): SimulationInput | null {
  const market = str(raw, "mercado");
  const cycle = str(raw, "ciclo");
  const employeesRaw = str(raw, "colaboradores").trim();
  const storage = str(raw, "armazenamento");
  const support = str(raw, "suporte");
  const implementation = str(raw, "implementacao");
  const training = str(raw, "formacao");
  const flag = (key: string) => {
    const value = str(raw, key);
    return value === "sim" ? true : value === "nao" ? false : null;
  };
  const testEnvironment = flag("teste");
  const migration = flag("migracao");
  if (market !== "ao" && market !== "br") return null;
  if (cycle !== "monthly" && cycle !== "annual") return null;
  if (!/^\d{1,4}$/.test(employeesRaw)) return null;
  if (!ID.test(support) || !ID.test(implementation)) return null;
  if (storage !== "" && !ID.test(storage)) return null;
  if (training !== "" && !ID.test(training)) return null;
  if (testEnvironment === null || migration === null) return null;
  return {
    market: market as Market,
    employees: Number(employeesRaw),
    cycle: cycle as Cycle,
    storageId: storage || null,
    supportId: support,
    testEnvironment,
    implementationId: implementation,
    migration,
    trainingId: training || null,
  };
}

/** Instantâneo gravado com o pedido de proposta (forma validada por `wc_request_proposal`). */
export type SimulationSnapshot = {
  readonly catalog_version: string;
  readonly market: Market;
  readonly employees: number;
  readonly tier_id: string;
  readonly cycle: Cycle;
  readonly lines: { label: string; amount: number; kind: "recurring" | "one-off" }[];
  readonly monthly_recurring: number;
  readonly one_off: number;
  readonly first_year: number;
  readonly renewal: number;
};

/**
 * Recalcula a simulação com o catálogo central. Só uma cotação completa (escalões 1–1000, sem
 * itens «sob orçamento») gera instantâneo; Corporate, migração sob consulta e opções
 * desconhecidas devolvem `null` (o pedido segue então como pedido de proposta normal).
 */
export function snapshotOf(
  catalog: PricingCatalog & { readonly version: string },
  input: SimulationInput,
): SimulationSnapshot | null {
  let result;
  try {
    result = simulate(catalog, input);
  } catch {
    return null;
  }
  if (result.kind !== "quote") return null;
  return {
    catalog_version: catalog.version,
    market: input.market,
    employees: input.employees,
    tier_id: result.tierId,
    cycle: input.cycle,
    lines: result.lines.map((line) => ({
      label: line.label,
      amount: line.amount,
      kind: line.kind,
    })),
    monthly_recurring: result.monthlyRecurring,
    one_off: result.oneOff,
    first_year: result.firstYearAnnual,
    renewal: result.annualRenewal,
  };
}

export type ProposalRequestInput = {
  readonly message: string;
  readonly simulation: SimulationSnapshot;
};

export function parseProposalRequest(
  raw: Raw,
  catalog: PricingCatalog & { readonly version: string },
): Parsed<ProposalRequestInput> {
  const issues: FieldIssues = {};
  const message = messageOf(raw, issues);
  const input = simulationFromParams(raw);
  const simulation = input ? snapshotOf(catalog, input) : null;
  if (!simulation) issues.simulation = "simulation";
  return done(issues, { message, simulation: simulation as SimulationSnapshot });
}

// ---------------------------------------------------------------------------------------------
// Cliente: avaliação (padrão CSAT da M6)
// ---------------------------------------------------------------------------------------------

export type FeedbackInput = {
  readonly ticketId: string;
  readonly product: number;
  readonly demo: number | null;
  readonly service: number;
  readonly comment: string | null;
};

function ratingOf(raw: Raw, key: string, issues: FieldIssues, optional = false): number | null {
  const value = str(raw, key).trim();
  if (value === "" && optional) return null;
  if (!/^[1-5]$/.test(value)) {
    issues[key] = "rating";
    return null;
  }
  return Number(value);
}

export function parseFeedback(raw: Raw, withDemo: boolean): Parsed<FeedbackInput> {
  const issues: FieldIssues = {};
  const ticketId = str(raw, "ticketId").trim();
  if (!isUuid(ticketId)) issues.ticketId = "ticketId";
  const product = ratingOf(raw, "product", issues);
  const demo = withDemo ? ratingOf(raw, "demo", issues) : null;
  const service = ratingOf(raw, "service", issues);
  const comment = pgBtrim(str(raw, "comment"));
  if (charLength(comment) > 1000) issues.comment = "comment";
  return done(issues, {
    ticketId,
    product: product ?? 0,
    demo,
    service: service ?? 0,
    comment: comment === "" ? null : comment,
  });
}

// ---------------------------------------------------------------------------------------------
// Consola comercial: ciclo da DEMO
// ---------------------------------------------------------------------------------------------

export type DemoDecisionInput = {
  readonly ticketId: string;
  readonly to: WcDemoStatus;
  readonly reason: string | null;
  readonly scheduledAt: string | null;
  readonly note: string | null;
  readonly version: number | null;
};

/**
 * `from` é o estado lido pela consola; a base volta a validar a transição com bloqueio de linha
 * e versão optimista. O agendamento é introduzido na hora local do país da DEMO e gravado em UTC. Motivo obrigatório na recusa, no cancelamento e no reagendamento.
 */
export function parseDemoDecision(
  raw: Raw,
  from: WcDemoStatus | null,
  country: WcCountry | null,
): Parsed<DemoDecisionInput> {
  const issues: FieldIssues = {};
  const ticketId = str(raw, "ticketId").trim();
  if (!isUuid(ticketId)) issues.ticketId = "ticketId";
  const to = str(raw, "to").trim();
  const validTo =
    isOneOf(WC_DEMO_STATUSES, to) && (from === null || allowedDemoTransitions(from).includes(to));
  if (!validTo) issues.to = "demoTarget";
  const reschedule = from === "agendado" && to === "agendado";
  const reasonValue = pgBtrim(str(raw, "reason"));
  const reasonRequired = to === "recusado" || to === "cancelado" || reschedule;
  if (reasonValue === "" && reasonRequired) issues.reason = "reasonRequired";
  else if (reasonValue !== "" && (charLength(reasonValue) < 3 || charLength(reasonValue) > 500)) {
    issues.reason = "supportReason";
  }
  let scheduledAt: string | null = null;
  if (to === "agendado") {
    scheduledAt = country ? zonedLocalToUtc(str(raw, "scheduledAt"), country) : null;
    if (!scheduledAt) issues.scheduledAt = "scheduledAt";
  }
  const note = pgBtrim(str(raw, "note"));
  if (note !== "" && (charLength(note) < 3 || charLength(note) > 500)) issues.note = "demoNote";
  const versionRaw = str(raw, "version").trim();
  let version: number | null = null;
  if (versionRaw !== "") {
    if (/^\d{1,7}$/.test(versionRaw) && Number(versionRaw) >= 1) version = Number(versionRaw);
    else issues.version = "version";
  }
  return done(issues, {
    ticketId,
    to: to as WcDemoStatus,
    reason: reasonValue === "" ? null : reasonValue,
    scheduledAt,
    note: note === "" ? null : note,
    version,
  });
}

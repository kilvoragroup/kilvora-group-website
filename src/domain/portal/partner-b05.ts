import { charLength, pgBtrim, uuidSchema } from "./schemas";
import { isOneOf } from "./support";
import type { FieldIssues, Parsed } from "./tickets";

/**
 * Domínio do Partner Portal avançado (M8 / KG-B05: PP05–PP07) e do MFA obrigatório dos parceiros
 * (R-G3-05). Sem I/O.
 *
 * Os limites reproduzem as RPCs `pb_*` da M8; a base volta a validar tudo e é a autoridade final
 * (aal2 do parceiro, segregação preparação/aprovação, regras versionadas, ligações externas https
 * sem Storage, ambientes de demonstração sintéticos autorizados, versão optimista).
 * - Comissões DEMONSTRATIVAS: «por apurar» não constitui dívida reconhecida; sem pagamentos.
 * - O parceiro nunca indica o seu identificador: a base resolve-o a partir da sessão.
 */

export const PB_CURRENCIES = ["AOA", "BRL"] as const;
export type PbCurrency = (typeof PB_CURRENCIES)[number];

export const PB_PRODUCTS = ["hcm", "core", "pos", "websites", "servicos"] as const;
export type PbProduct = (typeof PB_PRODUCTS)[number];

export const PB_COMMISSION_STATUSES = ["por_apurar", "apurada", "aprovada", "anulada"] as const;
export type PbCommissionStatus = (typeof PB_COMMISSION_STATUSES)[number];

export const PB_RULE_SET_STATUSES = ["rascunho", "aprovada", "substituida"] as const;
export type PbRuleSetStatus = (typeof PB_RULE_SET_STATUSES)[number];

export const PB_MATERIAL_KINDS = ["material", "curso"] as const;
export type PbMaterialKind = (typeof PB_MATERIAL_KINDS)[number];

export const PB_AUDIENCES = ["todos", "com_contrato"] as const;
export type PbAudience = (typeof PB_AUDIENCES)[number];

export const PB_MATERIAL_STATUSES = ["rascunho", "aprovado", "retirado"] as const;
export type PbMaterialStatus = (typeof PB_MATERIAL_STATUSES)[number];

export const PB_TRAINING_STATUSES = ["em_curso", "concluido"] as const;
export type PbTrainingStatus = (typeof PB_TRAINING_STATUSES)[number];

export const PB_DEMO_STATUSES = [
  "pedido",
  "agendado",
  "recusado",
  "cancelado",
  "realizado",
] as const;
export type PbDemoStatus = (typeof PB_DEMO_STATUSES)[number];

export const PB_RECOVERY_STATUSES = [
  "pedido",
  "aprovado",
  "recusado",
  "executado",
  "cancelado",
] as const;
export type PbRecoveryStatus = (typeof PB_RECOVERY_STATUSES)[number];

export const PB_RECOVERY_ORIGINS = ["pedido", "revogacao"] as const;
export type PbRecoveryOrigin = (typeof PB_RECOVERY_ORIGINS)[number];

type Raw = Record<string, unknown>;

const str = (raw: Raw, key: string): string => {
  const value = raw[key];
  return typeof value === "string" ? value : "";
};
const between = (value: string, min: number, max: number) =>
  charLength(value) >= min && charLength(value) <= max;
const isUuid = (value: string) => uuidSchema.safeParse(value).success;

function done<T>(issues: FieldIssues, value: T): Parsed<T> {
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, value };
}

function idOf(raw: Raw, key: string, issues: FieldIssues): string {
  const id = str(raw, key).trim();
  if (!isUuid(id)) issues[key] = "recordId";
  return id;
}

function optionalId(raw: Raw, key: string, issues: FieldIssues): string | null {
  const id = str(raw, key).trim();
  if (id === "") return null;
  if (!isUuid(id)) issues[key] = "recordId";
  return id;
}

function versionOf(raw: Raw, issues: FieldIssues): number | null {
  const value = str(raw, "version").trim();
  if (value === "") return null;
  if (!/^\d{1,7}$/.test(value) || Number(value) < 1) {
    issues.version = "version";
    return null;
  }
  return Number(value);
}

/** Motivo 3..500 (como `private.pb_reason`). */
function reasonOf(raw: Raw, issues: FieldIssues): string {
  const value = pgBtrim(str(raw, "reason"));
  if (value === "") issues.reason = "reasonRequired";
  else if (!between(value, 3, 500)) issues.reason = "supportReason";
  return value;
}

/**
 * Decimal não negativo com até 2 casas (montante até 13 dígitos; taxa até 3); aceita vírgula decimal.
 * Devolve o número ou `null`; nunca arredonda (a base volta a validar).
 */
export function decimalOf(value: string, places: "amount" | "rate"): number | null {
  const trimmed = value.trim().replace(",", ".");
  const pattern = places === "amount" ? /^\d{1,12}(\.\d{1,2})?$/ : /^\d{1,3}(\.\d{1,2})?$/;
  if (!pattern.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

/** Data/hora local `AAAA-MM-DDTHH:MM` (campo datetime-local) → ISO; a base valida o intervalo. */
export function dateTimeOf(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) return null;
  const date = new Date(`${trimmed}:00Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

// ---------------------------------------------------------------------------------------------
// Parceiro
// ---------------------------------------------------------------------------------------------

export function parseRecoveryRequest(raw: Raw): Parsed<{ reason: string }> {
  const issues: FieldIssues = {};
  const reason = reasonOf(raw, issues);
  return done(issues, { reason });
}

export type DemoRequest = {
  readonly product: PbProduct;
  readonly opportunityId: string | null;
  readonly preferredAt: string;
  readonly notes: string | null;
};

export function parseDemoRequest(raw: Raw): Parsed<DemoRequest> {
  const issues: FieldIssues = {};
  const product = str(raw, "product");
  if (!isOneOf(PB_PRODUCTS, product)) issues.product = "product";
  const opportunityId = optionalId(raw, "opportunityId", issues);
  const preferredAt = dateTimeOf(str(raw, "preferredAt"));
  if (!preferredAt) issues.preferredAt = "required";
  const notesRaw = pgBtrim(str(raw, "notes"));
  const notes = notesRaw === "" ? null : notesRaw;
  if (notes !== null && !between(notes, 3, 500)) issues.notes = "details";
  return done(issues, {
    product: product as PbProduct,
    opportunityId,
    preferredAt: preferredAt ?? "",
    notes,
  });
}

/** Cancelamento/recusa/retirada/anulação: id + motivo + versão. */
export function parseVersionedReason(
  raw: Raw,
): Parsed<{ id: string; reason: string; version: number | null }> {
  const issues: FieldIssues = {};
  const id = idOf(raw, "id", issues);
  const reason = reasonOf(raw, issues);
  const version = versionOf(raw, issues);
  return done(issues, { id, reason, version });
}

export function parseVersionedId(raw: Raw): Parsed<{ id: string; version: number | null }> {
  const issues: FieldIssues = {};
  const id = idOf(raw, "id", issues);
  const version = versionOf(raw, issues);
  return done(issues, { id, version });
}

export function parseId(raw: Raw): Parsed<{ id: string }> {
  const issues: FieldIssues = {};
  const id = idOf(raw, "id", issues);
  return done(issues, { id });
}

/** Respostas do questionário: `q1..qN` com o índice (0-based) escolhido em cada pergunta. */
export function parseTrainingAnswers(
  raw: Raw,
  questions: number,
): Parsed<{ id: string; answers: number[] }> {
  const issues: FieldIssues = {};
  const id = idOf(raw, "id", issues);
  const answers: number[] = [];
  for (let position = 1; position <= questions; position += 1) {
    const value = str(raw, `q${position}`);
    if (!/^[0-5]$/.test(value)) {
      issues[`q${position}`] = "required";
      continue;
    }
    answers.push(Number(value));
  }
  if (questions < 1 || questions > 50) issues.id = "recordId";
  return done(issues, { id, answers });
}

// ---------------------------------------------------------------------------------------------
// Pessoal comercial / admin
// ---------------------------------------------------------------------------------------------

export function parseRecoveryDecision(
  raw: Raw,
): Parsed<{ id: string; approve: boolean; reason: string }> {
  const issues: FieldIssues = {};
  const id = idOf(raw, "id", issues);
  const decision = str(raw, "decision");
  if (decision !== "aprovar" && decision !== "recusar") issues.decision = "decision";
  const reason = reasonOf(raw, issues);
  return done(issues, { id, approve: decision === "aprovar", reason });
}

export function parseRevokeMfa(raw: Raw): Parsed<{ partnerId: string; reason: string }> {
  const issues: FieldIssues = {};
  const partnerId = idOf(raw, "partnerId", issues);
  const reason = reasonOf(raw, issues);
  return done(issues, { partnerId, reason });
}

export function parseRuleSetCreate(
  raw: Raw,
): Parsed<{ currency: PbCurrency; notes: string | null }> {
  const issues: FieldIssues = {};
  const currency = str(raw, "currency");
  if (!isOneOf(PB_CURRENCIES, currency)) issues.currency = "required";
  const notesRaw = pgBtrim(str(raw, "notes"));
  const notes = notesRaw === "" ? null : notesRaw;
  if (notes !== null && !between(notes, 3, 500)) issues.notes = "details";
  return done(issues, { currency: currency as PbCurrency, notes });
}

export type RuleLineInput = {
  readonly ruleSetId: string;
  readonly product: PbProduct | null;
  readonly serviceCode: string | null;
  readonly tierMin: number;
  readonly ratePct: number;
};

/** Âmbito: produto OU serviço OU nenhum (regra genérica). Taxa ]0, 100]; escalão ≥ 0. */
export function parseRuleLine(raw: Raw): Parsed<RuleLineInput> {
  const issues: FieldIssues = {};
  const ruleSetId = idOf(raw, "id", issues);
  const productRaw = str(raw, "product");
  const product = productRaw === "" ? null : productRaw;
  if (product !== null && !isOneOf(PB_PRODUCTS, product)) issues.product = "product";
  const serviceRaw = pgBtrim(str(raw, "serviceCode"));
  const serviceCode = serviceRaw === "" ? null : serviceRaw;
  if (serviceCode !== null && !/^[a-z][a-z0-9_]{1,39}$/.test(serviceCode)) {
    issues.serviceCode = "serviceCode";
  }
  if (product !== null && serviceCode !== null) issues.serviceCode = "serviceCode";
  const tierMin = decimalOf(str(raw, "tierMin") || "0", "amount");
  if (tierMin === null) issues.tierMin = "required";
  const ratePct = decimalOf(str(raw, "ratePct"), "rate");
  if (ratePct === null || ratePct <= 0 || ratePct > 100) issues.ratePct = "required";
  return done(issues, {
    ruleSetId,
    product: product as PbProduct | null,
    serviceCode,
    tierMin: tierMin ?? 0,
    ratePct: ratePct ?? 0,
  });
}

export function parseRuleSetApprove(raw: Raw): Parsed<{ id: string; reason: string }> {
  const issues: FieldIssues = {};
  const id = idOf(raw, "id", issues);
  const reason = reasonOf(raw, issues);
  return done(issues, { id, reason });
}

/** Ligação externa https, sem `/storage/v1/` (anexos bloqueados), até 500 caracteres. */
export function isSafeExternalUrl(value: string): boolean {
  if (value.length > 500 || value.includes("/storage/v1/")) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.includes(".") && !url.username;
  } catch {
    return false;
  }
}

export type MaterialInput = {
  readonly kind: PbMaterialKind;
  readonly title: string;
  readonly summary: string;
  readonly url: string;
  readonly products: PbProduct[];
  readonly audience: PbAudience;
  readonly passPct: number | null;
};

export function parseMaterial(raw: Raw, products: readonly string[]): Parsed<MaterialInput> {
  const issues: FieldIssues = {};
  const kind = str(raw, "kind");
  if (!isOneOf(PB_MATERIAL_KINDS, kind)) issues.kind = "required";
  const title = pgBtrim(str(raw, "title"));
  if (!between(title, 3, 160)) issues.title = "subject";
  const summary = pgBtrim(str(raw, "summary"));
  if (!between(summary, 3, 1000)) issues.summary = "details";
  const url = str(raw, "url").trim();
  if (!isSafeExternalUrl(url)) issues.url = "required";
  const chosen = [...new Set(products)];
  if (!chosen.every((value) => isOneOf(PB_PRODUCTS, value))) issues.products = "product";
  const audience = str(raw, "audience");
  if (!isOneOf(PB_AUDIENCES, audience)) issues.audience = "required";
  const passRaw = str(raw, "passPct").trim();
  let passPct: number | null = null;
  if (kind === "curso") {
    passPct = /^\d{1,3}$/.test(passRaw) ? Number(passRaw) : null;
    if (passPct === null || passPct < 1 || passPct > 100) issues.passPct = "required";
  } else if (passRaw !== "") {
    issues.passPct = "required";
  }
  return done(issues, {
    kind: kind as PbMaterialKind,
    title,
    summary,
    url,
    products: chosen as PbProduct[],
    audience: audience as PbAudience,
    passPct,
  });
}

/** Pergunta com 2..6 opções (uma por linha) e o número (1-based) da opção correcta. */
export function parseQuizQuestion(
  raw: Raw,
): Parsed<{ materialId: string; prompt: string; options: string[]; correctIndex: number }> {
  const issues: FieldIssues = {};
  const materialId = idOf(raw, "id", issues);
  const prompt = pgBtrim(str(raw, "prompt"));
  if (!between(prompt, 3, 500)) issues.prompt = "details";
  const options = str(raw, "options")
    .split(/\r?\n/)
    .map((line) => pgBtrim(line))
    .filter((line) => line !== "");
  if (options.length < 2 || options.length > 6 || options.some((o) => !between(o, 1, 200))) {
    issues.options = "details";
  }
  const correct = str(raw, "correct").trim();
  const correctIndex = /^[1-6]$/.test(correct) ? Number(correct) - 1 : -1;
  if (correctIndex < 0 || correctIndex >= options.length) issues.correct = "required";
  return done(issues, { materialId, prompt, options, correctIndex });
}

export type DemoEnvInput = {
  readonly code: string;
  readonly name: string;
  readonly product: PbProduct;
  readonly url: string;
  readonly active: boolean;
};

export function parseDemoEnv(raw: Raw): Parsed<DemoEnvInput> {
  const issues: FieldIssues = {};
  const code = str(raw, "code").trim();
  if (!/^[a-z][a-z0-9_-]{2,39}$/.test(code)) issues.code = "teamCode";
  const name = pgBtrim(str(raw, "name"));
  if (!between(name, 3, 120)) issues.name = "teamName";
  const product = str(raw, "product");
  if (!isOneOf(PB_PRODUCTS, product)) issues.product = "product";
  const url = str(raw, "url").trim();
  if (!isSafeExternalUrl(url)) issues.url = "required";
  const active = str(raw, "active") !== "nao";
  return done(issues, { code, name, product: product as PbProduct, url, active });
}

export function parseDemoSchedule(
  raw: Raw,
): Parsed<{ id: string; envId: string; scheduledAt: string; version: number | null }> {
  const issues: FieldIssues = {};
  const id = idOf(raw, "id", issues);
  const envId = idOf(raw, "envId", issues);
  const scheduledAt = dateTimeOf(str(raw, "scheduledAt"));
  if (!scheduledAt) issues.scheduledAt = "required";
  const version = versionOf(raw, issues);
  return done(issues, { id, envId, scheduledAt: scheduledAt ?? "", version });
}

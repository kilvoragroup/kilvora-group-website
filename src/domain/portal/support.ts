import { charLength, pgBtrim, uuidSchema } from "./schemas";
import type { FieldIssues, Parsed } from "./tickets";

/**
 * Domínio do KILVORA SERVICE DESK (M6 / KG-G2). Sem I/O.
 *
 * Os limites reproduzem as RPCs `sd_*` da M6; a base volta a validar tudo e é sempre a autoridade
 * final (organização, nível N1–N4, equipa, versão optimista, SLA). Nenhum esquema aceita um
 * identificador de organização «de confiança»: o servidor usa a organização activa validada.
 * Anexos BLOQUEADOS: nenhum esquema aceita ficheiros, URLs de objecto ou chaves de Storage.
 */

export const SD_STATUSES = [
  "aberto",
  "triagem",
  "atribuido",
  "em_tratamento",
  "em_espera",
  "resolvido",
  "encerrado",
  "cancelado",
] as const;
export type SdStatus = (typeof SD_STATUSES)[number];

export const SD_KINDS = ["incidente", "solicitacao"] as const;
export type SdKind = (typeof SD_KINDS)[number];

export const SD_CATEGORIES = [
  "licenca",
  "formacao",
  "configuracao",
  "website",
  "melhoria",
] as const;
export type SdCategory = (typeof SD_CATEGORIES)[number];

export const SD_IMPACTS = ["alto", "medio", "baixo"] as const;
export type SdImpact = (typeof SD_IMPACTS)[number];

export const SD_URGENCIES = ["alta", "media", "baixa"] as const;
export type SdUrgency = (typeof SD_URGENCIES)[number];

export const SD_PRIORITIES = ["P1", "P2", "P3", "P4"] as const;
export type SdPriority = (typeof SD_PRIORITIES)[number];

export const SD_PRODUCTS = ["hcm", "core", "pos", "websites"] as const;
export const SD_KB_PRODUCTS = [...SD_PRODUCTS, "geral"] as const;
export type SdKbProduct = (typeof SD_KB_PRODUCTS)[number];

export const SD_QUEUE_VIEWS = [
  "abertos",
  "meus",
  "sem_atribuicao",
  "p1p2",
  "sla",
  "concluidos",
] as const;
export type SdQueueView = (typeof SD_QUEUE_VIEWS)[number];

export const SD_SLA_STATES = ["ok", "aviso", "vencido", "violado", "cumprido"] as const;
export type SdSlaState = (typeof SD_SLA_STATES)[number];

export const SD_KB_STATUSES = ["rascunho", "em_revisao", "publicado", "arquivado"] as const;
export type SdKbStatus = (typeof SD_KB_STATUSES)[number];

export const SD_VISIBILITIES = ["publico", "interno"] as const;
export type SdVisibility = (typeof SD_VISIBILITIES)[number];

export const SD_TIERS = ["standard", "priority", "premium"] as const;
export type SdTier = (typeof SD_TIERS)[number];

export const SD_UNITS = ["horas_uteis", "dias_uteis"] as const;
export type SdUnit = (typeof SD_UNITS)[number];

/** Estados finais (sem trabalho pendente). */
export const SD_DONE_STATUSES: readonly SdStatus[] = ["resolvido", "encerrado", "cancelado"];

/** Prioridade = impacto × urgência (espelho de `private.sd_priority`, Plano Director §08). */
export function priorityOf(impact: SdImpact, urgency: SdUrgency): SdPriority {
  if (impact === "alto" && urgency === "alta") return "P1";
  if ((impact === "alto" && urgency === "media") || (impact === "medio" && urgency === "alta")) {
    return "P2";
  }
  if (
    (impact === "alto" && urgency === "baixa") ||
    (impact === "medio" && urgency === "media") ||
    (impact === "baixo" && urgency === "alta")
  ) {
    return "P3";
  }
  return "P4";
}

/** Vista de fila a partir do parâmetro de pesquisa (inválido → «abertos»). */
export function queueViewOf(value: string | undefined): SdQueueView {
  return (SD_QUEUE_VIEWS as readonly string[]).includes(value ?? "")
    ? (value as SdQueueView)
    : "abertos";
}

export function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------------------------
// Utilitários (fiéis ao PostgreSQL: btrim só de espaços; char_length)
// ---------------------------------------------------------------------------------------------

type Raw = Record<string, unknown>;

function str(raw: Raw, key: string): string {
  const value = raw[key];
  return typeof value === "string" ? value : "";
}

const between = (value: string, min: number, max: number) =>
  charLength(value) >= min && charLength(value) <= max;

const isUuid = (value: string) => uuidSchema.safeParse(value).success;

function done<T>(issues: FieldIssues, value: T): Parsed<T> {
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, value };
}

function int(value: string, min: number, max: number): number | null {
  const trimmed = value.trim();
  if (!/^\d{1,6}$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= min && n <= max ? n : null;
}

/** Motivo: obrigatório ou opcional; 3..1000 (como `private.sd_reason`). Vazio → null. */
function reasonOf(raw: Raw, key: string, required: boolean, issues: FieldIssues): string | null {
  const value = pgBtrim(str(raw, key));
  if (value === "") {
    if (required) issues[key] = "reasonRequired";
    return null;
  }
  if (!between(value, 3, 1000)) issues[key] = "supportReason";
  return value;
}

function ticketIdOf(raw: Raw, issues: FieldIssues): string {
  const id = str(raw, "ticketId");
  if (!isUuid(id)) issues.ticketId = "ticketId";
  return id;
}

/** Versão optimista (vazia = sem verificação; a base decide). */
function versionOf(raw: Raw, issues: FieldIssues): number | null {
  const value = str(raw, "version").trim();
  if (value === "") return null;
  const n = int(value, 1, 1_000_000);
  if (n === null) issues.version = "version";
  return n;
}

// ---------------------------------------------------------------------------------------------
// Cliente
// ---------------------------------------------------------------------------------------------

export type NewSupportTicket = {
  readonly serviceCode: string;
  readonly kind: SdKind;
  readonly category: SdCategory | null;
  readonly subject: string;
  readonly description: string;
  readonly impact: SdImpact;
  readonly urgency: SdUrgency;
  /** Idempotência: gerada no formulário; repetir o envio devolve o mesmo pedido. */
  readonly idempotencyKey: string;
};

export function parseSupportTicket(raw: Raw): Parsed<NewSupportTicket> {
  const issues: FieldIssues = {};
  const serviceCode = pgBtrim(str(raw, "serviceCode"));
  if (!/^[a-z][a-z0-9_]{2,39}$/.test(serviceCode)) issues.serviceCode = "serviceCode";
  const kind = str(raw, "kind");
  if (!isOneOf(SD_KINDS, kind)) issues.kind = "supportKind";
  const categoryRaw = pgBtrim(str(raw, "category"));
  const category = categoryRaw === "" ? null : categoryRaw;
  if (
    (kind === "incidente" && category !== null) ||
    (kind === "solicitacao" && !isOneOf(SD_CATEGORIES, category))
  ) {
    issues.category = "supportCategory";
  }
  const subject = pgBtrim(str(raw, "subject"));
  if (!between(subject, 3, 160)) issues.subject = "subject";
  const description = pgBtrim(str(raw, "description"));
  if (!between(description, 10, 5000)) issues.description = "supportDescription";
  const impact = str(raw, "impact");
  if (!isOneOf(SD_IMPACTS, impact)) issues.impact = "impact";
  const urgency = str(raw, "urgency");
  if (!isOneOf(SD_URGENCIES, urgency)) issues.urgency = "urgency";
  const idempotencyKey = str(raw, "idempotencyKey");
  if (!isUuid(idempotencyKey)) issues.idempotencyKey = "required";
  return done(issues, {
    serviceCode,
    kind: kind as SdKind,
    category: category as SdCategory | null,
    subject,
    description,
    impact: impact as SdImpact,
    urgency: urgency as SdUrgency,
    idempotencyKey,
  });
}

export function parseSupportMessage(raw: Raw): Parsed<{ ticketId: string; body: string }> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  const body = pgBtrim(str(raw, "body"));
  if (!between(body, 1, 5000)) issues.body = "body";
  return done(issues, { ticketId, body });
}

/** Cancelamento/reabertura: motivo obrigatório. */
export function parseTicketReason(raw: Raw): Parsed<{ ticketId: string; reason: string }> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  const reason = reasonOf(raw, "reason", true, issues);
  return done(issues, { ticketId, reason: reason ?? "" });
}

export function parseTicketId(raw: Raw): Parsed<{ ticketId: string }> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  return done(issues, { ticketId });
}

export function parseSurvey(
  raw: Raw,
): Parsed<{ ticketId: string; rating: number; comment: string | null }> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  const rating = int(str(raw, "rating"), 1, 5);
  if (rating === null) issues.rating = "rating";
  const comment = pgBtrim(str(raw, "comment"));
  if (charLength(comment) > 1000) issues.comment = "comment";
  return done(issues, { ticketId, rating: rating ?? 0, comment: comment === "" ? null : comment });
}

// ---------------------------------------------------------------------------------------------
// Agent Workspace
// ---------------------------------------------------------------------------------------------

export type TriageInput = {
  readonly ticketId: string;
  readonly impact: SdImpact;
  readonly urgency: SdUrgency;
  /** null = matriz. */
  readonly priority: SdPriority | null;
  readonly reason: string | null;
  readonly version: number | null;
};

export function parseTriage(raw: Raw): Parsed<TriageInput> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  const impact = str(raw, "impact");
  if (!isOneOf(SD_IMPACTS, impact)) issues.impact = "impact";
  const urgency = str(raw, "urgency");
  if (!isOneOf(SD_URGENCIES, urgency)) issues.urgency = "urgency";
  const priorityRaw = str(raw, "priority");
  const priority = priorityRaw === "" ? null : priorityRaw;
  if (priority !== null && !isOneOf(SD_PRIORITIES, priority)) issues.priority = "priority";
  const reason = reasonOf(raw, "reason", false, issues);
  const version = versionOf(raw, issues);
  return done(issues, {
    ticketId,
    impact: impact as SdImpact,
    urgency: urgency as SdUrgency,
    priority: priority as SdPriority | null,
    reason,
    version,
  });
}

export type AssignInput = {
  readonly ticketId: string;
  readonly teamId: string | null;
  readonly assigneeId: string | null;
  readonly reason: string | null;
  readonly version: number | null;
};

export function parseAssign(raw: Raw): Parsed<AssignInput> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  const teamRaw = str(raw, "teamId");
  const teamId = teamRaw === "" ? null : teamRaw;
  if (teamId !== null && !isUuid(teamId)) issues.teamId = "teamId";
  const assigneeRaw = str(raw, "assigneeId");
  const assigneeId = assigneeRaw === "" ? null : assigneeRaw;
  if (assigneeId !== null && !isUuid(assigneeId)) issues.assigneeId = "assigneeId";
  const reason = reasonOf(raw, "reason", false, issues);
  const version = versionOf(raw, issues);
  return done(issues, { ticketId, teamId, assigneeId, reason, version });
}

export const SD_WORK_TARGETS = ["em_tratamento", "em_espera"] as const;

export function parseStatusChange(raw: Raw): Parsed<{
  ticketId: string;
  to: (typeof SD_WORK_TARGETS)[number];
  reason: string | null;
  version: number | null;
}> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  const to = str(raw, "to");
  if (!isOneOf(SD_WORK_TARGETS, to)) issues.to = "toStatus";
  const reason = reasonOf(raw, "reason", to === "em_espera", issues);
  const version = versionOf(raw, issues);
  return done(issues, { ticketId, to: to as (typeof SD_WORK_TARGETS)[number], reason, version });
}

export function parseResolve(
  raw: Raw,
): Parsed<{ ticketId: string; solution: string; version: number | null }> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  const solution = pgBtrim(str(raw, "solution"));
  if (!between(solution, 10, 5000)) issues.solution = "solution";
  const version = versionOf(raw, issues);
  return done(issues, { ticketId, solution, version });
}

export function parseVersioned(raw: Raw): Parsed<{ ticketId: string; version: number | null }> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  const version = versionOf(raw, issues);
  return done(issues, { ticketId, version });
}

export function parseEscalate(
  raw: Raw,
): Parsed<{ ticketId: string; level: number; reason: string; version: number | null }> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  const level = int(str(raw, "level"), 2, 4);
  if (level === null) issues.level = "level";
  const reason = reasonOf(raw, "reason", true, issues);
  const version = versionOf(raw, issues);
  return done(issues, { ticketId, level: level ?? 0, reason: reason ?? "", version });
}

export function parseLink(
  raw: Raw,
): Parsed<{ ticketId: string; parentId: string; reason: string | null }> {
  const issues: FieldIssues = {};
  const ticketId = ticketIdOf(raw, issues);
  const parentId = pgBtrim(str(raw, "parentId"));
  if (!isUuid(parentId) || parentId === ticketId) issues.parentId = "parentId";
  const reason = reasonOf(raw, "reason", false, issues);
  return done(issues, { ticketId, parentId, reason });
}

// ---------------------------------------------------------------------------------------------
// Base de conhecimento
// ---------------------------------------------------------------------------------------------

export type KbArticleInput = {
  readonly id: string | null;
  readonly slug: string;
  readonly title: string;
  readonly body: string;
  readonly product: SdKbProduct;
  readonly visibility: SdVisibility;
};

export function parseKbArticle(raw: Raw): Parsed<KbArticleInput> {
  const issues: FieldIssues = {};
  const idRaw = str(raw, "id");
  const id = idRaw === "" ? null : idRaw;
  if (id !== null && !isUuid(id)) issues.id = "documentId";
  const slug = pgBtrim(str(raw, "slug")).toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{2,79}$/.test(slug)) issues.slug = "slug";
  const title = pgBtrim(str(raw, "title"));
  if (!between(title, 3, 160)) issues.title = "documentTitle";
  const body = pgBtrim(str(raw, "body"));
  if (!between(body, 20, 20000)) issues.body = "articleBody";
  const product = str(raw, "product");
  if (!isOneOf(SD_KB_PRODUCTS, product)) issues.product = "product";
  const visibility = str(raw, "visibility");
  if (!isOneOf(SD_VISIBILITIES, visibility)) issues.visibility = "visibility";
  return done(issues, {
    id,
    slug,
    title,
    body,
    product: product as SdKbProduct,
    visibility: visibility as SdVisibility,
  });
}

export function parseKbId(raw: Raw): Parsed<{ id: string }> {
  const issues: FieldIssues = {};
  const id = str(raw, "id");
  if (!isUuid(id)) issues.id = "documentId";
  return done(issues, { id });
}

/** Revisão: aprovar (nota opcional) ou devolver (nota obrigatória). */
export function parseKbReview(
  raw: Raw,
): Parsed<{ id: string; approve: boolean; note: string | null }> {
  const issues: FieldIssues = {};
  const id = str(raw, "id");
  if (!isUuid(id)) issues.id = "documentId";
  const decision = str(raw, "decision");
  if (decision !== "aprovar" && decision !== "devolver") issues.decision = "decision";
  const approve = decision === "aprovar";
  const note = reasonOf(raw, "note", !approve, issues);
  if (issues.note) issues.note = "reviewNote";
  return done(issues, { id, approve, note });
}

export function parseKbArchive(raw: Raw): Parsed<{ id: string; reason: string }> {
  const issues: FieldIssues = {};
  const id = str(raw, "id");
  if (!isUuid(id)) issues.id = "documentId";
  const reason = reasonOf(raw, "reason", true, issues);
  return done(issues, { id, reason: reason ?? "" });
}

// ---------------------------------------------------------------------------------------------
// Configuração (sd_admin ou admin)
// ---------------------------------------------------------------------------------------------

export function parseServiceConfig(raw: Raw): Parsed<{
  code: string;
  product: (typeof SD_PRODUCTS)[number];
  name: string;
  description: string;
  defaultTeamId: string | null;
  active: boolean;
}> {
  const issues: FieldIssues = {};
  const code = pgBtrim(str(raw, "code")).toLowerCase();
  if (!/^[a-z][a-z0-9_]{2,39}$/.test(code)) issues.code = "serviceCodeFormat";
  const product = str(raw, "product");
  if (!isOneOf(SD_PRODUCTS, product)) issues.product = "product";
  const name = pgBtrim(str(raw, "name"));
  if (!between(name, 3, 120)) issues.name = "serviceName";
  const description = pgBtrim(str(raw, "description"));
  if (!between(description, 3, 500)) issues.description = "serviceDescription";
  const teamRaw = str(raw, "defaultTeamId");
  const defaultTeamId = teamRaw === "" ? null : teamRaw;
  if (defaultTeamId !== null && !isUuid(defaultTeamId)) issues.defaultTeamId = "teamId";
  const activeRaw = str(raw, "active");
  if (activeRaw !== "true" && activeRaw !== "false") issues.active = "status";
  return done(issues, {
    code,
    product: product as (typeof SD_PRODUCTS)[number],
    name,
    description,
    defaultTeamId,
    active: activeRaw === "true",
  });
}

const CALENDAR_CODE = /^[a-z][a-z0-9_]{2,39}$/;

/** Data ISO (AAAA-MM-DD) válida no calendário gregoriano. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseHoliday(
  raw: Raw,
  options: { withName: boolean },
): Parsed<{ calendar: string; day: string; name: string }> {
  const issues: FieldIssues = {};
  const calendar = str(raw, "calendar");
  if (!CALENDAR_CODE.test(calendar)) issues.calendar = "calendar";
  const day = str(raw, "day").trim();
  if (!isIsoDate(day)) issues.day = "day";
  const name = pgBtrim(str(raw, "name"));
  if (options.withName && !between(name, 3, 80)) issues.name = "holidayName";
  return done(issues, { calendar, day, name });
}

export function parseAccountSupport(
  raw: Raw,
): Parsed<{ accountId: string; tier: SdTier; calendar: string }> {
  const issues: FieldIssues = {};
  const accountId = str(raw, "accountId");
  if (!isUuid(accountId)) issues.accountId = "accountId";
  const tier = str(raw, "tier");
  if (!isOneOf(SD_TIERS, tier)) issues.tier = "tier";
  const calendar = str(raw, "calendar");
  if (!CALENDAR_CODE.test(calendar)) issues.calendar = "calendar";
  return done(issues, { accountId, tier: tier as SdTier, calendar });
}

type Target = { amount: number; unit: SdUnit };
export type SlaTargets = Record<SdPriority, { first_response: Target; resolution: Target | null }>;

/**
 * Formulário de publicação de política: para cada prioridade, quantidade e unidade da primeira
 * resposta (obrigatórias) e da resolução (opcional: quantidade vazia = sem meta).
 * Campos: `P1_fr_amount`, `P1_fr_unit`, `P1_res_amount`, `P1_res_unit`, …
 */
export function parseSlaPolicy(raw: Raw): Parsed<{
  tier: SdTier;
  targets: SlaTargets;
  pause: boolean;
  note: string | null;
}> {
  const issues: FieldIssues = {};
  const tier = str(raw, "tier");
  if (!isOneOf(SD_TIERS, tier)) issues.tier = "tier";
  const targets = {} as SlaTargets;
  for (const p of SD_PRIORITIES) {
    const frAmount = int(str(raw, `${p}_fr_amount`), 1, 1000);
    if (frAmount === null) issues[`${p}_fr_amount`] = "amount";
    const frUnit = str(raw, `${p}_fr_unit`);
    if (!isOneOf(SD_UNITS, frUnit)) issues[`${p}_fr_unit`] = "unit";
    const resRaw = str(raw, `${p}_res_amount`).trim();
    let resolution: Target | null = null;
    if (resRaw !== "") {
      const resAmount = int(resRaw, 1, 1000);
      if (resAmount === null) issues[`${p}_res_amount`] = "amount";
      const resUnit = str(raw, `${p}_res_unit`);
      if (!isOneOf(SD_UNITS, resUnit)) issues[`${p}_res_unit`] = "unit";
      resolution = { amount: resAmount ?? 0, unit: resUnit as SdUnit };
    }
    targets[p] = { first_response: { amount: frAmount ?? 0, unit: frUnit as SdUnit }, resolution };
  }
  const pauseRaw = str(raw, "pause");
  if (pauseRaw !== "true" && pauseRaw !== "false") issues.pause = "status";
  const note = pgBtrim(str(raw, "note"));
  if (charLength(note) > 500) issues.note = "policyNote";
  return done(issues, {
    tier: tier as SdTier,
    targets,
    pause: pauseRaw === "true",
    note: note === "" ? null : note,
  });
}

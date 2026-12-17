import "server-only";

import {
  type DemoRequest,
  type PbAudience,
  type PbCommissionStatus,
  type PbCurrency,
  type PbProduct,
  type PbDemoStatus,
  type PbMaterialKind,
  type PbMaterialStatus,
  type PbRecoveryOrigin,
  type PbRecoveryStatus,
  type PbRuleSetStatus,
  type PbTrainingStatus,
  PB_AUDIENCES,
  PB_COMMISSION_STATUSES,
  PB_CURRENCIES,
  PB_DEMO_STATUSES,
  PB_MATERIAL_KINDS,
  PB_MATERIAL_STATUSES,
  PB_PRODUCTS,
  PB_RECOVERY_ORIGINS,
  PB_RECOVERY_STATUSES,
  PB_RULE_SET_STATUSES,
  PB_TRAINING_STATUSES,
  parseDemoEnv,
  parseDemoRequest,
  parseDemoSchedule,
  parseId,
  parseMaterial,
  parseQuizQuestion,
  parseRecoveryDecision,
  parseRecoveryRequest,
  parseRevokeMfa,
  parseRuleLine,
  parseRuleSetApprove,
  parseRuleSetCreate,
  parseTrainingAnswers,
  parseVersionedId,
  parseVersionedReason,
} from "@/domain/portal/partner-b05";
import { parseSupportTicket } from "@/domain/portal/support";
import { isOneOf } from "@/domain/portal/support";

import type { Outcome } from "./client-portal";
import { UNAVAILABLE, fail, invalid, nullableArg, ok, openClient } from "./outcome";
import { asRow, b, list, n, s } from "./partner";

/**
 * Partner Portal avançado (M8 / KG-B05: PP05–PP07) e MFA obrigatório dos parceiros (R-G3-05).
 *
 * - Todas as leituras e escritas passam por RPCs `pb_*` SECURITY DEFINER. As do parceiro exigem
 *   `aal2` (TOTP verificado); só `pb_mfa_status` e `pb_request_mfa_recovery` aceitam `aal1`.
 * - Sem acesso → PT404 neutro, convertido em `null` nas leituras do parceiro.
 * - Comissões DEMONSTRATIVAS: sem pagamentos nem reconhecimento de dívida; valores só depois de
 *   apuradas. Biblioteca: ligações externas aprovadas (sem Storage). Demonstrações: ambientes
 *   sintéticos autorizados. Suporte: Service Desk G2 na organização de que o parceiro é titular.
 */

type Row = Record<string, unknown>;
const isNeutral = (error: { code?: string } | null) => error?.code === "PT404";
const strings = (row: Row, key: string): string[] =>
  Array.isArray(row[key]) ? (row[key] as unknown[]).filter((x) => typeof x === "string") : [];
const num = (row: Row, key: string): number | null => {
  const value = row[key];
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
};

async function read<T>(
  rpc: string,
  args: Record<string, unknown>,
  map: (data: unknown) => T,
  neutral: boolean,
): Promise<Outcome<T | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  // Os nomes das RPCs e argumentos são verificados pelos tipos gerados nas chamadas de escrita;
  // aqui a leitura é genérica e devolve JSON que é sempre validado pelo `map`.
  const { data, error } = await (
    client.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: { code?: string } | null }>
  )(rpc, args);
  if (error) return neutral && isNeutral(error) ? ok(null) : fail(error);
  return ok(map(data));
}

const rows = (data: unknown): Row[] => (Array.isArray(data) ? data.map(asRow) : []);

// ---------------------------------------------------------------------------------------------
// R-G3-05 — MFA do parceiro
// ---------------------------------------------------------------------------------------------

export type PartnerMfaStatus = {
  /** Parceiro activo com papel `partner` (sem contar com o aal2). */
  readonly entitled: boolean;
  readonly aal2: boolean;
  readonly recovery: {
    readonly id: string;
    readonly status: PbRecoveryStatus;
    readonly origin: PbRecoveryOrigin;
    readonly createdAt: string;
  } | null;
};

export function toMfaStatus(data: unknown): PartnerMfaStatus {
  const row = asRow(data);
  const recovery = asRow(row.recovery);
  const id = s(recovery, "id");
  const status = s(recovery, "status");
  const origin = s(recovery, "origin");
  return {
    entitled: b(row, "entitled"),
    aal2: b(row, "aal2"),
    recovery:
      id && isOneOf(PB_RECOVERY_STATUSES, status) && isOneOf(PB_RECOVERY_ORIGINS, origin)
        ? { id, status, origin, createdAt: s(recovery, "created_at") ?? "" }
        : null,
  };
}

/** Estado do MFA do parceiro (aceita aal1). Sem sessão de cliente → erro. */
export async function getPartnerMfaStatus(): Promise<Outcome<PartnerMfaStatus>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pb_mfa_status");
  return error ? fail(error) : ok(toMfaStatus(data));
}

export async function requestMfaRecovery(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseRecoveryRequest(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_request_mfa_recovery", { p_reason: parsed.value.reason });
  return error ? fail(error) : ok(null);
}

// ---------------------------------------------------------------------------------------------
// PP05 — comissões (parceiro)
// ---------------------------------------------------------------------------------------------

export type MyCommission = {
  readonly id: string;
  readonly proposalReference: string;
  readonly currency: PbCurrency;
  readonly netEligible: number | null;
  readonly status: PbCommissionStatus;
  /** Só depois de apurada; «por apurar» nunca mostra valor. */
  readonly amount: number | null;
  readonly createdAt: string;
  readonly approvedAt: string | null;
  readonly voidReason: string | null;
};

export function toMyCommissions(data: unknown): MyCommission[] {
  return rows(data).flatMap((row) => {
    const id = s(row, "id");
    const status = s(row, "status");
    const currency = s(row, "currency");
    if (!id || !isOneOf(PB_COMMISSION_STATUSES, status) || !isOneOf(PB_CURRENCIES, currency)) {
      return [];
    }
    return [
      {
        id,
        proposalReference: s(row, "proposal_reference") ?? "",
        currency,
        netEligible: num(row, "net_eligible"),
        status,
        amount: status === "apurada" || status === "aprovada" ? num(row, "amount") : null,
        createdAt: s(row, "created_at") ?? "",
        approvedAt: s(row, "approved_at"),
        voidReason: s(row, "void_reason"),
      },
    ];
  });
}

export const listMyCommissions = () => read("pb_my_commissions", {}, toMyCommissions, true);

/**
 * Condições de comissão (confidencialidade comercial): só o parceiro aprovado, com MFA (aal2) e
 * contrato válido as recebe da base. Sem contrato: `contract_required` (PT422). Nunca públicas.
 */
export type CommissionTermLine = {
  readonly product: PbProduct | null;
  readonly serviceCode: string | null;
  readonly tierMin: number;
  readonly ratePct: number;
};

export type CommissionTerms = {
  readonly currency: PbCurrency;
  readonly version: number;
  readonly approvedAt: string | null;
  readonly lines: readonly CommissionTermLine[];
};

export function toCommissionTerms(data: unknown): CommissionTerms[] {
  return rows(data).flatMap((row) => {
    const currency = s(row, "currency");
    if (!isOneOf(PB_CURRENCIES, currency)) return [];
    const lines = rows(row.lines).flatMap((line) => {
      const rate = num(line, "rate_pct");
      if (rate === null) return [];
      const product = s(line, "product");
      return [
        {
          product: isOneOf(PB_PRODUCTS, product) ? product : null,
          serviceCode: s(line, "service_code"),
          tierMin: num(line, "tier_min") ?? 0,
          ratePct: rate,
        },
      ];
    });
    return [
      { currency, version: n(row, "version") ?? 0, approvedAt: s(row, "approved_at"), lines },
    ];
  });
}

export const getMyCommissionTerms = () =>
  read("pb_my_commission_terms", {}, toCommissionTerms, true);

// ---------------------------------------------------------------------------------------------
// PP06 — biblioteca e formação (parceiro)
// ---------------------------------------------------------------------------------------------

export type TrainingProgress = {
  readonly status: PbTrainingStatus;
  readonly attempts: number;
  readonly lastScore: number | null;
  readonly bestScore: number | null;
  readonly completedAt: string | null;
};

const toProgress = (value: unknown): TrainingProgress | null => {
  const row = asRow(value);
  const status = s(row, "status");
  if (!isOneOf(PB_TRAINING_STATUSES, status)) return null;
  return {
    status,
    attempts: n(row, "attempts") ?? 0,
    lastScore: n(row, "last_score"),
    bestScore: n(row, "best_score"),
    completedAt: s(row, "completed_at"),
  };
};

export type LibraryItem = {
  readonly id: string;
  readonly kind: PbMaterialKind;
  readonly title: string;
  readonly summary: string;
  readonly url: string;
  readonly products: readonly string[];
  readonly audience: PbAudience;
  readonly passPct: number | null;
  readonly questions: number;
  readonly progress: TrainingProgress | null;
};

export function toLibrary(data: unknown): LibraryItem[] {
  return rows(data).flatMap((row) => {
    const id = s(row, "id");
    const kind = s(row, "kind");
    const audience = s(row, "audience");
    const url = s(row, "url");
    if (!id || !url || !isOneOf(PB_MATERIAL_KINDS, kind) || !isOneOf(PB_AUDIENCES, audience)) {
      return [];
    }
    return [
      {
        id,
        kind,
        title: s(row, "title") ?? "",
        summary: s(row, "summary") ?? "",
        url,
        products: strings(row, "products"),
        audience,
        passPct: n(row, "pass_pct"),
        questions: n(row, "questions") ?? 0,
        progress: toProgress(row.progress),
      },
    ];
  });
}

export function listMyLibrary(product: string | null) {
  const filter = product && isOneOf(PB_PRODUCTS, product) ? product : null;
  return read("pb_my_library", { p_product: filter }, toLibrary, true);
}

export type Course = {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly url: string;
  readonly passPct: number;
  readonly questions: readonly {
    readonly position: number;
    readonly prompt: string;
    readonly options: readonly string[];
  }[];
  readonly progress: TrainingProgress | null;
};

export function toCourse(data: unknown): Course | null {
  const row = asRow(data);
  const id = s(row, "id");
  const url = s(row, "url");
  if (!id || !url) return null;
  return {
    id,
    title: s(row, "title") ?? "",
    summary: s(row, "summary") ?? "",
    url,
    passPct: n(row, "pass_pct") ?? 100,
    questions: list(row, "questions").map((q) => ({
      position: n(q, "position") ?? 0,
      prompt: s(q, "prompt") ?? "",
      options: strings(q, "options"),
    })),
    progress: toProgress(row.progress),
  };
}

export async function getCourse(id: string): Promise<Outcome<Course | null>> {
  const parsed = parseId({ id });
  if (!parsed.ok) return ok(null);
  const result = await read("pb_training", { p_material_id: parsed.value.id }, toCourse, true);
  return result.ok ? ok(result.value ?? null) : result;
}

export async function startTraining(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_training_start", { p_material_id: parsed.value.id });
  return error ? fail(error) : ok(null);
}

export async function submitTraining(
  raw: Record<string, unknown>,
): Promise<Outcome<{ score: number; passed: boolean; passPct: number }>> {
  const count = Number(typeof raw.questions === "string" ? raw.questions : "0");
  const parsed = parseTrainingAnswers(raw, Number.isInteger(count) ? count : 0);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pb_training_submit", {
    p_material_id: parsed.value.id,
    p_answers: parsed.value.answers,
  });
  if (error) return fail(error);
  const row = asRow(data);
  return ok({
    score: n(row, "score") ?? 0,
    passed: b(row, "passed"),
    passPct: n(row, "pass_pct") ?? 100,
  });
}

// ---------------------------------------------------------------------------------------------
// PP07 — demonstrações e suporte (parceiro)
// ---------------------------------------------------------------------------------------------

export type MyDemo = {
  readonly id: string;
  readonly product: string;
  readonly preferredAt: string;
  readonly notes: string | null;
  readonly status: PbDemoStatus;
  readonly scheduledAt: string | null;
  readonly reason: string | null;
  readonly version: number;
  readonly opportunityReference: string | null;
  /** Só com a demonstração agendada: ambiente SINTÉTICO autorizado. */
  readonly environment: { readonly name: string; readonly url: string } | null;
  readonly createdAt: string;
};

export function toMyDemos(data: unknown): MyDemo[] {
  return rows(data).flatMap((row) => {
    const id = s(row, "id");
    const status = s(row, "status");
    if (!id || !isOneOf(PB_DEMO_STATUSES, status)) return [];
    const env = asRow(row.environment);
    const envName = s(env, "name");
    const envUrl = s(env, "url");
    return [
      {
        id,
        product: s(row, "product") ?? "",
        preferredAt: s(row, "preferred_at") ?? "",
        notes: s(row, "notes"),
        status,
        scheduledAt: s(row, "scheduled_at"),
        reason: s(row, "reason"),
        version: n(row, "version") ?? 1,
        opportunityReference: s(row, "opportunity_reference"),
        environment:
          status === "agendado" && envName && envUrl ? { name: envName, url: envUrl } : null,
        createdAt: s(row, "created_at") ?? "",
      },
    ];
  });
}

export const listMyDemos = () => read("pb_my_demos", {}, toMyDemos, true);

export async function requestDemo(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseDemoRequest(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const d: DemoRequest = parsed.value;
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_request_demo", {
    p_product: d.product,
    p_opportunity_id: nullableArg(d.opportunityId),
    p_preferred_at: d.preferredAt,
    p_notes: nullableArg(d.notes),
  });
  return error ? fail(error) : ok(null);
}

export async function cancelDemo(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseVersionedReason(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_cancel_demo", {
    p_id: parsed.value.id,
    p_reason: parsed.value.reason,
    p_expected_version: nullableArg(parsed.value.version),
  });
  return error ? fail(error) : ok(null);
}

export type PartnerSupportTicket = {
  readonly id: string;
  readonly reference: string;
  readonly subject: string;
  readonly status: string;
  readonly serviceCode: string;
  readonly createdAt: string;
};

export function toPartnerSupport(data: unknown): PartnerSupportTicket[] {
  return rows(data).flatMap((row) => {
    const id = s(row, "id");
    if (!id) return [];
    return [
      {
        id,
        reference: s(row, "reference") ?? "",
        subject: s(row, "subject") ?? "",
        status: s(row, "status") ?? "",
        serviceCode: s(row, "service_code") ?? "",
        createdAt: s(row, "created_at") ?? "",
      },
    ];
  });
}

export const listMySupport = () => read("pb_my_support", {}, toPartnerSupport, true);

/** Abre um pedido no Service Desk G2 (organização de que o parceiro é titular). */
export async function openPartnerSupport(
  raw: Record<string, unknown>,
): Promise<Outcome<{ id: string; reference: string }>> {
  const parsed = parseSupportTicket(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const t = parsed.value;
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pb_open_support", {
    p_service_code: t.serviceCode,
    p_kind: t.kind,
    p_category: nullableArg(t.category),
    p_subject: t.subject,
    p_description: t.description,
    p_impact: t.impact,
    p_urgency: t.urgency,
    p_idempotency_key: t.idempotencyKey,
  });
  if (error) return fail(error);
  const row = asRow(data);
  const id = s(row, "id");
  const reference = s(row, "reference");
  return id && reference ? ok({ id, reference }) : fail(null);
}

// =============================================================================================
// Pessoal: admin (MFA, ambientes) e comercial (regras, comissões, biblioteca, demonstrações)
// =============================================================================================

export type AdminRecovery = {
  readonly id: string;
  readonly partnerId: string;
  readonly partnerName: string;
  readonly origin: PbRecoveryOrigin;
  readonly reason: string;
  readonly status: PbRecoveryStatus;
  readonly createdAt: string;
  readonly decidedAt: string | null;
  readonly decisionReason: string | null;
  readonly executedAt: string | null;
};

export function toAdminRecoveries(data: unknown): AdminRecovery[] {
  return rows(data).flatMap((row) => {
    const id = s(row, "id");
    const partnerId = s(row, "partner_id");
    const status = s(row, "status");
    const origin = s(row, "origin");
    if (
      !id ||
      !partnerId ||
      !isOneOf(PB_RECOVERY_STATUSES, status) ||
      !isOneOf(PB_RECOVERY_ORIGINS, origin)
    ) {
      return [];
    }
    return [
      {
        id,
        partnerId,
        partnerName: s(row, "partner_name") ?? "",
        origin,
        reason: s(row, "reason") ?? "",
        status,
        createdAt: s(row, "created_at") ?? "",
        decidedAt: s(row, "decided_at"),
        decisionReason: s(row, "decision_reason"),
        executedAt: s(row, "executed_at"),
      },
    ];
  });
}

export async function listMfaRecoveries(onlyOpen: boolean): Promise<Outcome<AdminRecovery[]>> {
  const result = await read(
    "pb_admin_mfa_recoveries",
    { p_only_open: onlyOpen },
    toAdminRecoveries,
    false,
  );
  return result.ok ? ok(result.value ?? []) : result;
}

export async function decideMfaRecovery(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseRecoveryDecision(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_decide_mfa_recovery", {
    p_id: parsed.value.id,
    p_approve: parsed.value.approve,
    p_reason: parsed.value.reason,
  });
  return error ? fail(error) : ok(null);
}

export async function revokePartnerMfa(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseRevokeMfa(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_revoke_partner_mfa", {
    p_partner_id: parsed.value.partnerId,
    p_reason: parsed.value.reason,
  });
  return error ? fail(error) : ok(null);
}

// --- PP05: regras e comissões ------------------------------------------------------------------

export type RuleLine = {
  readonly id: string;
  readonly product: string | null;
  readonly serviceCode: string | null;
  readonly tierMin: number;
  readonly ratePct: number;
};

export type RuleSet = {
  readonly id: string;
  readonly currency: PbCurrency;
  readonly version: number;
  readonly status: PbRuleSetStatus;
  readonly notes: string | null;
  readonly preparedBySelf: boolean;
  readonly preparedAt: string;
  readonly approvedAt: string | null;
  readonly approvalReason: string | null;
  readonly lines: readonly RuleLine[];
};

export function toRuleSets(data: unknown): RuleSet[] {
  return rows(data).flatMap((row) => {
    const id = s(row, "id");
    const currency = s(row, "currency");
    const status = s(row, "status");
    if (!id || !isOneOf(PB_CURRENCIES, currency) || !isOneOf(PB_RULE_SET_STATUSES, status)) {
      return [];
    }
    return [
      {
        id,
        currency,
        version: n(row, "version") ?? 1,
        status,
        notes: s(row, "notes"),
        preparedBySelf: b(row, "prepared_by_self"),
        preparedAt: s(row, "prepared_at") ?? "",
        approvedAt: s(row, "approved_at"),
        approvalReason: s(row, "approval_reason"),
        lines: list(row, "lines").flatMap((line) => {
          const lineId = s(line, "id");
          if (!lineId) return [];
          return [
            {
              id: lineId,
              product: s(line, "product"),
              serviceCode: s(line, "service_code"),
              tierMin: num(line, "tier_min") ?? 0,
              ratePct: num(line, "rate_pct") ?? 0,
            },
          ];
        }),
      },
    ];
  });
}

export async function listRuleSets(): Promise<Outcome<RuleSet[]>> {
  const result = await read("pb_admin_rule_sets", { p_currency: null }, toRuleSets, false);
  return result.ok ? ok(result.value ?? []) : result;
}

export async function createRuleSet(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseRuleSetCreate(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_rule_set_create", {
    p_currency: parsed.value.currency,
    p_notes: nullableArg(parsed.value.notes),
  });
  return error ? fail(error) : ok(null);
}

export async function addRuleLine(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseRuleLine(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const l = parsed.value;
  const { error } = await client.rpc("pb_admin_rule_line_add", {
    p_rule_set_id: l.ruleSetId,
    p_product: nullableArg(l.product),
    p_service_code: nullableArg(l.serviceCode),
    p_tier_min: l.tierMin,
    p_rate_pct: l.ratePct,
  });
  return error ? fail(error) : ok(null);
}

export async function removeRuleLine(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_rule_line_remove", { p_line_id: parsed.value.id });
  return error ? fail(error) : ok(null);
}

export async function approveRuleSet(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseRuleSetApprove(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_rule_set_approve", {
    p_rule_set_id: parsed.value.id,
    p_reason: parsed.value.reason,
  });
  return error ? fail(error) : ok(null);
}

export type AdminCommission = {
  readonly id: string;
  readonly partnerName: string;
  readonly proposalId: string;
  readonly proposalReference: string;
  readonly currency: PbCurrency;
  readonly netEligible: number | null;
  readonly status: PbCommissionStatus;
  readonly amount: number | null;
  readonly ruleSetVersion: number | null;
  readonly preparedBySelf: boolean;
  readonly version: number;
  readonly createdAt: string;
};

export function toAdminCommissions(data: unknown): AdminCommission[] {
  return rows(data).flatMap((row) => {
    const id = s(row, "id");
    const status = s(row, "status");
    const currency = s(row, "currency");
    if (!id || !isOneOf(PB_COMMISSION_STATUSES, status) || !isOneOf(PB_CURRENCIES, currency)) {
      return [];
    }
    return [
      {
        id,
        partnerName: s(row, "partner_name") ?? "",
        proposalId: s(row, "proposal_id") ?? "",
        proposalReference: s(row, "proposal_reference") ?? "",
        currency,
        netEligible: num(row, "net_eligible"),
        status,
        amount: num(row, "amount"),
        ruleSetVersion: n(row, "rule_set_version"),
        preparedBySelf: b(row, "prepared_by_self"),
        version: n(row, "version") ?? 1,
        createdAt: s(row, "created_at") ?? "",
      },
    ];
  });
}

export async function listCommissions(status: string | null): Promise<Outcome<AdminCommission[]>> {
  const filter = status && isOneOf(PB_COMMISSION_STATUSES, status) ? status : null;
  const result = await read(
    "pb_admin_commissions",
    { p_status: filter },
    toAdminCommissions,
    false,
  );
  return result.ok ? ok(result.value ?? []) : result;
}

export async function calculateCommission(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseVersionedId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_commission_calculate", {
    p_id: parsed.value.id,
    p_expected_version: nullableArg(parsed.value.version),
  });
  return error ? fail(error) : ok(null);
}

async function versionedReason(
  rpc:
    | "pb_admin_commission_approve"
    | "pb_admin_commission_void"
    | "pb_admin_material_retire"
    | "pb_admin_refuse_demo",
  raw: Record<string, unknown>,
): Promise<Outcome<null>> {
  const parsed = parseVersionedReason(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc(rpc, {
    p_id: parsed.value.id,
    p_reason: parsed.value.reason,
    p_expected_version: nullableArg(parsed.value.version),
  });
  return error ? fail(error) : ok(null);
}

export const approveCommission = (raw: Record<string, unknown>) =>
  versionedReason("pb_admin_commission_approve", raw);
export const voidCommission = (raw: Record<string, unknown>) =>
  versionedReason("pb_admin_commission_void", raw);

// --- PP06: biblioteca ---------------------------------------------------------------------------

export type AdminMaterial = {
  readonly id: string;
  readonly kind: PbMaterialKind;
  readonly title: string;
  readonly summary: string;
  readonly url: string;
  readonly products: readonly string[];
  readonly audience: PbAudience;
  readonly passPct: number | null;
  readonly status: PbMaterialStatus;
  readonly preparedBySelf: boolean;
  readonly version: number;
  readonly completions: number;
  readonly retireReason: string | null;
  readonly questions: readonly {
    readonly position: number;
    readonly prompt: string;
    readonly options: readonly string[];
    readonly correctIndex: number;
  }[];
};

export function toAdminMaterials(data: unknown): AdminMaterial[] {
  return rows(data).flatMap((row) => {
    const id = s(row, "id");
    const kind = s(row, "kind");
    const audience = s(row, "audience");
    const status = s(row, "status");
    if (
      !id ||
      !isOneOf(PB_MATERIAL_KINDS, kind) ||
      !isOneOf(PB_AUDIENCES, audience) ||
      !isOneOf(PB_MATERIAL_STATUSES, status)
    ) {
      return [];
    }
    return [
      {
        id,
        kind,
        title: s(row, "title") ?? "",
        summary: s(row, "summary") ?? "",
        url: s(row, "url") ?? "",
        products: strings(row, "products"),
        audience,
        passPct: n(row, "pass_pct"),
        status,
        preparedBySelf: b(row, "prepared_by_self"),
        version: n(row, "version") ?? 1,
        completions: n(row, "completions") ?? 0,
        retireReason: s(row, "retire_reason"),
        questions: list(row, "questions").map((q) => ({
          position: n(q, "position") ?? 0,
          prompt: s(q, "prompt") ?? "",
          options: strings(q, "options"),
          correctIndex: n(q, "correct_index") ?? 0,
        })),
      },
    ];
  });
}

export async function listMaterials(): Promise<Outcome<AdminMaterial[]>> {
  const result = await read("pb_admin_materials", {}, toAdminMaterials, false);
  return result.ok ? ok(result.value ?? []) : result;
}

export async function createMaterial(
  raw: Record<string, unknown>,
  products: readonly string[],
): Promise<Outcome<null>> {
  const parsed = parseMaterial(raw, products);
  if (!parsed.ok) return invalid(parsed.issues);
  const m = parsed.value;
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_material_create", {
    p_kind: m.kind,
    p_title: m.title,
    p_summary: m.summary,
    p_url: m.url,
    p_products: m.products,
    p_audience: m.audience,
    p_pass_pct: nullableArg(m.passPct),
  });
  return error ? fail(error) : ok(null);
}

export async function addQuizQuestion(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseQuizQuestion(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const q = parsed.value;
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_quiz_add", {
    p_material_id: q.materialId,
    p_prompt: q.prompt,
    p_options: q.options,
    p_correct_index: q.correctIndex,
  });
  return error ? fail(error) : ok(null);
}

export async function approveMaterial(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseVersionedId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_material_approve", {
    p_id: parsed.value.id,
    p_expected_version: nullableArg(parsed.value.version),
  });
  return error ? fail(error) : ok(null);
}

export const retireMaterial = (raw: Record<string, unknown>) =>
  versionedReason("pb_admin_material_retire", raw);

// --- PP07: ambientes e demonstrações ------------------------------------------------------------

export type DemoEnv = {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly product: string;
  readonly url: string;
  readonly synthetic: boolean;
  readonly active: boolean;
};

export function toDemoEnvs(data: unknown): DemoEnv[] {
  return rows(data).flatMap((row) => {
    const id = s(row, "id");
    if (!id) return [];
    return [
      {
        id,
        code: s(row, "code") ?? "",
        name: s(row, "name") ?? "",
        product: s(row, "product") ?? "",
        url: s(row, "url") ?? "",
        synthetic: b(row, "synthetic"),
        active: b(row, "active"),
      },
    ];
  });
}

export async function listDemoEnvs(): Promise<Outcome<DemoEnv[]>> {
  const result = await read("pb_admin_demo_envs", {}, toDemoEnvs, false);
  return result.ok ? ok(result.value ?? []) : result;
}

export async function upsertDemoEnv(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseDemoEnv(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const e = parsed.value;
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_demo_env_upsert", {
    p_code: e.code,
    p_name: e.name,
    p_product: e.product,
    p_url: e.url,
    p_active: e.active,
  });
  return error ? fail(error) : ok(null);
}

export type AdminDemo = {
  readonly id: string;
  readonly partnerName: string;
  readonly product: string;
  readonly preferredAt: string;
  readonly notes: string | null;
  readonly status: PbDemoStatus;
  readonly scheduledAt: string | null;
  readonly environment: string | null;
  readonly version: number;
};

export function toAdminDemos(data: unknown): AdminDemo[] {
  return rows(data).flatMap((row) => {
    const id = s(row, "id");
    const status = s(row, "status");
    if (!id || !isOneOf(PB_DEMO_STATUSES, status)) return [];
    return [
      {
        id,
        partnerName: s(row, "partner_name") ?? "",
        product: s(row, "product") ?? "",
        preferredAt: s(row, "preferred_at") ?? "",
        notes: s(row, "notes"),
        status,
        scheduledAt: s(row, "scheduled_at"),
        environment: s(row, "environment"),
        version: n(row, "version") ?? 1,
      },
    ];
  });
}

export async function listAdminDemos(status: string | null): Promise<Outcome<AdminDemo[]>> {
  const filter = status && isOneOf(PB_DEMO_STATUSES, status) ? status : null;
  const result = await read("pb_admin_demos", { p_status: filter }, toAdminDemos, false);
  return result.ok ? ok(result.value ?? []) : result;
}

export async function scheduleDemo(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseDemoSchedule(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const d = parsed.value;
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_schedule_demo", {
    p_id: d.id,
    p_env_id: d.envId,
    p_scheduled_at: d.scheduledAt,
    p_expected_version: nullableArg(d.version),
  });
  return error ? fail(error) : ok(null);
}

export const refuseDemo = (raw: Record<string, unknown>) =>
  versionedReason("pb_admin_refuse_demo", raw);

export async function completeDemo(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseVersionedId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pb_admin_complete_demo", {
    p_id: parsed.value.id,
    p_expected_version: nullableArg(parsed.value.version),
  });
  return error ? fail(error) : ok(null);
}

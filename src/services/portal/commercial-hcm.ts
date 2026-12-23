import "server-only";

import { hcmCatalog } from "@/content/catalog/hcm";
import {
  type WcDemoStatus,
  WC_DEMO_STATUSES,
  isWcCountry,
  parseDemoDecision,
  parseDemoRequest,
  parseFeedback,
  parseProposalRequest,
} from "@/domain/portal/commercial-hcm";

import type { Outcome } from "./client-portal";
import { UNAVAILABLE, fail, invalid, nullableArg, ok, openClient } from "./outcome";

/**
 * Casos de uso da integração comercial Kilvora HCM (M9 / WC.INT-HCM).
 *
 * - Cliente: pedido de DEMO e de proposta (com simulação RECALCULADA no servidor a partir do
 *   catálogo central), acompanhamento e avaliação. A organização é sempre a activa, resolvida
 *   no servidor; as RPCs `wc_*` voltam a validar associação, visibilidade (G1.R) e limites.
 * - Consola comercial: admin ou commercial_admin com aal2 (a base exige-o; sem papel → PT404).
 * - Devolvem sempre um `Outcome`; nunca lançam por erros esperados.
 */

type Raw = Record<string, unknown>;

const isStatus = (value: unknown): value is WcDemoStatus =>
  typeof value === "string" && (WC_DEMO_STATUSES as readonly string[]).includes(value);

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);
const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function created(data: unknown): Outcome<{ ticketId: string; reference: string }> {
  const value = record(data);
  const id = text(value?.id);
  const reference = text(value?.reference);
  return id && reference ? ok({ ticketId: id, reference }) : fail(null);
}

// ---------------------------------------------------------------------------------------------
// Cliente
// ---------------------------------------------------------------------------------------------

export async function requestDemo(
  accountId: string,
  raw: Raw,
): Promise<Outcome<{ ticketId: string; reference: string }>> {
  const parsed = parseDemoRequest(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const d = parsed.value;
  const { data, error } = await client.rpc("wc_request_demo", {
    p_account_id: accountId,
    p_country: d.country,
    p_employees: d.employees,
    p_preferred_period: d.period,
    p_preferred_from: nullableArg(d.preferredFrom),
    p_message: d.message,
  });
  return error ? fail(error) : created(data);
}

/** O instantâneo é recalculado aqui com o catálogo central (nunca os totais do navegador). */
export async function requestProposal(
  accountId: string,
  raw: Raw,
): Promise<Outcome<{ ticketId: string; reference: string }>> {
  const parsed = parseProposalRequest(raw, hcmCatalog);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("wc_request_proposal", {
    p_account_id: accountId,
    p_message: parsed.value.message,
    p_simulation: parsed.value.simulation,
  });
  return error ? fail(error) : created(data);
}

export type CommercialLine = { label: string; amount: number; kind: "recurring" | "one-off" };

export type CommercialSimulationView = {
  readonly catalogVersion: string;
  readonly market: "ao" | "br";
  readonly employees: number;
  readonly tierId: string;
  readonly cycle: "monthly" | "annual";
  readonly lines: readonly CommercialLine[];
  readonly monthlyRecurring: number;
  readonly oneOff: number;
  readonly firstYear: number;
  readonly renewal: number;
};

export type CommercialDemoView = {
  readonly status: WcDemoStatus;
  readonly country: string;
  readonly employees: number;
  readonly preferredPeriod: string;
  readonly preferredFrom: string | null;
  readonly scheduledAt: string | null;
  readonly scheduleNote: string | null;
  readonly statusReason: string | null;
};

export type CommercialEventView = {
  readonly kind: string;
  readonly fromStatus: string | null;
  readonly toStatus: string | null;
  readonly reason: string | null;
  readonly actorRole: string | null;
  readonly createdAt: string;
};

export type ClientCommercialView = {
  readonly demo: CommercialDemoView | null;
  readonly simulation: CommercialSimulationView | null;
  readonly feedback: { product: number; demo: number | null; service: number } | null;
  readonly canRate: boolean;
  readonly events: readonly CommercialEventView[];
};

function demoOf(value: unknown): CommercialDemoView | null {
  const d = record(value);
  if (!d || !isStatus(d.status)) return null;
  return {
    status: d.status,
    country: text(d.country) ?? "",
    employees: num(d.employees) ?? 0,
    preferredPeriod: text(d.preferred_period) ?? "",
    preferredFrom: text(d.preferred_from),
    scheduledAt: text(d.scheduled_at),
    scheduleNote: text(d.schedule_note),
    statusReason: text(d.status_reason),
  };
}

function simulationOf(value: unknown): CommercialSimulationView | null {
  const s = record(value);
  if (!s) return null;
  const market = s.market === "br" ? "br" : s.market === "ao" ? "ao" : null;
  const cycle = s.cycle === "monthly" ? "monthly" : s.cycle === "annual" ? "annual" : null;
  if (!market || !cycle || !Array.isArray(s.lines)) return null;
  const lines: CommercialLine[] = [];
  for (const raw of s.lines) {
    const line = record(raw);
    const amount = num(line?.amount);
    const label = text(line?.label);
    const kind =
      line?.kind === "one-off" ? "one-off" : line?.kind === "recurring" ? "recurring" : null;
    if (amount === null || !label || !kind) return null;
    lines.push({ label, amount, kind });
  }
  return {
    catalogVersion: text(s.catalog_version) ?? "",
    market,
    employees: num(s.employees) ?? 0,
    tierId: text(s.tier_id) ?? "",
    cycle,
    lines,
    monthlyRecurring: num(s.monthly_recurring) ?? 0,
    oneOff: num(s.one_off) ?? 0,
    firstYear: num(s.first_year) ?? 0,
    renewal: num(s.renewal) ?? 0,
  };
}

function eventsOf(value: unknown): CommercialEventView[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    const e = record(raw);
    const kind = text(e?.kind);
    const createdAt = text(e?.created_at);
    if (!e || !kind || !createdAt) return [];
    return [
      {
        kind,
        fromStatus: text(e.from_status),
        toStatus: text(e.to_status),
        reason: text(e.reason),
        actorRole: text(e.actor_role),
        createdAt,
      },
    ];
  });
}

/** Acompanhamento comercial de um pedido visível ao cliente; `null` se não for comercial HCM. */
export async function getMyCommercial(
  ticketId: string,
): Promise<Outcome<ClientCommercialView | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("wc_my_commercial", { p_ticket_id: ticketId });
  if (error) {
    // PT404 neutro: o pedido não é comercial HCM (ou não é visível) — a página G1 continua.
    return error.code === "PT404" ? ok(null) : fail(error);
  }
  const value = record(data);
  if (!value) return fail(null);
  const feedback = record(value.feedback);
  return ok({
    demo: demoOf(value.demo),
    simulation: simulationOf(value.simulation),
    feedback: feedback
      ? {
          product: num(feedback.product_rating) ?? 0,
          demo: num(feedback.demo_rating),
          service: num(feedback.service_rating) ?? 0,
        }
      : null,
    canRate: value.can_rate === true,
    events: eventsOf(value.events),
  });
}

export async function submitFeedback(raw: Raw, withDemo: boolean): Promise<Outcome<null>> {
  const parsed = parseFeedback(raw, withDemo);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const f = parsed.value;
  const { error } = await client.rpc("wc_submit_feedback", {
    p_ticket_id: f.ticketId,
    p_product: f.product,
    p_demo: nullableArg(f.demo),
    p_service: f.service,
    p_comment: nullableArg(f.comment),
  });
  return error ? fail(error) : ok(null);
}

// ---------------------------------------------------------------------------------------------
// Consola comercial
// ---------------------------------------------------------------------------------------------

export type AdminDemoRow = {
  readonly ticketId: string;
  readonly reference: string;
  readonly status: WcDemoStatus;
  readonly country: string;
  readonly employees: number;
  readonly preferredPeriod: string;
  readonly preferredFrom: string | null;
  readonly scheduledAt: string | null;
  readonly version: number;
  readonly organization: string;
  readonly createdAt: string;
  readonly rated: boolean;
};

export async function listCommercialDemos(
  status: WcDemoStatus | null,
): Promise<Outcome<AdminDemoRow[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("wc_admin_demos", status ? { p_status: status } : {});
  if (error) return fail(error);
  if (!Array.isArray(data)) return fail(null);
  return ok(
    data.flatMap((raw) => {
      const d = record(raw);
      const ticketId = text(d?.ticket_id);
      const version = num(d?.version);
      if (!d || !ticketId || version === null || !isStatus(d.status)) return [];
      return [
        {
          ticketId,
          reference: text(d.reference) ?? "",
          status: d.status,
          country: text(d.country) ?? "",
          employees: num(d.employees) ?? 0,
          preferredPeriod: text(d.preferred_period) ?? "",
          preferredFrom: text(d.preferred_from),
          scheduledAt: text(d.scheduled_at),
          version,
          organization: text(d.organization) ?? "",
          createdAt: text(d.created_at) ?? "",
          rated: d.rated === true,
        },
      ];
    }),
  );
}

export type AdminCommercialView = {
  readonly demo: (CommercialDemoView & { reference: string; organization: string }) | null;
  readonly simulation: CommercialSimulationView | null;
  readonly feedback: {
    product: number;
    demo: number | null;
    service: number;
    comment: string | null;
  } | null;
  readonly events: readonly CommercialEventView[];
};

export async function getCommercialDetail(ticketId: string): Promise<Outcome<AdminCommercialView>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("wc_admin_commercial", { p_ticket_id: ticketId });
  if (error) return fail(error);
  const value = record(data);
  if (!value) return fail(null);
  const demo = demoOf(value.demo);
  const rawDemo = record(value.demo);
  const feedback = record(value.feedback);
  return ok({
    demo: demo
      ? {
          ...demo,
          reference: text(rawDemo?.reference) ?? "",
          organization: text(rawDemo?.organization) ?? "",
        }
      : null,
    simulation: simulationOf(value.simulation),
    feedback: feedback
      ? {
          product: num(feedback.product_rating) ?? 0,
          demo: num(feedback.demo_rating),
          service: num(feedback.service_rating) ?? 0,
          comment: text(feedback.comment),
        }
      : null,
    events: eventsOf(value.events),
  });
}

/** `from` é o estado mostrado na consola (validação antecipada; a base revalida tudo). */
export async function setCommercialDemo(
  raw: Raw,
): Promise<Outcome<{ status: WcDemoStatus; version: number }>> {
  const from = isStatus(raw.from) ? raw.from : null;
  const country = isWcCountry(raw.country) ? raw.country : null;
  const parsed = parseDemoDecision(raw, from, country);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const d = parsed.value;
  const { data, error } = await client.rpc("wc_admin_set_demo", {
    p_ticket_id: d.ticketId,
    p_to: d.to,
    p_reason: nullableArg(d.reason),
    p_scheduled_at: nullableArg(d.scheduledAt),
    p_note: nullableArg(d.note),
    p_expected_version: nullableArg(d.version),
  });
  if (error) return fail(error);
  const value = record(data);
  const version = num(value?.version);
  return value && isStatus(value.status) && version !== null
    ? ok({ status: value.status, version })
    : fail(null);
}

export type FeedbackSummary = {
  readonly count: number;
  readonly productAvg: number | null;
  readonly demoAvg: number | null;
  readonly serviceAvg: number | null;
  readonly demoCount: number;
  readonly proposalCount: number;
};

export async function getFeedbackSummary(): Promise<Outcome<FeedbackSummary>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("wc_admin_feedback_summary");
  if (error) return fail(error);
  const v = record(data);
  if (!v) return fail(null);
  return ok({
    count: num(v.count) ?? 0,
    productAvg: num(v.product_avg),
    demoAvg: num(v.demo_avg),
    serviceAvg: num(v.service_avg),
    demoCount: num(v.demo_count) ?? 0,
    proposalCount: num(v.proposal_count) ?? 0,
  });
}

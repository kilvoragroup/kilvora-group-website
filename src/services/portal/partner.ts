import "server-only";

import {
  type PtAgreementKind,
  type PtAgreementStatus,
  type PtConflictStatus,
  type PtCountry,
  type PtPartnerStatus,
  type PtProposalStatus,
  type PtStage,
  PT_AGREEMENT_KINDS,
  PT_AGREEMENT_STATUSES,
  PT_CONFLICT_STATUSES,
  PT_COUNTRIES,
  PT_PARTNER_STATUSES,
  PT_PROPOSAL_STATUSES,
  PT_STAGES,
  parseOpportunity,
  parseOpportunityId,
  parsePartnerApplication,
  parseProposalCancel,
  parseProposalLine,
  parseProposalVersioned,
  parseProspect,
  parseStageChange,
} from "@/domain/portal/partner";
import { uuidSchema } from "@/domain/portal/schemas";
import { isOneOf } from "@/domain/portal/support";

import type { Outcome } from "./client-portal";
import { UNAVAILABLE, fail, invalid, nullableArg, ok, openClient } from "./outcome";

/**
 * KILVORA PARTNER PORTAL — lado do PARCEIRO (M7 / KG-G3, KG-B04).
 *
 * - Quem chama já verificou a conta na DAL (`requireClient`): o parceiro é uma conta individual
 *   de cliente com registo `pt_partners` aprovado centralmente e o papel `partner` activo.
 * - Todas as leituras e escritas passam por RPCs `pt_*` SECURITY DEFINER, que resolvem o parceiro
 *   a partir da sessão (nunca do formulário), aplicam a carteira, o NDA/contrato vigentes e a
 *   versão optimista. Sem acesso → PT404 neutro, convertido em `null` nas leituras.
 * - Preços: só leitura do preçário oficial; as linhas de proposta nunca levam preço.
 * - Anexos BLOQUEADOS.
 */

type Row = Record<string, unknown>;
export const asRow = (value: unknown): Row =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Row) : {};
export const s = (row: Row, key: string): string | null =>
  typeof row[key] === "string" ? (row[key] as string) : null;
export const b = (row: Row, key: string): boolean => row[key] === true;
export const n = (row: Row, key: string): number | null =>
  typeof row[key] === "number" ? (row[key] as number) : null;
export const list = (row: Row, key: string): Row[] =>
  Array.isArray(row[key]) ? (row[key] as unknown[]).map(asRow) : [];

const isUuid = (value: string) => uuidSchema.safeParse(value).success;
const isNeutral = (error: { code?: string } | null) => error?.code === "PT404";

export type PartnerEvent = {
  readonly entity: string | null;
  readonly kind: string;
  readonly from: string | null;
  readonly to: string | null;
  readonly reason: string | null;
  readonly actorRole: string;
  readonly createdAt: string;
};

export const toEvent = (row: Row): PartnerEvent => ({
  entity: s(row, "entity"),
  kind: s(row, "kind") ?? "",
  from: s(row, "from"),
  to: s(row, "to"),
  reason: s(row, "reason"),
  actorRole: s(row, "actor_role") ?? "",
  createdAt: s(row, "created_at") ?? "",
});

// ---------------------------------------------------------------------------------------------
// Estado do parceiro (PP01)
// ---------------------------------------------------------------------------------------------

export type PartnerClaim = {
  readonly id: string;
  readonly claimedName: string;
  readonly status: PtConflictStatus;
  readonly createdAt: string;
  readonly decidedAt: string | null;
};

export type PartnerCounts = {
  readonly prospects: number;
  readonly openOpportunities: number;
  readonly negotiating: number;
  readonly pendingProposals: number;
  readonly approvedProposals: number;
  readonly won: number;
};

export type MyPartner = {
  readonly id: string;
  readonly displayName: string;
  readonly country: PtCountry;
  readonly sector: string | null;
  readonly status: PtPartnerStatus;
  readonly active: boolean;
  readonly statusReason: string | null;
  readonly appliedAt: string;
  readonly decidedAt: string | null;
  readonly ceasedAt: string | null;
  readonly ndaValid: boolean;
  readonly contractValid: boolean;
  readonly counts: PartnerCounts | null;
  readonly claims: readonly PartnerClaim[];
};

export function toMyPartner(value: unknown): MyPartner | null {
  const row = asRow(value);
  const id = s(row, "id");
  const status = s(row, "status");
  const country = s(row, "country");
  if (!id || !isOneOf(PT_PARTNER_STATUSES, status) || !isOneOf(PT_COUNTRIES, country)) return null;
  const counts = asRow(row.counts);
  return {
    id,
    displayName: s(row, "display_name") ?? "",
    country,
    sector: s(row, "sector"),
    status,
    active: b(row, "active"),
    statusReason: s(row, "status_reason"),
    appliedAt: s(row, "applied_at") ?? "",
    decidedAt: s(row, "decided_at"),
    ceasedAt: s(row, "ceased_at"),
    ndaValid: b(row, "nda_valid"),
    contractValid: b(row, "contract_valid"),
    counts:
      row.counts && typeof row.counts === "object"
        ? {
            prospects: n(counts, "prospects") ?? 0,
            openOpportunities: n(counts, "open_opportunities") ?? 0,
            negotiating: n(counts, "negotiating") ?? 0,
            pendingProposals: n(counts, "pending_proposals") ?? 0,
            approvedProposals: n(counts, "approved_proposals") ?? 0,
            won: n(counts, "won") ?? 0,
          }
        : null,
    claims: list(row, "claims").flatMap((claim) => {
      const claimId = s(claim, "id");
      const claimStatus = s(claim, "status");
      if (!claimId || !isOneOf(PT_CONFLICT_STATUSES, claimStatus)) return [];
      return [
        {
          id: claimId,
          claimedName: s(claim, "claimed_name") ?? "",
          status: claimStatus,
          createdAt: s(claim, "created_at") ?? "",
          decidedAt: s(claim, "decided_at"),
        },
      ];
    }),
  };
}

/** Registo de parceiro da conta, ou `null` se ainda não se candidatou. */
export async function getMyPartner(): Promise<Outcome<MyPartner | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_my_partner");
  if (error) return fail(error);
  return ok(data === null ? null : toMyPartner(data));
}

export async function applyAsPartner(raw: Record<string, unknown>): Promise<Outcome<string>> {
  const parsed = parsePartnerApplication(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const a = parsed.value;
  const { data, error } = await client.rpc("pt_apply", {
    p_display_name: a.displayName,
    p_country: a.country,
    p_sector: nullableArg(a.sector),
    p_presentation: nullableArg(a.presentation),
  });
  if (error) return fail(error);
  return typeof data === "string" && isUuid(data) ? ok(data) : fail(null);
}

// ---------------------------------------------------------------------------------------------
// Documentos (PP02) e preçário (PP04) — só leitura
// ---------------------------------------------------------------------------------------------

export type MyAgreement = {
  readonly id: string;
  readonly kind: PtAgreementKind;
  readonly versionLabel: string;
  readonly reference: string;
  readonly validFrom: string;
  readonly validUntil: string | null;
  readonly status: PtAgreementStatus;
  readonly signatureConfirmed: boolean;
  readonly decidedAt: string | null;
  readonly inForce: boolean;
};

/** Documentos do parceiro (pendente/activo/suspenso). Sem registo elegível → `null`. */
export async function listMyAgreements(): Promise<Outcome<MyAgreement[] | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_my_agreements");
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(
    (data ?? []).flatMap((row) =>
      isOneOf(PT_AGREEMENT_KINDS, row.kind) && isOneOf(PT_AGREEMENT_STATUSES, row.status)
        ? [
            {
              id: row.id,
              kind: row.kind,
              versionLabel: row.version_label,
              reference: row.reference,
              validFrom: row.valid_from,
              validUntil: row.valid_until ?? null,
              status: row.status,
              signatureConfirmed: row.signature_confirmed,
              decidedAt: row.decided_at ?? null,
              inForce: row.in_force,
            },
          ]
        : [],
    ),
  );
}

export type PriceEntry = {
  readonly priceId: string;
  readonly serviceCode: string;
  readonly product: string;
  readonly serviceName: string;
  readonly unit: string;
  readonly currency: string;
  readonly unitPrice: number;
  readonly version: number;
  readonly publishedAt: string;
};

/** Preçário oficial em vigor (parceiro activo ou pessoal comercial). Sem acesso → `null`. */
export async function listPriceList(): Promise<Outcome<PriceEntry[] | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_price_list");
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(
    (data ?? []).map((row) => ({
      priceId: row.price_id,
      serviceCode: row.service_code,
      product: row.product,
      serviceName: row.service_name,
      unit: row.unit,
      currency: row.currency,
      unitPrice: Number(row.unit_price),
      version: row.version,
      publishedAt: row.published_at,
    })),
  );
}

// ---------------------------------------------------------------------------------------------
// Carteira e oportunidades (PP03)
// ---------------------------------------------------------------------------------------------

export type MyProspect = {
  readonly id: string;
  readonly companyName: string;
  readonly country: string;
  readonly taxId: string | null;
  readonly createdAt: string;
  readonly openOpportunities: number;
};

/** Carteira do parceiro activo; parceiro inactivo/sem registo → `null`. */
export async function listMyProspects(): Promise<Outcome<MyProspect[] | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_my_prospects");
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(
    (data ?? []).map((row) => ({
      id: row.id,
      companyName: row.company_name,
      country: row.country,
      taxId: row.tax_id ?? null,
      createdAt: row.created_at,
      openOpportunities: Number(row.open_opportunities ?? 0),
    })),
  );
}

export type ProspectResult = {
  /** `registado` (novo), `existente` (já na própria carteira) ou `conflito` (outra carteira). */
  readonly result: "registado" | "existente" | "conflito";
  readonly id: string;
};

export async function registerProspect(
  raw: Record<string, unknown>,
): Promise<Outcome<ProspectResult>> {
  const parsed = parseProspect(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const p = parsed.value;
  const { data, error } = await client.rpc("pt_register_prospect", {
    p_company_name: p.companyName,
    p_country: p.country,
    p_tax_id: nullableArg(p.taxId),
  });
  if (error) return fail(error);
  const row = asRow(data);
  const result = s(row, "result");
  const id = s(row, "id");
  if (!id || !isUuid(id) || !isOneOf(["registado", "existente", "conflito"] as const, result)) {
    return fail(null);
  }
  return ok({ result, id });
}

export type MyOpportunity = {
  readonly id: string;
  readonly reference: string;
  readonly prospectId: string;
  /** `null` se o prospecto já não pertence à carteira (transferido); o histórico mantém-se. */
  readonly companyName: string | null;
  readonly product: string;
  readonly title: string;
  readonly currency: string;
  readonly estimatedValue: number | null;
  readonly stage: PtStage;
  readonly version: number;
  readonly updatedAt: string;
};

export async function listMyOpportunities(): Promise<Outcome<MyOpportunity[] | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_my_opportunities");
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(
    (data ?? []).flatMap((row) =>
      isOneOf(PT_STAGES, row.stage)
        ? [
            {
              id: row.id,
              reference: row.reference,
              prospectId: row.prospect_id,
              companyName: row.company_name ?? null,
              product: row.product,
              title: row.title,
              currency: row.currency,
              estimatedValue: row.estimated_value === null ? null : Number(row.estimated_value),
              stage: row.stage,
              version: row.version,
              updatedAt: row.updated_at,
            },
          ]
        : [],
    ),
  );
}

export async function createOpportunity(raw: Record<string, unknown>): Promise<Outcome<string>> {
  const parsed = parseOpportunity(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const o = parsed.value;
  const { data, error } = await client.rpc("pt_create_opportunity", {
    p_prospect_id: o.prospectId,
    p_product: o.product,
    p_title: o.title,
    p_estimated_value: nullableArg(o.estimatedValue),
  });
  if (error) return fail(error);
  return typeof data === "string" && isUuid(data) ? ok(data) : fail(null);
}

export type ProposalSummary = {
  readonly id: string;
  readonly reference: string;
  readonly status: PtProposalStatus;
  readonly total: number;
  readonly currency: string;
  readonly createdAt: string;
  readonly submittedAt: string | null;
  readonly decidedAt: string | null;
};

export const toProposalSummary = (row: Row): ProposalSummary[] => {
  const id = s(row, "id");
  const status = s(row, "status");
  if (!id || !isOneOf(PT_PROPOSAL_STATUSES, status)) return [];
  return [
    {
      id,
      reference: s(row, "reference") ?? "",
      status,
      total: n(row, "total") ?? 0,
      currency: s(row, "currency") ?? "",
      createdAt: s(row, "created_at") ?? "",
      submittedAt: s(row, "submitted_at"),
      decidedAt: s(row, "decided_at"),
    },
  ];
};

export type OpportunityDetail = {
  readonly id: string;
  readonly reference: string;
  readonly title: string;
  readonly product: string;
  readonly currency: string;
  readonly estimatedValue: number | null;
  readonly stage: PtStage;
  readonly closeReason: string | null;
  readonly closedAt: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly prospect: {
    readonly id: string;
    readonly companyName: string;
    readonly country: string;
    readonly taxId: string | null;
  } | null;
  /** Só para o pessoal comercial. */
  readonly partnerName: string | null;
  readonly isOwner: boolean;
  readonly canAdvance: boolean;
  readonly nextStage: PtStage | null;
  readonly canClose: boolean;
  readonly canWin: boolean;
  readonly canPropose: boolean;
  readonly proposals: readonly ProposalSummary[];
  readonly events: readonly PartnerEvent[];
};

export function toOpportunityDetail(value: unknown): OpportunityDetail | null {
  const row = asRow(value);
  const id = s(row, "id");
  const stage = s(row, "stage");
  if (!id || !isOneOf(PT_STAGES, stage)) return null;
  const prospect = asRow(row.prospect);
  const prospectId = s(prospect, "id");
  const next = s(row, "next_stage");
  return {
    id,
    reference: s(row, "reference") ?? "",
    title: s(row, "title") ?? "",
    product: s(row, "product") ?? "",
    currency: s(row, "currency") ?? "",
    estimatedValue: n(row, "estimated_value"),
    stage,
    closeReason: s(row, "close_reason"),
    closedAt: s(row, "closed_at"),
    version: n(row, "version") ?? 1,
    createdAt: s(row, "created_at") ?? "",
    updatedAt: s(row, "updated_at") ?? "",
    prospect: prospectId
      ? {
          id: prospectId,
          companyName: s(prospect, "company_name") ?? "",
          country: s(prospect, "country") ?? "",
          taxId: s(prospect, "tax_id"),
        }
      : null,
    partnerName: s(row, "partner_name"),
    isOwner: b(row, "is_owner"),
    canAdvance: b(row, "can_advance"),
    nextStage: isOneOf(PT_STAGES, next) ? next : null,
    canClose: b(row, "can_close"),
    canWin: b(row, "can_win"),
    canPropose: b(row, "can_propose"),
    proposals: list(row, "proposals").flatMap(toProposalSummary),
    events: list(row, "events").map(toEvent),
  };
}

/** Detalhe de uma oportunidade visível; id inválido ou sem acesso → `null` (neutro). */
export async function getOpportunity(id: string): Promise<Outcome<OpportunityDetail | null>> {
  if (!isUuid(id)) return ok(null);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_opportunity", { p_id: id });
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(toOpportunityDetail(data));
}

export async function setOpportunityStage(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseStageChange(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const c = parsed.value;
  const { error } = await client.rpc("pt_set_opportunity_stage", {
    p_id: c.opportunityId,
    p_to: c.to,
    p_reason: nullableArg(c.reason),
    p_expected_version: nullableArg(c.version),
  });
  return error ? fail(error) : ok(null);
}

// ---------------------------------------------------------------------------------------------
// Propostas (PP04)
// ---------------------------------------------------------------------------------------------

export async function createProposal(raw: Record<string, unknown>): Promise<Outcome<string>> {
  const parsed = parseOpportunityId(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_create_proposal", {
    p_opportunity_id: parsed.value.opportunityId,
  });
  if (error) return fail(error);
  return typeof data === "string" && isUuid(data) ? ok(data) : fail(null);
}

export type ProposalLine = {
  readonly serviceCode: string;
  readonly serviceName: string;
  readonly unit: string;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly lineTotal: number;
  readonly priceCurrent: boolean;
};

export type ProposalDetail = {
  readonly id: string;
  readonly reference: string;
  readonly status: PtProposalStatus;
  readonly currency: string;
  readonly total: number;
  readonly version: number;
  readonly createdAt: string;
  readonly submittedAt: string | null;
  readonly decidedAt: string | null;
  readonly decisionReason: string | null;
  readonly cancelReason: string | null;
  readonly pricesCurrent: boolean;
  readonly opportunity: {
    readonly id: string;
    readonly reference: string;
    readonly title: string;
    readonly product: string;
    readonly stage: string;
  };
  readonly companyName: string | null;
  readonly partnerName: string | null;
  readonly isOwner: boolean;
  readonly canEdit: boolean;
  readonly canSubmit: boolean;
  readonly canCancel: boolean;
  readonly canDecide: boolean;
  readonly lines: readonly ProposalLine[];
};

export function toProposalDetail(value: unknown): ProposalDetail | null {
  const row = asRow(value);
  const id = s(row, "id");
  const status = s(row, "status");
  if (!id || !isOneOf(PT_PROPOSAL_STATUSES, status)) return null;
  const opp = asRow(row.opportunity);
  return {
    id,
    reference: s(row, "reference") ?? "",
    status,
    currency: s(row, "currency") ?? "",
    total: n(row, "total") ?? 0,
    version: n(row, "version") ?? 1,
    createdAt: s(row, "created_at") ?? "",
    submittedAt: s(row, "submitted_at"),
    decidedAt: s(row, "decided_at"),
    decisionReason: s(row, "decision_reason"),
    cancelReason: s(row, "cancel_reason"),
    pricesCurrent: b(row, "prices_current"),
    opportunity: {
      id: s(opp, "id") ?? "",
      reference: s(opp, "reference") ?? "",
      title: s(opp, "title") ?? "",
      product: s(opp, "product") ?? "",
      stage: s(opp, "stage") ?? "",
    },
    companyName: s(row, "company_name"),
    partnerName: s(row, "partner_name"),
    isOwner: b(row, "is_owner"),
    canEdit: b(row, "can_edit"),
    canSubmit: b(row, "can_submit"),
    canCancel: b(row, "can_cancel"),
    canDecide: b(row, "can_decide"),
    lines: list(row, "lines").map((line) => ({
      serviceCode: s(line, "service_code") ?? "",
      serviceName: s(line, "service_name") ?? "",
      unit: s(line, "unit") ?? "",
      quantity: n(line, "quantity") ?? 0,
      unitPrice: n(line, "unit_price") ?? 0,
      lineTotal: n(line, "line_total") ?? 0,
      priceCurrent: b(line, "price_current"),
    })),
  };
}

export async function getProposal(id: string): Promise<Outcome<ProposalDetail | null>> {
  if (!isUuid(id)) return ok(null);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_proposal", { p_id: id });
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(toProposalDetail(data));
}

/** Define a quantidade de um serviço; devolve o novo total (preço oficial em vigor). */
export async function setProposalLine(raw: Record<string, unknown>): Promise<Outcome<number>> {
  const parsed = parseProposalLine(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const l = parsed.value;
  const { data, error } = await client.rpc("pt_set_proposal_line", {
    p_proposal_id: l.proposalId,
    p_service_code: l.serviceCode,
    p_quantity: l.quantity,
    p_expected_version: nullableArg(l.version),
  });
  if (error) return fail(error);
  return ok(Number(data ?? 0));
}

export async function submitProposal(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseProposalVersioned(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pt_submit_proposal", {
    p_id: parsed.value.proposalId,
    p_expected_version: nullableArg(parsed.value.version),
  });
  return error ? fail(error) : ok(null);
}

export async function cancelProposal(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseProposalCancel(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pt_cancel_proposal", {
    p_id: parsed.value.proposalId,
    p_reason: parsed.value.reason,
    p_expected_version: nullableArg(parsed.value.version),
  });
  return error ? fail(error) : ok(null);
}

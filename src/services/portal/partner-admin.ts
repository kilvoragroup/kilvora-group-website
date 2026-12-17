import "server-only";

import {
  type PtAgreementKind,
  type PtAgreementStatus,
  type PtConflictStatus,
  type PtPartnerStatus,
  type PtProposalStatus,
  type PtProspectStatus,
  type PtStage,
  PT_AGREEMENT_KINDS,
  PT_AGREEMENT_STATUSES,
  PT_CONFLICT_STATUSES,
  PT_PARTNER_STATUSES,
  PT_PROPOSAL_STATUSES,
  PT_PROSPECT_STATUSES,
  PT_STAGES,
  parseAgreement,
  parseAgreementDecision,
  parseAgreementRevoke,
  parseAssignProspect,
  parseConflictDecision,
  parsePartnerDecision,
  parsePartnerStatus,
  parsePrice,
  parseProposalDecision,
  parseTeamActive,
} from "@/domain/portal/partner";
import { uuidSchema } from "@/domain/portal/schemas";
import { isOneOf } from "@/domain/portal/support";

import type { Outcome } from "./client-portal";
import { UNAVAILABLE, fail, invalid, nullableArg, ok, openClient } from "./outcome";
import {
  type PartnerEvent,
  type ProposalSummary,
  asRow,
  b,
  list,
  n,
  s,
  toEvent,
  toProposalSummary,
} from "./partner";

/**
 * KILVORA PARTNER PORTAL — gestão COMERCIAL (M7 / KG-G3) e R-G3-01 (equipas).
 *
 * - Quem chama já verificou staff na DAL (`requireConsoleStaff`, com `aal2`). O papel comercial
 *   (`admin` ou atribuição `commercial_admin`) é decidido SÓ pela base: sem ele, as RPCs
 *   `pt_admin_*` respondem PT404 neutro, convertido em `null` nas leituras.
 * - Segregação de funções na base: quem regista um documento não o aprova; quem criou uma
 *   proposta não a decide; a assinatura é confirmada explicitamente.
 * - Anexos BLOQUEADOS: documentos só como metadados.
 */

const isUuid = (value: string) => uuidSchema.safeParse(value).success;
const isNeutral = (error: { code?: string } | null) => error?.code === "PT404";

// ---------------------------------------------------------------------------------------------
// Parceiros (PP01, PP08)
// ---------------------------------------------------------------------------------------------

export type AdminPartnerRow = {
  readonly id: string;
  readonly displayName: string;
  readonly country: string;
  readonly sector: string | null;
  readonly status: PtPartnerStatus;
  readonly appliedAt: string;
  readonly decidedAt: string | null;
  readonly ndaValid: boolean;
  readonly contractValid: boolean;
  readonly prospects: number;
  readonly openOpportunities: number;
  readonly pendingProposals: number;
  readonly openConflicts: number;
  readonly version: number;
};

/** Lista de parceiros; sem papel comercial → `null`. */
export async function listPartners(
  status: PtPartnerStatus | null,
): Promise<Outcome<AdminPartnerRow[] | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_admin_partners", status ? { p_status: status } : {});
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(
    (data ?? []).flatMap((row) =>
      isOneOf(PT_PARTNER_STATUSES, row.status)
        ? [
            {
              id: row.id,
              displayName: row.display_name,
              country: row.country,
              sector: row.sector ?? null,
              status: row.status,
              appliedAt: row.applied_at,
              decidedAt: row.decided_at ?? null,
              ndaValid: row.nda_valid,
              contractValid: row.contract_valid,
              prospects: Number(row.prospects ?? 0),
              openOpportunities: Number(row.open_opportunities ?? 0),
              pendingProposals: Number(row.pending_proposals ?? 0),
              openConflicts: Number(row.open_conflicts ?? 0),
              version: row.version,
            },
          ]
        : [],
    ),
  );
}

export type AdminAgreement = {
  readonly id: string;
  readonly kind: PtAgreementKind;
  readonly versionLabel: string;
  readonly reference: string;
  readonly validFrom: string;
  readonly validUntil: string | null;
  readonly status: PtAgreementStatus;
  readonly registeredAt: string;
  readonly registeredBySelf: boolean;
  readonly signatureConfirmed: boolean;
  readonly decidedAt: string | null;
  readonly decisionReason: string | null;
  readonly revokeReason: string | null;
};

export type AdminPartnerDetail = {
  readonly id: string;
  readonly displayName: string;
  readonly country: string;
  readonly sector: string | null;
  readonly presentation: string | null;
  readonly status: PtPartnerStatus;
  readonly statusReason: string | null;
  readonly appliedAt: string;
  readonly decidedAt: string | null;
  readonly ceasedAt: string | null;
  readonly version: number;
  readonly contactName: string | null;
  readonly profileActive: boolean;
  readonly partnerRoleActive: boolean;
  readonly ndaValid: boolean;
  readonly contractValid: boolean;
  readonly agreements: readonly AdminAgreement[];
  readonly prospects: readonly {
    readonly id: string;
    readonly companyName: string;
    readonly country: string;
    readonly taxId: string | null;
    readonly status: PtProspectStatus;
    readonly createdAt: string;
    readonly releasedAt: string | null;
  }[];
  readonly opportunities: readonly {
    readonly id: string;
    readonly reference: string;
    readonly title: string;
    readonly product: string;
    readonly stage: PtStage;
    readonly currency: string;
    readonly estimatedValue: number | null;
    readonly updatedAt: string;
  }[];
  readonly proposals: readonly ProposalSummary[];
  readonly events: readonly PartnerEvent[];
};

export function toAdminPartner(value: unknown): AdminPartnerDetail | null {
  const row = asRow(value);
  const id = s(row, "id");
  const status = s(row, "status");
  if (!id || !isOneOf(PT_PARTNER_STATUSES, status)) return null;
  return {
    id,
    displayName: s(row, "display_name") ?? "",
    country: s(row, "country") ?? "",
    sector: s(row, "sector"),
    presentation: s(row, "presentation"),
    status,
    statusReason: s(row, "status_reason"),
    appliedAt: s(row, "applied_at") ?? "",
    decidedAt: s(row, "decided_at"),
    ceasedAt: s(row, "ceased_at"),
    version: n(row, "version") ?? 1,
    contactName: s(row, "contact_name"),
    profileActive: b(row, "profile_active"),
    partnerRoleActive: b(row, "partner_role_active"),
    ndaValid: b(row, "nda_valid"),
    contractValid: b(row, "contract_valid"),
    agreements: list(row, "agreements").flatMap((a) => {
      const aid = s(a, "id");
      const kind = s(a, "kind");
      const st = s(a, "status");
      if (!aid || !isOneOf(PT_AGREEMENT_KINDS, kind) || !isOneOf(PT_AGREEMENT_STATUSES, st)) {
        return [];
      }
      return [
        {
          id: aid,
          kind,
          versionLabel: s(a, "version_label") ?? "",
          reference: s(a, "reference") ?? "",
          validFrom: s(a, "valid_from") ?? "",
          validUntil: s(a, "valid_until"),
          status: st,
          registeredAt: s(a, "registered_at") ?? "",
          registeredBySelf: b(a, "registered_by_self"),
          signatureConfirmed: b(a, "signature_confirmed"),
          decidedAt: s(a, "decided_at"),
          decisionReason: s(a, "decision_reason"),
          revokeReason: s(a, "revoke_reason"),
        },
      ];
    }),
    prospects: list(row, "prospects").flatMap((p) => {
      const pid = s(p, "id");
      const st = s(p, "status");
      if (!pid || !isOneOf(PT_PROSPECT_STATUSES, st)) return [];
      return [
        {
          id: pid,
          companyName: s(p, "company_name") ?? "",
          country: s(p, "country") ?? "",
          taxId: s(p, "tax_id"),
          status: st,
          createdAt: s(p, "created_at") ?? "",
          releasedAt: s(p, "released_at"),
        },
      ];
    }),
    opportunities: list(row, "opportunities").flatMap((o) => {
      const oid = s(o, "id");
      const stage = s(o, "stage");
      if (!oid || !isOneOf(PT_STAGES, stage)) return [];
      return [
        {
          id: oid,
          reference: s(o, "reference") ?? "",
          title: s(o, "title") ?? "",
          product: s(o, "product") ?? "",
          stage,
          currency: s(o, "currency") ?? "",
          estimatedValue: n(o, "estimated_value"),
          updatedAt: s(o, "updated_at") ?? "",
        },
      ];
    }),
    proposals: list(row, "proposals").flatMap(toProposalSummary),
    events: list(row, "events").map(toEvent),
  };
}

export async function getPartner(id: string): Promise<Outcome<AdminPartnerDetail | null>> {
  if (!isUuid(id)) return ok(null);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_admin_partner", { p_id: id });
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(toAdminPartner(data));
}

export async function decidePartner(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parsePartnerDecision(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const d = parsed.value;
  const { error } = await client.rpc("pt_admin_decide_partner", {
    p_id: d.partnerId,
    p_approve: d.approve,
    p_reason: nullableArg(d.reason),
    p_expected_version: nullableArg(d.version),
  });
  return error ? fail(error) : ok(null);
}

export type CessationSummary = {
  readonly status: string;
  readonly opportunitiesCancelled: number;
  readonly prospectsReleased: number;
  readonly conflictsVoided: number;
  readonly roleRevoked: boolean;
};

/** Suspensão, reactivação ou cessação (cascata PP08 na base). */
export async function setPartnerStatus(
  raw: Record<string, unknown>,
): Promise<Outcome<CessationSummary>> {
  const parsed = parsePartnerStatus(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const c = parsed.value;
  const { data, error } = await client.rpc("pt_admin_set_partner_status", {
    p_id: c.partnerId,
    p_to: c.to,
    p_reason: c.reason,
    p_expected_version: nullableArg(c.version),
  });
  if (error) return fail(error);
  const row = asRow(data);
  return ok({
    status: s(row, "status") ?? c.to,
    opportunitiesCancelled: n(row, "opportunities_cancelled") ?? 0,
    prospectsReleased: n(row, "prospects_released") ?? 0,
    conflictsVoided: n(row, "conflicts_voided") ?? 0,
    roleRevoked: b(row, "role_revoked"),
  });
}

// ---------------------------------------------------------------------------------------------
// Documentos (PP02)
// ---------------------------------------------------------------------------------------------

export async function registerAgreement(raw: Record<string, unknown>): Promise<Outcome<string>> {
  const parsed = parseAgreement(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const a = parsed.value;
  const { data, error } = await client.rpc("pt_admin_register_agreement", {
    p_partner_id: a.partnerId,
    p_kind: a.kind,
    p_version_label: a.versionLabel,
    p_reference: a.reference,
    p_valid_from: a.validFrom,
    p_valid_until: nullableArg(a.validUntil),
  });
  if (error) return fail(error);
  return typeof data === "string" && isUuid(data) ? ok(data) : fail(null);
}

export async function decideAgreement(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseAgreementDecision(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const d = parsed.value;
  const { error } = await client.rpc("pt_admin_decide_agreement", {
    p_id: d.agreementId,
    p_approve: d.approve,
    p_signature_confirmed: d.signatureConfirmed,
    p_reason: nullableArg(d.reason),
  });
  return error ? fail(error) : ok(null);
}

export async function revokeAgreement(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseAgreementRevoke(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pt_admin_revoke_agreement", {
    p_id: parsed.value.agreementId,
    p_reason: parsed.value.reason,
  });
  return error ? fail(error) : ok(null);
}

// ---------------------------------------------------------------------------------------------
// Conflitos e carteira (PP03)
// ---------------------------------------------------------------------------------------------

export type AdminConflict = {
  readonly id: string;
  readonly status: PtConflictStatus;
  readonly createdAt: string;
  readonly decidedAt: string | null;
  readonly decisionReason: string | null;
  readonly country: string;
  readonly claimedName: string;
  readonly claimedTaxId: string | null;
  readonly claimantPartnerId: string;
  readonly claimantName: string;
  readonly prospectId: string | null;
  readonly companyName: string | null;
  readonly taxId: string | null;
  readonly holderPartnerId: string | null;
  readonly holderName: string | null;
  readonly holderOpenOpportunities: number;
};

export async function listConflicts(onlyOpen: boolean): Promise<Outcome<AdminConflict[] | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("pt_admin_conflicts", { p_only_open: onlyOpen });
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(
    (data ?? []).flatMap((row) =>
      isOneOf(PT_CONFLICT_STATUSES, row.status)
        ? [
            {
              id: row.id,
              status: row.status,
              createdAt: row.created_at,
              decidedAt: row.decided_at ?? null,
              decisionReason: row.decision_reason ?? null,
              country: row.country,
              claimedName: row.claimed_name,
              claimedTaxId: row.claimed_tax_id ?? null,
              claimantPartnerId: row.claimant_partner_id,
              claimantName: row.claimant_name,
              prospectId: row.prospect_id ?? null,
              companyName: row.company_name ?? null,
              taxId: row.tax_id ?? null,
              holderPartnerId: row.holder_partner_id ?? null,
              holderName: row.holder_name ?? null,
              holderOpenOpportunities: Number(row.holder_open_opportunities ?? 0),
            },
          ]
        : [],
    ),
  );
}

export async function resolveConflict(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseConflictDecision(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pt_admin_resolve_conflict", {
    p_id: parsed.value.conflictId,
    p_decision: parsed.value.decision,
    p_reason: parsed.value.reason,
  });
  return error ? fail(error) : ok(null);
}

export type AdminProspect = {
  readonly id: string;
  readonly companyName: string;
  readonly country: string;
  readonly taxId: string | null;
  readonly status: PtProspectStatus;
  readonly partnerId: string;
  readonly partnerName: string;
  readonly partnerStatus: string;
  readonly createdAt: string;
  readonly releasedAt: string | null;
};

export async function listProspects(
  status: PtProspectStatus | null,
): Promise<Outcome<AdminProspect[] | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc(
    "pt_admin_prospects",
    status ? { p_status: status } : {},
  );
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(
    (data ?? []).flatMap((row) =>
      isOneOf(PT_PROSPECT_STATUSES, row.status)
        ? [
            {
              id: row.id,
              companyName: row.company_name,
              country: row.country,
              taxId: row.tax_id ?? null,
              status: row.status,
              partnerId: row.partner_id,
              partnerName: row.partner_name,
              partnerStatus: row.partner_status,
              createdAt: row.created_at,
              releasedAt: row.released_at ?? null,
            },
          ]
        : [],
    ),
  );
}

export async function assignProspect(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseAssignProspect(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("pt_admin_assign_prospect", {
    p_prospect_id: parsed.value.prospectId,
    p_partner_id: parsed.value.partnerId,
    p_reason: parsed.value.reason,
  });
  return error ? fail(error) : ok(null);
}

// ---------------------------------------------------------------------------------------------
// Propostas e preçário (PP04)
// ---------------------------------------------------------------------------------------------

export type AdminProposal = {
  readonly id: string;
  readonly reference: string;
  readonly status: PtProposalStatus;
  readonly total: number;
  readonly currency: string;
  readonly submittedAt: string | null;
  readonly decidedAt: string | null;
  readonly opportunityId: string;
  readonly opportunityReference: string;
  readonly title: string;
  readonly product: string;
  readonly companyName: string | null;
  readonly partnerId: string;
  readonly partnerName: string;
  readonly version: number;
};

export async function listProposals(
  status: PtProposalStatus | null,
): Promise<Outcome<AdminProposal[] | null>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc(
    "pt_admin_proposals",
    status ? { p_status: status } : { p_status: nullableArg<string>(null) },
  );
  if (error) return isNeutral(error) ? ok(null) : fail(error);
  return ok(
    (data ?? []).flatMap((row) =>
      isOneOf(PT_PROPOSAL_STATUSES, row.status)
        ? [
            {
              id: row.id,
              reference: row.reference,
              status: row.status,
              total: Number(row.total ?? 0),
              currency: row.currency,
              submittedAt: row.submitted_at ?? null,
              decidedAt: row.decided_at ?? null,
              opportunityId: row.opportunity_id,
              opportunityReference: row.opportunity_reference,
              title: row.title,
              product: row.product,
              companyName: row.company_name ?? null,
              partnerId: row.partner_id,
              partnerName: row.partner_name,
              version: row.version,
            },
          ]
        : [],
    ),
  );
}

export async function decideProposal(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseProposalDecision(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const d = parsed.value;
  const { error } = await client.rpc("pt_admin_decide_proposal", {
    p_id: d.proposalId,
    p_approve: d.approve,
    p_reason: nullableArg(d.reason),
    p_expected_version: nullableArg(d.version),
  });
  return error ? fail(error) : ok(null);
}

export async function publishPrice(raw: Record<string, unknown>): Promise<Outcome<string>> {
  const parsed = parsePrice(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const p = parsed.value;
  const { data, error } = await client.rpc("pt_admin_publish_price", {
    p_service_code: p.serviceCode,
    p_currency: p.currency,
    p_unit_price: p.unitPrice,
  });
  if (error) return fail(error);
  return typeof data === "string" && isUuid(data) ? ok(data) : fail(null);
}

// ---------------------------------------------------------------------------------------------
// R-G3-01 — desactivação/reactivação controlada de equipas (admin, aal2, motivo, auditoria)
// ---------------------------------------------------------------------------------------------

export async function setTeamActive(raw: Record<string, unknown>): Promise<Outcome<null>> {
  const parsed = parseTeamActive(raw);
  if (!parsed.ok) return invalid(parsed.issues);
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { error } = await client.rpc("admin_set_team_active", {
    p_team_id: parsed.value.teamId,
    p_active: parsed.value.active,
    p_reason: parsed.value.reason,
  });
  return error ? fail(error) : ok(null);
}

export type CatalogService = {
  readonly code: string;
  readonly name: string;
  readonly product: string;
};

/** Catálogo de serviços (M5) para publicar preços; só serviços activos. */
export async function listCatalogServices(): Promise<Outcome<CatalogService[]>> {
  const client = await openClient();
  if (!client) return fail(UNAVAILABLE);
  const { data, error } = await client.rpc("service_catalog_list");
  if (error) return fail(error);
  return ok((data ?? []).map((row) => ({ code: row.code, name: row.name, product: row.product })));
}

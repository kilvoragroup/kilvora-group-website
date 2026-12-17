import { charLength, pgBtrim, uuidSchema } from "./schemas";
import { SD_PRODUCTS, isOneOf } from "./support";
import type { FieldIssues, Parsed } from "./tickets";

/**
 * Domínio do KILVORA PARTNER PORTAL (M7 / KG-G3, KG-B04: PP01–PP04 e PP08) e da desactivação
 * controlada de equipas (R-G3-01). Sem I/O.
 *
 * Os limites reproduzem as RPCs `pt_*` e `admin_set_team_active` da M7; a base volta a validar
 * tudo e é sempre a autoridade final (estado do parceiro, NDA/contrato vigentes, carteira,
 * deduplicação, preçário oficial, segregação de funções, versão optimista).
 * - O parceiro NUNCA indica preços: as linhas de proposta só levam serviço e quantidade.
 * - Nenhum esquema aceita o identificador do parceiro «de confiança» do lado do parceiro: a base
 *   resolve-o a partir da sessão.
 * - Anexos BLOQUEADOS: NDA e contratos são só metadados (versão, referência, vigência).
 */

export const PT_PARTNER_STATUSES = [
  "pendente",
  "activo",
  "recusado",
  "suspenso",
  "cessado",
] as const;
export type PtPartnerStatus = (typeof PT_PARTNER_STATUSES)[number];

export const PT_STAGES = [
  "identificada",
  "qualificada",
  "em_negociacao",
  "ganha",
  "perdida",
  "cancelada",
] as const;
export type PtStage = (typeof PT_STAGES)[number];
export const PT_OPEN_STAGES: readonly PtStage[] = ["identificada", "qualificada", "em_negociacao"];

/** Destinos que o parceiro pode pedir (a base valida a sequência e as condições). */
export const PT_STAGE_TARGETS = [
  "qualificada",
  "em_negociacao",
  "ganha",
  "perdida",
  "cancelada",
] as const;
export type PtStageTarget = (typeof PT_STAGE_TARGETS)[number];

export const PT_PROPOSAL_STATUSES = [
  "rascunho",
  "submetida",
  "aprovada",
  "recusada",
  "cancelada",
] as const;
export type PtProposalStatus = (typeof PT_PROPOSAL_STATUSES)[number];

export const PT_AGREEMENT_KINDS = ["nda", "contrato"] as const;
export type PtAgreementKind = (typeof PT_AGREEMENT_KINDS)[number];

export const PT_AGREEMENT_STATUSES = [
  "registado",
  "aprovado",
  "recusado",
  "substituido",
  "revogado",
] as const;
export type PtAgreementStatus = (typeof PT_AGREEMENT_STATUSES)[number];

export const PT_CONFLICT_STATUSES = ["aberto", "mantido", "transferido", "anulado"] as const;
export type PtConflictStatus = (typeof PT_CONFLICT_STATUSES)[number];

export const PT_CONFLICT_DECISIONS = ["mantido", "transferido"] as const;
export type PtConflictDecision = (typeof PT_CONFLICT_DECISIONS)[number];

export const PT_PROSPECT_STATUSES = ["activo", "libertado"] as const;
export type PtProspectStatus = (typeof PT_PROSPECT_STATUSES)[number];

/** Alterações de estado do parceiro feitas pelo pessoal comercial (PP01/PP08). */
export const PT_STATUS_TARGETS = ["suspenso", "activo", "cessado"] as const;
export type PtStatusTarget = (typeof PT_STATUS_TARGETS)[number];

export const PT_COUNTRIES = ["AO", "BR"] as const;
export type PtCountry = (typeof PT_COUNTRIES)[number];

export const PT_CURRENCIES = ["AOA", "BRL"] as const;
export type PtCurrency = (typeof PT_CURRENCIES)[number];

export const PT_PRODUCTS = SD_PRODUCTS;
export type PtProduct = (typeof PT_PRODUCTS)[number];

/** Moeda derivada do país do prospecto (como a M7 ao criar a oportunidade). */
export function currencyOf(country: PtCountry): PtCurrency {
  return country === "AO" ? "AOA" : "BRL";
}

/** Estado seguinte na sequência comercial (para o botão «avançar»). */
export function nextStage(stage: PtStage): PtStageTarget | null {
  if (stage === "identificada") return "qualificada";
  if (stage === "qualificada") return "em_negociacao";
  return null;
}

export function isOpenStage(stage: PtStage): boolean {
  return PT_OPEN_STAGES.includes(stage);
}

/**
 * Chave de deduplicação de empresa (espelho de `private.pt_company_key`): minúsculas, sem acentos
 * nem pontuação. Só para apresentação/testes; a deduplicação real é sempre feita na base.
 */
export function companyKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** NIF/CNPJ normalizado (espelho de `private.pt_tax_key`): maiúsculas, só letras e algarismos. */
export function taxKey(value: string): string | null {
  const key = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return key === "" ? null : key;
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

function idOf(raw: Raw, key: string, issues: FieldIssues): string {
  const id = str(raw, key).trim();
  if (!isUuid(id)) issues[key] = "recordId";
  return id;
}

function int(value: string, min: number, max: number): number | null {
  const trimmed = value.trim();
  if (!/^\d{1,6}$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= min && n <= max ? n : null;
}

/** Versão optimista (vazia = sem verificação; a base decide). */
function versionOf(raw: Raw, issues: FieldIssues): number | null {
  const value = str(raw, "version").trim();
  if (value === "") return null;
  const n = int(value, 1, 1_000_000);
  if (n === null) issues.version = "version";
  return n;
}

/** Motivo 3..1000 (como `private.sd_reason`), obrigatório ou opcional. Vazio → null. */
function reasonOf(raw: Raw, required: boolean, issues: FieldIssues): string | null {
  const value = pgBtrim(str(raw, "reason"));
  if (value === "") {
    if (required) issues.reason = "reasonRequired";
    return null;
  }
  if (!between(value, 3, 1000)) issues.reason = "supportReason";
  return value;
}

/**
 * Montante com até 2 casas decimais (aceita vírgula decimal). Devolve o número ou `null` se for
 * inválido; nunca arredonda (a base recusa mais de 2 casas).
 */
export function parseAmount(value: string, max: number): number | null {
  const trimmed = value.trim().replace(/\s/g, "");
  if (!/^\d{1,15}([.,]\d{1,2})?$/.test(trimmed)) return null;
  const n = Number(trimmed.replace(",", "."));
  return Number.isFinite(n) && n <= max ? n : null;
}

const MAX_VALUE = 99_999_999_999_999.99;
const MAX_PRICE = 999_999_999_999.99;

/** Decisão aprovar/recusar a partir do formulário. */
function decisionOf(raw: Raw, issues: FieldIssues): boolean | null {
  const value = str(raw, "decision");
  if (value === "aprovar") return true;
  if (value === "recusar") return false;
  issues.decision = "decision";
  return null;
}

/** Data ISO `AAAA-MM-DD` válida, ou null. */
function dateOf(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const date = new Date(`${trimmed}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(trimmed) ? trimmed : null;
}

// ---------------------------------------------------------------------------------------------
// Parceiro (PP01, PP03, PP04)
// ---------------------------------------------------------------------------------------------

export type PartnerApplication = {
  readonly displayName: string;
  readonly country: PtCountry;
  readonly sector: string | null;
  readonly presentation: string | null;
};

export function parsePartnerApplication(raw: Raw): Parsed<PartnerApplication> {
  const issues: FieldIssues = {};
  const displayName = pgBtrim(str(raw, "displayName"));
  if (!between(displayName, 3, 120)) issues.displayName = "partnerName";
  const country = str(raw, "country");
  if (!isOneOf(PT_COUNTRIES, country)) issues.country = "partnerCountry";
  const sector = pgBtrim(str(raw, "sector"));
  if (sector !== "" && !between(sector, 2, 80)) issues.sector = "partnerSector";
  const presentation = pgBtrim(str(raw, "presentation"));
  if (presentation !== "" && !between(presentation, 10, 1000)) {
    issues.presentation = "presentation";
  }
  return done(issues, {
    displayName,
    country: country as PtCountry,
    sector: sector === "" ? null : sector,
    presentation: presentation === "" ? null : presentation,
  });
}

export type ProspectInput = {
  readonly companyName: string;
  readonly country: PtCountry;
  readonly taxId: string | null;
};

export function parseProspect(raw: Raw): Parsed<ProspectInput> {
  const issues: FieldIssues = {};
  const companyName = pgBtrim(str(raw, "companyName"));
  if (!between(companyName, 2, 160) || !between(companyKey(companyName), 2, 160)) {
    issues.companyName = "companyName";
  }
  const country = str(raw, "country");
  if (!isOneOf(PT_COUNTRIES, country)) issues.country = "partnerCountry";
  const taxId = taxKey(str(raw, "taxId"));
  if (taxId !== null && !/^[A-Z0-9]{5,20}$/.test(taxId)) issues.taxId = "taxId";
  return done(issues, { companyName, country: country as PtCountry, taxId });
}

export type OpportunityInput = {
  readonly prospectId: string;
  readonly product: PtProduct;
  readonly title: string;
  readonly estimatedValue: number | null;
};

export function parseOpportunity(raw: Raw): Parsed<OpportunityInput> {
  const issues: FieldIssues = {};
  const prospectId = idOf(raw, "prospectId", issues);
  const product = str(raw, "product");
  if (!isOneOf(PT_PRODUCTS, product)) issues.product = "product";
  const title = pgBtrim(str(raw, "title"));
  if (!between(title, 3, 160)) issues.title = "opportunityTitle";
  const valueRaw = str(raw, "estimatedValue").trim();
  const estimatedValue = valueRaw === "" ? null : parseAmount(valueRaw, MAX_VALUE);
  if (valueRaw !== "" && estimatedValue === null) issues.estimatedValue = "amountValue";
  return done(issues, { prospectId, product: product as PtProduct, title, estimatedValue });
}

export type StageChange = {
  readonly opportunityId: string;
  readonly to: PtStageTarget;
  readonly reason: string | null;
  readonly version: number | null;
};

export function parseStageChange(raw: Raw): Parsed<StageChange> {
  const issues: FieldIssues = {};
  const opportunityId = idOf(raw, "opportunityId", issues);
  const to = str(raw, "to");
  if (!isOneOf(PT_STAGE_TARGETS, to)) issues.to = "stage";
  const reason = reasonOf(raw, to === "perdida" || to === "cancelada", issues);
  const version = versionOf(raw, issues);
  return done(issues, { opportunityId, to: to as PtStageTarget, reason, version });
}

export function parseOpportunityId(raw: Raw): Parsed<{ opportunityId: string }> {
  const issues: FieldIssues = {};
  const opportunityId = idOf(raw, "opportunityId", issues);
  return done(issues, { opportunityId });
}

export type ProposalLineInput = {
  readonly proposalId: string;
  readonly serviceCode: string;
  /** 0 remove a linha. */
  readonly quantity: number;
  readonly version: number | null;
};

export function parseProposalLine(raw: Raw): Parsed<ProposalLineInput> {
  const issues: FieldIssues = {};
  const proposalId = idOf(raw, "proposalId", issues);
  const serviceCode = pgBtrim(str(raw, "serviceCode"));
  if (!/^[a-z][a-z0-9_]{2,39}$/.test(serviceCode)) issues.serviceCode = "serviceCode";
  const quantity = int(str(raw, "quantity"), 0, 100_000);
  if (quantity === null) issues.quantity = "lineQuantity";
  const version = versionOf(raw, issues);
  return done(issues, { proposalId, serviceCode, quantity: quantity ?? 0, version });
}

export function parseProposalVersioned(
  raw: Raw,
): Parsed<{ proposalId: string; version: number | null }> {
  const issues: FieldIssues = {};
  const proposalId = idOf(raw, "proposalId", issues);
  const version = versionOf(raw, issues);
  return done(issues, { proposalId, version });
}

export function parseProposalCancel(
  raw: Raw,
): Parsed<{ proposalId: string; reason: string; version: number | null }> {
  const issues: FieldIssues = {};
  const proposalId = idOf(raw, "proposalId", issues);
  const reason = reasonOf(raw, true, issues);
  const version = versionOf(raw, issues);
  return done(issues, { proposalId, reason: reason ?? "", version });
}

// ---------------------------------------------------------------------------------------------
// Pessoal comercial (PP01, PP02, PP03, PP04, PP08)
// ---------------------------------------------------------------------------------------------

export type PartnerDecision = {
  readonly partnerId: string;
  readonly approve: boolean;
  readonly reason: string | null;
  readonly version: number | null;
};

/** Recusa exige motivo; aprovação aceita nota opcional. */
export function parsePartnerDecision(raw: Raw): Parsed<PartnerDecision> {
  const issues: FieldIssues = {};
  const partnerId = idOf(raw, "partnerId", issues);
  const approve = decisionOf(raw, issues);
  const reason = reasonOf(raw, approve === false, issues);
  const version = versionOf(raw, issues);
  return done(issues, { partnerId, approve: approve ?? false, reason, version });
}

export type PartnerStatusChange = {
  readonly partnerId: string;
  readonly to: PtStatusTarget;
  readonly reason: string;
  readonly version: number | null;
};

export function parsePartnerStatus(raw: Raw): Parsed<PartnerStatusChange> {
  const issues: FieldIssues = {};
  const partnerId = idOf(raw, "partnerId", issues);
  const to = str(raw, "to");
  if (!isOneOf(PT_STATUS_TARGETS, to)) issues.to = "partnerStatus";
  const reason = reasonOf(raw, true, issues);
  const version = versionOf(raw, issues);
  return done(issues, { partnerId, to: to as PtStatusTarget, reason: reason ?? "", version });
}

export type AgreementInput = {
  readonly partnerId: string;
  readonly kind: PtAgreementKind;
  readonly versionLabel: string;
  readonly reference: string;
  readonly validFrom: string;
  readonly validUntil: string | null;
};

export function parseAgreement(raw: Raw): Parsed<AgreementInput> {
  const issues: FieldIssues = {};
  const partnerId = idOf(raw, "partnerId", issues);
  const kind = str(raw, "kind");
  if (!isOneOf(PT_AGREEMENT_KINDS, kind)) issues.kind = "agreementKind";
  const versionLabel = pgBtrim(str(raw, "versionLabel"));
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,19}$/.test(versionLabel)) {
    issues.versionLabel = "versionLabel";
  }
  const reference = pgBtrim(str(raw, "reference"));
  if (!between(reference, 3, 80)) issues.reference = "agreementReference";
  const validFrom = dateOf(str(raw, "validFrom"));
  if (validFrom === null) issues.validFrom = "day";
  const untilRaw = str(raw, "validUntil").trim();
  const validUntil = untilRaw === "" ? null : dateOf(untilRaw);
  if (untilRaw !== "" && validUntil === null) issues.validUntil = "day";
  else if (validFrom && validUntil && validUntil < validFrom) issues.validUntil = "validUntil";
  return done(issues, {
    partnerId,
    kind: kind as PtAgreementKind,
    versionLabel,
    reference,
    validFrom: validFrom ?? "",
    validUntil,
  });
}

export type AgreementDecision = {
  readonly agreementId: string;
  readonly approve: boolean;
  /** Assinatura confirmada EXPLICITAMENTE (nunca presumida). */
  readonly signatureConfirmed: boolean;
  readonly reason: string | null;
};

export function parseAgreementDecision(raw: Raw): Parsed<AgreementDecision> {
  const issues: FieldIssues = {};
  const agreementId = idOf(raw, "agreementId", issues);
  const approve = decisionOf(raw, issues);
  const signatureConfirmed = str(raw, "signatureConfirmed") === "sim";
  if (approve === true && !signatureConfirmed) issues.signatureConfirmed = "signature";
  const reason = reasonOf(raw, approve === false, issues);
  return done(issues, {
    agreementId,
    approve: approve ?? false,
    signatureConfirmed: approve === true && signatureConfirmed,
    reason,
  });
}

export function parseAgreementRevoke(raw: Raw): Parsed<{ agreementId: string; reason: string }> {
  const issues: FieldIssues = {};
  const agreementId = idOf(raw, "agreementId", issues);
  const reason = reasonOf(raw, true, issues);
  return done(issues, { agreementId, reason: reason ?? "" });
}

export function parseConflictDecision(
  raw: Raw,
): Parsed<{ conflictId: string; decision: PtConflictDecision; reason: string }> {
  const issues: FieldIssues = {};
  const conflictId = idOf(raw, "conflictId", issues);
  const decision = str(raw, "decision");
  if (!isOneOf(PT_CONFLICT_DECISIONS, decision)) issues.decision = "conflictDecision";
  const reason = reasonOf(raw, true, issues);
  return done(issues, {
    conflictId,
    decision: decision as PtConflictDecision,
    reason: reason ?? "",
  });
}

export function parseAssignProspect(
  raw: Raw,
): Parsed<{ prospectId: string; partnerId: string; reason: string }> {
  const issues: FieldIssues = {};
  const prospectId = idOf(raw, "prospectId", issues);
  const partnerId = idOf(raw, "partnerId", issues);
  const reason = reasonOf(raw, true, issues);
  return done(issues, { prospectId, partnerId, reason: reason ?? "" });
}

export type ProposalDecision = {
  readonly proposalId: string;
  readonly approve: boolean;
  readonly reason: string | null;
  readonly version: number | null;
};

export function parseProposalDecision(raw: Raw): Parsed<ProposalDecision> {
  const issues: FieldIssues = {};
  const proposalId = idOf(raw, "proposalId", issues);
  const approve = decisionOf(raw, issues);
  const reason = reasonOf(raw, approve === false, issues);
  const version = versionOf(raw, issues);
  return done(issues, { proposalId, approve: approve ?? false, reason, version });
}

export type PriceInput = {
  readonly serviceCode: string;
  readonly currency: PtCurrency;
  readonly unitPrice: number;
};

export function parsePrice(raw: Raw): Parsed<PriceInput> {
  const issues: FieldIssues = {};
  const serviceCode = pgBtrim(str(raw, "serviceCode"));
  if (!/^[a-z][a-z0-9_]{2,39}$/.test(serviceCode)) issues.serviceCode = "serviceCode";
  const currency = str(raw, "currency");
  if (!isOneOf(PT_CURRENCIES, currency)) issues.currency = "currency";
  const unitPrice = parseAmount(str(raw, "unitPrice"), MAX_PRICE);
  if (unitPrice === null || unitPrice <= 0) issues.unitPrice = "unitPrice";
  return done(issues, {
    serviceCode,
    currency: currency as PtCurrency,
    unitPrice: unitPrice ?? 0,
  });
}

// ---------------------------------------------------------------------------------------------
// R-G3-01 — desactivação/reactivação controlada de equipas
// ---------------------------------------------------------------------------------------------

export function parseTeamActive(
  raw: Raw,
): Parsed<{ teamId: string; active: boolean; reason: string }> {
  const issues: FieldIssues = {};
  const teamId = str(raw, "teamId").trim();
  if (!isUuid(teamId)) issues.teamId = "teamId";
  const activeRaw = str(raw, "active");
  if (activeRaw !== "true" && activeRaw !== "false") issues.active = "status";
  const reason = pgBtrim(str(raw, "reason"));
  if (reason === "") issues.reason = "reasonRequired";
  else if (!between(reason, 3, 300)) issues.reason = "roleReason";
  return done(issues, { teamId, active: activeRaw === "true", reason });
}

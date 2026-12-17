import { describe, expect, it } from "vitest";

import {
  companyKey,
  currencyOf,
  nextStage,
  parseAgreement,
  parseAgreementDecision,
  parseAmount,
  parseAssignProspect,
  parseConflictDecision,
  parseOpportunity,
  parsePartnerApplication,
  parsePartnerDecision,
  parsePartnerStatus,
  parsePrice,
  parseProposalCancel,
  parseProposalDecision,
  parseProposalLine,
  parseProspect,
  parseStageChange,
  parseTeamActive,
  taxKey,
} from "./partner";

const ID = "8f6b2c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f";
const ID2 = "1b2c3d4e-5f60-4a1b-9c2d-3e4f5a6b7c8d";

describe("normalização (espelho da M7)", () => {
  it("chave de empresa ignora acentos, maiúsculas e pontuação", () => {
    expect(companyKey("Empresa Álfa, Lda.")).toBe("empresaalfalda");
    expect(companyKey("EMPRESA  ALFA LDA")).toBe("empresaalfalda");
  });

  it("NIF/CNPJ só com letras e algarismos em maiúsculas", () => {
    expect(taxKey("5000-123-456")).toBe("5000123456");
    expect(taxKey("12.345.678/0001-90")).toBe("12345678000190");
    expect(taxKey(" - ")).toBeNull();
  });

  it("moeda pelo país e sequência comercial", () => {
    expect(currencyOf("AO")).toBe("AOA");
    expect(currencyOf("BR")).toBe("BRL");
    expect(nextStage("identificada")).toBe("qualificada");
    expect(nextStage("qualificada")).toBe("em_negociacao");
    expect(nextStage("em_negociacao")).toBeNull();
  });

  it("montantes com até 2 casas, vírgula aceite, sem arredondar", () => {
    expect(parseAmount("1000", 1e6)).toBe(1000);
    expect(parseAmount("1 234,50", 1e6)).toBe(1234.5);
    expect(parseAmount("10.005", 1e6)).toBeNull();
    expect(parseAmount("-1", 1e6)).toBeNull();
    expect(parseAmount("2000000", 1e6)).toBeNull();
  });
});

describe("PP01 — candidatura", () => {
  it("aceita nome, país e campos opcionais vazios", () => {
    const r = parsePartnerApplication({ displayName: " Parceira A ", country: "AO" });
    expect(r).toEqual({
      ok: true,
      value: { displayName: "Parceira A", country: "AO", sector: null, presentation: null },
    });
  });

  it("recusa nome curto, país fora de AO/BR e apresentação curta", () => {
    const r = parsePartnerApplication({
      displayName: "AB",
      country: "PT",
      sector: "x",
      presentation: "curta",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.issues).toEqual({
        displayName: "partnerName",
        country: "partnerCountry",
        sector: "partnerSector",
        presentation: "presentation",
      });
    }
  });
});

describe("PP03 — carteira e oportunidades", () => {
  it("prospecto normaliza o NIF e valida o formato", () => {
    expect(parseProspect({ companyName: "Alfa", country: "AO", taxId: "5000-123-456" })).toEqual({
      ok: true,
      value: { companyName: "Alfa", country: "AO", taxId: "5000123456" },
    });
    const bad = parseProspect({ companyName: "--", country: "AO", taxId: "12" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.issues).toEqual({ companyName: "companyName", taxId: "taxId" });
  });

  it("oportunidade: produto do catálogo, título e valor opcional", () => {
    const r = parseOpportunity({
      prospectId: ID,
      product: "hcm",
      title: "HCM 200",
      estimatedValue: "25000000",
    });
    expect(r.ok && r.value.estimatedValue).toBe(25_000_000);
    const bad = parseOpportunity({
      prospectId: "x",
      product: "erp",
      title: "x",
      estimatedValue: "1,234",
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.issues).toEqual({
        prospectId: "recordId",
        product: "product",
        title: "opportunityTitle",
        estimatedValue: "amountValue",
      });
    }
  });

  it("perda e cancelamento exigem motivo; avanço não", () => {
    expect(parseStageChange({ opportunityId: ID, to: "qualificada", version: "2" })).toEqual({
      ok: true,
      value: { opportunityId: ID, to: "qualificada", reason: null, version: 2 },
    });
    const lost = parseStageChange({ opportunityId: ID, to: "perdida" });
    expect(!lost.ok && lost.issues.reason).toBe("reasonRequired");
    const bad = parseStageChange({ opportunityId: ID, to: "identificada", version: "0" });
    expect(!bad.ok && bad.issues).toEqual({ to: "stage", version: "version" });
  });
});

describe("PP04 — propostas (o parceiro nunca indica preços)", () => {
  it("linha só com serviço e quantidade; 0 remove", () => {
    const r = parseProposalLine({
      proposalId: ID,
      serviceCode: "hcm_starter",
      quantity: "0",
      unitPrice: "1",
    });
    expect(r).toEqual({
      ok: true,
      value: { proposalId: ID, serviceCode: "hcm_starter", quantity: 0, version: null },
    });
    expect(parseProposalLine({ proposalId: ID, serviceCode: "hcm", quantity: "100001" }).ok).toBe(
      false,
    );
  });

  it("cancelamento exige motivo", () => {
    const r = parseProposalCancel({ proposalId: ID, reason: "" });
    expect(!r.ok && r.issues.reason).toBe("reasonRequired");
  });

  it("decisão central: recusa exige motivo", () => {
    expect(parseProposalDecision({ proposalId: ID, decision: "aprovar" }).ok).toBe(true);
    const r = parseProposalDecision({ proposalId: ID, decision: "recusar" });
    expect(!r.ok && r.issues.reason).toBe("reasonRequired");
    const bad = parseProposalDecision({ proposalId: ID, decision: "talvez" });
    expect(!bad.ok && bad.issues.decision).toBe("decision");
  });

  it("preço oficial positivo, moeda suportada, até 2 casas", () => {
    expect(
      parsePrice({ serviceCode: "hcm_starter", currency: "AOA", unitPrice: "1000,00" }),
    ).toEqual({
      ok: true,
      value: { serviceCode: "hcm_starter", currency: "AOA", unitPrice: 1000 },
    });
    const bad = parsePrice({ serviceCode: "hcm_starter", currency: "EUR", unitPrice: "0" });
    expect(!bad.ok && bad.issues).toEqual({ currency: "currency", unitPrice: "unitPrice" });
  });
});

describe("PP01/PP08 — decisões e estado do parceiro", () => {
  it("aprovação sem motivo; recusa com motivo", () => {
    expect(parsePartnerDecision({ partnerId: ID, decision: "aprovar" }).ok).toBe(true);
    const r = parsePartnerDecision({ partnerId: ID, decision: "recusar", reason: "x" });
    expect(!r.ok && r.issues.reason).toBe("supportReason");
  });

  it("suspensão, reactivação e cessação exigem sempre motivo", () => {
    const r = parsePartnerStatus({ partnerId: ID, to: "cessado", reason: "" });
    expect(!r.ok && r.issues.reason).toBe("reasonRequired");
    expect(parsePartnerStatus({ partnerId: ID, to: "pendente", reason: "Teste" }).ok).toBe(false);
    expect(parsePartnerStatus({ partnerId: ID, to: "cessado", reason: "Fim da parceria" }).ok).toBe(
      true,
    );
  });
});

describe("PP02 — NDA e contratos (só metadados)", () => {
  it("valida versão, referência e vigência", () => {
    const r = parseAgreement({
      partnerId: ID,
      kind: "nda",
      versionLabel: "v1.0",
      reference: "NDA-2026-001",
      validFrom: "2026-12-01",
      validUntil: "",
    });
    expect(r.ok && r.value.validUntil).toBeNull();
    const bad = parseAgreement({
      partnerId: ID,
      kind: "anexo",
      versionLabel: "v 1",
      reference: "x",
      validFrom: "2026-12-10",
      validUntil: "2026-12-01",
    });
    expect(!bad.ok && bad.issues).toEqual({
      kind: "agreementKind",
      versionLabel: "versionLabel",
      reference: "agreementReference",
      validUntil: "validUntil",
    });
    const date = parseAgreement({
      partnerId: ID,
      kind: "nda",
      versionLabel: "v1",
      reference: "abc",
      validFrom: "2026-02-30",
    });
    expect(!date.ok && date.issues.validFrom).toBe("day");
  });

  it("a assinatura nunca é presumida: aprovar exige confirmação explícita", () => {
    const r = parseAgreementDecision({ agreementId: ID, decision: "aprovar" });
    expect(!r.ok && r.issues.signatureConfirmed).toBe("signature");
    const okr = parseAgreementDecision({
      agreementId: ID,
      decision: "aprovar",
      signatureConfirmed: "sim",
    });
    expect(okr.ok && okr.value.signatureConfirmed).toBe(true);
    const refuse = parseAgreementDecision({
      agreementId: ID,
      decision: "recusar",
      signatureConfirmed: "sim",
      reason: "Versão errada",
    });
    expect(refuse.ok && refuse.value.signatureConfirmed).toBe(false);
  });
});

describe("conflitos e atribuição de carteira", () => {
  it("decisão mantido/transferido com motivo", () => {
    expect(
      parseConflictDecision({ conflictId: ID, decision: "transferido", reason: "Histórico" }).ok,
    ).toBe(true);
    const bad = parseConflictDecision({ conflictId: ID, decision: "anulado", reason: "" });
    expect(!bad.ok && bad.issues).toEqual({
      decision: "conflictDecision",
      reason: "reasonRequired",
    });
  });

  it("atribuição exige prospecto, parceiro e motivo", () => {
    expect(parseAssignProspect({ prospectId: ID, partnerId: ID2, reason: "Carteira" }).ok).toBe(
      true,
    );
    expect(parseAssignProspect({ prospectId: ID, partnerId: "x", reason: "Carteira" }).ok).toBe(
      false,
    );
  });
});

describe("R-G3-01 — activação de equipas", () => {
  it("estado explícito e motivo 3..300", () => {
    expect(parseTeamActive({ teamId: ID, active: "false", reason: "Equipa extinta" })).toEqual({
      ok: true,
      value: { teamId: ID, active: false, reason: "Equipa extinta" },
    });
    const bad = parseTeamActive({ teamId: ID, active: "sim", reason: "x".repeat(301) });
    expect(!bad.ok && bad.issues).toEqual({ active: "status", reason: "roleReason" });
    const empty = parseTeamActive({ teamId: ID, active: "true", reason: "  " });
    expect(!empty.ok && empty.issues.reason).toBe("reasonRequired");
  });
});

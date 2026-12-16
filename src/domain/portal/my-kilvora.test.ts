import { describe, expect, it } from "vitest";

import { mapPortalError } from "./errors";
import {
  type Organization,
  chooseActiveOrganization,
  parseCapacityDecision,
  parseCapacityRequest,
  parseDocument,
  parseInvitation,
  parseMemberTicketAccess,
  parseNewOrganization,
  parseNewTeam,
  parseOrganizationChoice,
  parseRoleAssignment,
  parseSubscription,
  parseTeamMembership,
  parseTicketReference,
} from "./my-kilvora";

// Valores FICTÍCIOS.
const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b1";
const org = (id: string, role: Organization["role"]): Organization => ({
  id,
  name: id,
  role,
  country: null,
  sector: null,
});

describe("organização activa (D-2)", () => {
  const orgs = [org(A, "titular"), org(B, "membro")];

  it("aceita a preferência só se constar das associações activas", () => {
    expect(chooseActiveOrganization(orgs, B)?.id).toBe(B);
  });

  it("preferência forjada, revogada ou ausente → primeira (titular primeiro, ordem da base)", () => {
    expect(chooseActiveOrganization(orgs, "00000000-0000-4000-8000-0000000000ff")?.id).toBe(A);
    expect(chooseActiveOrganization(orgs, "não-é-uuid")?.id).toBe(A);
    expect(chooseActiveOrganization(orgs, null)?.id).toBe(A);
  });

  it("sem associações activas → nenhuma organização", () => {
    expect(chooseActiveOrganization([], A)).toBeNull();
  });

  it("selector: só UUID", () => {
    expect(parseOrganizationChoice({ accountId: A }).ok).toBe(true);
    expect(parseOrganizationChoice({ accountId: "1 or 1=1" })).toEqual({
      ok: false,
      issues: { accountId: "organization" },
    });
  });
});

describe("validação fiel às RPCs da M5", () => {
  it("organização: nome 2–160 (btrim só de espaços), país ISO-2 em maiúsculas, sector ≤ 80", () => {
    expect(parseNewOrganization({ name: "  Empresa  ", country: "ao", sector: "" })).toEqual({
      ok: true,
      value: { name: "Empresa", country: "AO", sector: null },
    });
    expect(parseNewOrganization({ name: "x", country: "Angola", sector: "s".repeat(81) })).toEqual({
      ok: false,
      issues: { name: "orgName", country: "country", sector: "sector" },
    });
  });

  it("convite: e-mail normalizado em minúsculas; formato inválido recusado", () => {
    expect(parseInvitation({ email: " Ana@Example.TEST " })).toEqual({
      ok: true,
      value: { email: "ana@example.test" },
    });
    expect(parseInvitation({ email: "ana@" }).ok).toBe(false);
    expect(parseInvitation({ email: `${"a".repeat(65)}@example.test` }).ok).toBe(false);
  });

  it("acesso aos pedidos (G1.R): membro por UUID e decisão explícita true/false", () => {
    expect(parseMemberTicketAccess({ userId: A, allowed: "true" })).toEqual({
      ok: true,
      value: { userId: A, allowed: true },
    });
    expect(parseMemberTicketAccess({ userId: A, allowed: "false" })).toEqual({
      ok: true,
      value: { userId: A, allowed: false },
    });
    expect(parseMemberTicketAccess({ userId: "x", allowed: "sim" })).toMatchObject({
      ok: false,
      issues: { userId: "userId", allowed: "required" },
    });
    expect(parseMemberTicketAccess({ userId: A })).toMatchObject({ ok: false });
  });

  it("ampliação: inteiro 1–100 000 e justificação 10–1000", () => {
    expect(
      parseCapacityRequest({
        subscriptionId: A,
        requestedTotal: "15",
        justification: "Novas contratações.",
      }),
    ).toEqual({
      ok: true,
      value: { subscriptionId: A, requestedTotal: 15, justification: "Novas contratações." },
    });
    expect(
      parseCapacityRequest({ subscriptionId: "x", requestedTotal: "1.5", justification: "curta" }),
    ).toEqual({
      ok: false,
      issues: {
        subscriptionId: "subscriptionId",
        requestedTotal: "requestedTotal",
        justification: "justification",
      },
    });
  });

  it("notificações: sem pedido → todas; com pedido → só UUID", () => {
    expect(parseTicketReference({})).toEqual({ ok: true, value: { ticketId: null } });
    expect(parseTicketReference({ ticketId: "x" }).ok).toBe(false);
  });
});

describe("administração", () => {
  it("equipa: código minúsculo, nome 2–80, produto da lista fechada", () => {
    expect(parseNewTeam({ code: "Suporte-HCM", name: "Suporte HCM", product: "hcm" })).toEqual({
      ok: true,
      value: { code: "suporte-hcm", name: "Suporte HCM", product: "hcm" },
    });
    expect(parseNewTeam({ code: "1x", name: "S", product: "erp" })).toEqual({
      ok: false,
      issues: { code: "teamCode", name: "teamName", product: "product" },
    });
  });

  it("membro de equipa: acção explícita add/remove", () => {
    expect(parseTeamMembership({ teamId: A, userId: B, change: "add" })).toEqual({
      ok: true,
      value: { teamId: A, userId: B, active: true },
    });
    expect(parseTeamMembership({ teamId: A, userId: B, change: "x" }).ok).toBe(false);
  });

  it("papel granular: código de texto (sem enum), equipa opcional, motivo 3–300", () => {
    expect(
      parseRoleAssignment({ userId: A, roleCode: "sd_n1", teamId: "", reason: "Turno" }),
    ).toEqual({ ok: true, value: { userId: A, roleCode: "sd_n1", teamId: null, reason: "Turno" } });
    expect(parseRoleAssignment({ userId: A, roleCode: "DROP", teamId: "x", reason: "a" }).ok).toBe(
      false,
    );
  });

  it("subscrição sintética: ocupação ≤ total e estado da lista fechada", () => {
    const base = { accountId: A, serviceCode: "hcm_starter", plan: "Exemplo", status: "activa" };
    expect(parseSubscription({ ...base, licensesTotal: "10", licensesUsed: "8" }).ok).toBe(true);
    expect(parseSubscription({ ...base, licensesTotal: "10", licensesUsed: "11" })).toMatchObject({
      ok: false,
      issues: { licensesUsed: "licensesUsed" },
    });
  });

  it("decisão e documento: listas fechadas", () => {
    expect(parseCapacityDecision({ requestId: A, decision: "talvez", note: "" }).ok).toBe(false);
    expect(
      parseDocument({
        accountId: A,
        title: "Proposta",
        category: "proposta",
        visibility: "publico",
      }),
    ).toMatchObject({ ok: false, issues: { visibility: "visibility" } });
  });
});

describe("erros da M5 (lista fechada; nunca o texto da base)", () => {
  it.each([
    ["PT409", "titular_cannot_leave", "conflict"],
    ["PT409", "invitation_expired", "conflict"],
    ["PT422", "role_scope_unavailable", "business_rule"],
    ["PT429", "too_many_organizations", "rate_limited"],
    ["42501", "not_a_client", "forbidden"],
    ["22023", "invalid_quantity", "invalid_input"],
  ])("%s %s → motivo específico", (code, message, kind) => {
    expect(mapPortalError({ code, message })).toMatchObject({ kind, reason: message });
  });

  it("motivo com SQLSTATE diferente do esperado → só o tipo genérico", () => {
    expect(mapPortalError({ code: "22023", message: "titular_cannot_leave" })).toMatchObject({
      kind: "invalid_input",
      reason: null,
    });
  });
});

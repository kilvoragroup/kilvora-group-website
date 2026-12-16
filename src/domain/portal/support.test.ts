import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { mapPortalError } from "./errors";
import {
  SD_IMPACTS,
  SD_URGENCIES,
  isIsoDate,
  parseAssign,
  parseEscalate,
  parseHoliday,
  parseKbArticle,
  parseKbReview,
  parseLink,
  parseResolve,
  parseSlaPolicy,
  parseStatusChange,
  parseSupportTicket,
  parseSurvey,
  parseTriage,
  priorityOf,
  queueViewOf,
} from "./support";

const M6 = readFileSync(
  join(process.cwd(), "supabase/migrations/20261217120000_kg_g2_service_desk.sql"),
  "utf8",
);

// Valores FICTÍCIOS.
const TICKET = "00000000-0000-4000-8000-00000000000a";
const KEY = "00000000-0000-4000-8000-00000000000b";

const valid = {
  serviceCode: "hcm_suporte",
  kind: "incidente",
  category: "",
  subject: "Erro no fecho",
  description: "O fecho do período falha sempre.",
  impact: "alto",
  urgency: "media",
  idempotencyKey: KEY,
};

describe("prioridade = impacto × urgência", () => {
  it("espelha a matriz SQL de private.sd_priority em todas as combinações", () => {
    const expected: Record<string, string> = {
      "alto/alta": "P1",
      "alto/media": "P2",
      "medio/alta": "P2",
      "alto/baixa": "P3",
      "medio/media": "P3",
      "baixo/alta": "P3",
      "medio/baixa": "P4",
      "baixo/media": "P4",
      "baixo/baixa": "P4",
    };
    for (const impact of SD_IMPACTS) {
      for (const urgency of SD_URGENCIES) {
        expect(priorityOf(impact, urgency)).toBe(expected[`${impact}/${urgency}`]);
      }
    }
    expect(M6).toContain("when p_impact = 'alto' and p_urgency = 'alta' then 'P1'");
  });
});

describe("abertura pelo cliente", () => {
  it("aceita um incidente válido sem categoria", () => {
    const parsed = parseSupportTicket(valid);
    expect(parsed).toMatchObject({ ok: true, value: { category: null, kind: "incidente" } });
  });

  it("incidente com categoria e solicitação sem categoria são recusados", () => {
    expect(parseSupportTicket({ ...valid, category: "licenca" })).toMatchObject({
      ok: false,
      issues: { category: "supportCategory" },
    });
    expect(parseSupportTicket({ ...valid, kind: "solicitacao" })).toMatchObject({
      ok: false,
      issues: { category: "supportCategory" },
    });
    expect(parseSupportTicket({ ...valid, kind: "solicitacao", category: "licenca" }).ok).toBe(
      true,
    );
  });

  it("valida limites, enumerações e a chave de idempotência", () => {
    const parsed = parseSupportTicket({
      ...valid,
      subject: "ab",
      description: "curta",
      impact: "critico",
      urgency: "",
      idempotencyKey: "x",
      serviceCode: "HCM!",
    });
    expect(parsed).toMatchObject({
      ok: false,
      issues: {
        subject: "subject",
        description: "supportDescription",
        impact: "impact",
        urgency: "urgency",
        idempotencyKey: "required",
        serviceCode: "serviceCode",
      },
    });
  });

  it("nunca aceita campos de anexo nem organização vinda do formulário", () => {
    const parsed = parseSupportTicket({ ...valid, accountId: KEY, attachment: "x" });
    expect(parsed.ok && Object.keys(parsed.value)).not.toContain("accountId");
    expect(parsed.ok && Object.keys(parsed.value)).not.toContain("attachment");
  });

  it("avaliação 1–5 e comentário opcional", () => {
    expect(parseSurvey({ ticketId: TICKET, rating: "5", comment: "  " })).toMatchObject({
      ok: true,
      value: { rating: 5, comment: null },
    });
    expect(parseSurvey({ ticketId: TICKET, rating: "6" })).toMatchObject({
      ok: false,
      issues: { rating: "rating" },
    });
  });
});

describe("Agent Workspace", () => {
  it("triagem: prioridade vazia = matriz; versão opcional mas numérica", () => {
    expect(
      parseTriage({
        ticketId: TICKET,
        impact: "alto",
        urgency: "alta",
        priority: "",
        version: "3",
      }),
    ).toMatchObject({ ok: true, value: { priority: null, version: 3, reason: null } });
    expect(
      parseTriage({
        ticketId: TICKET,
        impact: "alto",
        urgency: "alta",
        priority: "P9",
        version: "x",
      }),
    ).toMatchObject({ ok: false, issues: { priority: "priority", version: "version" } });
  });

  it("atribuição: equipa e responsável opcionais (UUID)", () => {
    expect(parseAssign({ ticketId: TICKET, teamId: "", assigneeId: "" })).toMatchObject({
      ok: true,
      value: { teamId: null, assigneeId: null },
    });
    expect(parseAssign({ ticketId: TICKET, assigneeId: "x" })).toMatchObject({
      ok: false,
      issues: { assigneeId: "assigneeId" },
    });
  });

  it("espera exige motivo; retomar não", () => {
    expect(parseStatusChange({ ticketId: TICKET, to: "em_espera" })).toMatchObject({
      ok: false,
      issues: { reason: "reasonRequired" },
    });
    expect(parseStatusChange({ ticketId: TICKET, to: "em_tratamento" }).ok).toBe(true);
    expect(parseStatusChange({ ticketId: TICKET, to: "resolvido" })).toMatchObject({
      ok: false,
      issues: { to: "toStatus" },
    });
  });

  it("escalonamento: nível 2–4 e motivo obrigatório", () => {
    expect(parseEscalate({ ticketId: TICKET, level: "1", reason: "" })).toMatchObject({
      ok: false,
      issues: { level: "level", reason: "reasonRequired" },
    });
    expect(parseEscalate({ ticketId: TICKET, level: "3", reason: "Exige N3" }).ok).toBe(true);
  });

  it("resolução exige solução de 10–5000 caracteres", () => {
    expect(parseResolve({ ticketId: TICKET, solution: "curta" })).toMatchObject({
      ok: false,
      issues: { solution: "solution" },
    });
  });

  it("ligação: o principal não pode ser o próprio pedido", () => {
    expect(parseLink({ ticketId: TICKET, parentId: TICKET })).toMatchObject({
      ok: false,
      issues: { parentId: "parentId" },
    });
  });

  it("vista de fila desconhecida cai em «abertos»", () => {
    expect(queueViewOf("meus")).toBe("meus");
    expect(queueViewOf("todos")).toBe("abertos");
    expect(queueViewOf(undefined)).toBe("abertos");
  });
});

describe("base de conhecimento", () => {
  it("slug normalizado e limites", () => {
    expect(
      parseKbArticle({
        slug: " Como-Repor ",
        title: "Como repor",
        body: "Conteúdo com mais de vinte caracteres.",
        product: "geral",
        visibility: "publico",
      }),
    ).toMatchObject({ ok: true, value: { slug: "como-repor", id: null } });
    expect(
      parseKbArticle({ slug: "-x", title: "a", body: "b", product: "erp", visibility: "x" }),
    ).toMatchObject({
      ok: false,
      issues: {
        slug: "slug",
        title: "documentTitle",
        body: "articleBody",
        product: "product",
        visibility: "visibility",
      },
    });
  });

  it("devolver exige nota; aprovar não", () => {
    expect(parseKbReview({ id: TICKET, decision: "devolver" })).toMatchObject({
      ok: false,
      issues: { note: "reviewNote" },
    });
    expect(parseKbReview({ id: TICKET, decision: "aprovar" })).toMatchObject({
      ok: true,
      value: { approve: true, note: null },
    });
  });
});

describe("configuração", () => {
  it("datas ISO reais", () => {
    expect(isIsoDate("2027-02-28")).toBe(true);
    expect(isIsoDate("2027-02-30")).toBe(false);
    expect(
      parseHoliday({ calendar: "ao_luanda", day: "2027-13-01", name: "x" }, { withName: true }),
    ).toMatchObject({ ok: false, issues: { day: "day", name: "holidayName" } });
  });

  it("política SLA: metas por prioridade; resolução opcional", () => {
    const raw: Record<string, string> = { tier: "standard", pause: "false", note: "" };
    for (const p of ["P1", "P2", "P3", "P4"]) {
      raw[`${p}_fr_amount`] = "4";
      raw[`${p}_fr_unit`] = "horas_uteis";
    }
    raw.P1_res_amount = "2";
    raw.P1_res_unit = "dias_uteis";
    const parsed = parseSlaPolicy(raw);
    expect(parsed).toMatchObject({
      ok: true,
      value: {
        targets: {
          P1: {
            first_response: { amount: 4, unit: "horas_uteis" },
            resolution: { amount: 2, unit: "dias_uteis" },
          },
          P4: { resolution: null },
        },
        pause: false,
        note: null,
      },
    });
    expect(parseSlaPolicy({ ...raw, P2_fr_amount: "0" })).toMatchObject({
      ok: false,
      issues: { P2_fr_amount: "amount" },
    });
  });
});

describe("erros do Service Desk (M6)", () => {
  it.each([
    ["PT409", "version_conflict"],
    ["PT409", "already_rated"],
    ["PT409", "slug_in_use"],
    ["PT409", "holiday_exists"],
    ["PT409", "no_change"],
    ["PT422", "level_insufficient"],
    ["PT422", "solution_required"],
    ["PT422", "assign_others_forbidden"],
    ["PT422", "assignee_not_eligible"],
    ["PT422", "team_product_mismatch"],
    ["PT422", "self_review_forbidden"],
    ["PT422", "service_inactive"],
    ["PT422", "survey_not_eligible"],
    ["PT422", "link_depth"],
    ["PT422", "not_incident"],
    ["PT422", "past_holiday"],
    ["PT422", "not_assignee"],
    ["PT429", "rate_limited"],
    ["22023", "invalid_idempotency_key"],
    ["22023", "invalid_level"],
    ["22023", "invalid_targets"],
    ["22023", "invalid_rating"],
  ])("%s %s existe na M6 e é traduzido", (code, reason) => {
    expect(M6).toContain(`errcode = '${code}', message = '${reason}'`);
    const mapped = mapPortalError({ code, message: reason, details: "interno" });
    expect(mapped.reason).toBe(reason);
    expect(mapped.message["pt-AO"]).not.toContain("interno");
  });

  it("PT404 do suporte é sempre neutro", () => {
    expect(mapPortalError({ code: "PT404", message: "not_found_or_forbidden" })).toMatchObject({
      kind: "not_found",
      reason: null,
    });
  });
});

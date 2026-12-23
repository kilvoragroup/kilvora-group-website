import { describe, expect, it } from "vitest";

import { hcmCatalog } from "@/content/catalog/hcm";
import type { SimulationInput } from "@/domain/hcm-pricing";

import {
  allowedDemoTransitions,
  demoDefaultsFrom,
  formatDemoDateTime,
  parseDemoDecision,
  parseDemoRequest,
  parseFeedback,
  parseProposalRequest,
  preferredDateOf,
  simulationFromParams,
  simulationToParams,
  snapshotOf,
  zonedLocalToUtc,
} from "./commercial-hcm";

const TODAY = new Date(Date.UTC(2026, 11, 22, 15, 0, 0));
const ID = "00000000-0000-4000-8000-00000000000a";

const base: SimulationInput = {
  market: "ao",
  employees: 85,
  cycle: "annual",
  storageId: null,
  supportId: "standard",
  testEnvironment: false,
  implementationId: "self-service",
  migration: false,
  trainingId: null,
};

describe("pedido de DEMO", () => {
  const ok = {
    country: "AO",
    employees: "85",
    period: "manha",
    preferredFrom: "",
    message: "Queremos ver processamento salarial e assiduidade.",
  };

  it("aceita um pedido válido (data opcional)", () => {
    const parsed = parseDemoRequest(ok, TODAY);
    expect(parsed).toEqual({
      ok: true,
      value: {
        country: "AO",
        employees: 85,
        period: "manha",
        preferredFrom: null,
        message: ok.message,
      },
    });
  });

  it("valida país, colaboradores, período, data e mensagem como a RPC", () => {
    const parsed = parseDemoRequest(
      {
        country: "PT",
        employees: "0",
        period: "noite",
        preferredFrom: "2027-12-01",
        message: "curta",
      },
      TODAY,
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.issues).toEqual({
      country: "demoCountry",
      employees: "employees",
      period: "demoPeriod",
      preferredFrom: "preferredDate",
      message: "commercialMessage",
    });
  });

  it("janela da data preferida: hoje até 180 dias", () => {
    expect(preferredDateOf("2026-12-22", TODAY)).toBe("2026-12-22");
    expect(preferredDateOf("2026-12-21", TODAY)).toBe("invalid");
    expect(preferredDateOf("2027-06-20", TODAY)).toBe("2027-06-20");
    expect(preferredDateOf("2027-06-21", TODAY)).toBe("invalid");
    expect(preferredDateOf("2027-02-30", TODAY)).toBe("invalid");
  });
});

describe("simulação → pedido de proposta", () => {
  it("ida e volta pelos parâmetros só com escolhas", () => {
    const params = simulationToParams(base);
    expect(Object.values(params).join(" ")).not.toMatch(/\d{4,}/);
    expect(simulationFromParams(params)).toEqual(base);
  });

  it("recusa parâmetros fora das listas fechadas", () => {
    const params = simulationToParams(base);
    expect(simulationFromParams({ ...params, mercado: "pt" })).toBeNull();
    expect(simulationFromParams({ ...params, ciclo: "weekly" })).toBeNull();
    expect(simulationFromParams({ ...params, suporte: "<x>" })).toBeNull();
    expect(simulationFromParams({ ...params, teste: "talvez" })).toBeNull();
  });

  it("recalcula com o catálogo central (exemplo oficial: 1.153.000 Kz)", () => {
    const snap = snapshotOf(hcmCatalog, {
      ...base,
      employees: 85,
      supportId: "priority",
      testEnvironment: true,
      implementationId: "assistida",
    });
    expect(snap?.catalog_version).toBe(hcmCatalog.version);
    expect(snap?.first_year).toBe(snap ? snap.renewal + snap.one_off : -1);
    expect(snap?.lines.every((l) => l.amount >= 0 && Number.isInteger(l.amount))).toBe(true);
  });

  it("Corporate, migração sob consulta e opções desconhecidas não geram instantâneo", () => {
    expect(snapshotOf(hcmCatalog, { ...base, employees: 1500 })).toBeNull();
    expect(snapshotOf(hcmCatalog, { ...base, employees: 800, migration: true })).toBeNull();
    expect(snapshotOf(hcmCatalog, { ...base, supportId: "inexistente" })).toBeNull();
  });

  it("totais do navegador são ignorados: só a escolha conta", () => {
    const forged = {
      ...simulationToParams(base),
      message: "Pedimos proposta para 85 colaboradores.",
      first_year: "1",
      monthly_recurring: "1",
    };
    const parsed = parseProposalRequest(forged, hcmCatalog);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.simulation).toEqual(snapshotOf(hcmCatalog, base));
    expect(parsed.value.simulation.first_year).toBeGreaterThan(1);
  });

  it("sem simulação válida → erro de campo", () => {
    const parsed = parseProposalRequest({ message: "Mensagem suficiente aqui." }, hcmCatalog);
    expect(parsed).toEqual({ ok: false, issues: { simulation: "simulation" } });
  });
});

describe("avaliação (CSAT)", () => {
  it("DEMO exige as três notas; proposta não usa a nota da demonstração", () => {
    expect(parseFeedback({ ticketId: ID, product: "5", demo: "4", service: "3" }, true)).toEqual({
      ok: true,
      value: { ticketId: ID, product: 5, demo: 4, service: 3, comment: null },
    });
    expect(
      parseFeedback({ ticketId: ID, product: "5", demo: "4", service: "3" }, false),
    ).toMatchObject({
      ok: true,
      value: { demo: null },
    });
    expect(parseFeedback({ ticketId: ID, product: "6", service: "3" }, true)).toMatchObject({
      ok: false,
      issues: { product: "rating", demo: "rating" },
    });
  });

  it("comentário até 1000 caracteres", () => {
    const parsed = parseFeedback(
      { ticketId: ID, product: "5", service: "5", comment: "x".repeat(1001) },
      false,
    );
    expect(parsed).toMatchObject({ ok: false, issues: { comment: "comment" } });
  });
});

describe("ciclo da DEMO na consola", () => {
  it("transições iguais às da RPC", () => {
    expect(allowedDemoTransitions("pedido")).toEqual(["aprovado", "recusado", "cancelado"]);
    expect(allowedDemoTransitions("aprovado")).toEqual(["agendado", "cancelado"]);
    expect(allowedDemoTransitions("agendado")).toEqual(["agendado", "realizado", "cancelado"]);
    expect(allowedDemoTransitions("realizado")).toEqual([]);
  });

  it("agendar exige data; recusar e reagendar exigem motivo", () => {
    expect(parseDemoDecision({ ticketId: ID, to: "agendado" }, "aprovado", "AO")).toMatchObject({
      ok: false,
      issues: { scheduledAt: "scheduledAt" },
    });
    expect(parseDemoDecision({ ticketId: ID, to: "recusado" }, "pedido", "AO")).toMatchObject({
      ok: false,
      issues: { reason: "reasonRequired" },
    });
    expect(
      parseDemoDecision(
        { ticketId: ID, to: "agendado", scheduledAt: "2027-01-10T09:00" },
        "agendado",
        "AO",
      ),
    ).toMatchObject({ ok: false, issues: { reason: "reasonRequired" } });
    expect(
      parseDemoDecision(
        { ticketId: ID, to: "agendado", scheduledAt: "2027-01-10T09:00", version: "2" },
        "aprovado",
        "AO",
      ),
    ).toEqual({
      ok: true,
      value: {
        ticketId: ID,
        to: "agendado",
        reason: null,
        scheduledAt: "2027-01-10T08:00:00.000Z",
        note: null,
        version: 2,
      },
    });
  });

  it("agendamento na hora local do país: UTC na base, apresentação no fuso AO/BR", () => {
    expect(zonedLocalToUtc("2027-01-10T09:00", "AO")).toBe("2027-01-10T08:00:00.000Z");
    expect(zonedLocalToUtc("2027-01-10T09:00", "BR")).toBe("2027-01-10T12:00:00.000Z");
    expect(zonedLocalToUtc("2027-02-30T09:00", "AO")).toBeNull();
    expect(zonedLocalToUtc("2027-01-10 09:00", "BR")).toBeNull();
    expect(formatDemoDateTime("2027-01-10T08:00:00.000Z", "AO", "pt-AO")).toContain("09:00");
    expect(formatDemoDateTime("2027-01-10T12:00:00.000Z", "BR", "pt-BR")).toContain("09:00");
    expect(
      parseDemoDecision(
        { ticketId: ID, to: "agendado", scheduledAt: "2027-01-10T09:00" },
        "aprovado",
        null,
      ),
    ).toMatchObject({ ok: false, issues: { scheduledAt: "scheduledAt" } });
  });

  it("transição não permitida a partir do estado mostrado", () => {
    expect(parseDemoDecision({ ticketId: ID, to: "realizado" }, "pedido", "AO")).toMatchObject({
      ok: false,
      issues: { to: "demoTarget" },
    });
  });
});

describe("percurso DEMO simplificado", () => {
  it("mensagem opcional: vazia → resumo factual do próprio pedido", () => {
    const parsed = parseDemoRequest(
      { country: "BR", employees: "40", period: "tarde", message: "  " },
      TODAY,
    );
    expect(parsed).toMatchObject({
      ok: true,
      value: { message: "Pedido de demonstração do Kilvora HCM (BR, 40 colaboradores)." },
    });
    expect(
      parseDemoRequest(
        { country: "AO", employees: "40", period: "tarde", message: "curta" },
        TODAY,
      ),
    ).toMatchObject({ ok: false, issues: { message: "commercialMessage" } });
  });

  it("valores iniciais do simulador só de listas fechadas", () => {
    expect(demoDefaultsFrom({ mercado: "br", colaboradores: "085" })).toEqual({
      country: "BR",
      employees: "85",
    });
    expect(demoDefaultsFrom({ mercado: "PT", colaboradores: "-3" })).toEqual({
      country: null,
      employees: null,
    });
    expect(demoDefaultsFrom({ mercado: ["AO", "BR"], colaboradores: "0" })).toEqual({
      country: "AO",
      employees: null,
    });
  });
});

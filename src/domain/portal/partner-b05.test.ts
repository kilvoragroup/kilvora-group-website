import { describe, expect, it } from "vitest";

import {
  dateTimeOf,
  decimalOf,
  isSafeExternalUrl,
  parseDemoEnv,
  parseDemoRequest,
  parseMaterial,
  parseQuizQuestion,
  parseRecoveryDecision,
  parseRuleLine,
  parseTrainingAnswers,
  parseVersionedReason,
} from "./partner-b05";

const ID = "00000000-0000-4000-8000-0000000000a1";

describe("KG-B05 — domínio", () => {
  it("ligações: só https externas, sem Storage, até 500 caracteres", () => {
    expect(isSafeExternalUrl("https://docs.example.org/guia")).toBe(true);
    expect(isSafeExternalUrl("http://docs.example.org/guia")).toBe(false);
    expect(isSafeExternalUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeExternalUrl("https://x.supabase.co/storage/v1/object/public/a.pdf")).toBe(false);
    expect(isSafeExternalUrl("https://user:pw@docs.example.org/")).toBe(false);
    expect(isSafeExternalUrl(`https://docs.example.org/${"a".repeat(500)}`)).toBe(false);
  });

  it("decimais sem arredondar; taxa com no máximo 2 casas", () => {
    expect(decimalOf("1000,50", "amount")).toBe(1000.5);
    expect(decimalOf("1.005", "amount")).toBeNull();
    expect(decimalOf("12.5", "rate")).toBe(12.5);
    expect(decimalOf("12.555", "rate")).toBeNull();
    expect(decimalOf("-1", "rate")).toBeNull();
  });

  it("data/hora local → ISO; formato inválido recusado", () => {
    expect(dateTimeOf("2030-01-02T10:30")).toBe("2030-01-02T10:30:00.000Z");
    expect(dateTimeOf("02/01/2030")).toBeNull();
  });

  it("regra: produto OU serviço; taxa ]0,100]; escalão ≥ 0", () => {
    expect(parseRuleLine({ id: ID, product: "hcm", ratePct: "10" })).toMatchObject({
      ok: true,
      value: { product: "hcm", serviceCode: null, tierMin: 0, ratePct: 10 },
    });
    expect(
      parseRuleLine({ id: ID, product: "hcm", serviceCode: "hcm_starter", ratePct: "10" }).ok,
    ).toBe(false);
    expect(parseRuleLine({ id: ID, ratePct: "0" }).ok).toBe(false);
    expect(parseRuleLine({ id: ID, ratePct: "100.01" }).ok).toBe(false);
    expect(parseRuleLine({ id: ID, ratePct: "5", tierMin: "-1" }).ok).toBe(false);
  });

  it("demonstração: produto válido, data obrigatória, notas 3..500 ou vazias", () => {
    expect(parseDemoRequest({ product: "pos", preferredAt: "2030-01-01T09:00" })).toMatchObject({
      ok: true,
      value: { product: "pos", opportunityId: null, notes: null },
    });
    expect(parseDemoRequest({ product: "erp", preferredAt: "2030-01-01T09:00" }).ok).toBe(false);
    expect(parseDemoRequest({ product: "pos", preferredAt: "" }).ok).toBe(false);
    expect(
      parseDemoRequest({ product: "pos", preferredAt: "2030-01-01T09:00", notes: "x" }).ok,
    ).toBe(false);
  });

  it("motivo obrigatório 3..500 nas transições com versão", () => {
    expect(parseVersionedReason({ id: ID, reason: "Ok", version: "1" }).ok).toBe(false);
    expect(parseVersionedReason({ id: ID, reason: "Conferido", version: "2" })).toMatchObject({
      ok: true,
      value: { version: 2 },
    });
    expect(parseRecoveryDecision({ id: ID, decision: "talvez", reason: "Motivo" }).ok).toBe(false);
  });

  it("material: curso exige nota mínima; material não a aceita; produtos válidos", () => {
    const base = {
      kind: "curso",
      title: "Curso HCM",
      summary: "Resumo",
      url: "https://e.example.org/c",
      audience: "todos",
    };
    expect(parseMaterial({ ...base, passPct: "80" }, ["hcm", "hcm"])).toMatchObject({
      ok: true,
      value: { passPct: 80, products: ["hcm"] },
    });
    expect(parseMaterial({ ...base, passPct: "" }, []).ok).toBe(false);
    expect(parseMaterial({ ...base, kind: "material", passPct: "50" }, []).ok).toBe(false);
    expect(parseMaterial({ ...base, passPct: "80" }, ["erp"]).ok).toBe(false);
  });

  it("pergunta: 2..6 opções e opção correcta existente (1-based → 0-based)", () => {
    expect(
      parseQuizQuestion({ id: ID, prompt: "Qual?", options: "A\nB\nC", correct: "2" }),
    ).toMatchObject({
      ok: true,
      value: { options: ["A", "B", "C"], correctIndex: 1 },
    });
    expect(parseQuizQuestion({ id: ID, prompt: "Qual?", options: "A", correct: "1" }).ok).toBe(
      false,
    );
    expect(parseQuizQuestion({ id: ID, prompt: "Qual?", options: "A\nB", correct: "3" }).ok).toBe(
      false,
    );
  });

  it("respostas: uma por pergunta, índice 0..5", () => {
    expect(parseTrainingAnswers({ id: ID, q1: "0", q2: "3" }, 2)).toMatchObject({
      ok: true,
      value: { answers: [0, 3] },
    });
    expect(parseTrainingAnswers({ id: ID, q1: "0" }, 2).ok).toBe(false);
    expect(parseTrainingAnswers({ id: ID }, 0).ok).toBe(false);
  });

  it("ambiente de demonstração: código, nome, produto e https", () => {
    expect(
      parseDemoEnv({
        code: "hcm-demo",
        name: "Demo HCM",
        product: "hcm",
        url: "https://demo.example.org",
      }),
    ).toMatchObject({ ok: true, value: { active: true } });
    expect(
      parseDemoEnv({
        code: "Hcm",
        name: "Demo",
        product: "hcm",
        url: "https://demo.example.org",
        active: "nao",
      }).ok,
    ).toBe(false);
  });
});

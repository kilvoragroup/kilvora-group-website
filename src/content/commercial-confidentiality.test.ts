import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Confidencialidade comercial (adenda KG-B05): percentagens, margens e condições financeiras de
 * parceiros/revendedores nunca entram no código do website público (HTML, bundles, metadados SEO,
 * catálogo). As condições vivem só na base (`pb_rule_*`) e chegam apenas ao parceiro aprovado,
 * com contrato válido e MFA, ou a perfis comerciais autorizados.
 */
const ROOT = join(process.cwd(), "src");
const PRIVATE_AREAS = [
  join("app", "parceiro"),
  join("app", "interno"),
  join("app", "cliente"),
  join("lib", "supabase"),
];
const FINANCIAL_TERM = /(comiss|margem|margens|\bmargins?\b|revend|reseller|commission)/i;
const PERCENT = /\d{1,3}(?:[.,]\d{1,2})?\s?(?:%|por\s?cento)/i;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(tsx?|css|json|md)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("confidencialidade comercial", () => {
  it("nenhum ficheiro público associa percentagens a comissões, margens ou revenda", () => {
    const offenders = files(ROOT)
      .map((path) => relative(ROOT, path))
      .filter((path) => !PRIVATE_AREAS.some((area) => path.startsWith(area + sep)))
      .flatMap((path) =>
        readFileSync(join(ROOT, path), "utf8")
          .split("\n")
          .map((line, index) => ({ path, line: index + 1, text: line }))
          .filter(({ text }) => FINANCIAL_TERM.test(text) && PERCENT.test(text)),
      )
      .map(({ path, line }) => `${path}:${line}`);
    expect(offenders).toEqual([]);
  });
});

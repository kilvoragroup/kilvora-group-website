/**
 * Ponto único de importação do Zod. Modo `jitless`: o Zod v4 sonda `Function("")` para compilar
 * validadores; a CSP do site proíbe `eval` (sem `'unsafe-eval'` em produção), o que gerava
 * relatórios de violação no navegador. Sem JIT, a validação é idêntica e a CSP fica limpa,
 * sem a enfraquecer.
 */
import { z } from "zod";

z.config({ jitless: true });

export { z };

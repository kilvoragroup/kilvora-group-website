/**
 * FAQ — Segurança e privacidade. Fontes: Plano Director §6, `src/content/portal-auth.ts`,
 * `src/content/support.ts`, `src/content/partner-program.ts` e `src/content/portal-client.ts`.
 * Em linguagem de cliente, sem detalhes técnicos internos; sem certificações nem garantias legais.
 */
import type { FaqEntry } from "../types";
import { v } from "../../types";

const base = { area: "seguranca", reviewedAt: "2026-12-25" } as const;
const owner = "Segurança e Privacidade";
const srcPlan = "Plano Director Website v1.0 §6 (portal de clientes)";

export const segurancaFaq: readonly FaqEntry[] = [
  {
    ...base,
    id: "seguranca-isolamento",
    category: "seguranca",
    question: v(
      "Outros clientes podem ver os dados da minha organização?",
      "Outros clientes podem ver os dados da minha organização?",
    ),
    answer: v(
      "Não. Cada cliente acede apenas aos dados e pedidos das organizações a que pertence, conforme o seu papel, e as permissões são verificadas no servidor.",
      "Não. Cada cliente acessa apenas os dados e pedidos das organizações a que pertence, conforme seu papel, e as permissões são verificadas no servidor.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: `${srcPlan}; src/content/my-kilvora.ts`,
    owner,
    keywords: ["privacidade", "isolamento", "dados"],
  },
  {
    ...base,
    id: "seguranca-mfa",
    category: "seguranca",
    question: v(
      "Quem tem de usar autenticação em dois passos?",
      "Quem precisa usar autenticação em duas etapas?",
    ),
    answer: v(
      "A autenticação em dois passos é obrigatória para os parceiros e para a equipa interna que acede à consola de administração.",
      "A autenticação em duas etapas é obrigatória para os parceiros e para a equipe interna que acessa o console de administração.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: `${srcPlan}; src/content/partner-program.ts; src/content/commercial-hcm.ts (consola)`,
    owner,
    keywords: ["MFA", "TOTP", "dois passos"],
    related: ["parceiros-mfa"],
  },
  {
    ...base,
    id: "seguranca-perfis",
    category: "seguranca",
    question: v(
      "O registo público pode dar acesso administrativo?",
      "O cadastro público pode dar acesso administrativo?",
    ),
    answer: v(
      "Não. O registo público cria sempre uma conta de cliente; perfis com privilégios nunca são atribuídos pelo registo.",
      "Não. O cadastro público cria sempre uma conta de cliente; perfis com privilégios nunca são atribuídos pelo cadastro.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcPlan,
    owner,
  },
  {
    ...base,
    id: "seguranca-notas-internas",
    category: "seguranca",
    question: v(
      "As notas internas da equipa são visíveis para o cliente?",
      "As notas internas da equipe são visíveis para o cliente?",
    ),
    answer: v(
      "Não. A informação visível ao cliente é separada das notas internas da equipa KILVORA.",
      "Não. A informação visível ao cliente é separada das notas internas da equipe KILVORA.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: `${srcPlan}; src/content/portal-client.ts`,
    owner,
  },
  {
    ...base,
    id: "seguranca-auditoria",
    category: "seguranca",
    question: v(
      "As alterações aos pedidos ficam registadas?",
      "As alterações nos pedidos ficam registradas?",
    ),
    answer: v(
      "Sim. As mudanças de estado, atribuições e permissões ficam registadas num histórico auditável, com data, autor e motivo.",
      "Sim. As mudanças de status, atribuições e permissões ficam registradas em um histórico auditável, com data, autor e motivo.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcPlan,
    owner,
  },
  {
    ...base,
    id: "seguranca-anexos",
    category: "limitacoes",
    question: v("Porque não posso enviar anexos?", "Por que não posso enviar anexos?"),
    answer: v(
      "O envio de ficheiros está bloqueado até à validação de segurança do armazenamento privado. Até lá, descreva a situação por escrito.",
      "O envio de arquivos está bloqueado até a validação de segurança do armazenamento privado. Até lá, descreva a situação por escrito.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: "src/content/support.ts; src/content/my-kilvora.ts (documentos)",
    owner,
  },
  {
    ...base,
    id: "seguranca-dados-sensiveis",
    category: "seguranca",
    question: v(
      "Que dados nunca devo partilhar com a KILVORA?",
      "Quais dados nunca devo compartilhar com a KILVORA?",
    ),
    answer: v(
      "Não partilhe palavras-passe nem dados de pagamento em pedidos ou mensagens, e evite dados pessoais de colaboradores quando não forem necessários.",
      "Não compartilhe senhas nem dados de pagamento em pedidos ou mensagens, e evite dados pessoais de colaboradores quando não forem necessários.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: "src/content/portal-client.ts; src/content/support.ts; src/content/commercial-hcm.ts",
    owner,
  },
  {
    ...base,
    id: "seguranca-demonstracoes",
    category: "seguranca",
    question: v(
      "As demonstrações expõem dados reais de clientes?",
      "As demonstrações expõem dados reais de clientes?",
    ),
    answer: "Não. As demonstrações utilizam sempre dados fictícios.",
    availability: "homologacao",
    status: "publicada",
    source: "src/content/hcm.ts; src/content/partner-program.ts",
    owner,
  },
  {
    ...base,
    id: "seguranca-recuperacao",
    category: "seguranca",
    question: v(
      "Como é protegida a recuperação de acesso?",
      "Como a recuperação de acesso é protegida?",
    ),
    answer: v(
      "O link de recuperação é enviado por email, é válido por pouco tempo e as mensagens não confirmam nem negam a existência de contas.",
      "O link de recuperação é enviado por email, é válido por pouco tempo e as mensagens não confirmam nem negam a existência de contas.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: "src/content/portal-auth.ts (regras de redacção e recuperação)",
    owner,
  },
  {
    ...base,
    id: "seguranca-certificacoes",
    category: "seguranca",
    question: v(
      "A KILVORA GROUP tem certificações de segurança da informação?",
      "A KILVORA GROUP tem certificações de segurança da informação?",
    ),
    answer: null,
    availability: "nao-aplicavel",
    status: "rascunho",
    source: "Sem fonte aprovada",
    owner,
  },
  {
    ...base,
    id: "seguranca-politica-privacidade",
    category: "seguranca",
    question: v(
      "Onde consulto a política de privacidade?",
      "Onde consulto a política de privacidade?",
    ),
    answer: null,
    availability: "planeado",
    status: "rascunho",
    source: "Plano Director Website v1.0 §4 (conteúdo legal sujeito a revisão jurídica)",
    owner,
  },
];

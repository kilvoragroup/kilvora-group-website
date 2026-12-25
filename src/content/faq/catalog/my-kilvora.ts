/**
 * FAQ — MY KILVORA (área de cliente). Fontes: `src/content/my-kilvora.ts`,
 * `src/content/portal-client.ts`, `src/content/portal-auth.ts` e Plano Director §6.
 * Implementado e em homologação.
 */
import type { FaqEntry } from "../types";
import { v } from "../../types";

const base = { area: "my-kilvora", reviewedAt: "2026-12-25" } as const;
const owner = "Suporte KILVORA";
const srcMy = "src/content/my-kilvora.ts (textos MY KILVORA)";
const srcClient = "src/content/portal-client.ts (área de cliente)";

export const myKilvoraFaq: readonly FaqEntry[] = [
  {
    ...base,
    id: "my-kilvora-o-que-e",
    category: "geral",
    question: "O que é o MY KILVORA?",
    answer: v(
      "É a área de cliente da KILVORA GROUP: permite criar e acompanhar pedidos, falar com a equipa KILVORA, gerir a organização e os seus membros, e consultar serviços, documentos e notificações.",
      "É a área do cliente da KILVORA GROUP: permite criar e acompanhar pedidos, falar com a equipe KILVORA, gerenciar a organização e seus membros, e consultar serviços, documentos e notificações.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: `${srcMy}; ${srcClient}`,
    owner,
    keywords: ["área de cliente", "portal", "conta"],
    related: ["my-kilvora-criar-conta", "my-kilvora-tipos-pedido"],
  },
  {
    ...base,
    id: "my-kilvora-criar-conta",
    category: "utilizacao",
    question: v("Como crio uma conta no MY KILVORA?", "Como crio uma conta no MY KILVORA?"),
    answer: v(
      "Registe-se com email e palavra-passe e confirme o endereço através do link enviado por email. O registo público cria sempre uma conta de cliente.",
      "Cadastre-se com email e senha e confirme o endereço pelo link enviado por email. O cadastro público cria sempre uma conta de cliente.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: "src/content/portal-auth.ts; Plano Director Website v1.0 §6",
    owner,
    related: ["my-kilvora-recuperar-acesso"],
  },
  {
    ...base,
    id: "my-kilvora-recuperar-acesso",
    category: "utilizacao",
    question: v("Esqueci-me da palavra-passe. O que faço?", "Esqueci minha senha. O que faço?"),
    answer: v(
      "Use «Recuperar acesso» na página de entrada. Se existir uma conta com esse email, recebe um link de recuperação válido por tempo limitado, que deve abrir no mesmo navegador.",
      "Use «Recuperar acesso» na página de entrada. Se existir uma conta com esse email, você recebe um link de recuperação válido por tempo limitado, que deve abrir no mesmo navegador.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: "src/content/portal-auth.ts (recuperação de acesso)",
    owner,
  },
  {
    ...base,
    id: "my-kilvora-tipos-pedido",
    category: "funcionalidades",
    question: v(
      "Que pedidos posso fazer no MY KILVORA?",
      "Quais pedidos posso fazer no MY KILVORA?",
    ),
    answer: v(
      "Desenvolvimento de website, soluções digitais, consultoria, gestão, formação, comércio, demonstração do Kilvora Core, acesso de demonstração, informações sobre o Kilvora HCM e outros pedidos.",
      "Desenvolvimento de site, soluções digitais, consultoria, gestão, treinamento, comércio, demonstração do Kilvora Core, acesso de demonstração, informações sobre o Kilvora HCM e outros pedidos.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcClient,
    owner,
    related: ["my-kilvora-estados"],
  },
  {
    ...base,
    id: "my-kilvora-estados",
    category: "utilizacao",
    question: v("Como acompanho o estado de um pedido?", "Como acompanho o status de um pedido?"),
    answer: v(
      "Cada pedido tem referência, histórico e mensagens. Os estados vão de «Recebido» e «Em análise» até «Proposta enviada», «Aceite», «Recusado», «Cancelado» ou «Concluído»; um estado não equivale a execução contratual nem a pagamento.",
      "Cada pedido tem referência, histórico e mensagens. Os status vão de «Recebido» e «Em análise» até «Proposta enviada», «Aceito», «Recusado», «Cancelado» ou «Concluído»; um status não equivale a execução contratual nem a pagamento.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: `${srcClient}; Plano Director Website v1.0 §6`,
    owner,
  },
  {
    ...base,
    id: "my-kilvora-cancelar-pedido",
    category: "utilizacao",
    question: "Posso cancelar um pedido?",
    answer: v(
      "Sim. O cancelamento encerra o pedido e não pode ser desfeito por si; para um novo assunto, crie outro pedido.",
      "Sim. O cancelamento encerra o pedido e não pode ser desfeito por você; para um novo assunto, crie outro pedido.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcClient,
    owner,
  },
  {
    ...base,
    id: "my-kilvora-organizacao",
    category: "funcionalidades",
    question: v(
      "Como funciona a organização no MY KILVORA?",
      "Como funciona a organização no MY KILVORA?",
    ),
    answer: v(
      "Quem cria a organização fica como titular e pode convidar membros. Pode pertencer a várias organizações e mudar a organização activa a qualquer momento.",
      "Quem cria a organização fica como titular e pode convidar membros. Você pode pertencer a várias organizações e trocar a organização ativa a qualquer momento.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcMy,
    owner,
    related: ["my-kilvora-convites", "my-kilvora-visibilidade-membros"],
  },
  {
    ...base,
    id: "my-kilvora-convites",
    category: "utilizacao",
    question: "Como convido um colega para a organização?",
    answer: v(
      "O titular cria o convite com o email do colega. O convite fica disponível no MY KILVORA dessa pessoa, com sessão iniciada nesse email, durante um período limitado; não é enviado nenhum email.",
      "O titular cria o convite com o email do colega. O convite fica disponível no MY KILVORA dessa pessoa, conectada com esse email, por um período limitado; nenhum email é enviado.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcMy,
    owner,
  },
  {
    ...base,
    id: "my-kilvora-visibilidade-membros",
    category: "seguranca",
    question: v(
      "Os membros vêem todos os pedidos da organização?",
      "Os membros veem todos os pedidos da organização?",
    ),
    answer: v(
      "Não. Cada membro vê os pedidos que criou; só com autorização expressa do titular passa a ver todos. A autorização termina se o membro sair ou for removido.",
      "Não. Cada membro vê os pedidos que criou; só com autorização expressa do titular passa a ver todos. A autorização termina se o membro sair ou for removido.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcMy,
    owner,
  },
  {
    ...base,
    id: "my-kilvora-sair-organizacao",
    category: "utilizacao",
    question: "O que acontece se sair de uma organização?",
    answer: v(
      "Deixa de ver os pedidos, serviços e documentos dessa organização e só volta a entrar com um novo convite.",
      "Você deixa de ver os pedidos, serviços e documentos dessa organização e só volta a entrar com um novo convite.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcMy,
    owner,
  },
  {
    ...base,
    id: "my-kilvora-servicos",
    category: "limitacoes",
    question: v(
      "As subscrições mostradas no MY KILVORA são reais?",
      "As assinaturas mostradas no MY KILVORA são reais?",
    ),
    answer: v(
      "Nesta fase, o catálogo e as subscrições são dados de exemplo, sem cobrança nem ligação aos produtos. Os valores reais são confirmados comercialmente.",
      "Nesta fase, o catálogo e as assinaturas são dados de exemplo, sem cobrança nem conexão com os produtos. Os valores reais são confirmados comercialmente.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcMy,
    owner: "Comercial KILVORA GROUP",
    related: ["my-kilvora-ampliacao"],
  },
  {
    ...base,
    id: "my-kilvora-ampliacao",
    category: "licenciamento",
    question: v("Como peço mais capacidade?", "Como solicito mais capacidade?"),
    answer: v(
      "O titular da organização indica a nova capacidade total e a justificação; o pedido de ampliação fica registado como pedido comercial e é analisado pela equipa.",
      "O titular da organização informa a nova capacidade total e a justificativa; a solicitação de ampliação fica registrada como pedido comercial e é analisada pela equipe.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcMy,
    owner: "Comercial KILVORA GROUP",
  },
  {
    ...base,
    id: "my-kilvora-documentos",
    category: "limitacoes",
    question: v(
      "Posso descarregar contratos e facturas no MY KILVORA?",
      "Posso baixar contratos e faturas no MY KILVORA?",
    ),
    answer: v(
      "Ainda não. Os documentos registados pela equipa aparecem na lista, mas os ficheiros só ficam disponíveis quando o armazenamento privado e a validação segura de anexos estiverem prontos. Entretanto, peça uma cópia por pedido comercial.",
      "Ainda não. Os documentos registrados pela equipe aparecem na lista, mas os arquivos só ficam disponíveis quando o armazenamento privado e a validação segura de anexos estiverem prontos. Enquanto isso, peça uma cópia por pedido comercial.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcMy,
    owner,
  },
  {
    ...base,
    id: "my-kilvora-notificacoes",
    category: "funcionalidades",
    question: "Como sei que a equipa respondeu ao meu pedido?",
    answer: v(
      "As respostas da equipa e as mudanças de estado dos pedidos aparecem nas Notificações do MY KILVORA.",
      "As respostas da equipe e as mudanças de status dos pedidos aparecem nas Notificações do MY KILVORA.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcMy,
    owner,
  },
  {
    ...base,
    id: "my-kilvora-acesso-produtos",
    category: "limitacoes",
    question: v(
      "A conta MY KILVORA dá acesso ao Kilvora HCM ou ao Kilvora Core?",
      "A conta MY KILVORA dá acesso ao Kilvora HCM ou ao Kilvora Core?",
    ),
    answer:
      "Não. O MY KILVORA é independente dos produtos e não concede acesso automático ao Kilvora HCM nem ao Kilvora Core.",
    availability: "homologacao",
    status: "publicada",
    source: "Plano Director Website v1.0 §6 (restrições do portal)",
    owner,
  },
  {
    ...base,
    id: "my-kilvora-dados-sensiveis",
    category: "seguranca",
    question: "Que informação não devo incluir nos pedidos?",
    answer: v(
      "Não inclua palavras-passe nem dados de pagamento. Descreva apenas o necessário para a equipa analisar o pedido.",
      "Não inclua senhas nem dados de pagamento. Descreva apenas o necessário para a equipe analisar o pedido.",
    ),
    availability: "homologacao",
    status: "publicada",
    source: srcClient,
    owner: "Segurança e Privacidade",
  },
];

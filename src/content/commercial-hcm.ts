import { type LocalizedText, v } from "./types";

/**
 * Textos da integração comercial Kilvora HCM (WC.INT-HCM): pedido de DEMO, pedido de proposta
 * com simulação, acompanhamento no MY KILVORA, avaliação e consola comercial. pt-AO e pt-BR.
 * DP-INT-01…15 aprovadas; textos originais por fornecer (estado provisório). A integração remota
 * com o ambiente DEMO está bloqueada (O-6, RS-2, RI-8).
 */

type Labels = Readonly<Record<string, LocalizedText>>;

export const wcDemoStatusLabels = {
  pedido: v("Pedido recebido", "Pedido recebido"),
  aprovado: v("Aprovado — a agendar", "Aprovado — a agendar"),
  agendado: v("Agendada", "Agendada"),
  realizado: v("Realizada", "Realizada"),
  recusado: v("Recusado", "Recusado"),
  cancelado: v("Cancelado", "Cancelado"),
} satisfies Labels;

export const wcPeriodLabels = {
  manha: v("Manhã", "Manhã"),
  tarde: v("Tarde", "Tarde"),
  indiferente: v("Indiferente", "Indiferente"),
} satisfies Labels;

export const wcCountryLabels = {
  AO: v("Angola", "Angola"),
  BR: v("Brasil", "Brasil"),
} satisfies Labels;

/** Fuso usado para apresentar o agendamento (a base guarda UTC). */
export const wcZoneLabels = {
  AO: v("hora de Luanda", "horário de Luanda"),
  BR: v("hora de Brasília", "horário de Brasília"),
} satisfies Labels;

export const wcEventLabels = {
  demo_requested: v("Demonstração pedida", "Demonstração solicitada"),
  demo_status_changed: v("Estado da demonstração alterado", "Status da demonstração alterado"),
  demo_rescheduled: v("Demonstração reagendada", "Demonstração reagendada"),
  proposal_requested: v("Proposta pedida com simulação", "Proposta solicitada com simulação"),
  feedback_submitted: v("Avaliação enviada", "Avaliação enviada"),
} satisfies Labels;

export const wcTargetLabels = {
  aprovado: v("Aprovar", "Aprovar"),
  agendado: v("Agendar", "Agendar"),
  realizado: v("Marcar como realizada", "Marcar como realizada"),
  recusado: v("Recusar", "Recusar"),
  cancelado: v("Cancelar", "Cancelar"),
} satisfies Labels;

export const commercialHcm = {
  demo: {
    title: v("Pedir demonstração do Kilvora HCM", "Solicitar demonstração do Kilvora HCM"),
    intro: v(
      "A demonstração decorre num ambiente com dados fictícios. O pedido fica registado na sua organização, com referência e acompanhamento no MY KILVORA.",
      "A demonstração acontece em um ambiente com dados fictícios. O pedido fica registrado na sua organização, com referência e acompanhamento no MY KILVORA.",
    ),
    country: v("País", "País"),
    employees: v("Colaboradores activos", "Colaboradores ativos"),
    employeesHint: v("Número aproximado (1 a 100 000).", "Número aproximado (1 a 100 000)."),
    period: v("Período preferido", "Período preferido"),
    preferredFrom: v("A partir de (opcional)", "A partir de (opcional)"),
    preferredFromHint: v(
      "Data a partir da qual prefere a demonstração (até 180 dias).",
      "Data a partir da qual prefere a demonstração (até 180 dias).",
    ),
    message: v("O que pretende ver (opcional)", "O que deseja ver (opcional)"),
    messageHint: v(
      "Processos e perfis que interessam à sua organização (10 a 2000 caracteres). Se deixar em branco, o pedido segue com o país e o número de colaboradores. Não inclua dados pessoais de colaboradores.",
      "Processos e perfis que interessam à sua organização (10 a 2000 caracteres). Se deixar em branco, o pedido segue com o país e o número de colaboradores. Não inclua dados pessoais de colaboradores.",
    ),
    submit: v("Enviar pedido de demonstração", "Enviar pedido de demonstração"),
    created: v(
      "Pedido de demonstração registado. Acompanhe o estado no pedido.",
      "Pedido de demonstração registrado. Acompanhe o status no pedido.",
    ),
  },
  proposal: {
    title: v("Pedir proposta com a simulação", "Solicitar proposta com a simulação"),
    intro: v(
      "A simulação é recalculada pelo catálogo oficial em vigor e enviada com o pedido. É indicativa: não constitui proposta, cotação nem compromisso de preço.",
      "A simulação é recalculada pelo catálogo oficial em vigor e enviada com o pedido. É indicativa: não constitui proposta, cotação nem compromisso de preço.",
    ),
    invalid: v(
      "Esta simulação não pode ser usada num pedido de proposta (escalão Corporate, migração sob consulta ou opção inválida). Use o pedido comercial normal.",
      "Esta simulação não pode ser usada em um pedido de proposta (faixa Corporate, migração sob consulta ou opção inválida). Use o pedido comercial normal.",
    ),
    message: v("Mensagem para a equipa comercial", "Mensagem para a equipe comercial"),
    messageHint: v("10 a 2000 caracteres.", "10 a 2000 caracteres."),
    submit: v("Enviar pedido de proposta", "Enviar pedido de proposta"),
    created: v(
      "Pedido de proposta registado com a simulação.",
      "Pedido de proposta registrado com a simulação.",
    ),
    fromSimulator: v("Pedir proposta com esta simulação", "Solicitar proposta com esta simulação"),
    generic: v("Abrir pedido comercial", "Abrir pedido comercial"),
  },
  track: {
    title: v("Acompanhamento comercial", "Acompanhamento comercial"),
    demo: v("Demonstração", "Demonstração"),
    status: v("Estado", "Status"),
    scheduledAt: v("Data agendada", "Data agendada"),
    note: v("Nota", "Observação"),
    reason: v("Motivo", "Motivo"),
    environment: v(
      "Ambiente de demonstração com dados fictícios.",
      "Ambiente de demonstração com dados fictícios.",
    ),
    simulation: v("Simulação enviada", "Simulação enviada"),
    catalog: v("Catálogo", "Catálogo"),
    monthly: v("Recorrente mensal", "Recorrente mensal"),
    oneOff: v("Serviços únicos", "Serviços únicos"),
    firstYear: v("Primeiro ano (anual)", "Primeiro ano (anual)"),
    renewal: v("Renovação anual estimada", "Renovação anual estimada"),
    indicative: v(
      "Valores indicativos do catálogo em validação; não constituem proposta.",
      "Valores indicativos do catálogo em validação; não constituem proposta.",
    ),
    history: v("Histórico comercial", "Histórico comercial"),
  },
  feedback: {
    title: v("Avaliação", "Avaliação"),
    intro: v(
      "Avalie de 1 (muito insatisfeito) a 5 (muito satisfeito). A avaliação é enviada uma única vez.",
      "Avalie de 1 (muito insatisfeito) a 5 (muito satisfeito). A avaliação é enviada uma única vez.",
    ),
    product: v("Produto Kilvora HCM", "Produto Kilvora HCM"),
    demo: v("Demonstração", "Demonstração"),
    service: v("Atendimento", "Atendimento"),
    comment: v("Comentário (opcional)", "Comentário (opcional)"),
    submit: v("Enviar avaliação", "Enviar avaliação"),
    sent: v("Avaliação registada. Obrigado.", "Avaliação registrada. Obrigado."),
    done: v("Avaliação enviada", "Avaliação enviada"),
  },
  console: {
    nav: v("Comercial HCM", "Comercial HCM"),
    title: v("Comercial — Kilvora HCM", "Comercial — Kilvora HCM"),
    intro: v(
      "Pedidos de demonstração, propostas com simulação e avaliações. Só administração e gestão comercial com MFA.",
      "Pedidos de demonstração, propostas com simulação e avaliações. Somente administração e gestão comercial com MFA.",
    ),
    filter: v("Filtrar por estado", "Filtrar por status"),
    all: v("Todos", "Todos"),
    none: v("Sem pedidos.", "Sem pedidos."),
    reference: v("Referência", "Referência"),
    organization: v("Organização", "Organização"),
    open: v("Abrir", "Abrir"),
    summary: v("Avaliações", "Avaliações"),
    summaryCount: v("respostas", "respostas"),
    integration: v(
      "Integração com o ambiente DEMO do HCM",
      "Integração com o ambiente DEMO do HCM",
    ),
    integrationBlocked: v(
      "Bloqueada: a ligação remota e qualquer acesso autónomo aguardam O-6, RS-2 e RI-8. O agendamento é registado aqui e a demonstração é conduzida pela equipa.",
      "Bloqueada: a ligação remota e qualquer acesso autônomo aguardam O-6, RS-2 e RI-8. O agendamento é registrado aqui e a demonstração é conduzida pela equipe.",
    ),
    contract: v("Contrato", "Contrato"),
    target: v("Acção", "Ação"),
    reasonHint: v(
      "Obrigatório para recusar, cancelar ou reagendar (3 a 500 caracteres).",
      "Obrigatório para recusar, cancelar ou reagendar (3 a 500 caracteres).",
    ),
    scheduledAt: v(
      "Data e hora (hora local do país da demonstração)",
      "Data e hora (horário local do país da demonstração)",
    ),
    note: v("Nota para o cliente (opcional)", "Observação para o cliente (opcional)"),
    apply: v("Aplicar", "Aplicar"),
    applied: v("Demonstração actualizada.", "Demonstração atualizada."),
    terminal: v("Estado final: sem acções.", "Status final: sem ações."),
    comment: v("Comentário", "Comentário"),
    back: v("Voltar à lista", "Voltar à lista"),
  },
} as const;

import { type LocalizedText, v } from "@/content/types";

/**
 * Tradução de erros da base (SQLSTATE das RPCs/RLS da M1–M5) e do PostgREST para mensagens
 * neutras pt-AO/pt-BR.
 *
 * Regras:
 * - Nunca devolver `message`, `details` ou `hint` originais: só um `kind`, um `reason` de uma
 *   lista fechada e um texto fixo.
 * - `PT404` é sempre «não encontrado» neutro: não distingue «inexistente» de «sem acesso» nem
 *   revela recursos de outras contas.
 * - Códigos desconhecidos dão um erro genérico.
 */

export type PortalErrorKind =
  | "not_found"
  | "conflict"
  | "business_rule"
  | "rate_limited"
  | "invalid_input"
  | "forbidden"
  | "integrity"
  | "session_expired"
  | "unavailable"
  | "unexpected";

/** Motivos específicos conhecidos (mensagens das RPCs não administrativas da M2). */
export type PortalErrorReason =
  | "status_conflict"
  | "ticket_closed"
  | "transition_not_allowed"
  | "reason_required"
  | "evidence_required"
  | "too_many_open_tickets"
  | "invalid_type"
  | "invalid_subject"
  | "invalid_description"
  | "invalid_body"
  | "invalid_reason"
  | "invalid_evidence_ref"
  // Administração (A5)
  | "invalid_operator"
  | "invalid_target"
  | "role_already_active"
  | "self_grant_forbidden"
  | "self_revoke_forbidden"
  | "self_status_change_forbidden"
  | "last_admin"
  | "invalid_email"
  | "already_provisioned"
  | "status_not_supported"
  | "profile_anonymised"
  // Mitigação F2 (M4-BD)
  | "not_eligible"
  | "not_invited"
  | "provisioning_mismatch"
  | "has_activity"
  | "self_action_forbidden"
  | "concurrent_change"
  // MY KILVORA (M5 / KG-G1)
  | "not_a_client"
  | "invalid_name"
  | "invalid_country"
  | "invalid_sector"
  | "too_many_organizations"
  | "invitation_pending"
  | "too_many_invitations"
  | "invitation_closed"
  | "invitation_expired"
  | "account_inactive"
  | "already_member"
  | "titular_cannot_leave"
  | "subscription_inactive"
  | "invalid_quantity"
  | "invalid_justification"
  | "request_pending"
  | "request_decided"
  | "invalid_decision"
  | "invalid_service"
  | "invalid_plan"
  | "invalid_code"
  | "invalid_product"
  | "code_in_use"
  | "team_inactive"
  | "invalid_role"
  | "role_scope_unavailable"
  | "invalid_team_member"
  | "invalid_title"
  | "invalid_category"
  | "invalid_visibility";

export type PortalError = {
  readonly kind: PortalErrorKind;
  readonly reason: PortalErrorReason | null;
  readonly message: LocalizedText;
  readonly retryable: boolean;
};

const KIND_BY_SQLSTATE: Readonly<Record<string, PortalErrorKind>> = {
  PT404: "not_found",
  PT409: "conflict",
  PT422: "business_rule",
  PT429: "rate_limited",
  "22023": "invalid_input",
  "42501": "forbidden",
  "23514": "integrity",
  "23502": "integrity",
};

/** Códigos do PostgREST relevantes; os restantes `PGRST*` caem no genérico. */
const KIND_BY_POSTGREST: Readonly<Record<string, PortalErrorKind>> = {
  PGRST116: "not_found", // `.single()` sem linhas: também neutro
  PGRST301: "session_expired",
  PGRST303: "session_expired",
};

const KIND_MESSAGES: Readonly<Record<PortalErrorKind, LocalizedText>> = {
  not_found: v("Não encontrámos o que procura.", "Não encontramos o que você procura."),
  conflict: v(
    "Esta operação entra em conflito com o estado actual. Actualize a página e tente novamente.",
    "Esta operação entra em conflito com o estado atual. Atualize a página e tente novamente.",
  ),
  business_rule: v(
    "Esta operação não é permitida neste momento.",
    "Esta operação não é permitida neste momento.",
  ),
  rate_limited: v(
    "Fez demasiados pedidos seguidos. Aguarde um pouco e tente novamente.",
    "Você fez muitas solicitações seguidas. Aguarde um pouco e tente novamente.",
  ),
  invalid_input: v(
    "Alguns dados não são válidos. Reveja-os e tente novamente.",
    "Alguns dados não são válidos. Revise-os e tente novamente.",
  ),
  forbidden: v(
    "Não tem permissão para esta operação, ou a sessão terminou.",
    "Você não tem permissão para esta operação, ou a sessão terminou.",
  ),
  integrity: v(
    "Não foi possível concluir a operação com estes dados.",
    "Não foi possível concluir a operação com esses dados.",
  ),
  session_expired: v(
    "A sua sessão expirou. Entre novamente.",
    "Sua sessão expirou. Entre novamente.",
  ),
  unavailable: v(
    "O serviço está temporariamente indisponível. Tente novamente dentro de instantes.",
    "O serviço está temporariamente indisponível. Tente novamente em instantes.",
  ),
  unexpected: v(
    "Ocorreu um erro inesperado. Tente novamente.",
    "Ocorreu um erro inesperado. Tente novamente.",
  ),
};

/** Motivo → código esperado e texto. Só é usado quando o SQLSTATE coincide. */
const REASONS: Readonly<
  Record<PortalErrorReason, { readonly code: string; readonly message: LocalizedText }>
> = {
  status_conflict: {
    code: "PT409",
    message: v(
      "O pedido foi alterado entretanto. Actualize a página e tente novamente.",
      "O pedido foi alterado nesse meio-tempo. Atualize a página e tente novamente.",
    ),
  },
  ticket_closed: {
    code: "PT409",
    message: v("Este pedido já está encerrado.", "Este pedido já está encerrado."),
  },
  transition_not_allowed: {
    code: "PT422",
    message: v(
      "Esta mudança de estado não é permitida.",
      "Esta mudança de status não é permitida.",
    ),
  },
  reason_required: {
    code: "PT422",
    message: v("Indique o motivo.", "Informe o motivo."),
  },
  evidence_required: {
    code: "PT422",
    message: v("Indique a referência da evidência.", "Informe a referência da evidência."),
  },
  too_many_open_tickets: {
    code: "PT429",
    message: v(
      "Atingiu o limite de pedidos em aberto. Aguarde a conclusão de algum antes de criar outro.",
      "Você atingiu o limite de pedidos em aberto. Aguarde a conclusão de algum antes de criar outro.",
    ),
  },
  invalid_type: {
    code: "22023",
    message: v("Escolha o tipo de pedido.", "Escolha o tipo de pedido."),
  },
  invalid_subject: {
    code: "22023",
    message: v(
      "O assunto deve ter entre 3 e 160 caracteres.",
      "O assunto deve ter entre 3 e 160 caracteres.",
    ),
  },
  invalid_description: {
    code: "22023",
    message: v(
      "A descrição deve ter entre 10 e 5000 caracteres.",
      "A descrição deve ter entre 10 e 5000 caracteres.",
    ),
  },
  invalid_body: {
    code: "22023",
    message: v(
      "A mensagem deve ter entre 1 e 5000 caracteres.",
      "A mensagem deve ter entre 1 e 5000 caracteres.",
    ),
  },
  invalid_reason: {
    code: "22023",
    message: v(
      "O motivo pode ter no máximo 1000 caracteres.",
      "O motivo pode ter no máximo 1000 caracteres.",
    ),
  },
  invalid_evidence_ref: {
    code: "22023",
    message: v(
      "A referência da evidência pode ter no máximo 300 caracteres.",
      "A referência da evidência pode ter no máximo 300 caracteres.",
    ),
  },
  invalid_operator: {
    code: "22023",
    message: v(
      "Escolha um operador activo (o requerente não pode ser o operador).",
      "Escolha um operador ativo (o solicitante não pode ser o operador).",
    ),
  },
  invalid_target: {
    code: "22023",
    message: v(
      "O papel só pode ser dado a um perfil interno activo.",
      "O papel só pode ser dado a um perfil interno ativo.",
    ),
  },
  role_already_active: {
    code: "PT409",
    message: v("Este papel já está activo.", "Este papel já está ativo."),
  },
  self_grant_forbidden: {
    code: "42501",
    message: v("Não pode dar papéis a si próprio.", "Você não pode dar papéis a si mesmo."),
  },
  self_revoke_forbidden: {
    code: "42501",
    message: v(
      "Não pode retirar os seus próprios papéis.",
      "Você não pode retirar seus próprios papéis.",
    ),
  },
  self_status_change_forbidden: {
    code: "42501",
    message: v(
      "Não pode alterar o estado do seu próprio perfil.",
      "Você não pode alterar o status do seu próprio perfil.",
    ),
  },
  last_admin: {
    code: "PT409",
    message: v(
      "Tem de existir pelo menos um administrador activo.",
      "Deve existir pelo menos um administrador ativo.",
    ),
  },
  invalid_email: {
    code: "22023",
    message: v("Indique um e-mail válido.", "Informe um e-mail válido."),
  },
  already_provisioned: {
    code: "PT409",
    message: v(
      "Já existe um provisionamento pendente para este e-mail.",
      "Já existe um provisionamento pendente para este e-mail.",
    ),
  },
  status_not_supported: {
    code: "22023",
    message: v("Estado não suportado.", "Status não suportado."),
  },
  profile_anonymised: {
    code: "PT409",
    message: v("Este perfil foi anonimizado.", "Este perfil foi anonimizado."),
  },
  not_eligible: {
    code: "PT422",
    message: v(
      "Só um cliente SUSPENSO, registado há menos de 24 horas, pode ser corrigido.",
      "Só um cliente SUSPENSO, registrado há menos de 24 horas, pode ser corrigido.",
    ),
  },
  not_invited: {
    code: "PT422",
    message: v(
      "Este registo não foi feito por convite: não é um caso F2.",
      "Este registro não foi feito por convite: não é um caso F2.",
    ),
  },
  provisioning_mismatch: {
    code: "PT422",
    message: v(
      "O provisionamento indicado não corresponde (tem de ser seu, não consumido e anterior ao registo, até 7 dias).",
      "O provisionamento informado não corresponde (deve ser seu, não consumido e anterior ao registro, até 7 dias).",
    ),
  },
  has_activity: {
    code: "PT409",
    message: v(
      "O registo já tem actividade ou outros membros e não pode ser removido.",
      "O registro já tem atividade ou outros membros e não pode ser removido.",
    ),
  },
  self_action_forbidden: {
    code: "42501",
    message: v(
      "Não pode aplicar esta operação a si próprio.",
      "Você não pode aplicar esta operação a si mesmo.",
    ),
  },
  concurrent_change: {
    code: "PT409",
    message: v(
      "O registo foi alterado entretanto. Actualize a página e tente novamente.",
      "O registro foi alterado nesse meio-tempo. Atualize a página e tente novamente.",
    ),
  },
  not_a_client: {
    code: "42501",
    message: v(
      "Esta área é exclusiva de clientes activos.",
      "Esta área é exclusiva de clientes ativos.",
    ),
  },
  invalid_name: {
    code: "22023",
    message: v(
      "O nome deve ter entre 2 e 160 caracteres.",
      "O nome deve ter entre 2 e 160 caracteres.",
    ),
  },
  invalid_country: {
    code: "22023",
    message: v(
      "Use o código de 2 letras do país (por exemplo, AO).",
      "Use o código de 2 letras do país (por exemplo, BR).",
    ),
  },
  invalid_sector: {
    code: "22023",
    message: v(
      "O sector deve ter no máximo 80 caracteres.",
      "O setor deve ter no máximo 80 caracteres.",
    ),
  },
  too_many_organizations: {
    code: "PT429",
    message: v(
      "Atingiu o limite de organizações. Tente novamente mais tarde.",
      "Você atingiu o limite de organizações. Tente novamente mais tarde.",
    ),
  },
  invitation_pending: {
    code: "PT409",
    message: v(
      "Já existe um convite pendente para este e-mail.",
      "Já existe um convite pendente para este e-mail.",
    ),
  },
  too_many_invitations: {
    code: "PT429",
    message: v(
      "Atingiu o limite de convites. Revogue convites pendentes ou tente mais tarde.",
      "Você atingiu o limite de convites. Revogue convites pendentes ou tente mais tarde.",
    ),
  },
  invitation_closed: {
    code: "PT409",
    message: v("Este convite já foi encerrado.", "Este convite já foi encerrado."),
  },
  invitation_expired: {
    code: "PT409",
    message: v(
      "Este convite expirou. Peça um novo convite ao titular.",
      "Este convite expirou. Peça um novo convite ao titular.",
    ),
  },
  account_inactive: {
    code: "PT422",
    message: v("Esta organização não está activa.", "Esta organização não está ativa."),
  },
  already_member: {
    code: "PT409",
    message: v("Já é membro desta organização.", "Você já é membro desta organização."),
  },
  titular_cannot_leave: {
    code: "PT409",
    message: v(
      "O titular não pode sair nem ser removido da organização.",
      "O titular não pode sair nem ser removido da organização.",
    ),
  },
  subscription_inactive: {
    code: "PT422",
    message: v(
      "Só é possível pedir ampliação de subscrições activas.",
      "Só é possível pedir ampliação de assinaturas ativas.",
    ),
  },
  invalid_quantity: {
    code: "22023",
    message: v(
      "Indique uma quantidade válida (superior à actual).",
      "Informe uma quantidade válida (superior à atual).",
    ),
  },
  invalid_justification: {
    code: "22023",
    message: v(
      "A justificação deve ter entre 10 e 1000 caracteres.",
      "A justificativa deve ter entre 10 e 1000 caracteres.",
    ),
  },
  request_pending: {
    code: "PT409",
    message: v(
      "Já existe um pedido de ampliação pendente para esta subscrição.",
      "Já existe um pedido de ampliação pendente para esta assinatura.",
    ),
  },
  request_decided: {
    code: "PT409",
    message: v("Este pedido já foi decidido.", "Este pedido já foi decidido."),
  },
  invalid_decision: {
    code: "22023",
    message: v("Escolha aprovar ou recusar.", "Escolha aprovar ou recusar."),
  },
  invalid_service: {
    code: "22023",
    message: v("Escolha um serviço do catálogo.", "Escolha um serviço do catálogo."),
  },
  invalid_plan: {
    code: "22023",
    message: v(
      "O plano deve ter entre 1 e 80 caracteres.",
      "O plano deve ter entre 1 e 80 caracteres.",
    ),
  },
  invalid_code: {
    code: "22023",
    message: v(
      "O código deve começar por uma letra e usar só minúsculas, números e hífenes (2–40).",
      "O código deve começar com uma letra e usar só minúsculas, números e hífens (2–40).",
    ),
  },
  invalid_product: {
    code: "22023",
    message: v("Escolha um produto válido.", "Escolha um produto válido."),
  },
  code_in_use: {
    code: "PT409",
    message: v("Este código já está em uso.", "Este código já está em uso."),
  },
  team_inactive: {
    code: "PT422",
    message: v("Esta equipa está inactiva.", "Esta equipe está inativa."),
  },
  invalid_role: {
    code: "22023",
    message: v("Escolha um papel do catálogo.", "Escolha um papel do catálogo."),
  },
  role_scope_unavailable: {
    code: "PT422",
    message: v(
      "Os papéis de parceiro só ficam disponíveis com o Partner Portal (G3).",
      "Os papéis de parceiro só ficam disponíveis com o Partner Portal (G3).",
    ),
  },
  invalid_team_member: {
    code: "22023",
    message: v(
      "O utilizador tem de pertencer à equipa indicada.",
      "O usuário deve pertencer à equipe informada.",
    ),
  },
  invalid_title: {
    code: "22023",
    message: v(
      "O título deve ter entre 3 e 160 caracteres.",
      "O título deve ter entre 3 e 160 caracteres.",
    ),
  },
  invalid_category: {
    code: "22023",
    message: v("Escolha uma categoria válida.", "Escolha uma categoria válida."),
  },
  invalid_visibility: {
    code: "22023",
    message: v("Escolha uma visibilidade válida.", "Escolha uma visibilidade válida."),
  },
};

const RETRYABLE: ReadonlySet<PortalErrorKind> = new Set([
  "rate_limited",
  "unavailable",
  "conflict",
]);

function build(kind: PortalErrorKind, reason: PortalErrorReason | null = null): PortalError {
  return {
    kind,
    reason,
    message: reason ? REASONS[reason].message : KIND_MESSAGES[kind],
    retryable: RETRYABLE.has(kind),
  };
}

function readString(source: object, key: string): string | null {
  const value = (source as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

function isNetworkFailure(error: object): boolean {
  if (error instanceof TypeError) return true; // `fetch` falhado
  const name = readString(error, "name");
  return name === "AbortError" || name === "TimeoutError";
}

/** Converte qualquer erro (PostgrestError, erro de rede, desconhecido) num `PortalError`. */
export function mapPortalError(error: unknown): PortalError {
  if (!error || typeof error !== "object") return build("unexpected");
  if (isNetworkFailure(error)) return build("unavailable");

  const code = readString(error, "code");
  if (!code) return build("unexpected");

  const postgrestKind = KIND_BY_POSTGREST[code];
  if (postgrestKind) return build(postgrestKind);

  const kind = KIND_BY_SQLSTATE[code];
  if (!kind) return build("unexpected");

  // O `message` da base só é usado como chave numa lista fechada; nunca é devolvido.
  const raw = readString(error, "message");
  if (raw && Object.hasOwn(REASONS, raw)) {
    const reason = raw as PortalErrorReason;
    if (REASONS[reason].code === code) return build(kind, reason);
  }
  return build(kind);
}

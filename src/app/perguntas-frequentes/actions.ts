"use server";

import { site } from "@/config/site";
import { resolve, type Text } from "@/content/types";
import { webPremium } from "@/content/web-premium";
import { voteFaq } from "@/services/web/premium";

const t = (value: Text) => resolve(value, site.locale) as string;

/**
 * Utilidade de uma resposta da FAQ. Só utilizadores autenticados (a RPC `web_faq_vote` exige
 * sessão; um voto por pergunta, alterável). Sem sessão ou com o portal desligado, devolve o
 * convite para entrar — nunca regista votos anónimos (C9/F2).
 */
export async function voteFaqAction(key: string, useful: boolean): Promise<string> {
  if (
    typeof key !== "string" ||
    !/^[a-z0-9][a-z0-9-]{2,79}$/.test(key) ||
    typeof useful !== "boolean"
  )
    return t(webPremium.faq.voteSignIn);
  const outcome = await voteFaq(key, useful);
  return outcome.ok ? webPremium.faq.thanks : t(webPremium.faq.voteSignIn);
}

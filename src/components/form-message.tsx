import { cx } from "@/lib/cx";

import { CheckIcon, CloseIcon } from "./icons";

type FormMessageProps = {
  tone: "error" | "success";
  message: string;
  id?: string;
};

/**
 * Mensagem de formulário anunciada aos leitores de ecrã: erros com `role="alert"`,
 * confirmações com `role="status"` (educada). Ícone e filete lateral reforçam o estado sem
 * depender só da cor (UX-PREMIUM).
 */
export function FormMessage({ tone, message, id }: FormMessageProps) {
  const error = tone === "error";
  const Icon = error ? CloseIcon : CheckIcon;
  return (
    <p
      id={id}
      role={error ? "alert" : "status"}
      className={cx(
        "flex items-start gap-3 rounded-lg border border-l-4 px-4 py-3 text-sm",
        error ? "border-danger bg-danger/10" : "border-success bg-success/10",
      )}
    >
      <Icon className={cx("mt-0.5 size-4 shrink-0", error ? "text-danger" : "text-success")} />
      <span>{message}</span>
    </p>
  );
}

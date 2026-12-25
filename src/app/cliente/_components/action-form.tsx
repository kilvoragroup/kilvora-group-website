"use client";

import { useActionState } from "react";

import { buttonClasses } from "@/components/button";
import { cx } from "@/lib/cx";

import { type PortalFormState, PORTAL_IDLE } from "../_lib/portal-form-state";
import { Described, Message, TextArea, controlClasses, errorsOf, valuesOf } from "./portal-forms";

/**
 * Formulário genérico MY KILVORA (KG-G1): recebe uma Server Action e uma especificação de campos
 * com textos já resolvidos. Toda a validação e autorização acontecem no servidor (Action → DAL →
 * serviço → RPC da M5); aqui só se apresenta o estado devolvido, com rótulos, dicas e erros
 * ligados por `aria-describedby`.
 */

type ServerAction = (previous: PortalFormState, formData: FormData) => Promise<PortalFormState>;

export type FieldSpec =
  | {
      readonly kind: "text" | "email" | "number" | "date" | "datetime-local";
      readonly name: string;
      readonly label: string;
      readonly hint?: string;
      readonly maxLength?: number;
      readonly required?: boolean;
      readonly defaultValue?: string;
      readonly min?: number;
      readonly max?: number;
      readonly autoComplete?: string;
    }
  | {
      readonly kind: "textarea";
      readonly name: string;
      readonly label: string;
      readonly hint?: string;
      readonly maxLength: number;
      readonly required?: boolean;
      readonly rows?: number;
      readonly defaultValue?: string;
    }
  | {
      readonly kind: "select";
      readonly name: string;
      readonly label: string;
      readonly hint?: string;
      readonly options: readonly { readonly value: string; readonly label: string }[];
      readonly defaultValue?: string;
    }
  | {
      /** Consentimentos e opções sim/não: o valor enviado é `on` quando marcado. */
      readonly kind: "checkbox";
      readonly name: string;
      readonly label: string;
      readonly hint?: string;
      readonly required?: boolean;
      readonly defaultChecked?: boolean;
    };

export function ActionForm({
  id,
  action: serverAction,
  fields = [],
  hidden = {},
  submit,
  sending,
  variant = "primary",
  inline = false,
}: {
  id: string;
  action: ServerAction;
  fields?: readonly FieldSpec[];
  hidden?: Readonly<Record<string, string>>;
  submit: string;
  sending: string;
  variant?: "primary" | "outline";
  inline?: boolean;
}) {
  const [state, action, pending] = useActionState(serverAction, PORTAL_IDLE);
  const errors = errorsOf(state);
  const sent = valuesOf(state);
  const messageId = `${id}-estado`;

  return (
    <form
      action={action}
      noValidate
      data-testid={id}
      aria-describedby={messageId}
      className={inline ? "flex flex-wrap items-end gap-3" : "grid gap-4"}
    >
      {!inline && <Message state={state} id={messageId} />}
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {fields.map((field) => {
        const fieldId = `${id}-${field.name}`;
        const error = errors[field.name];
        if (field.kind === "textarea") {
          return (
            <TextArea
              key={field.name}
              id={fieldId}
              name={field.name}
              label={field.label}
              hint={field.hint}
              error={error}
              defaultValue={sent[field.name] ?? field.defaultValue}
              maxLength={field.maxLength}
              rows={field.rows ?? 4}
              required={field.required}
            />
          );
        }
        if (field.kind === "checkbox") {
          const hintId = field.hint ? `${fieldId}-dica` : undefined;
          const errorId = error ? `${fieldId}-erro` : undefined;
          return (
            <div key={field.name} className="grid gap-1">
              <label htmlFor={fieldId} className="flex items-start gap-3 text-sm">
                <input
                  id={fieldId}
                  name={field.name}
                  type="checkbox"
                  required={field.required}
                  aria-required={field.required || undefined}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
                  defaultChecked={
                    state.status === "error" ? sent[field.name] === "on" : field.defaultChecked
                  }
                  className="accent-primary mt-1 size-4 shrink-0"
                />
                <span>{field.label}</span>
              </label>
              {field.hint && (
                <p id={hintId} className="text-muted-foreground ml-7 text-xs">
                  {field.hint}
                </p>
              )}
              {error && (
                <p id={errorId} className="text-danger ml-7 text-xs">
                  {error}
                </p>
              )}
            </div>
          );
        }
        if (field.kind === "select") {
          return (
            <Described
              key={field.name}
              id={fieldId}
              label={field.label}
              hint={field.hint}
              error={error}
            >
              {(describedBy) => (
                <select
                  id={fieldId}
                  name={field.name}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy}
                  defaultValue={sent[field.name] ?? field.defaultValue}
                  className={cx(controlClasses(error), "h-11")}
                >
                  {field.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            </Described>
          );
        }
        return (
          <Described
            key={field.name}
            id={fieldId}
            label={field.label}
            hint={field.hint}
            error={error}
          >
            {(describedBy) => (
              <input
                id={fieldId}
                name={field.name}
                type={field.kind}
                inputMode={field.kind === "number" ? "numeric" : undefined}
                min={field.min}
                max={field.max}
                autoComplete={field.autoComplete ?? "off"}
                required={field.required}
                aria-required={field.required || undefined}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
                defaultValue={sent[field.name] ?? field.defaultValue}
                maxLength={field.maxLength}
                className={cx(controlClasses(error), "h-11")}
              />
            )}
          </Described>
        );
      })}
      <div className={inline ? "grid gap-1" : undefined}>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className={buttonClasses(variant, inline ? "sm" : "md")}
        >
          {pending ? sending : submit}
        </button>
        {inline && state.status !== "idle" && (
          <span
            id={messageId}
            role={state.status === "error" ? "alert" : "status"}
            className={cx("text-xs", state.status === "error" ? "text-danger" : "text-success")}
          >
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}

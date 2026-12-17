"use client";

import { useActionState } from "react";

import {
  Described,
  Message,
  Submit,
  TextArea,
  controlClasses,
  errorsOf,
  valuesOf,
} from "../../../cliente/_components/portal-forms";
import { type PortalFormState, PORTAL_IDLE } from "../../../cliente/_lib/portal-form-state";

type Option = { readonly value: string; readonly label: string };

/**
 * Criação de material ou curso (PP06). Produtos em caixas de verificação (nenhum = todos).
 * Validação e autorização no servidor (Action → DAL → RPC `pb_admin_material_create`).
 */
export function MaterialForm({
  action: serverAction,
  text,
  kinds,
  audiences,
  products,
}: {
  action: (previous: PortalFormState, formData: FormData) => Promise<PortalFormState>;
  text: {
    kind: string;
    title: string;
    summary: string;
    url: string;
    products: string;
    audience: string;
    passPct: string;
    submit: string;
    sending: string;
  };
  kinds: readonly Option[];
  audiences: readonly Option[];
  products: readonly Option[];
}) {
  const [state, action, pending] = useActionState(serverAction, PORTAL_IDLE);
  const errors = errorsOf(state);
  const sent = valuesOf(state);
  const select = (id: string, name: string, label: string, options: readonly Option[]) => (
    <Described id={id} label={label} error={errors[name]}>
      {(describedBy) => (
        <select
          id={id}
          name={name}
          defaultValue={sent[name]}
          aria-describedby={describedBy}
          aria-invalid={errors[name] ? true : undefined}
          className={controlClasses(errors[name])}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Described>
  );
  const input = (id: string, name: string, label: string, maxLength: number) => (
    <Described id={id} label={label} error={errors[name]}>
      {(describedBy) => (
        <input
          id={id}
          name={name}
          type="text"
          maxLength={maxLength}
          defaultValue={sent[name]}
          aria-describedby={describedBy}
          aria-invalid={errors[name] ? true : undefined}
          className={controlClasses(errors[name])}
        />
      )}
    </Described>
  );

  return (
    <form
      action={action}
      noValidate
      className="grid gap-4"
      data-testid="pb-material-form"
      aria-describedby="pb-material-estado"
    >
      <Message state={state} id="pb-material-estado" />
      {select("pb-material-tipo", "kind", text.kind, kinds)}
      {input("pb-material-titulo", "title", text.title, 160)}
      <TextArea
        id="pb-material-resumo"
        name="summary"
        label={text.summary}
        maxLength={1000}
        rows={3}
        defaultValue={sent.summary}
        error={errors.summary}
      />
      {input("pb-material-url", "url", text.url, 500)}
      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold">{text.products}</legend>
        <div className="flex flex-wrap gap-4">
          {products.map((p) => (
            <label key={p.value} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="products" value={p.value} />
              {p.label}
            </label>
          ))}
        </div>
        {errors.products && <p className="text-danger text-sm">{errors.products}</p>}
      </fieldset>
      {select("pb-material-perfil", "audience", text.audience, audiences)}
      {input("pb-material-nota", "passPct", text.passPct, 3)}
      <div>
        <Submit label={text.submit} pendingLabel={text.sending} pending={pending} />
      </div>
    </form>
  );
}

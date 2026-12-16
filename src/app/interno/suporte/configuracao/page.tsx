import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { portalAuth } from "@/content/portal-auth";
import { sdProductLabels, sdTierLabels, sdUnitLabels, support } from "@/content/support";
import { SD_PRIORITIES, SD_PRODUCTS, SD_TIERS, SD_UNITS } from "@/domain/portal/support";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { getSupportConfiguration } from "@/services/portal/support-agent";

import { type FieldSpec, ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import { supportPaths } from "../../_lib/paths";
import {
  accountSupportAction,
  addHolidayAction,
  publishPolicyAction,
  removeHolidayAction,
  serviceConfigAction,
} from "../../support-actions";

export const metadata: Metadata = { title: t(support.config.title) };

type Labels = Readonly<Record<string, Parameters<typeof t>[0]>>;
const options = (list: readonly string[], labels: Labels) =>
  list.map((value) => ({ value, label: t(labels[value] ?? value) }));

/**
 * Configuração do suporte (KG-G2): catálogo, políticas SLA versionadas, calendários AO/BR com
 * feriados (remoção lógica) e nível contratual por organização. Só sd_admin ou admin (a base
 * responde PT404 neutro aos restantes). Tudo auditado; nada altera pedidos já abertos.
 */
export default function SupportConfigurationPage() {
  const cfg = support.config;
  return (
    <ConsoleShell title={t(cfg.title)} intro={t(cfg.intro)}>
      <Suspense fallback={<Loading />}>
        <SupportConfiguration />
      </Suspense>
    </ConsoleShell>
  );
}

const card = "border-border grid gap-4 rounded-xl border p-6";

async function SupportConfiguration() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const result = await getSupportConfiguration();
  const cfg = support.config;
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  if (!result.value) return <FormMessage tone="error" message={t(cfg.noAccess)} />;
  const { services, policies, calendars, accounts, teams } = result.value;
  const sending = t(portalAuth.common.sending);
  const unitOptions = options(SD_UNITS, sdUnitLabels);
  const calendarOptions = calendars.map((c) => ({ value: c.code, label: c.name }));
  const teamOptions = [
    { value: "", label: t(cfg.noTeam) },
    ...teams.map((team) => ({ value: team.id, label: team.name })),
  ];
  const serviceFields = (s?: (typeof services)[number]): FieldSpec[] => [
    {
      kind: "text",
      name: "code",
      label: t(cfg.code),
      maxLength: 40,
      required: true,
      defaultValue: s?.code,
    },
    {
      kind: "select",
      name: "product",
      label: t(support.common.product),
      defaultValue: s?.product,
      options: options(SD_PRODUCTS, sdProductLabels),
    },
    {
      kind: "text",
      name: "name",
      label: t(cfg.name),
      maxLength: 120,
      required: true,
      defaultValue: s?.name,
    },
    {
      kind: "text",
      name: "description",
      label: t(cfg.description),
      maxLength: 500,
      required: true,
      defaultValue: s?.description,
    },
    {
      kind: "select",
      name: "defaultTeamId",
      label: t(cfg.defaultTeam),
      defaultValue: s?.defaultTeamId ?? "",
      options: teamOptions,
    },
    {
      kind: "select",
      name: "active",
      label: t(cfg.active),
      defaultValue: s ? String(s.active) : "true",
      options: [
        { value: "true", label: t(cfg.active) },
        { value: "false", label: t(cfg.inactive) },
      ],
    },
  ];
  const current = (tier: string) => policies.filter((p) => p.tier === tier && p.isCurrent);

  return (
    <div className="grid max-w-5xl gap-8">
      <section aria-labelledby="cfg-servicos" className={card}>
        <h2 id="cfg-servicos" className="text-lg font-semibold">
          {t(cfg.servicesTitle)}
        </h2>
        <ul className="grid gap-3">
          {services.map((s) => (
            <li key={s.code} className="border-border grid gap-2 rounded-lg border p-4">
              <p className="text-sm">
                <span className="font-semibold">{s.name}</span>{" "}
                <span className="text-muted-foreground font-mono text-xs">{s.code}</span> ·{" "}
                {s.teamName ?? t(cfg.noTeam)} · {s.active ? t(cfg.active) : t(cfg.inactive)}
              </p>
              <details>
                <summary className="text-primary cursor-pointer text-sm font-semibold">
                  {t(cfg.serviceSave)}
                </summary>
                <ActionForm
                  id={`cfg-servico-${s.code}`}
                  action={serviceConfigAction}
                  submit={t(cfg.serviceSave)}
                  sending={sending}
                  fields={serviceFields(s)}
                />
              </details>
            </li>
          ))}
        </ul>
        <details>
          <summary className="text-primary cursor-pointer text-sm font-semibold">
            + {t(cfg.serviceSave)}
          </summary>
          <ActionForm
            id="cfg-servico-novo"
            action={serviceConfigAction}
            submit={t(cfg.serviceSave)}
            sending={sending}
            fields={serviceFields()}
          />
        </details>
      </section>

      <section aria-labelledby="cfg-sla" className={card}>
        <h2 id="cfg-sla" className="text-lg font-semibold">
          {t(cfg.policiesTitle)}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="cfg-politicas">
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t(support.agent.tier)}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t(support.common.priority)}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t(cfg.firstResponse)}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t(cfg.resolution)}
                </th>
                <th scope="col" className="py-2 font-medium">
                  {t(cfg.pause)}
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {SD_TIERS.flatMap((tier) =>
                current(tier).map((p) => (
                  <tr key={`${p.policyId}-${p.priority}`}>
                    <td className="py-2 pr-4">
                      {t(sdTierLabels[tier])} v{p.version} ({t(cfg.current)})
                    </td>
                    <td className="py-2 pr-4">{p.priority}</td>
                    <td className="py-2 pr-4">
                      {p.frAmount}{" "}
                      {t(sdUnitLabels[p.frUnit as keyof typeof sdUnitLabels] ?? p.frUnit)}
                    </td>
                    <td className="py-2 pr-4">
                      {p.resAmount === null
                        ? t(cfg.notDefined)
                        : `${p.resAmount} ${t(sdUnitLabels[p.resUnit as keyof typeof sdUnitLabels] ?? p.resUnit ?? "")}`}
                    </td>
                    <td className="py-2">{p.pause ? t(cfg.yes) : t(cfg.no)}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
        <details>
          <summary className="text-primary cursor-pointer text-sm font-semibold">
            {t(cfg.publishTitle)}
          </summary>
          <p className="text-muted-foreground my-3 text-sm">{t(cfg.publishHint)}</p>
          <ActionForm
            id="cfg-publicar"
            action={publishPolicyAction}
            submit={t(cfg.publishSubmit)}
            sending={sending}
            fields={[
              {
                kind: "select",
                name: "tier",
                label: t(support.agent.tier),
                options: options(SD_TIERS, sdTierLabels),
              },
              ...SD_PRIORITIES.flatMap((p): FieldSpec[] => [
                {
                  kind: "number",
                  name: `${p}_fr_amount`,
                  label: `${p} · ${t(cfg.firstResponse)} · ${t(cfg.amount)}`,
                  min: 1,
                  max: 1000,
                  required: true,
                },
                {
                  kind: "select",
                  name: `${p}_fr_unit`,
                  label: `${p} · ${t(cfg.firstResponse)} · ${t(cfg.unit)}`,
                  options: unitOptions,
                },
                {
                  kind: "number",
                  name: `${p}_res_amount`,
                  label: `${p} · ${t(cfg.resolution)} · ${t(cfg.amount)}`,
                  min: 1,
                  max: 1000,
                },
                {
                  kind: "select",
                  name: `${p}_res_unit`,
                  label: `${p} · ${t(cfg.resolution)} · ${t(cfg.unit)}`,
                  options: unitOptions,
                },
              ]),
              {
                kind: "select",
                name: "pause",
                label: t(cfg.pause),
                defaultValue: "false",
                options: [
                  { value: "false", label: t(cfg.no) },
                  { value: "true", label: t(cfg.yes) },
                ],
              },
              { kind: "text", name: "note", label: t(cfg.note), maxLength: 500 },
            ]}
          />
        </details>
      </section>

      <section aria-labelledby="cfg-calendarios" className={card}>
        <h2 id="cfg-calendarios" className="text-lg font-semibold">
          {t(cfg.calendarsTitle)}
        </h2>
        {calendars.map((c) => (
          <div key={c.code} className="border-border grid gap-3 rounded-lg border p-4">
            <p className="text-sm">
              <span className="font-semibold">{c.name}</span> · {c.timezone} · {t(cfg.hours)}:{" "}
              {c.workStart}–{c.workEnd}
            </p>
            <ul className="grid gap-1 text-sm" data-testid={`cfg-feriados-${c.code}`}>
              {c.holidays.map((h) => (
                <li key={h.day} className="flex flex-wrap items-center gap-3">
                  <span className="font-mono">{h.day}</span> {h.name}
                  <ActionForm
                    id={`cfg-retirar-${c.code}-${h.day}`}
                    action={removeHolidayAction}
                    hidden={{ calendar: c.code, day: h.day }}
                    submit={t(cfg.removeHoliday)}
                    sending={sending}
                    variant="outline"
                    inline
                  />
                </li>
              ))}
            </ul>
            <ActionForm
              id={`cfg-feriado-${c.code}`}
              action={addHolidayAction}
              hidden={{ calendar: c.code }}
              submit={t(cfg.addHoliday)}
              sending={sending}
              variant="outline"
              fields={[
                { kind: "date", name: "day", label: t(cfg.day), required: true },
                {
                  kind: "text",
                  name: "name",
                  label: t(cfg.holidayName),
                  maxLength: 80,
                  required: true,
                },
              ]}
            />
          </div>
        ))}
      </section>

      <section aria-labelledby="cfg-contas" className={card}>
        <h2 id="cfg-contas" className="text-lg font-semibold">
          {t(cfg.accountsTitle)}
        </h2>
        <ul className="grid gap-3">
          {accounts.map((account) => (
            <li key={account.accountId} className="border-border grid gap-2 rounded-lg border p-4">
              <p className="text-sm">
                <span className="font-semibold">{account.accountName}</span> ·{" "}
                {t(sdTierLabels[account.tier as keyof typeof sdTierLabels] ?? account.tier)} ·{" "}
                {account.calendarCode} ({account.configured ? t(cfg.explicit) : t(cfg.inherited)})
              </p>
              <ActionForm
                id={`cfg-conta-${account.accountId}`}
                action={accountSupportAction}
                hidden={{ accountId: account.accountId }}
                submit={t(cfg.accountSave)}
                sending={sending}
                inline
                fields={[
                  {
                    kind: "select",
                    name: "tier",
                    label: t(support.agent.tier),
                    defaultValue: account.tier,
                    options: options(SD_TIERS, sdTierLabels),
                  },
                  {
                    kind: "select",
                    name: "calendar",
                    label: t(support.agent.calendar),
                    defaultValue: account.calendarCode,
                    options: calendarOptions,
                  },
                ]}
              />
            </li>
          ))}
        </ul>
      </section>

      <Link
        href={supportPaths.queue}
        className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
      >
        {t(support.common.back)}
      </Link>
    </div>
  );
}

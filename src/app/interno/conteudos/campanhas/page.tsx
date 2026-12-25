import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CampaignCard } from "@/components/campaign-slot";
import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { portalAuth } from "@/content/portal-auth";
import {
  campaignMarketLabels,
  campaignPositionLabels,
  productLabels,
  webPremium,
} from "@/content/web-premium";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { adminCampaigns, campaignStats } from "@/services/web/premium";
import type { AdminCampaign } from "@/services/web/types";

import { ActionForm, type FieldSpec } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import { saveCampaignAction } from "../../web-actions";
import {
  ContentNav,
  card,
  luandaDate,
  mediaKeyOptions,
  opt,
  productOptions,
  recordOptions,
  utcToLuandaLocal,
} from "../_components/parts";

export const metadata: Metadata = { title: webPremium.admin.sections.campaigns };

/**
 * Gestor de campanhas: criação, edição, datas (hora de Luanda), prioridade, activação e
 * pré-visualização com o mesmo cartão do website. Só ligações internas ou https; sem
 * rastreadores nem reprodução automática.
 */
export default function CampaignsAdminPage() {
  const a = webPremium.admin;
  return (
    <ConsoleShell title={a.sections.campaigns} intro={t(a.hubIntro)}>
      <Suspense fallback={<Loading />}>
        <Campaigns />
      </Suspense>
    </ConsoleShell>
  );
}

function fields(c: AdminCampaign | null): FieldSpec[] {
  const f = webPremium.admin.fields;
  const o = webPremium.admin.options;
  return [
    {
      kind: "text",
      name: "title",
      label: t(f.title),
      maxLength: 120,
      required: true,
      defaultValue: c?.title,
    },
    {
      kind: "textarea",
      name: "body",
      label: f.body,
      maxLength: 300,
      rows: 2,
      defaultValue: c?.body ?? undefined,
    },
    {
      kind: "text",
      name: "cta_label",
      label: t(f.cta),
      maxLength: 40,
      defaultValue: c?.ctaLabel ?? undefined,
    },
    {
      kind: "text",
      name: "link_url",
      label: t(f.link),
      maxLength: 300,
      defaultValue: c?.linkUrl ?? undefined,
    },
    {
      kind: "select",
      name: "media_key",
      label: f.mediaKey,
      options: mediaKeyOptions(),
      defaultValue: c?.mediaKey ?? "",
    },
    {
      kind: "select",
      name: "position",
      label: t(f.position),
      options: recordOptions(campaignPositionLabels),
      defaultValue: c?.position,
    },
    {
      kind: "select",
      name: "product",
      label: f.product,
      options: productOptions(true),
      defaultValue: c?.product ?? "",
    },
    {
      kind: "select",
      name: "market",
      label: f.market,
      options: recordOptions(campaignMarketLabels),
      defaultValue: c?.market ?? "todos",
    },
    {
      kind: "datetime-local",
      name: "starts_at",
      label: t(f.starts),
      required: true,
      defaultValue: c ? utcToLuandaLocal(c.startsAt) : undefined,
    },
    {
      kind: "datetime-local",
      name: "ends_at",
      label: f.ends,
      required: true,
      defaultValue: c ? utcToLuandaLocal(c.endsAt) : undefined,
    },
    {
      kind: "number",
      name: "priority",
      label: f.priority,
      min: 0,
      max: 100,
      defaultValue: String(c?.priority ?? 50),
    },
    {
      kind: "select",
      name: "sponsor_kind",
      label: t(f.sponsorKind),
      options: [opt("propria", o.propria), opt("parceiro", o.parceiro)],
      defaultValue: c?.sponsorKind ?? "propria",
    },
    {
      kind: "text",
      name: "sponsor_label",
      label: t(f.sponsorLabel),
      maxLength: 80,
      defaultValue: c?.sponsorLabel ?? undefined,
    },
    { kind: "checkbox", name: "active", label: t(f.active), defaultChecked: c?.active ?? false },
  ];
}

async function Campaigns() {
  if (!isPortalEnabled()) notFound();
  await requireConsoleStaff();
  const [result, statsResult] = await Promise.all([adminCampaigns(), campaignStats(30)]);
  if (!result.ok) {
    if (result.error.kind === "not_found") notFound();
    return <FormMessage tone="error" message={t(result.error.message)} />;
  }
  const a = webPremium.admin;
  const sending = t(portalAuth.common.sending);
  const stats = new Map((statsResult.ok ? statsResult.value : []).map((s) => [s.id, s]));
  return (
    <div className="grid max-w-5xl gap-6">
      <ContentNav current="campaigns" />
      <p className="text-muted-foreground text-sm">{t(a.m.impressions)}</p>
      <details className={card}>
        <summary className="cursor-pointer font-semibold">{a.newItem}</summary>
        <ActionForm
          id="campanha-nova"
          action={saveCampaignAction}
          submit={a.create}
          sending={sending}
          fields={fields(null)}
        />
      </details>
      {result.value.length === 0 ? (
        <p className="text-muted-foreground">{t(a.empty)}</p>
      ) : (
        <ul className="grid gap-4" data-testid="admin-campaigns">
          {result.value.map((c) => (
            <li key={c.id} className={card}>
              <p className="text-muted-foreground text-xs">
                {t(campaignPositionLabels[c.position])} ·{" "}
                {c.product ? productLabels[c.product] : a.all} · {t(campaignMarketLabels[c.market])}{" "}
                · {luandaDate(c.startsAt)} → {luandaDate(c.endsAt)} · {c.priority} ·{" "}
                <strong>{t(c.live ? a.live : a.notLive)}</strong>
              </p>
              <p className="text-sm" data-testid="campaign-stats">
                {t(a.m.campaignImpressions)}: <strong>{stats.get(c.id)?.impressions ?? 0}</strong> ·{" "}
                {t(a.m.campaignClicks)}: <strong>{stats.get(c.id)?.clicks ?? 0}</strong> ·{" "}
                {t(a.m.ctr)}:{" "}
                <strong>
                  {(stats.get(c.id)?.impressions ?? 0) > 0
                    ? `${(((stats.get(c.id)?.clicks ?? 0) / (stats.get(c.id)?.impressions ?? 1)) * 100).toFixed(1)} %`
                    : "—"}
                </strong>
              </p>
              <p className="text-muted-foreground text-xs font-semibold">{t(a.preview)}</p>
              <CampaignCard
                campaign={{
                  id: c.id,
                  title: c.title,
                  body: c.body,
                  ctaLabel: c.ctaLabel,
                  linkUrl: c.linkUrl,
                  mediaKey: c.mediaKey,
                  sponsorKind: c.sponsorKind,
                  sponsorLabel: c.sponsorLabel,
                }}
              />
              <details>
                <summary className="text-primary cursor-pointer text-sm">
                  {a.edit} · {t(a.version)} {c.version}
                </summary>
                <ActionForm
                  id={`campanha-${c.id}`}
                  action={saveCampaignAction}
                  submit={a.save}
                  sending={sending}
                  hidden={{ id: c.id, version: String(c.version) }}
                  fields={fields(c)}
                />
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

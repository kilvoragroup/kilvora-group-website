import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { myKilvora } from "@/content/my-kilvora";
import { portalAuth } from "@/content/portal-auth";
import { formatDateTime } from "@/domain/portal/tickets";
import { requireClient } from "@/lib/portal/dal";
import { listNotifications } from "@/services/portal/my-kilvora";

import { ActionForm } from "../_components/action-form";
import { Loading } from "../_components/auth-shell";
import { PortalShell } from "../_components/portal-shell";
import { ticketPath } from "../_lib/paths";
import { t } from "../_lib/text";
import { markNotificationsReadAction } from "../my-kilvora-actions";

export const metadata: Metadata = { title: t(myKilvora.notifications.title) };

/**
 * Notificações (KG-G1, CP07): derivadas das mensagens da equipa e das mudanças de estado dos
 * pedidos das organizações activas do utilizador (sem tabela de notificações duplicada). Sem
 * e-mail, push ou WhatsApp no G1.
 */
export default function NotificationsPage() {
  const s = myKilvora.notifications;
  return (
    <PortalShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <Notifications />
      </Suspense>
    </PortalShell>
  );
}

async function Notifications() {
  if (!isPortalEnabled()) notFound();
  await requireClient();
  const result = await listNotifications(50);
  const s = myKilvora.notifications;
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  const unread = result.value.some((item) => item.unread);

  return (
    <div className="grid max-w-3xl gap-6">
      {unread && (
        <ActionForm
          id="marcar-lidas"
          inline
          variant="outline"
          action={markNotificationsReadAction}
          submit={t(s.markAll)}
          sending={t(portalAuth.common.sending)}
        />
      )}
      {result.value.length === 0 ? (
        <p className="text-muted-foreground">{t(s.none)}</p>
      ) : (
        <ul className="divide-border border-border divide-y rounded-xl border">
          {result.value.map((item) => (
            <li
              key={`${item.ticketId}-${item.kind}-${item.occurredAt}`}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="grid gap-1">
                <p className="font-semibold">
                  {t(s.kind[item.kind])}
                  {item.unread && (
                    <span className="border-primary bg-primary/10 ml-2 rounded-full border px-2 py-0.5 text-xs">
                      {t(s.unread)}
                    </span>
                  )}
                </p>
                <p className="text-muted-foreground text-sm">
                  <Link
                    href={ticketPath(item.ticketId)}
                    className="text-primary font-mono underline-offset-4 hover:underline"
                  >
                    {item.reference}
                  </Link>{" "}
                  · {item.subject} · {formatDateTime(item.occurredAt, site.locale)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

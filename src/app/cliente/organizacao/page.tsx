import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { myKilvora } from "@/content/my-kilvora";
import { portalAuth } from "@/content/portal-auth";
import { formatDateTime } from "@/domain/portal/tickets";
import { requireClient } from "@/lib/portal/dal";
import { getActiveOrganization } from "@/services/portal/active-organization";
import { getOrganizationAdministration, listMyInvitations } from "@/services/portal/my-kilvora";

import { ActionForm } from "../_components/action-form";
import { Loading } from "../_components/auth-shell";
import { OrganizationBar } from "../_components/organization-bar";
import { PortalShell } from "../_components/portal-shell";
import { t } from "../_lib/text";
import {
  acceptInvitationAction,
  createOrganizationAction,
  declineInvitationAction,
  inviteMemberAction,
  leaveOrganizationAction,
  removeMemberAction,
  revokeInvitationAction,
  setMemberTicketAccessAction,
} from "../my-kilvora-actions";

export const metadata: Metadata = { title: t(myKilvora.organization.title) };

/**
 * Organização (KG-G1, CP01): organização activa, membros e convites (titular), saída
 * (membro), convites recebidos e criação de organizações. Autorização na DAL e nas RPCs da M5.
 */
export default function OrganizationPage() {
  const s = myKilvora.organization;
  return (
    <PortalShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <Organization />
      </Suspense>
    </PortalShell>
  );
}

const card = "border-border grid gap-4 rounded-xl border p-6";

async function Organization() {
  if (!isPortalEnabled()) notFound();
  await requireClient();
  const context = await getActiveOrganization();
  if (!context.ok) return <FormMessage tone="error" message={t(context.error.message)} />;
  const { active } = context.value;
  const s = myKilvora.organization;
  const sending = t(portalAuth.common.sending);
  const [invitations, administration] = await Promise.all([
    listMyInvitations(),
    active?.role === "titular" ? getOrganizationAdministration(active.id) : Promise.resolve(null),
  ]);

  return (
    <div className="grid max-w-4xl gap-8">
      <OrganizationBar context={context.value} />

      <section aria-labelledby="convites-recebidos" className={card}>
        <h2 id="convites-recebidos" className="text-lg font-semibold">
          {t(s.myInvitationsTitle)}
        </h2>
        {!invitations.ok ? (
          <FormMessage tone="error" message={t(invitations.error.message)} />
        ) : invitations.value.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(s.noMyInvitations)}</p>
        ) : (
          <ul className="divide-border divide-y">
            {invitations.value.map((invitation) => (
              <li
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="font-semibold">{invitation.accountName}</p>
                  <p className="text-muted-foreground text-sm">
                    {t(s.expires)}: {formatDateTime(invitation.expiresAt, site.locale)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionForm
                    id={`aceitar-${invitation.id}`}
                    inline
                    action={acceptInvitationAction}
                    hidden={{ invitationId: invitation.id }}
                    submit={t(s.accept)}
                    sending={sending}
                  />
                  <ActionForm
                    id={`recusar-${invitation.id}`}
                    inline
                    variant="outline"
                    action={declineInvitationAction}
                    hidden={{ invitationId: invitation.id }}
                    submit={t(s.decline)}
                    sending={sending}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {active && (
        <section aria-labelledby="organizacao-activa-titulo" className={card}>
          <h2 id="organizacao-activa-titulo" className="text-lg font-semibold">
            {t(s.detailsTitle)}
          </h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">{t(s.yourRole)}</dt>
              <dd className="font-semibold">{t(myKilvora.switcher.role[active.role])}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(s.country)}</dt>
              <dd className="font-semibold">{active.country ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t(s.sector)}</dt>
              <dd className="font-semibold">{active.sector ?? "—"}</dd>
            </div>
          </dl>
          {active.role === "titular" ? (
            <p className="text-muted-foreground text-sm">{t(s.editHint)}</p>
          ) : (
            <div className="grid gap-2">
              <h3 className="font-semibold">{t(s.leaveTitle)}</h3>
              <p className="text-muted-foreground text-sm">{t(s.leaveHint)}</p>
              <ActionForm
                id="sair-organizacao"
                inline
                variant="outline"
                action={leaveOrganizationAction}
                submit={t(s.leave)}
                sending={sending}
              />
            </div>
          )}
        </section>
      )}

      {active && active.role !== "titular" && (
        <div className="grid gap-2">
          <p className="text-muted-foreground text-sm">{t(s.memberTicketsNotice)}</p>
          <p className="text-muted-foreground text-sm">{t(s.membersOnlyOwner)}</p>
        </div>
      )}

      {administration && !administration.ok && (
        <FormMessage tone="error" message={t(administration.error.message)} />
      )}

      {administration?.ok && (
        <>
          <section aria-labelledby="membros-titulo" className={card}>
            <h2 id="membros-titulo" className="text-lg font-semibold">
              {t(s.membersTitle)}
            </h2>
            <p className="text-muted-foreground text-sm">{t(s.ticketAccessHint)}</p>
            <ul className="divide-border divide-y">
              {administration.value.members.map((member) => (
                <li
                  key={member.userId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <p>
                    <span className="font-semibold">{member.fullName ?? t(s.unnamed)}</span>{" "}
                    <span className="text-muted-foreground text-sm">
                      {t(myKilvora.switcher.role[member.role])} {member.isSelf ? t(s.you) : ""} ·{" "}
                      {t(myKilvora.common.since)} {formatDateTime(member.joinedAt, site.locale)} ·{" "}
                      {t(member.canViewAllTickets ? s.ticketAccessAll : s.ticketAccessOwn)}
                    </span>
                  </p>
                  {member.role === "membro" && !member.isSelf && (
                    <div className="flex flex-wrap gap-2">
                      <ActionForm
                        id={`acesso-${member.userId}`}
                        inline
                        variant="outline"
                        action={setMemberTicketAccessAction}
                        hidden={{
                          userId: member.userId,
                          allowed: member.canViewAllTickets ? "false" : "true",
                        }}
                        submit={t(
                          member.canViewAllTickets ? s.ticketAccessLimit : s.ticketAccessGrant,
                        )}
                        sending={sending}
                      />
                      <ActionForm
                        id={`remover-${member.userId}`}
                        inline
                        variant="outline"
                        action={removeMemberAction}
                        hidden={{ userId: member.userId }}
                        submit={t(s.remove)}
                        sending={sending}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="convidar-titulo" className={card}>
            <h2 id="convidar-titulo" className="text-lg font-semibold">
              {t(s.inviteTitle)}
            </h2>
            <ActionForm
              id="convidar"
              action={inviteMemberAction}
              submit={t(s.inviteSubmit)}
              sending={sending}
              fields={[
                {
                  kind: "email",
                  name: "email",
                  label: t(s.inviteEmail),
                  hint: t(s.inviteHint),
                  maxLength: 254,
                  required: true,
                  autoComplete: "off",
                },
              ]}
            />
          </section>

          <section aria-labelledby="convites-titulo" className={card}>
            <h2 id="convites-titulo" className="text-lg font-semibold">
              {t(s.invitationsTitle)}
            </h2>
            {administration.value.invitations.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t(s.noInvitations)}</p>
            ) : (
              <ul className="divide-border divide-y">
                {administration.value.invitations.map((invitation) => (
                  <li
                    key={invitation.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <p className="text-sm">
                      <span className="font-semibold">{invitation.email}</span> ·{" "}
                      {t(s.invitationState[invitation.state])} · {t(s.expires)}:{" "}
                      {formatDateTime(invitation.expiresAt, site.locale)}
                    </p>
                    {invitation.state === "pendente" && (
                      <ActionForm
                        id={`revogar-${invitation.id}`}
                        inline
                        variant="outline"
                        action={revokeInvitationAction}
                        hidden={{ invitationId: invitation.id }}
                        submit={t(s.revoke)}
                        sending={sending}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <section aria-labelledby="criar-organizacao" className={card}>
        <h2 id="criar-organizacao" className="text-lg font-semibold">
          {t(s.createTitle)}
        </h2>
        <p className="text-muted-foreground text-sm">{t(s.createHint)}</p>
        <ActionForm
          id="criar-organizacao-form"
          action={createOrganizationAction}
          submit={t(s.createSubmit)}
          sending={sending}
          fields={[
            {
              kind: "text",
              name: "name",
              label: t(s.name),
              maxLength: 160,
              required: true,
              autoComplete: "organization",
            },
            {
              kind: "text",
              name: "country",
              label: t(s.countryField),
              maxLength: 2,
              autoComplete: "country",
            },
            { kind: "text", name: "sector", label: t(s.sectorField), maxLength: 80 },
          ]}
        />
      </section>
    </div>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FormMessage } from "@/components/form-message";
import { isPortalEnabled } from "@/config/portal";
import { site } from "@/config/site";
import { myKilvoraAdmin } from "@/content/my-kilvora";
import { partner } from "@/content/partner";
import { portalAuth } from "@/content/portal-auth";
import { TEAM_PRODUCTS } from "@/domain/portal/my-kilvora";
import { formatDateTime } from "@/domain/portal/tickets";
import { requireConsoleStaff } from "@/lib/portal/dal";
import { getTeamsAndRoles } from "@/services/portal/my-kilvora-admin";

import { ActionForm } from "../../../cliente/_components/action-form";
import { Loading } from "../../../cliente/_components/auth-shell";
import { t } from "../../../cliente/_lib/text";
import { ConsoleShell } from "../../_components/console-shell";
import {
  createTeamAction,
  grantRoleAssignmentAction,
  revokeRoleAssignmentAction,
  setTeamMemberAction,
} from "../../my-kilvora-admin-actions";
import { setTeamActiveAction } from "../../partner-actions";

export const metadata: Metadata = { title: t(myKilvoraAdmin.teams.title) };

/**
 * Equipas e papéis granulares (KG-G1, D-3). Só ADMIN com `aal2` (DAL + RPCs da M5); o operador
 * recebe 404 neutro. O catálogo é texto extensível (sem novos enums); âmbito parceiro → G3.
 */
export default function TeamsPage() {
  const s = myKilvoraAdmin.teams;
  return (
    <ConsoleShell title={t(s.title)} intro={t(s.intro)}>
      <Suspense fallback={<Loading />}>
        <Teams />
      </Suspense>
    </ConsoleShell>
  );
}

const card = "border-border grid gap-4 rounded-xl border p-6";

async function Teams() {
  if (!isPortalEnabled()) notFound();
  const viewer = await requireConsoleStaff(["admin"]);
  const result = await getTeamsAndRoles();
  const s = myKilvoraAdmin.teams;
  if (!result.ok) return <FormMessage tone="error" message={t(result.error.message)} />;
  const { teams, staff, roles, assignments } = result.value;
  const sending = t(portalAuth.common.sending);
  const people = staff.map((person) => ({
    value: person.userId,
    label: `${person.fullName ?? person.userId}${person.userId === viewer.profile.id ? " *" : ""}`,
  }));
  const activeTeams = teams.filter((team) => team.active);
  const internalRoles = roles.filter((role) => role.active && role.scope === "interno");

  return (
    <div className="grid max-w-5xl gap-8">
      <section aria-labelledby="equipas-titulo" className={card}>
        <h2 id="equipas-titulo" className="text-lg font-semibold">
          {t(s.teamsTitle)}
        </h2>
        <p className="text-muted-foreground text-sm">{t(partner.teams.hint)}</p>
        {teams.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(s.noTeams)}</p>
        ) : (
          <ul className="divide-border divide-y text-sm">
            {teams.map((team) => (
              <li key={team.id} className="grid gap-2 py-2">
                <p>
                  <span className="font-semibold">{team.name}</span>{" "}
                  <span className="text-muted-foreground font-mono">{team.code}</span> ·{" "}
                  {team.product} · {team.memberCount} {t(s.members)}
                  {!team.active && ` · ${t(s.inactive)}`}
                </p>
                {/* R-G3-01: desactivação/reactivação com motivo; a base verifica dependências. */}
                <ActionForm
                  id={`equipa-activa-${team.id}`}
                  inline
                  variant="outline"
                  action={setTeamActiveAction}
                  hidden={{ teamId: team.id, active: team.active ? "false" : "true" }}
                  submit={t(team.active ? partner.teams.deactivate : partner.teams.reactivate)}
                  sending={sending}
                  fields={[
                    {
                      kind: "text",
                      name: "reason",
                      label: t(partner.teams.reason),
                      maxLength: 300,
                      required: true,
                    },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}
        <h3 className="font-semibold">{t(s.createTitle)}</h3>
        <ActionForm
          id="criar-equipa"
          action={createTeamAction}
          submit={t(s.create)}
          sending={sending}
          fields={[
            {
              kind: "text",
              name: "code",
              label: t(s.code),
              hint: t(s.codeHint),
              maxLength: 40,
              required: true,
            },
            { kind: "text", name: "name", label: t(s.name), maxLength: 80, required: true },
            {
              kind: "select",
              name: "product",
              label: t(s.product),
              options: TEAM_PRODUCTS.map((product) => ({ value: product, label: product })),
            },
          ]}
        />
      </section>

      {activeTeams.length > 0 && people.length > 0 && (
        <section aria-labelledby="membros-equipa-titulo" className={card}>
          <h2 id="membros-equipa-titulo" className="text-lg font-semibold">
            {t(s.membershipTitle)}
          </h2>
          <ul className="divide-border divide-y text-sm">
            {staff.map((person) => (
              <li key={person.userId} className="py-2">
                <span className="font-semibold">{person.fullName ?? person.userId}</span> ·{" "}
                {person.baseRoles.join(", ") || "—"} · {person.teamCodes.join(", ") || "—"}
              </li>
            ))}
          </ul>
          <div className="grid gap-6 sm:grid-cols-2">
            {(["add", "remove"] as const).map((change) => (
              <ActionForm
                key={change}
                id={`equipa-${change}`}
                action={setTeamMemberAction}
                hidden={{ change }}
                variant={change === "add" ? "primary" : "outline"}
                submit={t(change === "add" ? s.add : s.removeFromTeam)}
                sending={sending}
                fields={[
                  {
                    kind: "select",
                    name: "teamId",
                    label: t(s.team),
                    options: activeTeams.map((team) => ({ value: team.id, label: team.name })),
                  },
                  { kind: "select", name: "userId", label: t(s.person), options: people },
                ]}
              />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="papeis-titulo" className={card}>
        <h2 id="papeis-titulo" className="text-lg font-semibold">
          {t(s.catalogTitle)}
        </h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {roles.map((role) => (
            <li key={role.code} className="border-border rounded-lg border p-3">
              <p className="font-semibold">
                {role.label}{" "}
                <span className="text-muted-foreground font-mono text-xs">{role.code}</span>
              </p>
              <p className="text-muted-foreground">
                {role.scope === "parceiro" ? t(s.scope.parceiro) : t(s.scope.interno)} ·{" "}
                {role.description}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="atribuicoes-titulo" className={card}>
        <h2 id="atribuicoes-titulo" className="text-lg font-semibold">
          {t(s.assignmentsTitle)}
        </h2>
        {assignments.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t(s.noAssignments)}</p>
        ) : (
          <ul className="divide-border divide-y">
            {assignments.map((assignment) => (
              <li key={assignment.id} className="grid gap-2 py-3 text-sm">
                <p>
                  <span className="font-semibold">{assignment.fullName ?? assignment.userId}</span>{" "}
                  · {assignment.roleLabel}
                  {assignment.teamCode ? ` · ${assignment.teamCode}` : ""} · {assignment.reason} ·{" "}
                  {formatDateTime(assignment.grantedAt, site.locale)}
                </p>
                {assignment.userId !== viewer.profile.id && (
                  <ActionForm
                    id={`revogar-papel-${assignment.id}`}
                    inline
                    variant="outline"
                    action={revokeRoleAssignmentAction}
                    hidden={{ assignmentId: assignment.id }}
                    submit={t(s.revoke)}
                    sending={sending}
                    fields={[
                      {
                        kind: "text",
                        name: "reason",
                        label: t(s.revokeReason),
                        maxLength: 300,
                        required: true,
                      },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {people.length > 0 && internalRoles.length > 0 && (
          <>
            <h3 className="font-semibold">{t(s.grantTitle)}</h3>
            <ActionForm
              id="atribuir-papel"
              action={grantRoleAssignmentAction}
              submit={t(s.grant)}
              sending={sending}
              fields={[
                { kind: "select", name: "userId", label: t(s.person), options: people },
                {
                  kind: "select",
                  name: "roleCode",
                  label: t(s.role),
                  options: internalRoles.map((role) => ({ value: role.code, label: role.label })),
                },
                {
                  kind: "select",
                  name: "teamId",
                  label: t(s.teamOptional),
                  options: [
                    { value: "", label: t(s.noTeam) },
                    ...activeTeams.map((team) => ({ value: team.id, label: team.name })),
                  ],
                },
                {
                  kind: "text",
                  name: "reason",
                  label: t(s.reason),
                  maxLength: 300,
                  required: true,
                },
              ]}
            />
          </>
        )}
      </section>
    </div>
  );
}

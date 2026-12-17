# Operações controladas do portal (`supabase/ops/`)

Scripts executados **manualmente pelo proprietário**, como `postgres`, com autorização expressa para cada ambiente. Não são migrações e não fazem parte de `supabase test db`. Não há nenhum endpoint público equivalente.

## Arranque do primeiro administrador

| Ordem   | Script                            | Efeito                                                                                                                                                                                                                                                                                                                       |
| ------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0       | `bootstrap_admin_status.sql`      | Só leitura: estado do arranque, provisionamentos (e-mail mascarado), e-mail confirmado, TOTP                                                                                                                                                                                                                                 |
| 1       | `bootstrap_admin_1_provision.sql` | Fase A: provisionamento de arranque (72 h), com auditoria. Requer `-v email=...`                                                                                                                                                                                                                                             |
| —       | Dashboard → Invite user           | Convite ao mesmo e-mail, **só depois do COMMIT da fase A**                                                                                                                                                                                                                                                                   |
| —       | Primeiro acesso da pessoa         | Confirma o e-mail e regista TOTP                                                                                                                                                                                                                                                                                             |
| 2       | `bootstrap_admin_2_grant.sql`     | Fase B: papel `admin`, `system_bootstrap` e auditoria numa só transacção; exige TOTP verificado                                                                                                                                                                                                                              |
| (x)     | `bootstrap_admin_0_abort.sql`     | Só se o arranque foi consumido pela pessoa errada: suspende esse perfil e permite repetir a fase A                                                                                                                                                                                                                           |
| 1b      | `bootstrap_admin_mfa_enroll.ts`   | Entre A e B: inscrição TOTP pela própria pessoa (`node supabase/ops/bootstrap_admin_mfa_enroll.ts --project-ref <ref>`), só chave publishable                                                                                                                                                                                |
| R-G3-05 | `partner_mfa_reset.ts`            | Reposição/revogação do MFA de parceiro **já aprovada** em `/interno/parceiros/mfa`: admin com TOTP + chave secreta temporária (sem eco, nunca gravada) remove os factores pela API Admin do Auth, confirma zero factores e conclui o pedido (`node supabase/ops/partner_mfa_reset.ts --project-ref <ref> --recovery <uuid>`) |

Exemplo local (PowerShell):

```powershell
Get-Content -Encoding UTF8 supabase\ops\bootstrap_admin_status.sql |
  docker exec -i supabase_db_Kilvora_Group_Website psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f -
```

Garantias aplicadas pela base de dados (M2): no máximo um arranque (`private.system_bootstrap`), bloqueio consultivo `kilvora.admin_set`, coerência entre papel, arranque e auditoria verificada no COMMIT, e recusa de `granted_by`/`provisioned_by` nulos depois do arranque.

Depois do arranque, provisionar logo um segundo admin pela aplicação: não existe segundo arranque.

No Supabase alojado, os scripts correm pela CLI (`npx supabase db query --remote=<ref> -f <ficheiro>`) sem os comandos do psql (`\set`, `\if`, `\echo`) e com o e-mail já substituído. A `/interno/mfa` só serve staff com papel, por isso a inscrição TOTP anterior à fase B usa `bootstrap_admin_mfa_enroll.ts` (ver `documentacao/engenharia/kg-g1-fundacao.md` §8.1).

## F2 — utilizadores do Auth sem perfil (M4-BD, C5)

`f2_auth_orphans_status.sql` — **só leitura** (transacção `READ ONLY`). Depois de `admin_remove_misclassified_registration` (consola `/interno/admin`), lista os utilizadores do Auth que ficaram sem perfil e a acção pendente no Dashboard (bloquear e apagar). Sem e-mail nem nome; identificador mascarado.

```powershell
Get-Content -Encoding UTF8 supabase\ops\f2_auth_orphans_status.sql |
  docker exec -i supabase_db_Kilvora_Group_Website psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f -
```

## Regras de operação

- Proibido `supabase db reset --linked` / `--db-url` nos ambientes do portal: os papéis do cluster sobrevivem e a M1 recusa adoptá-los (O1).
- Nenhum script aqui é executado por CI.

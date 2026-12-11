import { RiKey2Line, RiShieldUserLine, RiTeamLine } from "@remixicon/react"
import * as React from "react"

import { MandalSelect } from "@/components/MandalSelect"
import { Button } from "@/components/ui/button"
import { ChoiceGroup } from "@/components/ui/choice"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "@/components/ui/dialog"
import { Field } from "@/components/ui/input"
import { Badge, Skeleton } from "@/components/ui/primitives"
import type { Permission } from "@/lib/access"
import { roleLabel } from "@/lib/auth-client"

import {
  useInvitePermissions,
  useMemberPermissions,
  usePermissionGrid,
  useRemoveMember,
  useSaveInvitePermissions,
  useSaveMemberPermissions,
  useUpdateMember,
  type Admin,
  type Invite,
  type MemberPermissions as PermissionsData,
  type PermissionInfo,
  type TeamRole,
} from "./api"
import { PermissionList } from "./PermissionList"
import { togglePermission } from "./permission-rules"

const ROLE_OPTIONS = [
  {
    value: "admin" as const,
    label: "Admin",
    description: "What the Admin role is given.",
    icon: <RiShieldUserLine />,
  },
  {
    value: "sanchalak" as const,
    label: "Mandal sanchalak",
    description: "Their own mandal only.",
    icon: <RiTeamLine />,
  },
]

/**
 * Managing one team member: their role and mandal, their own permission
 * exceptions (Super Admin only), and removing their access.
 *
 * What is offered follows the server's rules (accessController.ts): the Super
 * Admin manages everyone but themself; anyone else with `team.sanchalaks`
 * manages sanchalaks only and cannot make anyone an admin. The server checks
 * again.
 */
export function MemberDialog({
  member,
  superAdmin,
  onOpenChange,
}: {
  member: Admin | null
  superAdmin: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [view, setView] = React.useState<"manage" | "permissions">("manage")
  const close = (open: boolean) => {
    onOpenChange(open)
    if (!open) setView("manage")
  }
  return (
    <Dialog open={!!member} onOpenChange={close}>
      <DialogContent>
        {member &&
          (view === "permissions" ? (
            <MemberPermissions
              member={member}
              onBack={() => setView("manage")}
            />
          ) : (
            <Manage
              key={member.id}
              member={member}
              superAdmin={superAdmin}
              onPermissions={() => setView("permissions")}
              onDone={() => close(false)}
            />
          ))}
      </DialogContent>
    </Dialog>
  )
}

function Manage({
  member,
  superAdmin,
  onPermissions,
  onDone,
}: {
  member: Admin
  superAdmin: boolean
  onPermissions: () => void
  onDone: () => void
}) {
  const update = useUpdateMember()
  const remove = useRemoveMember()
  const [role, setRole] = React.useState<TeamRole>(member.role as TeamRole)
  const [mandal, setMandal] = React.useState(member.mandal ?? "")
  const [mandalError, setMandalError] = React.useState<string>()
  const [confirmRemove, setConfirmRemove] = React.useState(false)

  const changed = role !== member.role || (role === "sanchalak" && mandal !== member.mandal)
  const busy = update.isPending || remove.isPending
  const error = update.error?.message ?? remove.error?.message

  const save = () => {
    if (role === "sanchalak" && !mandal) {
      setMandalError("Select the mandal they will coordinate")
      return
    }
    update.mutate(
      {
        id: member.id,
        ...(role !== member.role ? { role } : {}),
        ...(role === "sanchalak" ? { mandal } : {}),
      },
      { onSuccess: onDone }
    )
  }

  return (
    <>
      <DialogHeader
        title={member.name}
        description={`${roleLabel(member.role, member.mandal)} · ${member.email}`}
      />
      <DialogBody>
        {superAdmin && (
          <Field
            label="Role"
            hint={
              role !== member.role
                ? "Their own permission exceptions are cleared when the role changes."
                : undefined
            }
          >
            <ChoiceGroup
              name="member-role"
              value={role}
              onChange={(next) => {
                setRole(next)
                update.reset()
              }}
              options={ROLE_OPTIONS}
              className="grid-cols-1 sm:grid-cols-2"
            />
          </Field>
        )}

        {role === "sanchalak" && (
          <Field
            label="Mandal"
            required
            hint="A mandal may have several sanchalaks."
            error={mandalError}
          >
            <MandalSelect
              id="member-mandal"
              value={mandal}
              onChange={(value) => {
                setMandal(value)
                setMandalError(undefined)
              }}
              placeholder="Select mandal"
              invalid={!!mandalError}
            />
          </Field>
        )}

        {superAdmin && (
          <Button variant="outline" size="lg" onClick={onPermissions}>
            <RiKey2Line />
            Their permissions
            {member.hasExceptions && <Badge>Own exceptions</Badge>}
          </Button>
        )}

        <div className="flex flex-col gap-2 rounded-md border border-destructive/30 p-3">
          {confirmRemove ? (
            <>
              <p className="text-xs/relaxed">
                Remove {member.name}? They lose all access and are signed out
                now. Their account stays; an invite brings them back.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="lg" onClick={() => setConfirmRemove(false)}>
                  Keep
                </Button>
                <Button
                  variant="destructive"
                  size="lg"
                  disabled={busy}
                  onClick={() => remove.mutate(member.id, { onSuccess: onDone })}
                >
                  {remove.isPending ? "Removing…" : "Remove access"}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-2xs/relaxed text-muted-foreground">
                Take away all of their access.
              </span>
              <Button variant="destructive" size="lg" onClick={() => setConfirmRemove(true)}>
                Remove…
              </Button>
            </div>
          )}
        </div>

        {error && <p className="text-2xs text-destructive">{error}</p>}
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" size="lg" onClick={onDone}>
          Close
        </Button>
        <Button size="lg" disabled={!changed || busy} onClick={save}>
          {update.isPending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </>
  )
}

/**
 * One person's exceptions, drawn as the result: each box is what they will be
 * able to do. Ticking something their role lacks adds it for them; unticking
 * something their role gives takes it from them. Stored as the difference, so
 * a later change to the role still reaches them.
 */
function MemberPermissions({ member, onBack }: { member: Admin; onBack: () => void }) {
  const current = useMemberPermissions(member.id, true)
  const save = useSaveMemberPermissions(member.id)
  return (
    <PermissionsEditor
      name={member.name}
      role={member.role as TeamRole}
      current={current}
      save={save}
      backLabel="Back"
      onBack={onBack}
    />
  )
}

/**
 * The permissions of someone invited but not yet on the team, opened from
 * their row under Invites (Super Admin only). The same editor as a member's;
 * what is saved waits on the invite and becomes theirs when they accept it.
 */
export function InvitePermissionsDialog({
  invite,
  onOpenChange,
}: {
  invite: Invite | null
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={!!invite} onOpenChange={onOpenChange}>
      <DialogContent>
        {invite && (
          <InvitePermissions key={invite.id} invite={invite} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function InvitePermissions({ invite, onDone }: { invite: Invite; onDone: () => void }) {
  const current = useInvitePermissions(invite.id, true)
  const save = useSaveInvitePermissions(invite.id)
  const name = invite.name || invite.email || invite.mobile || "They"
  return (
    <PermissionsEditor
      name={name}
      role={invite.role}
      current={current}
      save={save}
      description={`Starts from what ${roleLabel(invite.role)} is given. What you change here is for ${name} only, and applies when they accept the invite.`}
      backLabel="Close"
      onBack={onDone}
    />
  )
}

type PermissionsSave = ReturnType<typeof useSaveMemberPermissions>

/** Loads the catalogue and the person's current set, then the form. */
function PermissionsEditor({
  current,
  ...props
}: Omit<React.ComponentProps<typeof PermissionsForm>, "catalogue" | "fromRole" | "saved"> & {
  current: { data?: PermissionsData; isError: boolean }
}) {
  const grid = usePermissionGrid()
  if (!grid.data || !current.data) {
    return (
      <>
        <DialogHeader title={`${props.name}'s permissions`} />
        <DialogBody>
          {grid.isError || current.isError ? (
            <p className="text-2xs text-destructive">Could not load their permissions.</p>
          ) : (
            <Skeleton className="h-80" />
          )}
        </DialogBody>
      </>
    )
  }
  return (
    <PermissionsForm
      {...props}
      catalogue={grid.data.catalogue}
      fromRole={current.data.fromRole}
      saved={current.data.permissions}
    />
  )
}

function PermissionsForm({
  name,
  role,
  catalogue,
  fromRole: fromRoleList,
  saved: savedList,
  save,
  description,
  backLabel,
  onBack,
}: {
  name: string
  role: TeamRole
  catalogue: PermissionInfo[]
  fromRole: Permission[]
  saved: Permission[]
  save: PermissionsSave
  description?: string
  backLabel: string
  onBack: () => void
}) {
  const [draft, setDraft] = React.useState<Set<Permission>>(() => new Set(savedList))
  const fromRole = new Set(fromRoleList)
  const grants = [...draft].filter((k) => !fromRole.has(k))
  const revokes = [...fromRole].filter((k) => !draft.has(k))
  const saved = new Set(savedList)
  const dirty = draft.size !== saved.size || [...draft].some((k) => !saved.has(k))

  return (
    <>
      <DialogHeader
        title={`${name}'s permissions`}
        description={
          description ??
          `Starts from what ${roleLabel(role)} is given. Anything you change here is for ${name} only.`
        }
      />
      <DialogBody>
        <PermissionList
          catalogue={catalogue}
          role={role}
          checked={draft}
          disabled={save.isPending}
          onToggle={(key, on) => setDraft((d) => togglePermission(d, key, on, catalogue))}
          note={(key) =>
            fromRole.has(key) ? (
              draft.has(key) ? null : <Badge variant="destructive">Taken away</Badge>
            ) : draft.has(key) ? (
              <Badge variant="success">Added for them</Badge>
            ) : null
          }
        />
        {save.error && <p className="text-2xs text-destructive">{save.error.message}</p>}
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" size="lg" onClick={onBack}>
          {backLabel}
        </Button>
        {(grants.length > 0 || revokes.length > 0) && (
          <Button
            variant="outline"
            size="lg"
            disabled={save.isPending}
            onClick={() => setDraft(new Set(fromRole))}
          >
            Same as role
          </Button>
        )}
        <Button
          size="lg"
          disabled={!dirty || save.isPending}
          onClick={() => save.mutate({ grants, revokes }, { onSuccess: onBack })}
        >
          {save.isPending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </>
  )
}

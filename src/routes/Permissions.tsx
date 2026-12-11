import {
  RiLockLine,
  RiShieldStarLine,
  RiShieldUserLine,
  RiTeamLine,
} from "@remixicon/react"
import * as React from "react"

import { PageHeader } from "@/components/layout/AppShell"
import { LoadError } from "@/components/LoadError"
import { Button } from "@/components/ui/button"
import { ChoiceGroup } from "@/components/ui/choice"
import { Card, CardTitle, Skeleton } from "@/components/ui/primitives"
import {
  useAccessChanges,
  usePermissionGrid,
  useResetRolePermissions,
  useSaveRolePermissions,
  type AccessChange,
  type PermissionInfo,
  type TeamRole,
} from "@/features/admin/api"
import { PermissionList } from "@/features/admin/PermissionList"
import { togglePermission } from "@/features/admin/permission-rules"
import type { Permission } from "@/lib/access"
import { roleLabel } from "@/lib/auth-client"

const WHEN = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
})
const formatWhen = (iso: string) => WHEN.format(new Date(iso))

const ROLE_OPTIONS = [
  {
    value: "admin" as const,
    label: "Admin",
    description: "Runs the event with you.",
    icon: <RiShieldUserLine />,
  },
  {
    value: "sanchalak" as const,
    label: "Mandal sanchalak",
    description: "Always only their own mandal.",
    icon: <RiTeamLine />,
  },
]

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  a.size === b.size && [...a].every((k) => b.has(k))

/**
 * `/admin/permissions` — the Super Admin's screen: what Admins and Mandal
 * sanchalaks may do, and the log of every change to anyone's access.
 *
 * The Super Admin's own row is shown locked: it always has everything, so no
 * save here can take away the one account that can put things back.
 */
export function Permissions() {
  const grid = usePermissionGrid()
  const [role, setRole] = React.useState<TeamRole>("admin")

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 sm:gap-6">
      <PageHeader
        title="Roles & permissions"
        description="What each role may do. Changes reach everyone within a minute. One person's exceptions are set from the Team screen."
      />

      <Card className="flex-row items-start gap-3 p-4">
        <RiShieldStarLine className="mt-0.5 size-5 shrink-0 text-primary" />
        <div className="flex flex-col gap-1">
          <CardTitle className="flex items-center gap-1.5">
            Super Admin <RiLockLine className="size-3.5 text-muted-foreground" />
          </CardTitle>
          <p className="text-2xs/relaxed text-muted-foreground">
            You. Always every permission, and the only one who invites or
            removes admins and changes this screen. Not editable here.
          </p>
        </div>
      </Card>

      <ChoiceGroup
        name="role"
        value={role}
        onChange={setRole}
        options={ROLE_OPTIONS}
        className="grid-cols-2"
      />

      {grid.isPending ? (
        <Skeleton className="h-96" />
      ) : grid.isError ? (
        <LoadError
          title="Could not load permissions"
          error={grid.error}
          onRetry={() => void grid.refetch()}
        />
      ) : (
        <RoleEditor
          // A fresh draft per role, and after every save.
          key={`${role}:${grid.dataUpdatedAt}`}
          role={role}
          catalogue={grid.data.catalogue}
          saved={grid.data.roles.find((r) => r.role === role)!}
        />
      )}

      <ChangeLog catalogue={grid.data?.catalogue ?? []} />
    </div>
  )
}

function RoleEditor({
  role,
  catalogue,
  saved,
}: {
  role: TeamRole
  catalogue: PermissionInfo[]
  saved: {
    permissions: Permission[]
    defaults: Permission[]
    isDefault: boolean
    updatedByName: string | null
    updatedAt: string | null
  }
}) {
  const save = useSaveRolePermissions()
  const reset = useResetRolePermissions()
  const savedSet = React.useMemo(() => new Set(saved.permissions), [saved])
  const [draft, setDraft] = React.useState<Set<Permission>>(() => new Set(savedSet))
  const [confirmReset, setConfirmReset] = React.useState(false)
  const dirty = !sameSet(draft, savedSet)
  const busy = save.isPending || reset.isPending
  const error = save.error?.message ?? reset.error?.message

  return (
    <>
      <PermissionList
        catalogue={catalogue}
        role={role}
        checked={draft}
        disabled={busy}
        onToggle={(key, on) =>
          setDraft((current) => togglePermission(current, key, on, catalogue))
        }
      />

      <p className="text-2xs/relaxed text-muted-foreground">
        {saved.isDefault
          ? "These are the defaults — what this role could always do."
          : `Last changed by ${saved.updatedByName ?? "someone"}${
              saved.updatedAt ? `, ${formatWhen(saved.updatedAt)}` : ""
            }.`}
      </p>

      <div className="sticky bottom-[calc(var(--bottom-nav-h)+0.75rem)] z-10 flex flex-wrap items-center justify-end gap-2 rounded-lg border border-border bg-background/95 p-3 shadow-sm backdrop-blur sm:bottom-4">
        {error && (
          <span className="mr-auto text-2xs text-destructive">{error}</span>
        )}
        {!saved.isDefault &&
          !dirty &&
          (confirmReset ? (
            <>
              <span className="mr-auto text-2xs text-muted-foreground">
                Put {roleLabel(role)} back to the defaults?
              </span>
              <Button variant="ghost" size="lg" onClick={() => setConfirmReset(false)}>
                No
              </Button>
              <Button
                variant="destructive"
                size="lg"
                disabled={busy}
                onClick={() => reset.mutate(role)}
              >
                Reset
              </Button>
            </>
          ) : (
            <Button variant="outline" size="lg" onClick={() => setConfirmReset(true)}>
              Reset to defaults
            </Button>
          ))}
        {dirty && (
          <>
            <Button
              variant="ghost"
              size="lg"
              disabled={busy}
              onClick={() => setDraft(new Set(savedSet))}
            >
              Discard
            </Button>
            <Button
              size="lg"
              disabled={busy}
              onClick={() => save.mutate({ role, permissions: [...draft] })}
            >
              {save.isPending ? "Saving…" : `Save ${roleLabel(role)}`}
            </Button>
          </>
        )}
        {!dirty && saved.isDefault && (
          <span className="text-2xs text-muted-foreground">No changes</span>
        )}
      </div>
    </>
  )
}

/** One line per change, in words. */
function describeChange(
  change: AccessChange,
  labelOf: (key: string) => string
): string {
  const who = change.targetName ?? "someone"
  const before = change.before ?? {}
  const after = change.after ?? {}
  const list = (value: unknown) =>
    Array.isArray(value) ? (value as string[]) : []
  switch (change.kind) {
    case "role":
      return `${who}: ${roleLabel(before.role as string, before.mandal as string)} → ${roleLabel(after.role as string, after.mandal as string)}${after.viaInvite ? (list(after.grants).length || list(after.revokes).length ? " (accepted an invite, with its own permissions)" : " (accepted an invite)") : ""}`
    case "mandal":
      return `${who} moved from ${String(before.mandal)} to ${String(after.mandal)}`
    case "removed":
      return `${who} removed (was ${roleLabel(before.role as string, before.mandal as string)})`
    case "invite":
      return `Invited ${who} as ${roleLabel(after.role as string, after.mandal as string)}`
    case "invite_revoked":
      return `Cancelled the invite to ${who}`
    case "role_permissions":
    case "user_permissions": {
      const was = new Set(list(before.permissions))
      const now = new Set(list(after.permissions))
      const added = [...now].filter((k) => !was.has(k)).map(labelOf)
      const taken = [...was].filter((k) => !now.has(k)).map(labelOf)
      const subject =
        change.kind === "role_permissions"
          ? roleLabel(change.role)
          : after.invite
            ? `${who} (invited, not yet accepted)`
            : who
      if (after.reset) return `${subject} reset to the defaults`
      const parts = [
        added.length ? `can now: ${added.join(", ")}` : "",
        taken.length ? `can no longer: ${taken.join(", ")}` : "",
      ].filter(Boolean)
      return `${subject} — ${parts.join("; ") || "no change"}`
    }
  }
}

function ChangeLog({ catalogue }: { catalogue: PermissionInfo[] }) {
  const [page, setPage] = React.useState(1)
  const changes = useAccessChanges(page)
  const labels = new Map(catalogue.map((p) => [p.key as string, p.label]))
  const labelOf = (key: string) => labels.get(key) ?? key

  return (
    <Card className="gap-0 p-0">
      <div className="flex items-baseline justify-between gap-2 border-b border-border px-4 py-3">
        <CardTitle>Access changes</CardTitle>
        <span className="text-2xs text-muted-foreground">Newest first</span>
      </div>
      {changes.isPending ? (
        <Skeleton className="m-4 h-24" />
      ) : changes.isError ? (
        <p className="px-4 py-3 text-2xs text-destructive">
          Could not load the log.
        </p>
      ) : changes.data.items.length === 0 ? (
        <p className="px-4 py-3 text-2xs text-muted-foreground">
          Nothing has changed yet.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-border">
            {changes.data.items.map((change) => (
              <li key={change.id} className="flex flex-col gap-0.5 px-4 py-2.5">
                <span className="text-xs/relaxed">
                  {describeChange(change, labelOf)}
                </span>
                <span className="text-2xs text-muted-foreground">
                  {change.byName} · {formatWhen(change.createdAt)}
                </span>
              </li>
            ))}
          </ul>
          {changes.data.total > changes.data.pageSize && (
            <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Newer
              </Button>
              <span className="text-2xs text-muted-foreground tabular-nums">
                Page {page} of {Math.ceil(changes.data.total / changes.data.pageSize)}
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={page * changes.data.pageSize >= changes.data.total}
                onClick={() => setPage((p) => p + 1)}
              >
                Older
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

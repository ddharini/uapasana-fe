import { RiAlertLine } from "@remixicon/react"

import { Checkbox } from "@/components/ui/choice"
import { Badge, Card, CardTitle } from "@/components/ui/primitives"
import type { Permission } from "@/lib/access"

import type { PermissionInfo, TeamRole } from "./api"
import { allowedFor } from "./permission-rules"

/**
 * Every permission, grouped by area, as a list of checkboxes. Mobile first:
 * one column of rows, never a wide grid. Permissions the role can never hold
 * (a sanchalak and anything not scoped to their mandal) are shown greyed with
 * the reason, so nobody hunts for a box that cannot be ticked.
 */
export function PermissionList({
  catalogue,
  role,
  checked,
  onToggle,
  disabled,
  note,
}: {
  catalogue: PermissionInfo[]
  role: TeamRole
  checked: ReadonlySet<Permission>
  onToggle: (key: Permission, on: boolean) => void
  disabled?: boolean
  /** A word beside one row, e.g. "Added for them". */
  note?: (key: Permission) => React.ReactNode
}) {
  const areas = [...new Set(catalogue.map((p) => p.area))]
  return (
    <div className="flex flex-col gap-3">
      {areas.map((area) => {
        const items = catalogue.filter((p) => p.area === area)
        return (
          <Card key={area} className="gap-0 p-0">
            <div className="border-b border-border px-4 py-2.5">
              <CardTitle>{area}</CardTitle>
            </div>
            <ul className="divide-y divide-border">
              {items.map((p) => {
                const allowed = allowedFor(role, p)
                const extra = note?.(p.key)
                return (
                  <li key={p.key} className="px-4 py-2.5">
                    <Checkbox
                      checked={allowed && checked.has(p.key)}
                      disabled={disabled || !allowed}
                      onChange={(event) => onToggle(p.key, event.target.checked)}
                      label={
                        <span className="flex flex-wrap items-center gap-1.5">
                          {p.label}
                          {p.sensitive && (
                            <Badge variant="warning">
                              <RiAlertLine className="size-3" />
                              Sensitive
                            </Badge>
                          )}
                          {extra}
                        </span>
                      }
                      description={
                        !allowed
                          ? "Not for sanchalaks: it is not limited to one mandal."
                          : p.hint
                      }
                    />
                  </li>
                )
              })}
            </ul>
          </Card>
        )
      })}
    </div>
  )
}

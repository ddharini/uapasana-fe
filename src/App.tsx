import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import * as React from "react"
import { BrowserRouter, Navigate, Route, Routes } from "react-router"

import { AppShell } from "@/components/layout/AppShell"
import { type Permission, useAccess } from "@/lib/access"
import { isTeam, useSession } from "@/lib/auth-client"
import { AccessPending } from "@/routes/AccessPending"

/**
 * Each screen is its own chunk, fetched the first time it is opened: a
 * devotee on the public form downloads the form, not the whole desk. Routes
 * export named components, hence the `.then`.
 */
const page = <K extends string>(
  load: () => Promise<Record<K, React.ComponentType>>,
  name: K
) => React.lazy(() => load().then((module) => ({ default: module[name] })))

const AcceptInvite = page(() => import("@/routes/AcceptInvite"), "AcceptInvite")
const Accommodation = page(
  () => import("@/routes/Accommodation"),
  "Accommodation"
)
const AccommodationPlace = page(
  () => import("@/routes/AccommodationPlace"),
  "AccommodationPlace"
)
const AdminTeam = page(() => import("@/routes/AdminTeam"), "AdminTeam")
const Assistant = page(() => import("@/routes/Assistant"), "Assistant")
const Dashboard = page(() => import("@/routes/Dashboard"), "Dashboard")
const EditMyRegistration = page(
  () => import("@/routes/EditMyRegistration"),
  "EditMyRegistration"
)
const EditRegistration = page(
  () => import("@/routes/EditRegistration"),
  "EditRegistration"
)
const CoordinatorPage = page(
  () => import("@/routes/CoordinatorPage"),
  "CoordinatorPage"
)
const Vastra = page(() => import("@/routes/Vastra"), "Vastra")
const VastraRegister = page(
  () => import("@/routes/VastraRegister"),
  "VastraRegister"
)
const Login = page(() => import("@/routes/Login"), "Login")
const Logs = page(() => import("@/routes/Logs"), "Logs")
const Permissions = page(() => import("@/routes/Permissions"), "Permissions")
const NewRegistration = page(
  () => import("@/routes/NewRegistration"),
  "NewRegistration"
)
const PlaceEditor = page(() => import("@/routes/PlaceEditor"), "PlaceEditor")
const PublicSchedule = page(
  () => import("@/routes/PublicSchedule"),
  "PublicSchedule"
)
const Register = page(() => import("@/routes/Register"), "Register")
const Reports = page(() => import("@/routes/Reports"), "Reports")
const ReportApp = page(() => import("@/routes/ReportApp"), "ReportApp")
const LiveReport = page(() => import("@/routes/LiveReport"), "LiveReport")
const RegistrationDetail = page(
  () => import("@/routes/RegistrationDetail"),
  "RegistrationDetail"
)
const Registrations = page(
  () => import("@/routes/Registrations"),
  "Registrations"
)
const Schedule = page(() => import("@/routes/Schedule"), "Schedule")
const VipGuests = page(() => import("@/routes/GuestList"), "VipGuests")
const Guests = page(() => import("@/routes/GuestList"), "Guests")
const Attendance = page(() => import("@/routes/Attendance"), "Attendance")
const AttendanceScan = page(() => import("@/routes/AttendanceScan"), "AttendanceScan")
const EntryPass = page(() => import("@/routes/EntryPass"), "EntryPass")
const VipPass = page(() => import("@/routes/GuestPass"), "VipPass")
const GuestPassPage = page(() => import("@/routes/GuestPass"), "GuestPassPage")
const WhatsApp = page(() => import("@/routes/WhatsApp"), "WhatsApp")
const SendMessages = page(() => import("@/routes/SendMessages"), "SendMessages")
const NewMessage = page(() => import("@/routes/NewMessage"), "NewMessage")
const MessageDetail = page(
  () => import("@/routes/MessageDetail"),
  "MessageDetail"
)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Poll explicitly where data needs to stay fresh. The global
      // refetch-on-focus is off — it would otherwise fire a burst of requests
      // every time someone alt-tabs back.
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5000,
    },
  },
})

/**
 * Lets the team (Super Admin, Admin, Sanchalak) through to the desk.
 *
 * Signed out goes to the login screen. Signed in without a team role (anyone
 * can create an account there) stops at a waiting screen: the API would refuse
 * every request anyway, and an empty dashboard full of errors explains nothing.
 */
function RequireAuth({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = useSession()

  // Render nothing rather than a redirect while the session is still being
  // resolved — redirecting first would bounce every signed-in user through
  // /login on a hard refresh.
  if (isPending) return null
  if (!session) return <Navigate to="/login" replace />
  if (!isTeam(session.user.role)) return <AccessPending />

  return <>{children}</>
}

/**
 * A screen that needs one permission (lib/access.ts). Without it, the person
 * lands on the overview. This only hides the screen — every endpoint checks
 * the permission again on the server.
 */
function RequirePermission({
  permission,
  children,
}: {
  permission: Permission
  children: React.ReactNode
}) {
  const access = useAccess()
  // Wait for the answer rather than bouncing someone who does have it.
  if (access.isPending) return null
  if (!access.data?.permissions.includes(permission))
    return <Navigate to="/" replace />
  return <>{children}</>
}

/** The Super Admin's screens. Not a permission: nothing on the grid gives them. */
function RequireSuperAdmin({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession()
  if (session?.user.role !== "super_admin") return <Navigate to="/" replace />
  return <>{children}</>
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        {/* Only the very first screen waits here; later navigations keep the
            current screen up while the next one loads. */}
        <React.Suspense fallback={null}>
          <Routes>
            <Route path="/login" element={<Login />} />
            {/* Public: devotees register here without an account. */}
            <Route path="/register" element={<Register />} />
            {/* Public: a devotee changes their own, after an OTP on the contact number. */}
            <Route path="/register/edit" element={<EditMyRegistration />} />
            {/* Public: the published schedule, the link shared with devotees. */}
            <Route path="/schedule" element={<PublicSchedule />} />
            {/* Public, in Gujarati: the Dashabdi outfits form, shared with the
                Ahmedabad mandal only. */}
            <Route path="/vastra/register" element={<VastraRegister />} />
            {/* Public: a mandal coordinator's own link, opened with a WhatsApp
                code (src/features/coordinator). */}
            <Route path="/coordinator/:key" element={<CoordinatorPage />} />
            {/* Public: an invitee may not have an account yet. */}
            <Route path="/invite/:token" element={<AcceptInvite />} />
            {/* Public, read-only: the daily reports as a spreadsheet, at the one
                link the 4 pm WhatsApp message carries (src/features/live-report).
                The key in it is what opens it. */}
            <Route path="/live-report/:key" element={<LiveReport />} />
            {/* Public: what a VIP pass's QR code opens — a volunteer at the
                gate scans it with their phone's camera, no login. The signed
                token in it is what makes it real (src/features/guests). The
                same page in blue for Guests, at /guest-pass. */}
            <Route path="/vip-pass/:token" element={<VipPass />} />
            <Route path="/guest-pass/:token" element={<GuestPassPage />} />
            {/* Public: what a person's entry-pass QR opens. Reads the person's
                details afresh on each scan; counts no one (src/features/attendance). */}
            <Route path="/entry-pass/:token" element={<EntryPass />} />
            {/* Full screen for a volunteer's phone at the gate: the camera scanner. */}
            <Route
              path="/attendance/scan"
              element={
                <RequireAuth>
                  <RequirePermission permission="attendance.scan">
                    <AttendanceScan />
                  </RequirePermission>
                </RequireAuth>
              }
            />
            {/* Full screen, outside the desk's layout: the Report App has its
                own header and bottom bar, like an app on the phone. */}
            <Route
              path="/report-app"
              element={
                <RequireAuth>
                  <RequirePermission permission="reports.view">
                    <ReportApp />
                  </RequirePermission>
                </RequireAuth>
              }
            />
            <Route
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route index element={<Dashboard />} />
              <Route
                path="registrations"
                element={
                  <RequirePermission permission="registrations.view">
                    <Registrations />
                  </RequirePermission>
                }
              />
              <Route
                path="registrations/new"
                element={
                  <RequirePermission permission="registrations.create">
                    <NewRegistration />
                  </RequirePermission>
                }
              />
              <Route
                path="registrations/:id"
                element={
                  <RequirePermission permission="registrations.view">
                    <RegistrationDetail />
                  </RequirePermission>
                }
              />
              <Route
                path="registrations/:id/edit"
                element={
                  <RequirePermission permission="registrations.edit">
                    <EditRegistration />
                  </RequirePermission>
                }
              />
              <Route
                path="attendance"
                element={
                  <RequirePermission permission="attendance.view">
                    <Attendance />
                  </RequirePermission>
                }
              />
              <Route
                path="vip"
                element={
                  <RequirePermission permission="vip.manage">
                    <VipGuests />
                  </RequirePermission>
                }
              />
              <Route
                path="guests"
                element={
                  <RequirePermission permission="guests.manage">
                    <Guests />
                  </RequirePermission>
                }
              />
              <Route
                path="accommodation"
                element={
                  <RequirePermission permission="accommodation.view">
                    <Accommodation />
                  </RequirePermission>
                }
              />
              <Route
                path="vastra"
                element={
                  <RequirePermission permission="vastra.view">
                    <Vastra />
                  </RequirePermission>
                }
              />
              <Route
                path="accommodation/places/new"
                element={
                  <RequirePermission permission="accommodation.places">
                    <PlaceEditor />
                  </RequirePermission>
                }
              />
              <Route
                path="accommodation/places/:id"
                element={
                  <RequirePermission permission="accommodation.view">
                    <AccommodationPlace />
                  </RequirePermission>
                }
              />
              <Route
                path="accommodation/places/:id/edit"
                element={
                  <RequirePermission permission="accommodation.places">
                    <PlaceEditor />
                  </RequirePermission>
                }
              />
              <Route
                path="admin"
                element={
                  <RequirePermission permission="team.view">
                    <AdminTeam />
                  </RequirePermission>
                }
              />
              {/* Super Admin only: the grid, per-person exceptions, and the log. */}
              <Route
                path="admin/permissions"
                element={
                  <RequireSuperAdmin>
                    <Permissions />
                  </RequireSuperAdmin>
                }
              />
              <Route
                path="admin/reports"
                element={
                  <RequirePermission permission="reports.view">
                    <Reports />
                  </RequirePermission>
                }
              />
              <Route
                path="admin/assistant"
                element={
                  <RequirePermission permission="assistant.use">
                    <Assistant />
                  </RequirePermission>
                }
              />
              <Route
                path="admin/logs"
                element={
                  <RequirePermission permission="logs.view">
                    <Logs />
                  </RequirePermission>
                }
              />
              <Route
                path="admin/whatsapp"
                element={
                  <RequirePermission permission="whatsapp.view">
                    <WhatsApp />
                  </RequirePermission>
                }
              />
              <Route
                path="admin/messages"
                element={
                  <RequirePermission permission="messages.send">
                    <SendMessages />
                  </RequirePermission>
                }
              />
              <Route
                path="admin/messages/new"
                element={
                  <RequirePermission permission="messages.send">
                    <NewMessage />
                  </RequirePermission>
                }
              />
              <Route
                path="admin/messages/:id"
                element={
                  <RequirePermission permission="messages.send">
                    <MessageDetail />
                  </RequirePermission>
                }
              />
              {/* The editor. Devotees see the published copy at /schedule. */}
              <Route
                path="admin/schedule"
                element={
                  <RequirePermission permission="schedule.edit">
                    <Schedule />
                  </RequirePermission>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </React.Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App

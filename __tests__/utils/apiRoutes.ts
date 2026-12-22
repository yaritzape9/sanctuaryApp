import { beforeEach, type Mock } from "vitest"
import type { Session } from "next-auth"
import { readdirSync, statSync } from "fs"
import path from "path"
import { auth } from "@/lib/auth"
import * as sightings from "@/app/api/sightings/route"
import * as confirm from "@/app/api/sightings/[id]/confirm/route"
import * as contacts from "@/app/api/contacts/route"
import * as contact from "@/app/api/contacts/[contactId]/route"
import * as panicTrigger from "@/app/api/panic/trigger/route"
import * as panicSafe from "@/app/api/panic/safe/route"
import * as register from "@/app/api/auth/register/route"
import { mockSession } from "./mockAuth"
import { routeRequest, setupRouteTests } from "./routeTest"

/**
 * One table of every API proxy route, shared by proxyContract.test.ts (auth and error
 * rules) and noLeak.test.ts (no personal data). A test file that imports this must
 * first call vi.mock("@/lib/auth", () => ({ auth: vi.fn() })): Vitest applies a mock
 * only when the test file itself declares it.
 */

export const mockAuth = auth as unknown as Mock<() => Promise<Session | null>>

type Handler = (req: never, ctx: { params: Promise<never> }) => Promise<Response>

export type ApiRoute = {
  /** Path under app/api */
  file: string
  method: "GET" | "POST" | "PUT" | "DELETE"
  handler: Handler
  /** "session": needs a signed-in user with a backend token. "public": anyone */
  auth: "session" | "public"
  /** What a regular user gets when the backend can't be reached */
  unreachable: { status: number; error: string }
  /** Whether a DEV user sees the real error as `detail` */
  devDetail: boolean
  /** The backend returns a list */
  list?: boolean
  params?: Record<string, string>
}

const SIGHTINGS_DOWN = { status: 502, error: "Unable to reach sightings service" }
const PANIC_DOWN = { status: 502, error: "Unable to reach panic service" }

// Every route.ts under app/api must be here or in EXCLUDED (proxyContract.test.ts checks)
export const ROUTES: ApiRoute[] = [
  { file: "sightings/route.ts", method: "GET", handler: sightings.GET, auth: "public", unreachable: SIGHTINGS_DOWN, devDetail: true, list: true },
  { file: "sightings/route.ts", method: "POST", handler: sightings.POST, auth: "session", unreachable: SIGHTINGS_DOWN, devDetail: true },
  { file: "sightings/[id]/confirm/route.ts", method: "POST", handler: confirm.POST, auth: "session", unreachable: SIGHTINGS_DOWN, devDetail: true, params: { id: "s1" } },
  { file: "contacts/route.ts", method: "GET", handler: contacts.GET, auth: "session", unreachable: { status: 500, error: "Proxy error" }, devDetail: true, list: true },
  { file: "contacts/route.ts", method: "POST", handler: contacts.POST, auth: "session", unreachable: { status: 500, error: "Proxy error" }, devDetail: true },
  { file: "contacts/[contactId]/route.ts", method: "PUT", handler: contact.PUT, auth: "session", unreachable: { status: 502, error: "Failed to update contact" }, devDetail: true, params: { contactId: "c1" } },
  { file: "contacts/[contactId]/route.ts", method: "DELETE", handler: contact.DELETE, auth: "session", unreachable: { status: 502, error: "Failed to delete contact" }, devDetail: true, params: { contactId: "c1" } },
  { file: "panic/trigger/route.ts", method: "POST", handler: panicTrigger.POST, auth: "session", unreachable: PANIC_DOWN, devDetail: true },
  { file: "panic/safe/route.ts", method: "POST", handler: panicSafe.POST, auth: "session", unreachable: PANIC_DOWN, devDetail: true },
  // Signup has no session, so not even a DEV user gets detail
  { file: "auth/register/route.ts", method: "POST", handler: register.POST, auth: "public", unreachable: { status: 502, error: "Unable to create account" }, devDetail: false },
]

// NextAuth's own handlers: responses come from the library, not from our backend
export const EXCLUDED = ["auth/[...nextauth]/route.ts"]

export const routeName = (route: ApiRoute) => `${route.method} ${route.file}`

/** [name, route] pairs for it.each / describe.each */
export const named = (routes: ApiRoute[]) => routes.map((r) => [routeName(r), r] as const)

/** Every route.ts under app/api, as paths relative to it */
export function routeFiles(dir = path.resolve(__dirname, "../../app/api"), base = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return routeFiles(full, base)
    return name === "route.ts" ? [path.relative(base, full).split(path.sep).join("/")] : []
  })
}

// A body every route accepts as valid
const VALID_BODY = { email: "a@b.co", password: "long-enough-password", name: "Ana", lat: 1, lng: 2 }

/** Calls a route the way Next.js would, with a valid body unless one is given. */
export function callRoute(route: ApiRoute, opts: { body?: unknown; headers?: Record<string, string> } = {}) {
  const hasBody = route.method === "POST" || route.method === "PUT"
  const req = routeRequest(route.method, {
    headers: opts.headers,
    body: hasBody ? (opts.body ?? VALID_BODY) : undefined,
  })
  return route.handler(req as never, { params: Promise.resolve(route.params ?? {}) as never })
}

/** setupRouteTests() plus a signed-in regular user by default. */
export function setupProxyTests() {
  setupRouteTests()
  beforeEach(() => {
    mockAuth.mockReset()
    mockAuth.mockResolvedValue(mockSession())
  })
}

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest"
import type { Session } from "next-auth"
import type { NextRequest } from "next/server"
import { readdirSync, statSync } from "fs"
import path from "path"
import { mockSession } from "../utils/mockAuth"

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
import { auth } from "@/lib/auth"
import * as sightings from "@/app/api/sightings/route"
import * as confirm from "@/app/api/sightings/[id]/confirm/route"
import * as contacts from "@/app/api/contacts/route"
import * as contact from "@/app/api/contacts/[contactId]/route"
import * as panicTrigger from "@/app/api/panic/trigger/route"
import * as panicSafe from "@/app/api/panic/safe/route"
import * as register from "@/app/api/auth/register/route"

/**
 * Data policy (roadmap 3.1), frontend half: whatever the backend sends, a proxy route
 * passes only allowlisted fields to the browser. A fake backend answers every route with
 * success and error bodies full of personal data, and none of it may come through.
 * Mirrors the backend's NoLeakResponseTest.
 */

const mockAuth = auth as unknown as Mock<() => Promise<Session | null>>
const mockFetch = vi.fn()
global.fetch = mockFetch as unknown as typeof fetch

const PLANTED = {
  userId: "user-id-7f3a9c",
  reportedBy: "reporter-id-51be02",
  confirmations: ["confirmer-id-c40d18"],
  email: "maria.lopez@example.com",
  token: "backend-jwt-planted",
  path: "/internal/stack/trace",
}
// Field names as JSON keys ("email":), so a fixed message that says "email" is fine
const PLANTED_TEXT = [
  ...Object.keys(PLANTED).map((key) => `"${key}":`),
  PLANTED.userId, PLANTED.reportedBy, PLANTED.confirmations[0], PLANTED.email, PLANTED.token, PLANTED.path,
]

// Every field any route legitimately returns, plus the planted ones
const RECORD = {
  id: "record-1", location: "Main St", description: "Two vans", lat: 40.7, lng: -74, status: "sent",
  createdAt: "2026-12-09T12:00:00", name: "Ana", phone: "+12125550100", relationship: "PARENT",
  sent: 1, failed: 0, ...PLANTED,
}

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>
type Route = { file: string; method: string; handler: Handler; list?: boolean; params?: Record<string, string> }

// Every file under app/api with a route.ts must appear here (see the first test)
const ROUTES: Route[] = [
  { file: "sightings/route.ts", method: "GET", handler: sightings.GET as unknown as Handler, list: true },
  { file: "sightings/route.ts", method: "POST", handler: sightings.POST as unknown as Handler },
  { file: "sightings/[id]/confirm/route.ts", method: "POST", handler: confirm.POST as unknown as Handler, params: { id: "s1" } },
  { file: "contacts/route.ts", method: "GET", handler: contacts.GET as unknown as Handler, list: true },
  { file: "contacts/route.ts", method: "POST", handler: contacts.POST as unknown as Handler },
  { file: "contacts/[contactId]/route.ts", method: "PUT", handler: contact.PUT as unknown as Handler, params: { contactId: "c1" } },
  { file: "contacts/[contactId]/route.ts", method: "DELETE", handler: contact.DELETE as unknown as Handler, params: { contactId: "c1" } },
  { file: "panic/trigger/route.ts", method: "POST", handler: panicTrigger.POST as unknown as Handler },
  { file: "panic/safe/route.ts", method: "POST", handler: panicSafe.POST as unknown as Handler },
  { file: "auth/register/route.ts", method: "POST", handler: register.POST as unknown as Handler },
]
// NextAuth's own handlers: responses come from the library, not from our backend
const EXCLUDED = ["auth/[...nextauth]/route.ts"]

function routeFiles(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return routeFiles(full, base)
    return name === "route.ts" ? [path.relative(base, full).split(path.sep).join("/")] : []
  })
}

function backendReplies(status: number, body: unknown) {
  const text = JSON.stringify(body)
  mockFetch.mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => JSON.parse(text),
    text: async () => text,
  })
}

async function call(route: Route) {
  const req = new Request("http://localhost", {
    method: route.method,
    ...(route.method === "GET" || route.method === "DELETE"
      ? {}
      : { body: JSON.stringify({ email: "a@b.co", password: "long-enough-password", name: "Ana", lat: 1, lng: 2 }) }),
  }) as unknown as NextRequest
  const res = await route.handler(req, { params: Promise.resolve(route.params ?? {}) })
  return { status: res.status, text: await res.text() }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockAuth.mockResolvedValue(mockSession({ role: "USER" }))
})

describe("no-leak responses", () => {
  it("lists every API route", () => {
    const files = routeFiles(path.resolve(__dirname, "../../app/api"))
    const listed = new Set([...ROUTES.map((r) => r.file), ...EXCLUDED])
    expect(files.filter((f) => !listed.has(f)), "add new routes to ROUTES in noLeak.test.ts").toEqual([])
  })

  it.each(ROUTES.map((r) => [`${r.method} ${r.file}`, r] as const))(
    "%s passes no planted data on success",
    async (_name, route) => {
      backendReplies(200, route.list ? [RECORD] : RECORD)
      const { status, text } = await call(route)

      expect(status).toBeLessThan(300)
      for (const planted of PLANTED_TEXT) expect(text).not.toContain(planted)
    }
  )

  it.each([400, 403, 404, 409, 422, 500, 502].flatMap((code) =>
    ROUTES.map((r) => [`${r.method} ${r.file} on ${code}`, r, code] as const)
  ))("%s passes no planted data", async (_name, route, code) => {
    backendReplies(code, { message: "Already confirmed", status: code, ...PLANTED })
    const { status, text } = await call(route)

    expect(status).toBeGreaterThanOrEqual(400)
    for (const planted of PLANTED_TEXT) expect(text).not.toContain(planted)
  })
})

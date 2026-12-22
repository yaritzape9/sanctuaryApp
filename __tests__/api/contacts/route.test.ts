import { describe, it, expect, vi } from "vitest"
import { backendCall, backendReplies, routeRequest, sentBody } from "../../utils/routeTest"

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
import { setupProxyTests } from "../../utils/apiRoutes"
import { GET, POST } from "@/app/api/contacts/route"

// Auth, Bearer forwarding and unreachable-backend errors: proxyContract.test.ts

setupProxyTests()

describe("GET /api/contacts", () => {
  it("asks for the user's contacts with no userId in the URL and returns them", async () => {
    backendReplies(200, [{ id: "c1", name: "Ana", phone: "+12125550100", relationship: "PARENT" }])

    const res = await GET()

    expect(backendCall().url).toMatch(/\/api\/contacts$/)
    expect(await res.json()).toEqual([{ id: "c1", name: "Ana", phone: "+12125550100", relationship: "PARENT" }])
  })

  it("passes the backend's error status with only its message", async () => {
    backendReplies(400, { status: 400, message: "Invalid fields: phone", path: "/api/contacts" })

    const res = await GET()

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ message: "Invalid fields: phone" })
  })
})

describe("POST /api/contacts", () => {
  it("never forwards a userId, even when the client sends one", async () => {
    backendReplies(201, { id: "c1" })

    const res = await POST(routeRequest("POST", { body: { name: "Jane", userId: "victim-user" } }))

    expect(sentBody()).toEqual({ name: "Jane" })
    expect(res.status).toBe(201)
  })
})

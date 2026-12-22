import { vi, describe, it, expect } from "vitest"
import { backendCall, backendReplies, mockFetch, routeRequest, sentBody, setupRouteTests } from "../../utils/routeTest"
import { POST } from "@/app/api/auth/register/route"

// No Authorization header and the unreachable-backend error: proxyContract.test.ts

setupRouteTests()

const EMAIL = "new@example.com"
const PASSWORD = "long-enough-password"
const signup = (body: unknown = { email: EMAIL, password: PASSWORD }) => POST(routeRequest("POST", { body }))

describe("POST /api/auth/register proxy", () => {
  it("forwards only email and password, dropping every other field", async () => {
    backendReplies(200, { userId: "u1", token: "jwt" })

    await signup({ email: EMAIL, password: PASSWORD, role: "ADMIN", phone: "+15555555555" })

    expect(backendCall().url).toMatch(/\/api\/auth\/register$/)
    expect(sentBody()).toEqual({ email: EMAIL, password: PASSWORD })
  })

  it("never passes the backend's token or user ID to the browser", async () => {
    backendReplies(200, { userId: "secret-user-id", token: "secret-jwt" })

    const res = await signup()

    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ success: true })
  })

  it("maps a duplicate email to a fixed 409 message", async () => {
    backendReplies(409, { error: "backend wording" })

    const res = await signup()

    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: "An account with this email already exists." })
  })

  it("maps a backend 400 to a fixed message", async () => {
    backendReplies(400, { message: "Invalid fields: password" })

    const res = await signup()
    const body = await res.json()

    expect(res.status).toBe(400)
    expect(body.error).toContain("12 to 72 characters")
    expect(JSON.stringify(body)).not.toContain("Invalid fields")
  })

  it("returns a generic 502 with no detail when the backend fails, and logs no credentials", async () => {
    backendReplies(500, { message: "internal text" })

    const res = await signup()

    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: "Unable to create account" })
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(logged).not.toContain(EMAIL)
    expect(logged).not.toContain(PASSWORD)
  })

  it.each([
    ["malformed JSON", "{not json"],
    ["non-string fields", { email: { $ne: "" }, password: 123 }],
  ])("rejects %s without calling the backend", async (_case, body) => {
    const res = await signup(body)

    expect(res.status).toBe(400)
    expect(mockFetch).not.toHaveBeenCalled()
  })
})

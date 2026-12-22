import { describe, it, expect, vi } from "vitest"
import { backendCall, backendReplies, backendRepliesText, routeRequest, sentBody } from "../../../utils/routeTest"

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
import { setupProxyTests } from "../../../utils/apiRoutes"
import { DELETE, PUT } from "@/app/api/contacts/[contactId]/route"

// Auth, Bearer forwarding and unreachable-backend errors: proxyContract.test.ts

setupProxyTests()

const params = Promise.resolve({ contactId: "contact-1" })

describe("DELETE /api/contacts/[contactId]", () => {
  it("deletes that contact and returns an empty 204", async () => {
    backendReplies(204)

    const res = await DELETE(routeRequest("DELETE"), { params })

    expect(backendCall().url).toMatch(/\/api\/contacts\/contact-1$/)
    expect(backendCall().init.method).toBe("DELETE")
    expect(res.status).toBe(204)
    expect(await res.text()).toBe("")
  })

  it("passes through another backend status with no body", async () => {
    backendReplies(404, { message: "Contact not found" })

    const res = await DELETE(routeRequest("DELETE"), { params })

    expect(res.status).toBe(404)
    expect(await res.text()).toBe("")
  })
})

describe("PUT /api/contacts/[contactId]", () => {
  it("updates that contact and never forwards a userId, even when the client sends one", async () => {
    backendReplies(200, { id: "contact-1", name: "Jane" })

    const res = await PUT(routeRequest("PUT", { body: { name: "Jane", userId: "victim-user" } }), { params })

    expect(backendCall().url).toMatch(/\/api\/contacts\/contact-1$/)
    expect(sentBody()).toEqual({ name: "Jane" })
    expect(await res.json()).toEqual({ id: "contact-1", name: "Jane" })
  })

  it("returns null instead of throwing when the backend's error body isn't JSON", async () => {
    backendRepliesText(403, "")

    const res = await PUT(routeRequest("PUT", { body: { name: "Jane" } }), { params })

    expect(res.status).toBe(403)
    expect(await res.json()).toBeNull()
  })
})

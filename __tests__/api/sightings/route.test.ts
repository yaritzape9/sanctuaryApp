import { describe, it, expect, vi } from "vitest"
import { mockSession } from "../../utils/mockAuth"
import { backendReplies, routeRequest, sentBody } from "../../utils/routeTest"

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
import { mockAuth, setupProxyTests } from "../../utils/apiRoutes"
import { GET, POST } from "@/app/api/sightings/route"

// Auth, Bearer forwarding and unreachable-backend errors: proxyContract.test.ts

setupProxyTests()

const report = (body: unknown = { location: "Main St", lat: 1, lng: 2 }) => routeRequest("POST", { body })

describe("GET /api/sightings", () => {
  it("returns the backend's sightings", async () => {
    backendReplies(200, [{ id: "s1", location: "Main St" }])

    expect(await (await GET()).json()).toEqual([{ id: "s1", location: "Main St" }])
  })

  it("returns a generic error with the backend's status", async () => {
    backendReplies(503)

    const res = await GET()

    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: "Failed to fetch sightings" })
  })

  it("shows a DEV user the backend's status as detail", async () => {
    mockAuth.mockResolvedValue(mockSession({ role: "DEV" }))
    backendReplies(503)

    expect((await (await GET()).json()).detail.status).toBe(503)
  })
})

describe("POST /api/sightings", () => {
  it("forwards the report and returns the created sighting with a 201", async () => {
    backendReplies(200, { id: "s1", status: "pending" })

    const res = await POST(report({ location: "Main St", lat: 5, lng: 6 }))

    expect(sentBody()).toEqual({ location: "Main St", lat: 5, lng: 6 })
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ id: "s1", status: "pending" })
  })

  it("uses the backend's message on an error", async () => {
    backendReplies(422, { message: "Duplicate sighting" })

    const res = await POST(report())

    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: "Duplicate sighting" })
  })

  it("falls back to a generic message when the backend sends none", async () => {
    backendReplies(500, null)

    expect(await (await POST(report())).json()).toEqual({ error: "Failed to create sighting" })
  })

  it("shows a DEV user the backend's message as detail", async () => {
    mockAuth.mockResolvedValue(mockSession({ role: "DEV" }))
    backendReplies(422, { message: "Duplicate sighting" })

    expect((await (await POST(report())).json()).detail.message).toBe("Duplicate sighting")
  })
})

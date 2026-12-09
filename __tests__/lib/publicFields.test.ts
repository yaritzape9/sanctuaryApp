import { describe, it, expect } from "vitest"
import {
  backendMessage, toPublicContact, toPublicContacts, toPublicError, toPublicSighting, toPublicSightings,
} from "@/lib/publicFields"

describe("publicFields", () => {
  it("keeps only a sighting's public fields", () => {
    const raw = {
      id: "s1", location: "Main St", description: "Two vans", lat: 40.7, lng: -74, status: "pending",
      createdAt: "2026-12-09T12:00:00", reportedBy: "u1", confirmations: ["u2"], removed: false,
    }
    expect(toPublicSighting(raw)).toEqual({
      id: "s1", location: "Main St", description: "Two vans", lat: 40.7, lng: -74, status: "pending",
      createdAt: "2026-12-09T12:00:00",
    })
  })

  it("keeps only a contact's public fields", () => {
    const raw = { id: "c1", name: "Ana", phone: "+12125550100", relationship: "PARENT", userId: "u1", createdAt: "x" }
    expect(toPublicContact(raw)).toEqual({ id: "c1", name: "Ana", phone: "+12125550100", relationship: "PARENT" })
  })

  it("leaves missing fields out instead of inventing them", () => {
    expect(toPublicContact({ id: "c1" })).toEqual({ id: "c1" })
  })

  it("returns null for anything that isn't an object", () => {
    for (const value of [null, undefined, "text", 3, ["a"]]) {
      expect(toPublicSighting(value)).toBeNull()
    }
  })

  it("maps lists and skips items that aren't objects", () => {
    expect(toPublicSightings([{ id: "s1", reportedBy: "u1" }, "junk", null])).toEqual([{ id: "s1" }])
    expect(toPublicContacts({ not: "a list" })).toEqual([])
  })

  it("passes a backend message only when it is text", () => {
    expect(backendMessage({ message: "Invalid fields: phone", path: "/x" })).toBe("Invalid fields: phone")
    expect(backendMessage({ message: { userId: "u1" } })).toBeUndefined()
    expect(backendMessage(null)).toBeUndefined()
    expect(toPublicError({ message: "Already confirmed", userId: "u1" })).toEqual({ message: "Already confirmed" })
    expect(toPublicError({ userId: "u1" })).toBeNull()
  })
})

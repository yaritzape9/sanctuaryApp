// Allowlists for what the proxy routes pass to the browser (roadmap 3.1).
// The backend already strips private fields; this is a second layer, so a backend slip
// (a new entity field, a userId, an error with internals) never reaches the page.
// Adding a field means adding it here too.

const SIGHTING_FIELDS = ["id", "location", "description", "lat", "lng", "status", "createdAt"] as const
const CONTACT_FIELDS = ["id", "name", "phone", "relationship"] as const

type Picked<K extends string> = Partial<Record<K, unknown>>

function pick<K extends string>(value: unknown, keys: readonly K[]): Picked<K> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null
  const source = value as Record<string, unknown>
  const out: Picked<K> = {}
  for (const key of keys) {
    if (key in source) out[key] = source[key]
  }
  return out
}

function pickAll<K extends string>(value: unknown, keys: readonly K[]): Picked<K>[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => pick(item, keys)).filter((item): item is Picked<K> => item !== null)
}

export const toPublicSighting = (value: unknown) => pick(value, SIGHTING_FIELDS)
export const toPublicSightings = (value: unknown) => pickAll(value, SIGHTING_FIELDS)
export const toPublicContact = (value: unknown) => pick(value, CONTACT_FIELDS)
export const toPublicContacts = (value: unknown) => pickAll(value, CONTACT_FIELDS)

/** The backend error's `message`, only when it is text. The backend keeps it to fixed wording. */
export function backendMessage(data: unknown): string | undefined {
  const message = (data as { message?: unknown } | null)?.message
  return typeof message === "string" ? message : undefined
}

/** A backend error reduced to `{ message }`, or null when it has none. */
export function toPublicError(data: unknown): { message: string } | null {
  const message = backendMessage(data)
  return message === undefined ? null : { message }
}

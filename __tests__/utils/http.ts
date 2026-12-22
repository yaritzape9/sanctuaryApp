/**
 * Real Response objects for faking fetch. A new one per call, because a body can be read once.
 */
export function jsonResponse(body: unknown, status = 200): Response {
  // 204 and 304 can't carry a body
  if (status === 204 || status === 304) return new Response(null, { status })
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
}

export function textResponse(text: string, status = 200): Response {
  return new Response(text, { status })
}

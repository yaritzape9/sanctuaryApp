import { auth } from "@/lib/auth"
import { NextResponse } from "next/server"
import { errorResponse } from "@/lib/apiError"
import { toPublicContact, toPublicContacts, toPublicError } from "@/lib/publicFields"

const API_URL = process.env.SANCTUARY_API_URL ?? "http://localhost:8080"

export async function GET() {
  const session = await auth()
  if (!session?.user?.id || !session?.backendToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    // The backend reads the user from the JWT, so no userId goes in the URL
    const res = await fetch(`${API_URL}/api/contacts`, {
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${session.backendToken}`,
      },
    })

    const data = await res.json()
    return NextResponse.json(res.ok ? toPublicContacts(data) : toPublicError(data), { status: res.status })
  } catch (err) {
    return errorResponse(
      session,
      "GET /api/contacts",
      "Proxy error",
      500,
      err instanceof Error ? err.message : String(err)
    )
  }
}

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id || !session?.backendToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Drop any client-supplied userId; the backend takes identity from the JWT
  const body = await req.json()
  delete body.userId

  try {
    const res = await fetch(`${API_URL}/api/contacts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.backendToken}`,
      },
      body: JSON.stringify(body),
    })

    const data = await res.json()
    return NextResponse.json(res.ok ? toPublicContact(data) : toPublicError(data), { status: res.status })
  } catch (err) {
    return errorResponse(
      session,
      "POST /api/contacts",
      "Proxy error",
      500,
      err instanceof Error ? err.message : String(err)
    )
  }
}
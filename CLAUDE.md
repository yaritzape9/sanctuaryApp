# Sanctuary App — Frontend

Community safety web app for immigrant communities: ICE sighting map, panic
button, multilingual Know Your Rights guide, user profiles.

Repo: github.com/yaritzape9/sanctuaryApp
Backend sibling repo: ../sanctuary-backend

## Stack
Next.js 15 App Router, TypeScript, Tailwind CSS v4, NextAuth.js v5

## Built pages
/, /know-your-rights, /login, /signup, /map, /panic, /profile, /not-found

## Key components
Navbar, Footer (language switcher), BackToTop, Spinner, Skeleton,
Toast, ToastProvider, PageTransition, ReportModal

## Conventions
- LanguageContext lives at context/LanguageContext.tsx, like the other
  contexts. LanguageProvider is mounted once in components/Providers.tsx;
  useLanguage() throws outside it
- Lang type + languages array exported from lib/translations/knowYourRights.ts
- NextAuth v5 needs an explicit `callbacks` block to pipe token.sub into
  session.user.id
- Next.js 15 dynamic route `params` must be awaited as a Promise
- Toasts: `useToast()` from context/ToastContext.tsx returns `{ addToast }`.
  ToastProvider (mounted once in components/Providers.tsx) renders the only
  ToastContainer. Never render ToastContainer in a page or component
- Client calls to our /api/* routes go through `useDevFetch()` from
  app/hooks/useDevFetch.ts (`{ retry: true }` uses fetchWithRetry), so DEV
  users see failures in the DevErrorBanner. Pages still check res.ok and
  show their own toast for regular users
- Lint: `npm run lint` (eslint . --max-warnings 0) is a CI step, so any
  error or warning fails the PR. eslint.config.mjs uses FlatCompat because
  eslint-config-next 15 only ships legacy configs. `next build` skips lint
  (eslint.ignoreDuringBuilds). To try something quickly: `npm run dev` and
  `npm run build` never lint; silence one line with
  `// eslint-disable-next-line <rule> -- reason`; CI still blocks the merge
- API route tests: a new app/api route.ts goes in ROUTES in
  __tests__/utils/apiRoutes.ts (proxyContract.test.ts fails until it is).
  That table drives the shared auth, Bearer and unreachable-backend rules
  (proxyContract.test.ts) and noLeak.test.ts, so a route's own test file
  covers only what is particular to it. Use setupProxyTests() and the fake
  backend helpers in __tests__/utils/routeTest.ts (backendReplies,
  backendDown, sentBody, sentHeaders) instead of hand-built fetch mocks
- .env.local (gitignored): SANCTUARY_API_URL, plus dev stub
  SANCTUARY_DEV_JWT / SANCTUARY_DEV_USER_ID (being phased out via yp-auth* PRs)

## PR naming
yp-[featureName]

## Current status (update in the same commit as each PR)
- Completed: panic UI, contacts UI, sightings proxy routes, sightings UI
  (live map data, status pill only, no confirmation counts shown)
- Contacts API (yp-contactsDropUserId, pairs with backend
  yp-authMatrixContactsFix): backend reads the user from the JWT only.
  GET /api/contacts (no /{userId}); proxies never send userId in the URL,
  query or body, and strip any userId the client sends. Backend returns
  401 (not 403) for missing/invalid tokens.
- Google sign-in (yp-oauthSyncVerify): jwt callback sends only
  account.id_token to /api/auth/oauth-sync, never profile fields. A 401/409
  leaves the session without a backendToken (friendly 409 message on
  /login is a follow-up)
- Toasts (yp-globalToaster): one app-wide ToastProvider replaced the
  per-component hooks/useToast, so panic/profile toasts now show and toasts
  survive modal close and navigation
- Panic page (yp-panicPageHardening): requires a logged-in session, sends
  only { lat, lng } (never userId/email), and uses lib/fetchWithRetry.ts.
  The trigger proxy forwards only finite lat/lng. fetchWithRetry retries
  network errors, 5xx, 408 and 429 with backoff (500 ms, 1 s); any other
  4xx returns at once. Reuse it for other user-triggered fetches
- Language (yp-languageProviderMount): one LanguageContext, provider mounted
  app-wide, so the Footer switcher and the Know Your Rights picker share
  state. The choice is not persisted between visits (decided in 5.4)
- DEV errors (yp-devErrorSessionBuffer): reportError keeps the first error
  reported while the session loads in a ref (never state). Once the role is
  known, a DEV sees it and everyone else has it discarded. reportError is
  stable and reads the live session, so fetches started on page load still
  report correctly
- Fetch errors (yp-genericFetchErrors): map, profile, panic and ReportModal
  fetches use useDevFetch, which reports the proxy's DEV-only `detail` (or
  the status / network error) to the banner and clears it on success. Map
  confirm now shows an error toast; contacts load checks res.ok
- Signup (yp-signupFlow): the form collects only email and password (12 to
  72 characters) plus a confirm field. app/api/auth/register forwards only
  those two fields, returns fixed messages and never passes the backend JWT
  to the browser; the page then signs in through NextAuth. No retry on
  signup. A duplicate email is a 409 until 3.17 replaces it with "check your
  email"
- Login errors (yp-signupFlow): authorizeCredentials returns null on a 4xx
  and throws BackendUnavailableError on a 5xx or failed request, so the login
  page can show "can't reach the service" instead of a wrong-password message
- Lint (yp-eslintConfigFix): ESLint had never run (the config targeted
  eslint-config-next 16). Fixed for 15, all 15 problems cleared, and CI
  runs Typecheck → Lint → Test → Build
- Backend input validation (backend yp-inputValidation): contact phones are
  US-only. The backend accepts typed formats like "(212) 555-0100" and
  stores and returns "+12125550100"; anything else is 400 "Invalid fields:
  phone". Contact name is 1 to 100 characters, relationship required.
  Login/oauth-sync bodies with missing or oversized fields are 400 (still a
  4xx, so not "service unavailable"). Panic lat/lng are optional: a missing
  or bad location still sends the alert, and the SMS says "Their location
  could not be shared."
- Contact phone + panic location UI (yp-contactPhoneAndPanicLocationUi):
  the contacts form shows a US-only hint, and a 400 from the backend shows
  a friendly message under that row (mapped from the field names in
  "Invalid fields: ...", cleared on edit). The browser does not re-check
  phones; the backend is the only validator. Saved numbers show as the
  backend returns them (+1XXXXXXXXXX). /panic tells the user, in the toast
  and the status card, when the alert went out without their location
- Panic outcome UI (yp-panicOutcomeUi): the panic proxies forward only
  { status, sent, failed } (lib/panicResult.ts rebuilds it from those 3
  fields) with the backend's status: 200 sent/partial, 422 no_contacts,
  502 failed. A 200 with an unreadable body becomes an empty 200, never an
  error, so fetchWithRetry can't text contacts twice. /panic shows "Alert
  reached 2 of 3 contacts" on a partial send, and on 422 an inline notice
  with a link to /profile; /safe does the same for the all-clear
- Panic idempotency (yp-panicIdempotencyKey): each panic and all-clear press
  sends one Idempotency-Key (crypto.randomUUID) that fetchWithRetry reuses on
  every retry, so a lost reply can't text contacts twice. The proxies forward
  it only when it's a UUID (lib/panicResult.ts idempotencyHeaders). Both
  buttons are disabled while sending, so a double tap sends once
- No-leak responses (yp-noLeakResponseTests, pairs with the backend PR of
  the same name): the sightings and contacts proxies pass only allowlisted
  fields (lib/publicFields.ts): sightings {id, location, description, lat,
  lng, status, createdAt}, contacts {id, name, phone, relationship}, and on
  a backend error only { message } when it's text. A new field must be
  added there too. __tests__/api/noLeak.test.ts runs every app/api route
  against a fake backend full of personal data (every route comes from
  ROUTES in __tests__/utils/apiRoutes.ts). Backend errors are now 404/409/403 (confirm,
  delete) and 500 for anything unexpected
- Test cleanup (yp-testCleanup): shared route table and helpers in
  __tests__/utils, one contract test for the rules every proxy shares, one
  test for both panic proxies, and the duplicate api/contacts.test.ts
  removed. The contract test found that GET/POST /api/contacts called the
  backend with "Bearer undefined" when the session had no backend token;
  they now return 401 like every other route
- Panic shortcut removed (yp-removePanicShortcut): pressing "P" opened a
  dialog that said contacts would be notified, but it only opened /panic and
  never sent an alert. Alerts are sent only by the button on /panic. Don't
  add a keyboard shortcut back
- Location on demand (yp-locationOnDemand): the map never asks for location
  when it opens, it starts on San Francisco. locateUser() in app/map/page.tsx
  is the only place the map asks, and only from a button press: "Show my area"
  (no login, just moves the map) and "Use my location" in ReportModal (also
  drops the pin). A denied or failed request shows a toast
- Full roadmap lives in the "Sanctuary — Status & Backlog" Claude Doc
- In progress: yp-authCredentials (bridge NextAuth credentials login to
  backend JWT), then yp-authOAuth (Google sync), then yp-protectedRoutes
  (middleware; /map stays public with gated report/pin actions; /panic and
  /profile are nav-hidden + redirected for logged-out users)
- Backlog: unit tests + CI, Vercel deploy, /engineering page, footer language
  switcher wired to global state (blocked on backend translations API)

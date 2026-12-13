# NagarSetu — Audit & Plan (Prompt 0)

_Generated 2026-12-13. No code was changed in this step._

This is an audit of the **actual** code on branch `feat/phase-5-docs`, measured
against `CLAUDE.md` and the README roadmap, followed by a file-by-file plan for
Prompts 1–9 adjusted to what already exists.

> **Headline:** the **backend is mature** — it already implements Phases 1–3
> (hardening, workflow, AI) plus analytics, with a real Jest/Supertest suite. The
> **frontend is the gap**: functional legacy pages exist, but only the new
> `Landing` page follows the NagarSetu design system. There is **no client
> component library, no client test/lint tooling, and no MSW mocks**. Prompts
> 1/5/6 are largely done; the real remaining work is Prompts 2–4 (frontend
> rebuild), 8 (client tests/E2E/QA) and 9 (docs/deploy).

---

## 1. What already exists

### 1a. Server (`server/`) — substantial, CommonJS + Express

**Models** (`server/models/`)
- `User` — roles, ward/department refs, `refreshTokens[]` (hashed), `complaintsCount`, password `select:false`.
- `Complaint` — full lifecycle: status enum, severity, GeoJSON `location` (2dsphere), `upvotedBy[]`/`upvotes`, `statusHistory[]`, routing (`ward`, `department`, `assignedTo`), SLA (`deadlineAt`, `slaBreached`, `escalatedAt`), proof (`proofImageUrl`, `verificationDueAt`), AI (`aiStatus`, `embedding` select:false, `imageHash`, `duplicateScore`, `isSpam`, `resolutionCheck`). Indexes for geo, officer queue, SLA sweep, AI sweep.
- `Ward` (GeoJSON polygon), `Department` (handled categories), `AuditLog`.

**Routes** (`server/routes/`) — `auth`, `complaints`, `officer`, `admin`, `analytics`.
- `auth`: register/login/**refresh (rotating + reuse-detection)**/logout/me. Access token + httpOnly refresh cookie. Admin self-registration gated behind `ALLOW_ADMIN_REGISTRATION`.
- `complaints`: create (validate→upload order prevents orphaned Cloudinary files), public paginated list, public detail, `/my`, atomic upvote (`$addToSet`/`$pull` + `$inc`), verify. **Reporter email hidden on public routes** (only `/my`, the owner's own, returns email).
- `officer`, `admin`, `analytics`: queue/workbench, config CRUD, stats (aggregation), CSV export, hotspots/departments/public.

**Services** (`server/services/`) — `aiService`, `aiWorker`, `duplicateService`, `perceptualHash`, `routingService`, `slaService`, `stateMachine`, `analyticsService`, `auditService`, `geocodeService`, `emailService`, `metrics`.

**Infra** — `app.js` (Helmet + CSP, CORS allow-list, cookie-parser, pino-http, Swagger at `/api/docs`), `socket.js`, `config/` (db, cloudinary, logger, swagger), `middleware/` (auth, roles, isAdmin, rateLimiter, validate), `validators/index.js` (Zod), `utils/tokens.js`.

**Scripts** — `seed.js` (admin, refuses without `SEED_ADMIN_PASSWORD`), `seedDemo.js`, `evaluate.js`.

**Tests** (`server/tests/`) — 15 suites: auth, complaints, admin, officer, verify, analytics, routing, sla, stateMachine, duplicateService, perceptualHash, metrics, aiWorker, seed, validation. Jest coverage gate 70% (lines/stmts/fns), 50% branches.

### 1b. Client (`client/`) — functional, mostly pre-design-system

**Pages** (`client/src/pages/`) — `Landing` (new, NagarSetu), `MapPage`, `ReportForm`, `ComplaintDetail`, `MyComplaints`, `AdminDashboard`, `AdminConfig`, `OfficerDashboard`, `PublicDashboard`, `Login`, `Register`. (`Home.jsx` deleted, replaced by `Landing`.)
- **New, untracked:** `components/landing/*` (Header, Hero, PhoneMockup, StatsBand, HowItWorks, Features, Categories, TrackComplaint, OfficialsCTA, Footer, Reveal, icons), `data/landing.js`. These follow the design system.

**Components** — `Navbar`, `MapView`, `ComplaintCard`, `StatusBadge`, `StatusTimeline`, `AdminCharts`, `DepartmentPerformance`, `LanguageSwitcher`, `OfflineBanner`, `PrivateRoute`.

**Supporting** — `context/AuthContext`, hooks (`useGeolocation`, `useComplaintSocket`, `useOfflineSync`, `useSpeechRecognition`), `i18n/` (en+hi, react-i18next), `utils/` (api with single-flight 401 refresh, imageCompressor, offlineQueue), PWA via `vite-plugin-pwa`.

**Routing** (`App.jsx`) — flat routes, `PrivateRoute` guard (`adminOnly`/`roles`), skip link, landing at `/`. No lazy-loading, no 403/500 pages, no role-aware layouts.

### 1c. Project-level — done
- `docker-compose.yml`, `client/Dockerfile` + nginx, `server/Dockerfile`, `.github/workflows/ci.yml`.
- `e2e/` (Playwright: auth, public, rbac, report), `load/submit-complaint.js` (k6).
- `docs/` (architecture, report, deployment, demo-script, usability-sus, screenshots/README), `evaluation/dataset.sample.json`.

---

## 2. Gaps & bugs vs CLAUDE.md / README (security first)

### Security
- **None critical found on the server.** The Phase-1 security checklist is genuinely implemented: rotating refresh tokens with reuse detection, httpOnly cookie, Helmet+CSP, Zod on every route, central error handler, Pino, no default admin, public email hidden, atomic upvotes, validate-before-upload. _Verify in Prompt 1:_ CSP `scriptSrc 'unsafe-inline'` (relaxed for Swagger — consider scoping to the docs route only); confirm `secure`/`sameSite` cookie flags in prod.

### Correctness / consistency
- **Brand mismatch:** README is titled "CivicLens"; CLAUDE.md + `index.html` + tailwind say **NagarSetu**. README body, repo name (`civic-system`) and demo URL still say CivicLens. → reconcile in Prompt 9.
- **Roadmap vs reality:** README marks Phases 0–5 all ✅, but the **client has not been rebuilt to the design system** and has **no tests/lint**, which Prompts 2–4/8 require. The checkboxes overstate the frontend.
- **`duplicate` status:** CLAUDE.md state machine lists `duplicate` as a terminal status; the model uses `isDuplicate` boolean + `parentComplaintId` and omits `duplicate` from `STATUSES`. Decide whether to add it or document the divergence (Prompt 5 review).
- **Seed script name:** Prompt 1 references `npm run seed:admin`; package.json exposes `seed` (→ `scripts/seed.js`). Add a `seed:admin` alias.

### Frontend gaps (the bulk of the work)
- **No `client/src/components/ui/` library** (Button, Input, Modal, Toast, Table, Badge variants, etc.) — Prompt 2.
- **No role-aware layouts** (PublicLayout / AppLayout / DashboardLayout), no mobile bottom tab bar, no collapsible sidebar — Prompt 2.
- **No lazy routes, no 403/500 pages, no scroll restoration, no return-URL preservation** (guard redirects to `/`, not `/login?return=`) — Prompt 2.
- **Legacy pages predate the design system** — ReportForm is not the 4-step wizard; Map lacks clustering/filter chips/list-panel; detail lacks before/after slider + SLA countdown; no Track-by-ID, Notifications centre, Profile/Settings, Help/FAQ, Contact pages — Prompt 3.
- **No MSW mocks** (`client/src/mocks/`) — Prompts 3–4.
- **Staff screens are thin** vs Prompt 4 (no saved views, bulk actions, column chooser, workbench with valid-transition buttons, escalations inbox, team workload, audit-log viewer, settings).
- **No `/dev/ui` showcase page** — Prompt 2.

### Tooling gaps (violates CLAUDE.md rule 6)
- **Client has no `test` or `lint` script**, no Vitest, no React Testing Library, no ESLint/Prettier config. Server has all of these. — Prompts 1/2/8.
- Client `package.json` name is still `civic-reporter-client`.

---

## 3. Tailwind & design tokens

- **Tailwind v3 ✅** — `tailwindcss ^3.4.0`, classic `tailwind.config.js` with `theme.extend`, `postcss.config.js` present, `index.css` uses `@tailwind base/components/utilities` (no v4 `@theme`). Correct per CLAUDE.md.
- **Colours ✅ (one naming nit)** — `teal` (DEFAULT/dark/deeper/tint), `saffron` (DEFAULT/text `#B45309`/soft), `surface` all match. CLAUDE.md names the green token `indiagreen`; config defines it as **`india-green`** (hyphen). Pick one and use it consistently (Prompt 2). A `brand.*` alias is also defined for legacy inner pages.
- **Fonts ✅** — Space Grotesk 500/700, Inter 400/500/600, Noto Sans Devanagari 500/600 loaded in `index.html`; `fontFamily.display/sans/hindi` mapped in config.
- **Missing vs CLAUDE.md:** no shared radius/border tokens (cards 14px, buttons 10px/44px) or status/severity colour maps encoded as tokens yet — currently ad-hoc per component. Encode these as Tailwind theme extensions + a `StatusBadge`/`SeverityBadge` in Prompt 2.
- `index.css` has a tasteful `reveal` scroll animation gated behind `prefers-reduced-motion` ✅.

---

## 4. File-by-file plan for Prompts 1–9 (adjusted to the real code)

### Prompt 1 — Security & foundation → **mostly DONE; close small gaps**
Branch `feat/hardening`. Server security already satisfied. Remaining:
- Add `client/.eslintrc`, `client/.prettierrc`, and `test`/`lint`/`format` scripts + Vitest + RTL to `client/package.json`.
- Add `seed:admin` alias in `server/package.json`.
- Review CSP `'unsafe-inline'` scope; confirm prod cookie flags.
- Rename client package to `nagarsetu-client` (optional).

### Prompt 2 — Design system & app shell → **NEW, large**
Branch `feat/design-system`.
- Encode tokens: extend `tailwind.config.js` with radius/border, status & severity colour maps.
- `client/src/components/ui/` — Button, Input, Textarea, Select, Checkbox, Radio, Switch, FileDropzone, FormField, Card, Badge, StatusBadge, SeverityBadge, Avatar, Tabs, Modal, Drawer, Dropdown, Tooltip, Toast (`useToast`), Table, Pagination, Skeleton, EmptyState, ErrorState, Stepper, Timeline, StatCard, Breadcrumbs, PageHeader, SearchBar, FilterBar, ConfirmDialog.
- `client/src/layouts/` — PublicLayout (reuse `components/landing/Header`+`Footer`, A-/A/A+ + lang), AppLayout (header + bell + mobile bottom tabs), DashboardLayout (260px collapsible sidebar by role).
- Rework `App.jsx`: lazy routes, role guards with return-URL (`/login?return=`), 403/404/500 pages, scroll restoration.
- `client/src/pages/DevUI.jsx` at `/dev/ui` (dev only).
- Vitest + RTL tests for key components.

### Prompt 3 — Citizen screens → **NEW, large** (+ MSW)
Branch `feat/citizen-ui`. Build on Prompt 2; wire to existing API, MSW (`client/src/mocks/`) where missing. Auth (split layout + strength meter, forgot/reset), **4-step Report wizard** (keep draft autosave + imageCompressor + useGeolocation), Live map (clustering, filter chips, near-me, list/bottom-sheet), Complaint detail (before/after slider, SLA countdown, verify actions), My complaints (tabs/search/sort/pagination), Track-by-ID, Notifications centre, Profile/Settings, Public dashboard polish, Help/FAQ + Contact. Finish landing-page polish + CTA wiring. Component/page tests.

### Prompt 4 — Officer / dept-head / admin screens → **NEW, large** (+ MSW)
Branch `feat/dashboard-ui`. Inside DashboardLayout: officer queue (SLA R/A/G, map toggle) + workbench (valid-transition buttons, proof upload, notes, reassign, activity log); dept-head escalations inbox + team workload + analytics; admin overview, complaints table (saved views, bulk actions, column chooser, CSV), users&roles, wards (GeoJSON upload + polygon preview), departments, SLA rules, audit log, settings. Role-guard + transition-UI tests.

### Prompt 5 — Backend workflow → **mostly DONE; verify & fill**
Branch `feat/workflow-backend`. Models/routing/state-machine/SLA/proof/seedDemo exist. Verify: least-busy-officer routing, admin unroutable queue, 72h auto-resolve job, 409 on invalid transitions, Notification model + endpoints (confirm it exists — wire notification bell), SLA via in-process scheduler (BullMQ/Redis is the documented later swap). Remove any remaining MSW handlers as endpoints go live. Resolve `duplicate`-status divergence.

### Prompt 6 — AI & intelligence → **mostly DONE; verify**
Branch `feat/ai`. aiWorker, duplicateService (geo+text+pHash), perceptualHash, resolutionCheck, hotspots, evaluate.js all exist. Verify prompt-injection separation + whitelist validation, retry/backoff + fallback, spam→admin-review path, DBSCAN GeoJSON output, and that `evaluate.js` invents no numbers. Confirm Gemini-mocked unit tests.

### Prompt 7 — Realtime, PWA, Hindi, voice → **partially DONE; verify/extend**
Branch `feat/accessibility-realtime`. Socket.io (`socket.js`, `useComplaintSocket`), i18n (en+hi), voice (`useSpeechRecognition`), offline queue (`useOfflineSync`, `offlineQueue`, vite-plugin-pwa) exist. Gaps: Web Push (VAPID) is a documented stub; i18n covers only nav/report/auth (extend to all UI); add 192/512 PWA icons; wire live notification-bell count; run axe + keyboard pass on the rebuilt screens.

### Prompt 8 — Full testing & QA → **client side NEW**
Branch `test/qa`. Server ≥80% / client ≥70% coverage; expand Playwright to the full citizen→officer→citizen + SLA + admin + role-guard journeys on desktop + Pixel 5; `@axe-core/playwright` on every page; k6 scripts for list/map/submit; Lighthouse CI (mobile) for landing/map/report; add E2E + a11y to CI. Fix and list every bug found.

### Prompt 9 — Deployment, docs & final polish → **reconcile & finish**
Branch `docs/release`. Reconcile CivicLens→NagarSetu naming across README/repo. Finalise Vercel/Render/Upstash/Atlas env lists, health checks + graceful shutdown + startup index check, prod-only CORS. Update README roadmap to reflect true state, demo accounts from `seed:demo`, screenshots, API reference vs real routes. Finish docs set + viva Q&A. Dead-code/console/dep sweep; green lint+test+build. Final manual checklist.

---

## Suggested order given the real state
1. **Prompt 2** (design system) — unblocks everything visual.
2. **Prompt 1** leftovers (client lint/test tooling) — fold into or precede Prompt 2.
3. **Prompt 3 → 4** (citizen then staff UI).
4. **Prompt 5/6/7 verification passes** — mostly audits + small fills, not rebuilds.
5. **Prompt 8** (QA/coverage/E2E).
6. **Prompt 9** (docs/deploy/brand reconcile).

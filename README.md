<div align="center">

# 🏙️ CivicLens — Smart Civic Issue Reporting & Resolution Platform

**Report it. Route it. Resolve it. Prove it.**

An AI-assisted, geo-aware platform that lets citizens report civic problems (potholes, garbage, water leaks, broken streetlights) in seconds. It routes each complaint to the right department and ward automatically, enforces resolution deadlines, and requires photo proof before a complaint can be closed.

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://civic-system-xi.vercel.app)
![MERN](https://img.shields.io/badge/stack-MERN-blue)
![Gemini](https://img.shields.io/badge/AI-Google%20Gemini-orange)
![Leaflet](https://img.shields.io/badge/maps-Leaflet%20%2B%20OSM-199900)
![CI](https://img.shields.io/badge/CI-GitHub%20Actions-black)
![License](https://img.shields.io/badge/license-MIT-lightgrey)

[Live Demo](https://civic-system-xi.vercel.app) · [Features](#-features) · [Architecture](#-system-architecture) · [Roadmap](#-roadmap--project-phases) · [API](#-api-reference) · [Setup](#-getting-started)

</div>

---

## 📌 Table of Contents

1. [Problem Statement](#-problem-statement)
2. [Our Solution](#-our-solution)
3. [Features](#-features)
4. [How It Compares](#-how-it-compares-to-existing-systems)
5. [System Architecture](#-system-architecture)
6. [Complaint Lifecycle](#-complaint-lifecycle)
7. [AI Pipeline](#-ai-pipeline)
8. [Multi-Signal Duplicate Detection](#-multi-signal-duplicate-detection)
9. [Roles & Permissions](#-roles--permissions)
10. [Tech Stack](#-tech-stack)
11. [Folder Structure](#-folder-structure)
12. [Getting Started](#-getting-started)
13. [Environment Variables](#-environment-variables)
14. [API Reference](#-api-reference)
15. [Testing](#-testing)
16. [Security](#-security)
17. [Evaluation & Results](#-evaluation--results)
18. [Roadmap — Project Phases](#-roadmap--project-phases)
19. [Deployment](#-deployment)
20. [Screenshots](#-screenshots)
21. [Future Scope](#-future-scope)
22. [Contributing](#-contributing)
23. [License & Author](#-license--author)

---

## ❗ Problem Statement

Indian cities get thousands of civic complaints every day, but the systems that handle them have common problems:

| Problem | Impact |
| --- | --- |
| Complaints go to a generic inbox | Wrong department, delays, complaints get lost |
| No prioritisation | An open manhole waits in the same queue as a flickering bulb |
| Many duplicate reports of the same issue | Wasted staff effort, inflated numbers |
| No deadlines or escalation | Complaints sit "pending" for months |
| "Resolved" status with no proof | Citizens lose trust and stop reporting |
| English-only, online-only apps | Excludes many citizens and areas with poor connectivity |

## 💡 Our Solution

CivicLens covers the **whole lifecycle** of a civic complaint:

1. **Report:** the citizen takes a photo. GPS, address, category and severity are filled in automatically.
2. **Understand:** AI reads the photo and text, classifies the issue, scores severity and filters out spam.
3. **De-duplicate:** location + text + image similarity merges repeated reports into one issue.
4. **Route:** the complaint is assigned to the correct **ward** (GeoJSON polygon) and **department**.
5. **Enforce:** each severity level has a deadline. Overdue complaints escalate automatically.
6. **Prove:** an officer can close a complaint only by uploading an *after* photo. The citizen can confirm or reopen it.
7. **Learn:** analytics show hotspots, slow departments and trends.

---

## ✨ Features

> ✅ = built  🚧 = in progress / planned (see [Roadmap](#-roadmap--project-phases))

### Citizen
- ✅ Register / login with JWT authentication
- ✅ Report an issue with photo, draggable GPS pin and reverse-geocoded address
- ✅ Client-side image compression before upload
- ✅ Report form auto-saves a draft every 10 s
- ✅ Live map of all complaints (Leaflet + OpenStreetMap)
- ✅ Complaint detail page with status timeline, mini-map and upvotes
- ✅ "My Complaints" dashboard
- ✅ Email notification on every status change
- 🚧 Confirm or **reopen** a resolved complaint (proof of resolution)
- 🚧 Real-time status updates (Socket.io) + web push notifications
- 🚧 **Offline reporting** (PWA + background sync)
- 🚧 Hindi + regional language UI, **voice-based reporting**
- 🚧 Civic points / leaderboard for active reporters

### AI & Intelligence
- ✅ Text-based auto-categorisation + severity scoring (Gemini)
- ✅ Graceful fallback when AI is unavailable
- 🚧 **Multimodal classification** (image + text)
- 🚧 Spam / irrelevant image rejection
- 🚧 **Before/after image comparison** to verify resolution
- 🚧 Hotspot detection with DBSCAN clustering

### Duplicate Detection
- ✅ Geo-based duplicate detection (MongoDB `2dsphere`, 100 m radius)
- ✅ Admin can mark or unmark duplicates manually
- 🚧 **Multi-signal** detection: geo + text embeddings + perceptual image hash
- 🚧 Merged reports count as supporters of the parent issue

### Administration & Workflow
- ✅ Admin dashboard with stats, charts, filters, search, sort and pagination
- ✅ Status updates with notes; rejection requires a reason
- ✅ CSV export of filtered complaints
- ✅ Average resolution time and 30-day trend
- 🚧 Multi-level roles: Citizen → Field Officer → Department Head → Super Admin
- 🚧 **Ward + department auto-routing** (GeoJSON `$geoWithin`)
- 🚧 **SLA deadlines + automatic escalation** (BullMQ scheduled jobs)
- 🚧 Strict status state machine (no invalid transitions)
- 🚧 Department / ward performance leaderboard
- 🚧 Public transparency dashboard (no login needed)

### Engineering
- ✅ Rate limiting (10 complaints/user/day, auth brute-force protection)
- ✅ Restricted CORS, input validation, regex-escaped search
- 🚧 Zod request validation, Helmet security headers
- 🚧 httpOnly refresh-token cookies + short-lived access tokens
- 🚧 Jest + Supertest API tests, Vitest component tests, Playwright E2E
- 🚧 Docker Compose (one-command setup) + GitHub Actions CI/CD
- 🚧 OpenAPI (Swagger) documentation + structured logging (Pino)

---

## 🆚 How It Compares to Existing Systems

| Capability | Typical municipal app | FixMyStreet / SeeClickFix | **CivicLens** |
| --- | :---: | :---: | :---: |
| Geo-tagged photo reports | ✅ | ✅ | ✅ |
| AI categorisation & severity | ❌ | ❌ | ✅ |
| Image-based spam filtering | ❌ | ❌ | 🚧 |
| Multi-signal duplicate merging | ❌ | Partial | 🚧 |
| Automatic ward/department routing | Partial | ✅ | 🚧 |
| SLA deadlines + auto-escalation | ❌ | ❌ | 🚧 |
| Photo proof required to close | ❌ | ❌ | 🚧 |
| Citizen can reopen | ❌ | Partial | 🚧 |
| Offline + vernacular + voice | ❌ | ❌ | 🚧 |
| Hotspot analytics | ❌ | Partial | 🚧 |

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Client["React PWA (Vite + Tailwind)"]
        UI[Citizen / Officer / Admin UI]
        SW[Service Worker<br/>offline queue]
        MAP[Leaflet Map]
    end

    subgraph API["Node.js + Express API"]
        AUTH[Auth & RBAC]
        CMP[Complaint Service]
        RT[Routing Engine<br/>ward + department]
        DUP[Duplicate Detector]
        ANA[Analytics]
        WS[Socket.io Gateway]
    end

    subgraph Workers["Background Workers (BullMQ)"]
        AIQ[AI Classification Job]
        SLA[SLA Escalation Job]
        NOTIF[Notification Job]
    end

    DB[(MongoDB Atlas<br/>2dsphere + GeoJSON wards)]
    REDIS[(Redis<br/>queues + cache)]
    CDN[(Cloudinary<br/>images)]
    GEM[Google Gemini<br/>multimodal]
    OSM[Nominatim<br/>geocoding]
    MAIL[SMTP / Web Push]

    UI -->|REST + JWT| AUTH
    UI <-->|live updates| WS
    SW -->|background sync| CMP
    AUTH --> CMP
    CMP --> CDN
    CMP --> OSM
    CMP --> DUP --> DB
    CMP --> RT --> DB
    CMP --> REDIS
    REDIS --> AIQ --> GEM
    REDIS --> SLA --> DB
    REDIS --> NOTIF --> MAIL
    ANA --> DB
    WS --> REDIS
```

---

## 🔄 Complaint Lifecycle

Status changes follow a strict **state machine**. Any transition not shown below is rejected by the API.

```mermaid
stateDiagram-v2
    [*] --> pending: Citizen submits
    pending --> in_review: Auto-routed / officer opens
    pending --> rejected: Spam / invalid (reason required)
    pending --> duplicate: Merged into parent issue
    in_review --> in_progress: Work assigned
    in_review --> rejected
    in_progress --> pending_verification: Officer uploads AFTER photo
    pending_verification --> resolved: Citizen confirms / 72 h no response
    pending_verification --> reopened: Citizen disputes
    reopened --> in_progress
    in_progress --> escalated: SLA breached
    in_review --> escalated: SLA breached
    escalated --> in_progress: Dept head reassigns
    resolved --> [*]
    rejected --> [*]
    duplicate --> [*]
```

### SLA Policy (configurable)

| Severity | Example | Deadline | Escalates to |
| :---: | --- | :---: | --- |
| 5 — Critical | Open manhole, live wire | 24 h | Department Head → Super Admin |
| 4 — High | Large pothole on main road | 3 days | Department Head |
| 3 — Medium | Overflowing garbage bin | 5 days | Department Head |
| 2 — Low | Streetlight out on side lane | 7 days | Department Head |
| 1 — Minor | Faded road marking | 14 days | Department Head |

---

## 🤖 AI Pipeline

```mermaid
flowchart TD
    A[New complaint<br/>photo + title + description] --> B{Image relevant?}
    B -- No: selfie / meme / blank --> R[Flag as spam → admin review]
    B -- Yes --> C[Multimodal classification<br/>Gemini: image + text]
    C --> D[category · severity 1-5 · reason · priority note]
    D --> E[Duplicate check]
    E --> F[Ward + department routing]
    F --> G[SLA deadline set]
    G --> H[Notify assigned officer]
    C -. API down / no key .-> FB[Fallback: category=other, severity=3,<br/>queued for retry]
```

**Design decisions**
- **Structured JSON output** (`responseMimeType: application/json`), with strict whitelists for category and severity, so a bad model response cannot corrupt data.
- **Asynchronous processing:** AI runs in a background job, so submitting a complaint never waits on the model.
- **Prompt-injection hardening:** user text is clearly separated from instructions, and model output is validated against a schema.
- **Human override:** admins can always re-categorise, and every override is logged. These overrides become labelled data for measuring accuracy.

---

## 🔍 Multi-Signal Duplicate Detection

A 100 m radius on its own misses duplicates (the same pothole reported from across the road) and produces false matches (two different potholes on the same street). CivicLens combines **three signals**:

| Signal | Technique | Weight |
| --- | --- | :---: |
| 📍 Location | `$nearSphere` within 150 m, same category, still open | Gate |
| 📝 Text | Cosine similarity of text embeddings | 0.4 |
| 🖼️ Image | Perceptual hash (pHash) Hamming distance | 0.6 |

```
duplicate_score = 0.4 · text_sim + 0.6 · image_sim
if within_radius and duplicate_score ≥ θ  → merge into parent
```

The threshold `θ` is tuned on a labelled set of real report pairs. Precision and recall against the geo-only baseline are reported in [Evaluation](#-evaluation--results).

---

## 👥 Roles & Permissions

| Action | Citizen | Field Officer | Dept Head | Super Admin |
| --- | :---: | :---: | :---: | :---: |
| Report / upvote / track complaints | ✅ | ✅ | ✅ | ✅ |
| Confirm or reopen own resolved complaint | ✅ | — | — | — |
| View complaints in own ward | — | ✅ | ✅ | ✅ |
| Update status / upload proof | — | ✅ | ✅ | ✅ |
| Reassign / handle escalations | — | — | ✅ | ✅ |
| Department analytics | — | — | ✅ | ✅ |
| Manage users, wards, departments, SLA rules | — | — | — | ✅ |

---

## 🧰 Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 18, Vite, TailwindCSS, React Router v6, Axios, Leaflet + react-leaflet, Recharts |
| **PWA** | Workbox service worker, IndexedDB offline queue, Web Push |
| **Backend** | Node.js, Express, Mongoose, JWT, bcryptjs, Multer, Zod, Helmet, Pino |
| **Realtime & Jobs** | Socket.io, BullMQ, Redis |
| **Database** | MongoDB Atlas (2dsphere indexes, GeoJSON ward polygons) |
| **AI** | Google Gemini (multimodal), text embeddings, perceptual hashing |
| **Storage** | Cloudinary |
| **Maps & Geocoding** | OpenStreetMap, Nominatim |
| **Notifications** | Nodemailer (SMTP), Web Push |
| **Testing** | Jest, Supertest, mongodb-memory-server, Vitest, React Testing Library, Playwright, k6 |
| **DevOps** | Docker, Docker Compose, GitHub Actions, Render, Vercel |

---

## 📁 Folder Structure

```
civic-system/
├── client/                      # React frontend (Vite)
│   ├── public/
│   └── src/
│       ├── components/          # Navbar, MapView, ComplaintCard, StatusTimeline, AdminCharts…
│       ├── context/             # AuthContext
│       ├── hooks/               # useGeolocation, useSocket…
│       ├── i18n/                # en.json, hi.json            (planned)
│       ├── pages/               # Home, ReportForm, ComplaintDetail, AdminDashboard…
│       ├── utils/               # api.js, imageCompressor.js
│       └── sw.js                # service worker               (planned)
├── server/                      # Express backend
│   ├── config/                  # db, cloudinary, redis
│   ├── middleware/              # auth, rbac, rateLimiter, validate
│   ├── models/                  # User, Complaint, Ward, Department, AuditLog
│   ├── routes/                  # auth, complaints, admin, officer, analytics
│   ├── services/                # aiService, geocodeService, emailService,
│   │                            # duplicateService, routingService, slaService
│   ├── jobs/                    # BullMQ workers: ai, sla, notifications  (planned)
│   ├── validators/              # Zod schemas                              (planned)
│   ├── scripts/                 # seed admin, seed wards, seed demo data
│   ├── tests/                   # Jest + Supertest                         (planned)
│   └── server.js
├── docs/                        # architecture diagrams, report, screenshots
├── evaluation/                  # labelled dataset + accuracy notebooks     (planned)
├── .github/workflows/ci.yml     # lint → test → build                      (planned)
├── docker-compose.yml           # mongo + redis + server + client           (planned)
├── .env.example
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js ≥ 18, npm
- A MongoDB Atlas cluster (or local MongoDB)
- Free accounts: Cloudinary, Google AI Studio (Gemini key)
- *(Optional)* Docker, Redis, an SMTP account

### Option A — Docker (recommended)

```bash
git clone https://github.com/KuhuNarangg/civic-system.git
cd civic-system
cp .env.example server/.env        # fill in your keys
docker compose up --build
# Client → http://localhost:5173   API → http://localhost:5000
```

### Option B — Manual

```bash
git clone https://github.com/KuhuNarangg/civic-system.git
cd civic-system

# Backend
cd server
npm install
cp ../.env.example .env            # fill in your keys
npm run dev                        # http://localhost:5000

# Frontend (new terminal)
cd client
npm install
npm run dev                        # http://localhost:5173
```

The Vite dev server proxies `/api/*` to `http://localhost:5000`.

### Create the first admin

```bash
cd server
SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='<strong-password>' node scripts/seed.js
```

> ⚠️ The seed script **refuses to run without `SEED_ADMIN_PASSWORD`**. No default credentials are ever created.

### Load demo data (wards, departments, sample complaints)

```bash
npm run seed:demo
```

---

## 🔐 Environment Variables

| Variable | Required | Description |
| --- | :---: | --- |
| `PORT` | | API port (default `5000`) |
| `NODE_ENV` | | `development` / `production` |
| `MONGO_URI` | ✅ | MongoDB connection string |
| `JWT_SECRET` | ✅ | Long random string (`openssl rand -hex 64`) |
| `JWT_REFRESH_SECRET` | ✅ | Separate secret for refresh tokens |
| `CLIENT_URL` | ✅ | Allowed frontend origin(s), comma-separated |
| `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | ✅ | Image storage |
| `GEMINI_API_KEY` | | AI classification (falls back gracefully if unset) |
| `GEMINI_MODEL` | | Override model name |
| `REDIS_URL` | | Queues, cache, Socket.io adapter |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` / `SEED_ADMIN_NAME` | | Used **only** by the seed script |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | | Email notifications (skipped if unset) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | | Web push notifications |
| `VITE_API_URL` *(client)* | | Backend URL in production |

---

## 📡 API Reference

Full interactive docs: **`/api/docs`** (Swagger UI) *(planned)*

### Auth
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | — | Create citizen account |
| POST | `/api/auth/login` | — | Returns access token + sets refresh cookie |
| POST | `/api/auth/refresh` | cookie | Issue new access token 🚧 |
| POST | `/api/auth/logout` | JWT | Revoke refresh token 🚧 |
| GET | `/api/auth/me` | JWT | Current user |

### Complaints
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/complaints` | JWT | Submit complaint (`multipart/form-data` with `image`) |
| GET | `/api/complaints` | — | Public list. Filters: `category`, `status`, `lat`, `lng`, `radius`, `page` |
| GET | `/api/complaints/my` | JWT | Current user's complaints |
| GET | `/api/complaints/:id` | — | Complaint detail (reporter email hidden) |
| PATCH | `/api/complaints/:id/upvote` | JWT | Toggle upvote (atomic) |
| POST | `/api/complaints/:id/verify` | JWT (owner) | Confirm or reopen resolution 🚧 |

### Officer 🚧
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/officer/queue` | officer | Complaints assigned to my ward/department |
| PATCH | `/api/officer/complaints/:id/status` | officer | Status change (validated by state machine) |
| POST | `/api/officer/complaints/:id/proof` | officer | Upload after-photo |

### Admin
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/admin/complaints` | admin | Paginated list with filters, search, sort |
| PATCH | `/api/admin/complaints/:id/status` | admin | Update status + notify citizen |
| PATCH | `/api/admin/complaints/:id/duplicate` | admin | Mark/unmark duplicate |
| GET | `/api/admin/stats` | admin | Dashboard metrics |
| GET | `/api/admin/export` | admin | CSV export |
| CRUD | `/api/admin/wards`, `/departments`, `/sla-rules`, `/users` | super admin | Configuration 🚧 |

### Analytics 🚧
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/analytics/hotspots` | — | DBSCAN clusters as GeoJSON |
| GET | `/api/analytics/departments` | admin | SLA compliance, avg resolution time per department |
| GET | `/api/analytics/public` | — | Transparency dashboard data |

---

## 🧪 Testing

```bash
# Backend: unit + integration (in-memory MongoDB), ~85% line coverage
cd server && npm test
cd server && npm run lint

# End-to-end (Playwright) — boots API + client; needs a local MongoDB
cd e2e && npm install && npx playwright install chromium && npx playwright test

# Load test (needs the k6 binary + a running API)
k6 run load/submit-complaint.js

# AI evaluation (needs GEMINI_API_KEY + a labelled dataset)
cd server && npm run evaluate
```

| Suite | Tool | Covers |
| --- | --- | --- |
| Unit | Jest | state machine, SLA math, duplicate scoring, perceptual hash, metrics |
| Integration | Jest + Supertest + mongodb-memory-server | auth, complaints, admin, officer, verify, analytics, RBAC, validation |
| E2E | Playwright | register/login, report submission, public dashboard, RBAC redirects |
| Load | k6 | list + submit throughput, p95 latency, error rate |

The CI pipeline runs lint, backend tests, the client build **and the Playwright
E2E suite** (with a MongoDB service) on every push and pull request. Full
project report, UML, architecture, deployment checklist and the usability (SUS)
template live in [`/docs`](docs/).

---

## 🛡️ Security

- Passwords hashed with **bcrypt**; password field excluded from all queries by default
- **Short-lived access tokens** + rotating **httpOnly refresh cookies**
- **Role-based access control** middleware on every protected route
- **No default credentials**: admin is created only through an explicit seed command
- Reporter **email is never exposed** on public endpoints
- **Helmet** security headers, strict **CORS** allow-list
- **Zod** schema validation on every request body and query
- **Rate limiting** on authentication and submissions
- Regex-escaped search input (prevents ReDoS)
- Atomic MongoDB updates (`$addToSet`, `$inc`) to avoid race conditions
- AI output validated against a whitelist before being stored
- **Audit log** of every status change, reassignment and override

---

## 📊 Evaluation & Results

> Fill these in with **real measured numbers**. Methods are listed so the results can be reproduced.

| Metric | Method | Result |
| --- | --- | :---: |
| Category accuracy (text-only) | 250 labelled real reports | _TBD_ |
| Category accuracy (image + text) | Same set | _TBD_ |
| Macro F1 / confusion matrix | Same set | _TBD_ |
| Duplicate detection precision / recall (geo-only) | 150 labelled report pairs | _TBD_ |
| Duplicate detection precision / recall (multi-signal) | Same pairs | _TBD_ |
| Spam image rejection rate | 50 irrelevant images | _TBD_ |
| API throughput / p95 latency | k6, 100 virtual users, 5 min | _TBD_ |
| Lighthouse (Performance / Accessibility / PWA) | Chrome Lighthouse, mobile | _TBD_ |
| Usability (SUS score) | 15–20 participants | _TBD_ |

---

## 🗺️ Roadmap — Project Phases

### ✅ Phase 0 — Hackathon MVP *(complete)*
- [x] JWT auth (citizen / admin)
- [x] Report form with photo, GPS pin, reverse geocoding, draft autosave
- [x] Gemini text classification + severity
- [x] Geo-radius duplicate detection
- [x] Live map, complaint detail page, upvotes, status timeline
- [x] Admin dashboard: stats, charts, filters, CSV export
- [x] Email notifications, rate limiting
- [x] Deployed on Vercel + Render

### 🔒 Phase 1 — Hardening & Engineering Foundation *(Weeks 1–2)*
**Goal:** production-quality codebase that's safe to show recruiters.
- [x] Remove default admin credentials; seed script requires an explicit password
- [x] Hide reporter email on public routes
- [x] Atomic upvote toggle; fix duplicate/upvote count mismatch
- [x] Short-lived access token + httpOnly refresh cookie
- [x] Helmet, Zod validation, centralised error handling, Pino logging
- [x] Validate request before uploading the image (no orphaned Cloudinary files)
- [x] Pagination on public list; move stats calculations into Mongo aggregation
- [x] Jest + Supertest test suite (target ≥ 70 % backend coverage)
- [x] Docker Compose + GitHub Actions CI
- [x] Swagger/OpenAPI docs
- [x] Feature branches + pull requests + meaningful commit history from here on

**Deliverable:** green CI badge, `docker compose up` works, security checklist done.

### 🏛️ Phase 2 — Real-World Workflow *(Weeks 3–5)*
**Goal:** turn a complaint box into a resolution system.
- [x] `Ward`, `Department`, `AuditLog` models; seed sample ward GeoJSON for one city (`npm run seed:demo`)
- [x] Roles: Citizen, Field Officer, Department Head, Super Admin + RBAC middleware
- [x] Auto-routing: `$geoWithin` ward + category → department → officer
- [x] Status **state machine** with validated transitions
- [x] SLA rules per severity; in-process scheduler for **auto-escalation** (BullMQ + Redis is a later scaling swap)
- [x] **Proof of resolution:** officer uploads after-photo → citizen confirms or reopens
- [x] Officer dashboard (my queue, overdue items)

**Deliverable:** full 3-role demo: report → auto-assign → escalate → resolve with proof → verify.

### 🤖 Phase 3 — AI & Intelligence *(Weeks 6–8)*
**Goal:** the novelty / research contribution.
- [x] Multimodal Gemini classification (image + text), moved into a background job (in-process worker)
- [x] Spam / irrelevant image detection
- [x] Multi-signal duplicate detection (geo + text embeddings + pHash) with tuned threshold
- [x] Before/after resolution verification using AI image comparison
- [x] Hotspot clustering (DBSCAN) + heatmap layer
- [x] Department performance analytics (SLA compliance, avg resolution time)
- [x] Evaluation harness (`npm run evaluate`) + sample labelled dataset; measure baseline vs improved

**Deliverable:** filled-in [Evaluation](#-evaluation--results) table with real numbers.

> Reproduce the numbers: add a `GEMINI_API_KEY`, drop a labelled file at
> `evaluation/dataset.sample.json` (or set `EVAL_DATASET`), then
> `cd server && npm run evaluate`. It prints category accuracy and duplicate
> precision/recall for the geo-only baseline vs the multi-signal detector.

### 📱 Phase 4 — Accessibility, Realtime & Polish *(Weeks 9–10)*
**Goal:** inclusive, modern user experience.
- [x] PWA: installable, **offline reporting** (IndexedDB queue replayed on reconnect)
- [x] Socket.io live status updates *(Web Push deferred — VAPID env stubbed)*
- [x] i18n: English + Hindi (language switcher; key screens, extensible)
- [x] Voice-based reporting (Web Speech API)
- [x] Public transparency dashboard
- [x] Civic points / leaderboard
- [x] Accessibility pass (skip link, ARIA labels, `<html lang>`, keyboard focus)

**Deliverable:** Lighthouse PWA ✅, usable on a slow 3G connection.

> Phase 4 scope notes: realtime is Socket.io-only (Web Push is a documented
> stub); offline reporting uses an IndexedDB queue (not Workbox background-sync);
> i18n covers navigation/report/auth on en+hi and extends via the JSON bundles;
> add 192/512 PNG icons under `client/public` for full install criteria.

### 🎓 Phase 5 — Evaluation, Documentation & Launch *(Weeks 11–12)*
**Goal:** submission-ready final-year project.
- [x] Playwright E2E tests + k6 load test ([`e2e/`](e2e/), [`load/`](load/))
- [x] Usability study template (SUS questionnaire + scoring) — [`docs/usability-sus.md`](docs/usability-sus.md) *(run with 15–20 users)*
- [x] Project report: abstract, literature survey, SRS, UML (use-case, class, sequence, activity, ER), implementation, testing, results, conclusion — [`docs/report.md`](docs/report.md)
- [x] Architecture diagrams in [`/docs`](docs/architecture.md)
- [x] Demo-video script + screenshot checklist — [`docs/demo-script.md`](docs/demo-script.md) *(record the video)*
- [x] Deployment checklist + per-role demo accounts — [`docs/deployment.md`](docs/deployment.md) *(run the actual deploy)*

**Deliverable:** report, slides, demo video, live link.

> Phase 5 scope notes: the E2E suite + CI job, k6 load script, full report/UML,
> architecture & deployment docs and the SUS template are delivered. The three
> inherently-manual items — running the usability study with real users,
> recording the demo video, and performing the production deploy — ship as
> ready-to-run templates/checklists.

### 📅 Timeline

```mermaid
gantt
    title CivicLens — 12-Week Plan
    dateFormat  YYYY-MM-DD
    axisFormat  W%W
    section Phase 1
    Hardening & CI/CD          :p1, 2026-12-14, 14d
    section Phase 2
    Roles, routing, SLA, proof :p2, after p1, 21d
    section Phase 3
    AI & duplicate detection   :p3, after p2, 21d
    section Phase 4
    PWA, realtime, i18n        :p4, after p3, 14d
    section Phase 5
    Evaluation & report        :p5, after p4, 14d
```

---

## ☁️ Deployment

| Component | Platform | Notes |
| --- | --- | --- |
| Frontend | **Vercel** | Root `/client`, build `npm run build`, output `dist`, set `VITE_API_URL` |
| Backend | **Render** | Root `/server`, start `npm start`, add all env vars, set `CLIENT_URL` |
| Workers | **Render Background Worker** | `npm run worker` |
| Database | **MongoDB Atlas** | 2dsphere indexes created automatically |
| Redis | **Upstash / Render Redis** | Free tier is enough |

---

## 🖼️ Screenshots

> Capture these and drop them under [`docs/screenshots/`](docs/screenshots/)
> (see its README for the full list). The [demo script](docs/demo-script.md)
> walks through each shot.

| Citizen — Report | Live Map + Hotspots | Complaint Timeline |
| :---: | :---: | :---: |
| _report.png_ | _map.png_ | _detail.png_ |

| Admin Dashboard | Officer Queue | Public Dashboard |
| :---: | :---: | :---: |
| _admin.png_ | _officer-queue.png_ | _dashboard.png_ |

---

## 🔭 Future Scope

- Integration with real municipal grievance portals via APIs
- Native Android app (React Native) and WhatsApp-bot reporting
- Predictive maintenance: forecast pothole-prone roads from monsoon and traffic data
- Contractor accountability: link repairs to contractors and track recurring failures
- On-device image classification (TensorFlow.js) for fully offline triage
- Open data export for researchers and journalists

---

## 🤝 Contributing

1. Fork the repo and create a branch: `git checkout -b feat/your-feature`
2. Follow [Conventional Commits](https://www.conventionalcommits.org): `feat:`, `fix:`, `test:`, `docs:`
3. Run `npm test` and `npm run lint` before pushing
4. Open a pull request describing **what** changed and **why**

---


# CivicLens / NagarSetu — Project Report

> A smart, AI-assisted civic issue reporting & resolution platform.
> Replace the _TBD_ cells with your measured numbers before submission.

## Table of contents
1. [Abstract](#1-abstract)
2. [Introduction & Problem Statement](#2-introduction--problem-statement)
3. [Literature Survey](#3-literature-survey)
4. [Software Requirements Specification](#4-software-requirements-specification)
5. [System Design (UML)](#5-system-design-uml)
6. [Implementation](#6-implementation)
7. [Testing](#7-testing)
8. [Results & Evaluation](#8-results--evaluation)
9. [Conclusion & Future Scope](#9-conclusion--future-scope)

---

## 1. Abstract
Indian municipalities receive thousands of civic complaints daily, but most
intake systems route everything to a generic inbox, cannot prioritise, drown in
duplicates, lack deadlines, and close issues without proof — eroding citizen
trust. CivicLens covers the **whole lifecycle** of a complaint: a citizen reports
an issue with a geo-tagged photo; AI classifies it, scores severity and filters
spam; multi-signal matching de-duplicates it; it is auto-routed to the correct
ward and department; SLA deadlines drive automatic escalation; and an officer can
close it only with an after-photo the citizen confirms or reopens. The system is
a production-hardened MERN application with role-based access control, a status
state machine, background AI processing, realtime updates, an installable PWA
with offline reporting, and English/Hindi localisation.

## 2. Introduction & Problem Statement

| Problem | Impact |
| --- | --- |
| Complaints go to a generic inbox | Wrong desk, delays, lost reports |
| No prioritisation | An open manhole waits behind a flickering bulb |
| Many duplicate reports | Wasted effort, inflated counts |
| No deadlines / escalation | Complaints sit "pending" for months |
| "Resolved" with no proof | Citizens lose trust and stop reporting |
| English-only, online-only | Excludes many citizens / low-connectivity areas |

**Objective:** build a transparent, AI-assisted platform that triages, routes,
de-duplicates, tracks, and verifiably resolves civic complaints, accessible in
multiple languages and usable offline.

## 3. Literature Survey
- **FixMyStreet / SeeClickFix** — strong geo-tagged reporting and routing, but no
  AI categorisation/severity, limited duplicate merging, and no AI-verified
  proof-of-resolution.
- **Typical municipal portals** — form intake with manual triage; no SLA
  automation or transparency dashboards.
- **Research directions** — text/image embeddings for near-duplicate detection;
  DBSCAN for spatial hotspot discovery; multimodal LLMs for classification and
  before/after verification. CivicLens combines these into one lifecycle and
  measures the multi-signal duplicate detector against a geo-only baseline.

## 4. Software Requirements Specification

### 4.1 Functional requirements
- **Citizen:** register/login; submit a report (photo, GPS pin, address); track
  status; upvote; confirm/reopen a resolution; report offline and by voice.
- **AI:** classify category + severity, flag spam, embed text, perceptually hash
  images, detect duplicates, verify before/after proof — all in the background.
- **Officer / Dept Head:** scoped work queue with overdue flags; state-machine
  status changes; upload proof; dept heads reassign and reject.
- **Super Admin:** everything, plus manage wards/departments/user roles, update
  any status (override), export CSV.
- **System:** auto-route by ward + category; set SLA deadlines; auto-escalate
  breaches; auto-resolve unverified resolutions after 72h; emit live updates;
  write an audit log for every mutation.
- **Public:** live map, hotspots, transparency dashboard, civic-points leaderboard.

### 4.2 Non-functional requirements
- **Security:** no default credentials; short-lived access + rotating refresh
  tokens; Helmet; strict CORS; Zod validation; RBAC on every protected route.
- **Reliability:** graceful AI fallback; idempotent background sweeps; audit log.
- **Performance:** paginated list endpoints; aggregation-only analytics; geo-gated
  dedup; p95 submit/list latency targets (see §8).
- **Accessibility/Inclusivity:** WCAG-minded (skip link, ARIA, `<html lang>`),
  English + Hindi, voice input, installable PWA with offline reporting.
- **Testability:** ≥70% backend coverage; E2E + load harness.

## 5. System Design (UML)

### 5.1 Use-case diagram
```mermaid
flowchart TB
    Citizen([Citizen]); Officer([Field Officer]); DeptHead([Dept Head]); Admin([Super Admin])
    subgraph System[CivicLens]
        UC1((Report issue)); UC2((Track / upvote)); UC3((Verify resolution))
        UC4((Work queue)); UC5((Update status)); UC6((Upload proof))
        UC7((Reassign / reject)); UC8((Manage wards/depts/users)); UC9((Override status))
        UC10((View public dashboard))
    end
    Citizen --> UC1 & UC2 & UC3 & UC10
    Officer --> UC4 & UC5 & UC6
    DeptHead --> UC4 & UC5 & UC6 & UC7
    Admin --> UC8 & UC9 & UC4
```

### 5.2 Class diagram (domain models)
```mermaid
classDiagram
    class User {
      +ObjectId _id
      +string name
      +string email
      +string password (hashed, select:false)
      +enum role (citizen|officer|dept_head|admin)
      +ObjectId department
      +ObjectId[] wards
      +int complaintsCount
      +RefreshToken[] refreshTokens (hashed)
    }
    class Complaint {
      +string title
      +string description
      +enum category
      +enum status
      +int severity
      +Point location (2dsphere)
      +ObjectId reportedBy
      +ObjectId ward
      +ObjectId department
      +ObjectId assignedTo
      +Date deadlineAt
      +bool slaBreached
      +string proofImageUrl
      +Date verificationDueAt
      +enum aiStatus
      +number[] embedding (select:false)
      +string imageHash
      +bool isSpam
      +bool isDuplicate
      +ObjectId parentComplaintId
      +StatusHistory[] statusHistory
    }
    class Ward { +string name +string code +string city +GeoJSON boundary }
    class Department { +string name +string code +enum[] categories }
    class AuditLog { +string action +ObjectId actor +ObjectId complaint +string fromStatus +string toStatus +Date createdAt }
    User "1" --> "*" Complaint : reports
    User "*" --> "1" Department : works in
    User "*" --> "*" Ward : covers
    Complaint "*" --> "1" Ward
    Complaint "*" --> "1" Department
    Complaint "*" --> "1" User : assignedTo
    Complaint "1" --> "*" AuditLog
    Complaint --> Complaint : parent (duplicate)
```

### 5.3 Sequence diagram (report → resolution)
```mermaid
sequenceDiagram
    actor C as Citizen
    participant API
    participant W as AI Worker
    participant DB
    actor O as Officer
    C->>API: POST /complaints (photo, GPS)
    API->>DB: create (pending, aiStatus=queued)
    API-->>C: 201 (returns immediately)
    API->>W: setImmediate(processComplaint)
    W->>W: classify + embed + hash + dedup
    W->>DB: route → ward/dept/officer, deadline, in_review
    O->>API: PATCH /officer/.../status (in_progress)
    O->>API: POST /officer/.../proof (after-photo)
    API->>DB: pending_verification (+72h window)
    API-->>C: Socket.io complaint:update
    C->>API: POST /complaints/:id/verify (confirm)
    API->>DB: resolved
```

### 5.4 Activity diagram (status state machine)
See the lifecycle `stateDiagram` in [architecture.md](architecture.md#complaint-lifecycle-status-state-machine).

### 5.5 ER diagram
```mermaid
erDiagram
    USER ||--o{ COMPLAINT : reports
    USER }o--|| DEPARTMENT : "works in"
    USER }o--o{ WARD : covers
    WARD ||--o{ COMPLAINT : contains
    DEPARTMENT ||--o{ COMPLAINT : owns
    COMPLAINT ||--o{ AUDITLOG : records
    COMPLAINT ||--o{ COMPLAINT : "duplicate of"
```

## 6. Implementation
Delivered in five phases, each a reviewed branch with conventional commits.

| Phase | Focus | Highlights |
| --- | --- | --- |
| 1 | Hardening | No default creds; access + rotating refresh tokens; Helmet; Zod; Pino; centralised errors; pagination; aggregation stats; Jest/Supertest; Docker + CI; Swagger |
| 2 | Workflow | Ward/Department/AuditLog; RBAC roles; `$geoWithin` routing; status state machine; SLA + in-process escalation; proof-of-resolution + citizen verify; officer dashboard |
| 3 | AI & Intelligence | Background AI worker; multimodal classify + spam; text-embedding + pHash multi-signal dedup; before/after verification; DBSCAN hotspots; department analytics; evaluation harness |
| 4 | Accessibility/Realtime | Installable PWA + offline report queue; Socket.io live updates; English/Hindi i18n; voice reporting; public dashboard; civic-points leaderboard; a11y pass |
| 5 | Evaluation/Launch | Playwright E2E + k6 load; this report + UML; architecture & deployment docs; SUS template; demo script |

Stack: React 18 · Vite · Tailwind · Leaflet · Socket.io-client · i18next ·
Node/Express (CommonJS) · Mongoose · JWT · Zod · Helmet · Pino · Sharp ·
Cloudinary · Google Gemini · MongoDB Atlas · Docker · GitHub Actions.

## 7. Testing

| Layer | Tool | Scope |
| --- | --- | --- |
| Unit | Jest | state machine, SLA math, duplicate scoring, perceptual hash, metrics |
| Integration | Jest + Supertest + mongodb-memory-server | auth, complaints, admin, officer, verify, analytics, RBAC, validation |
| E2E | Playwright | citizen → admin lifecycle, public dashboard, RBAC redirects |
| Load | k6 | list + submit throughput, p95 latency, error rate |

External services (Gemini, Cloudinary, Nominatim, SMTP, image fetch) are mocked
in jest. Backend line coverage is **≥70%** (currently ~85%). Commands:
`cd server && npm test`, `cd e2e && npx playwright test`,
`k6 run load/submit-complaint.js`.

## 8. Results & Evaluation
Run `cd server && npm run evaluate` (with a `GEMINI_API_KEY` and a labelled set
at `evaluation/dataset.sample.json`) to fill the AI rows.

| Metric | Method | Result |
| --- | --- | :---: |
| Category accuracy (text) | labelled reports | _TBD_ |
| Category accuracy (image+text) | same set | _TBD_ |
| Duplicate precision/recall (geo-only) | labelled pairs | _TBD_ |
| Duplicate precision/recall (multi-signal) | same pairs | _TBD_ |
| Spam rejection rate | irrelevant images | _TBD_ |
| API p95 latency / throughput | k6, N VUs | _TBD_ |
| Lighthouse (Perf/A11y/PWA) | Chrome, mobile | _TBD_ |
| Usability (SUS) | [usability-sus.md](usability-sus.md), 15–20 users | _TBD_ |

## 9. Conclusion & Future Scope
CivicLens demonstrates an end-to-end, AI-assisted civic resolution system that is
secure, testable, inclusive and transparent. Future work: BullMQ + Redis for
horizontal scale, Web Push notifications, native/WhatsApp reporting, predictive
maintenance from historical hotspots, and integration with official municipal
grievance APIs.

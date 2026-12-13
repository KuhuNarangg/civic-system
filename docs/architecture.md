# CivicLens / NagarSetu — Architecture

A MERN platform where citizens report geo-tagged civic issues, AI triages and
de-duplicates them, they are auto-routed to the right ward/department, SLAs
drive escalation, and officers close them with photo proof the citizen verifies.

## System architecture

```mermaid
flowchart LR
    subgraph Client["React PWA (Vite + Tailwind)"]
        UI[Citizen / Officer / Dept Head / Admin UI]
        SW[Service Worker + IndexedDB offline queue]
        SOC[Socket.io client]
    end

    subgraph API["Node.js + Express"]
        AUTH[Auth + RBAC]
        CMP[Complaints]
        OFF[Officer]
        ADM[Admin + Config]
        ANA[Analytics]
        WS[Socket.io gateway]
    end

    subgraph InProc["In-process schedulers"]
        AIW[AI worker sweep]
        SLA[SLA escalation sweep]
    end

    DB[(MongoDB Atlas<br/>2dsphere + GeoJSON wards)]
    CDN[(Cloudinary)]
    GEM[Google Gemini<br/>multimodal + embeddings]
    OSM[Nominatim]
    MAIL[SMTP]

    UI -->|REST + JWT| AUTH
    UI <-->|live status| WS
    SW -->|replay on reconnect| CMP
    AUTH --> CMP --> DB
    CMP --> CDN
    CMP --> OSM
    OFF --> DB
    ADM --> DB
    ANA --> DB
    AIW --> GEM
    AIW --> DB
    SLA --> DB
    SLA --> WS
    ADM --> MAIL
```

**Why these choices**
- **Access + rotating refresh tokens** — a 15-minute JWT access token plus an
  httpOnly, rotating refresh cookie with reuse detection keeps sessions safe
  without long-lived bearer tokens in storage.
- **In-process schedulers, not BullMQ/Redis** — AI processing and SLA escalation
  run as unref'd `setInterval` sweeps inside the API. One fewer service to run;
  the sweeps are pure functions (`runSlaSweep`, `processQueued`) so they unit-test
  without infra. Swap in BullMQ + Redis when horizontal scaling demands it.
- **Validate-before-upload** — multer keeps the image in memory; Zod validates
  the body first, so an invalid request never orphans a Cloudinary asset.
- **Geo-gated multi-signal dedup** — candidates are first narrowed by a 150 m
  `$nearSphere` query, then scored by `0.4·cosine(text embeddings) + 0.6·(1 −
  hamming/64)`; brute-force only over a handful of candidates, so no vector DB.

## Complaint lifecycle (status state machine)

```mermaid
stateDiagram-v2
    [*] --> pending: Citizen submits
    pending --> in_review: Auto-routed (AI worker)
    pending --> rejected: Spam / invalid
    in_review --> in_progress: Officer starts work
    in_review --> rejected
    in_review --> escalated: SLA breached
    in_progress --> pending_verification: Officer uploads after-photo
    in_progress --> escalated: SLA breached
    in_progress --> rejected
    pending_verification --> resolved: Citizen confirms / 72h auto
    pending_verification --> reopened: Citizen disputes
    reopened --> in_progress
    escalated --> in_progress: Dept head reassigns
    resolved --> [*]
    rejected --> [*]
```

Transitions are enforced by `server/services/stateMachine.js`; `admin` is an
override role. SLA windows per severity (24h/72h/120h/168h/336h) live in
`server/services/slaService.js`.

## AI pipeline (background worker)

```mermaid
flowchart TD
    A[New complaint: pending, aiStatus=queued] --> B[Fetch photo from Cloudinary]
    B --> C[Multimodal classify + spam check]
    C -->|spam| S[isSpam → stays pending for admin]
    C -->|ok| D[Text embedding + perceptual hash]
    D --> E[Multi-signal duplicate detection]
    E -->|duplicate| F[Link parent, bump supporters]
    E -->|unique| G[Route: ward → department → officer, set SLA deadline]
    G --> H[in_review]
    C -.no key/API error.-> FB[Fallback: category=other, geo-only dedup]
```

Runs in `server/services/aiWorker.js`; everything degrades gracefully when
`GEMINI_API_KEY` is unset.

See [report.md](report.md) for the full UML (use-case, class, sequence,
activity, ER) and [deployment.md](deployment.md) for the launch checklist.

# Demo Video Script (3–5 minutes)

Record at 1080p. Seed demo data first (`npm run seed` + `npm run seed:demo`) and
have three browser profiles ready (citizen, officer, admin).

| # | Time | Scene | What to show / say |
| --- | --- | --- | --- |
| 1 | 0:00–0:25 | Landing + problem | Open the landing page; one line on the problem (generic inboxes, no priority, duplicates, no proof). Toggle EN → हिं to show i18n. |
| 2 | 0:25–1:10 | Citizen reports | Log in as citizen → Report an issue. Take/attach a photo, drag the GPS pin (address auto-fills). Use the 🎤 dictate button for the description. Submit → "report is being analysed". |
| 3 | 1:10–1:40 | AI triage + routing | Open the complaint; show category/severity set by AI, assigned ward + department, and the SLA deadline. Mention duplicate detection + spam flagging. |
| 4 | 1:40–2:30 | Officer resolves | Switch to the officer profile → Work Queue (overdue highlighting). Start work → upload an after-photo → status becomes "Awaiting verification". |
| 5 | 2:30–3:00 | Live update + verify | Back on the citizen tab, show the status updating **live** (Socket.io). Citizen clicks "Confirm resolved" (or Reopen). |
| 6 | 3:00–3:40 | Admin + analytics | Admin dashboard: stats, filters, CSV export, department performance table. Open the public `/dashboard`: resolution rate, hotspots, leaderboard. |
| 7 | 3:40–4:20 | PWA + offline | Install the PWA. DevTools → Offline → submit a report → "saved offline" → go online → the banner syncs it automatically. |
| 8 | 4:20–4:45 | Engineering | Flash `/api/docs` (Swagger), the green CI badge, `npm test` coverage, and `docker compose up`. |

**Closing line:** "CivicLens — report it, route it, resolve it, prove it."

Capture the screenshots listed in [screenshots/README.md](screenshots/README.md)
along the way for the README gallery.

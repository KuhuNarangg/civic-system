# Deployment & Launch Checklist

## Topology
| Component | Platform | Notes |
| --- | --- | --- |
| Frontend | Vercel | root `/client`, build `npm run build`, output `dist`, set `VITE_API_URL` |
| Backend | Render (Web Service) | root `/server`, start `npm start`, add all env vars, allow websockets |
| Database | MongoDB Atlas | 2dsphere indexes auto-created on first run |
| Images | Cloudinary | set cloud name + key + secret |
| AI | Google Gemini | optional; graceful fallback if unset |

`docker compose up --build` runs the whole stack locally (mongo + API + client).

## Pre-launch checklist
- [ ] **Rotate the previously-exposed MongoDB credential** (a live Atlas string
      had leaked into `.env.example` earlier in the project). Treat it as
      compromised; create a new DB user and update `MONGO_URI`.
- [ ] Set **required** env on Render: `MONGO_URI`, `JWT_SECRET`,
      `JWT_REFRESH_SECRET` (separate, `openssl rand -hex 64` each), `CLIENT_URL`
      (your Vercel origin), Cloudinary keys, `NODE_ENV=production`.
- [ ] Optional env: `GEMINI_API_KEY` (+ `GEMINI_MODEL`, `GEMINI_EMBED_MODEL`),
      SMTP, `DUP_THRESHOLD`, `AI_SWEEP_INTERVAL_MS`, `SLA_SWEEP_INTERVAL_MS`.
- [ ] Set `VITE_API_URL=https://<render-service>.onrender.com/api` on Vercel.
- [ ] Confirm `NODE_ENV=production` so the refresh cookie is `Secure; SameSite=None`
      (required for the cross-site Vercel → Render setup).
- [ ] Seed the first admin: `SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='<strong>' npm run seed`.
- [ ] (Demo) seed wards/departments/staff/citizen: `SEED_DEMO_PASSWORD='<strong>' npm run seed:demo`.
- [ ] Add 192×192 and 512×512 PNG icons under `client/public/` and reference them
      in the PWA manifest (`client/vite.config.js`) for full install criteria.
- [ ] Smoke test: register → submit → (with Gemini) auto-route → officer resolve
      with proof → citizen confirm; `/api/docs` loads; `/dashboard` loads.

## Demo accounts
Created by `npm run seed` (admin) + `npm run seed:demo` (the rest). All demo
staff/citizen share `SEED_DEMO_PASSWORD`.

| Role | Email | Source |
| --- | --- | --- |
| Super Admin | _your `SEED_ADMIN_EMAIL`_ | `npm run seed` |
| Department Head | `head@demo.gov` | `npm run seed:demo` |
| Field Officer | `officer1@demo.gov`, `officer2@demo.gov` | `npm run seed:demo` |
| Citizen | `citizen@demo.gov` | `npm run seed:demo` |

> Never commit real passwords. Rotate demo credentials before any public demo.

## Scaling notes
- Socket.io runs single-instance (no Redis). To run multiple API instances, add
  the `@socket.io/redis-adapter`.
- The AI and SLA sweeps are in-process `setInterval` jobs. For multi-instance,
  move them to a dedicated worker or BullMQ + Redis to avoid duplicate sweeps.

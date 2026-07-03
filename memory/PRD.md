# EcoClean AI - PRD

## Original Problem
Build EcoClean AI - AI-Powered Smart Waste Reporting & Management Platform. Citizens report garbage with photos, AI verifies + classifies, collectors accept and clean tasks, admin monitors. Reward system with eco points, live map, dashboards.

## Architecture
- FastAPI (Python) + React + MongoDB
- Gemini 3 Flash (via Emergent LLM key) for garbage detection, classification, cleanup verification
- Auth: JWT (Bearer via localStorage) + Emergent-managed Google OAuth
- Base64 image storage in MongoDB (Cloudinary can be added later)
- Leaflet + OpenStreetMap for maps
- Framer Motion + Tailwind + Recharts
- PDF generation via ReportLab

## User Personas
- Citizen: uploads waste report, tracks status, earns eco points, unlocks badges, can flag emergency
- Collector: accepts nearby tasks, uploads after-cleanup photo, receives emergency alerts
- Admin: manages users, approves/rejects, analytics, downloads monthly PDF, manages events, views volunteer signups
- Volunteer / NGO: registers via public form, admin sees full list

## Implemented (Jan 2026)
### Iteration 1 – MVP
- [x] JWT Auth (register, login, logout, me) with role gating + brute force lockout (by email, resilient behind proxy)
- [x] Landing (hero, how it works, bento features, impact counters, CTA)
- [x] Citizen dashboard: photo upload + GPS auto-detect + reverse geocoding + AI analysis + eco points + leaderboard + report history
- [x] Collector dashboard: pending/accepted/completed tabs, accept task, after-photo upload + AI verification, OSM navigate link
- [x] Admin dashboard: 6 stat cards, line/pie/bar charts (recharts), reports table with approve/reject/assign
- [x] Live map (Leaflet + OSM) with color-coded markers + status/type/priority filters
- [x] Leaderboard, Notifications, Report detail (before/after side-by-side)
- [x] Dark/light theme toggle
- [x] Priority engine (size + duplicate count within 200m)
- [x] Eco points (10 on submit, 20 collector on complete, 5 citizen bonus)

### Iteration 2 – Google Auth + P2 Features
- [x] Emergent-managed Google OAuth (auth/google-session endpoint exchanges session_id → user + JWT; AuthCallback route handles #session_id fragment)
- [x] Emergency cleanup button (citizen flags report → priority=high + notifies all collectors)
- [x] Volunteer/NGO registration (public /volunteer form; admin sees list in modal)
- [x] Waste-collection scheduling (admin creates events at /schedules; public view)
- [x] Monthly PDF report (admin download at /api/admin/monthly-report.pdf; styled with ReportLab)
- [x] Achievement auto-award: 6 badges (🌱🌿🌳♻️🌍🏆) auto-awarded at 10/50/100/250/500/1000 pts + notification

### Iteration 3 – Social + Achievements + In-app Push
- [x] Shareable social impact cards: public `/impact/:id` page + `GET /api/impact/{id}` (no auth), with Web Share API + copy-link, before/after images, kg saved, CO₂ saved, AI summary
- [x] Achievement gallery page `/achievements` with 6 badges, progress bar to next tier, locked/unlocked states, per-user progress
- [x] In-app push notifications: NotifContext polls every 20s, unread red badge on navbar bell, sonner toasts for newly-arrived unread items, mark-all-read button, new endpoints `/api/notifications/unread-count` + `/api/notifications/read-all`
- [x] "Open shareable impact card" button on completed report detail

## Backlog / Future
- P1: Cloudinary integration (currently base64 in Mongo) — needs API keys from user
- P2: Real-time WebSocket notifications (currently 20s polling)
- P2: Citizen name masking / opt-out for public impact cards
- P3: Multi-language support, mobile app wrapper, weekly digest email

## Known non-blocking items
- Citizen "My reports" list depends on citizen_id match; fresh seed Priya starts with 0 reports (expected)
- CORS uses wildcard (safe because we use Bearer tokens, not cookies)
- Two "First Report" badges may coexist visually (seeded vs auto-awarded); cosmetic

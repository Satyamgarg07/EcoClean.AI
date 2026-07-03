# EcoClean AI - PRD

## Original Problem
Build EcoClean AI - AI-Powered Smart Waste Reporting & Management Platform. Citizens report garbage with photos, AI verifies + classifies, collectors accept and clean tasks, admin monitors. Reward system with eco points, live map, dashboards.

## Architecture
- FastAPI (Python) + React + MongoDB
- Gemini 3 Flash (via Emergent LLM key) for garbage detection, classification, cleanup verification
- JWT-based auth (Bearer token via localStorage)
- Base64 image storage in MongoDB (Cloudinary can be added later)
- Leaflet + OpenStreetMap for maps
- Framer Motion + Tailwind + Recharts

## User Personas
- Citizen: uploads waste report, tracks status, earns eco points
- Collector: accepts nearby tasks, uploads after-cleanup photo
- Admin: manages users, approves/rejects, analytics

## Implemented (Jan 2026)
- [x] JWT Auth (register, login, logout, me) with role gating + brute force lockout
- [x] Landing page (hero, how it works, bento features, impact counters, CTA)
- [x] Citizen dashboard: photo upload, GPS auto-detect, reverse geocoding, AI analysis result display, eco points, leaderboard preview, my reports
- [x] Collector dashboard: pending/accepted/completed tabs, accept task, after-photo upload, AI cleanup verification, navigate link
- [x] Admin dashboard: 6 stat cards, line chart (14-day reports), pie (waste type mix), bar (collector perf), full reports table with approve/reject/assign
- [x] Live map (Leaflet + OSM) with color-coded markers, filters (status/type/priority), popups
- [x] Leaderboard page
- [x] Notifications page
- [x] Report detail view (before/after side-by-side)
- [x] Dark/light theme toggle
- [x] Priority engine (size + duplicate count + time)
- [x] Duplicate detection within ~200m
- [x] Eco points system (10 pts submit, 5 bonus on cleanup)
- [x] Notifications on submit/assign/complete/reject
- [x] Seeded admin/collector/citizen demo accounts

## Backlog / Future
- P1: Cloudinary integration (currently base64 in Mongo)
- P1: Emergent-managed Google Auth
- P2: Emergency cleanup button, NGO collaboration, volunteer registration
- P2: Waste scheduling, monthly PDF reports, achievements/badges auto-award
- P2: Real push notifications

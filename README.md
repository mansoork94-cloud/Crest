# CREST — Field Operations & Project Management Platform

On-premise full-stack platform for Project Management, AMC/PPM, Troubleshooting, Site Visits, Inspections, Tools & Assets, Attendance, Daily Scheduling, and Executive Reports — with native **Android** and **iOS** mobile apps.

## Repository Structure

```text
CREST/
├── server/          # Next.js 15 Full-Stack Web App, REST APIs & Prisma SQLite DB
├── mobile/
│   ├── android/     # Native Android Kotlin / Jetpack Compose App (FCM Push)
│   └── ios/         # React Native / Expo iOS App
├── scripts/         # PM2 config, Windows start/stop helpers & installer scripts
├── docs/            # Installation & deployment guides
├── docker-compose.yml
└── package.json     # Root convenience scripts
```

## Quick Start

```powershell
# Build & run Web + API server (port 9002)
npm run build
npm run start

# Run in background with PM2 (auto-restarts)
npm run pm2:start

# Run iOS app in Expo Go
npm run ios:start
```

# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Contains FatigueGuard — a real-time fatigue monitoring web app using webcam and MediaPipe Face Mesh.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite + TypeScript + Tailwind CSS
- **UI**: Shadcn/ui + Radix UI
- **Charts**: Recharts
- **CV/AI**: MediaPipe Face Mesh (browser-based, CDN loaded)
- **Animations**: Framer Motion

## Products

### FatigueGuard (`artifacts/fatigue-guard`)
Real-time fatigue monitoring dashboard. Webcam feed → MediaPipe Face Mesh → Eye/Mouth/Head signal extraction → Rule-based fatigue scoring (0-100) → Dashboard with alerts.

**Key Features:**
- Real-time webcam capture with MediaPipe facial landmark overlay
- Eye Aspect Ratio (EAR), PERCLOS, yawn detection, head nod detection
- 60-second rolling buffer for signal aggregation
- Rule-based fatigue scoring engine (0-100), 4 fatigue levels
- Alert system with cooldown (subtle warning / moderate break / high risk)
- Demo mode simulating progressive fatigue
- Work / Study / Driving modes with different sensitivity thresholds
- Session analytics stored in PostgreSQL
- Privacy-first: all video processing is browser-local

**Data Flow:** Webcam → MediaPipe → Signals → Rolling Buffer → Fatigue Score → Alerts → Dashboard → Backend (metrics only)

**Modules:**
- `src/hooks/use-fatigue-engine.ts` — core MediaPipe + signal extraction + scoring hook
- `src/lib/FatigueContext.tsx` — global state, alert manager, backend sync
- `src/lib/math-utils.ts` — EAR/MAR/getHeadPose (pitch/yaw/roll from landmarks)
- `src/lib/head-analyzer.ts` — isolated head-pose analysis subsystem (HeadAnalyzer class); separate pitch/yaw/roll classifiers; level-based nod FSM; neutral-gated STS/tilt-adjust detectors; 150-frame calibration; recalibrate() method
- `src/lib/detectors.ts` — YawnDetector + SignalSmoother; re-exports HeadAnalyzer as PostureAnalyzer and all types
- `src/components/WebcamFeed.tsx` — webcam + landmark overlay + recalibrate button
- `src/components/FatigueGauge.tsx` — arc gauge 0-100
- `src/components/SessionChart.tsx` — Recharts line chart
- `src/components/AlertBanner.tsx` — dismissible alert overlay
- `src/components/AlertHistory.tsx` — past alerts from DB
- `src/components/MetricsCards.tsx` — blink rate, PERCLOS, yawn count, head posture
- `src/components/ModeSelector.tsx` — Work/Study/Driving modes
- `src/components/DemoMode.tsx` — demo toggle
- `src/components/PrivacyNotice.tsx` — privacy messaging
- `src/pages/Dashboard.tsx` — main dashboard layout

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server
│   └── fatigue-guard/      # FatigueGuard React + Vite frontend
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Database Schema

### `session_events`
Stores fatigue session metrics every 15 seconds and when alerts trigger:
- `id`, `timestamp`, `fatigue_score`, `fatigue_level`
- `blink_rate`, `perclos`, `yawn_count`, `head_nod_count`
- `alert_triggered`, `alert_type`, `recommendation`
- `mode` (work/study/driving), `created_at`

## API Endpoints

- `GET /api/healthz` — health check
- `POST /api/session/events` — save a session event
- `GET /api/session/events` — get all session events (last 200)
- `GET /api/session/events/:id` — get a single event
- `GET /api/session/summary` — aggregate session statistics
- `DELETE /api/session/clear` — clear all session data

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all lib packages as project references.

- **Always typecheck from the root** — `pnpm run typecheck`
- **`emitDeclarationOnly`** — only emit `.d.ts` files during typecheck

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly` using project references
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API client + Zod schemas

## Workflows

- **artifacts/api-server: API Server** — Express API server on port 8080, serves `/api/*`
- **artifacts/fatigue-guard: web** — Vite dev server, serves React app at `/`

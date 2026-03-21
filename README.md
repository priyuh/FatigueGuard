# FatigueGuard

Real-time fatigue monitoring in the browser — privacy-first, no video ever leaves your device.

## How it works

All computer vision runs entirely client-side using MediaPipe Face Mesh (loaded from CDN). The backend only stores anonymous numeric session metrics. No video, images, or biometric data is transmitted or stored.

---

## Features

- **Multi-mode monitoring** — Work, Study, Driving (Beta), Sleep (Beta)
- **Eye tracking** — PERCLOS (% time eyes closed) and blink-rate analysis
- **Yawn detection** — state-machine detector with cooldown (not every mouth movement)
- **Head posture** — pitch (forward droop) and yaw (lateral tilt) deviation from personal baseline
- **Head nod detection** — separate from posture state, tracked in a rolling 60-second window
- **Wellness reminders** — context-aware posture, eye, break, and hydration nudges
- **Browser notifications** — opt-in, with cooldown, works when tab is in background
- **Background tab handling** — honest degradation when tab is hidden

---

## Posture Detection

### Baseline Calibration

When monitoring starts the first face detection sets the baseline pitch and yaw. The baseline then slowly drifts toward the user's stable resting posture using a low-pass EMA filter (alpha = 0.003 per frame at ~30 fps ≈ adapts over ~90 seconds of stable posture).

### Posture States

| State | Meaning |
|---|---|
| `stable` | Near baseline, no significant deviation |
| `slight_droop` | Moderate sustained forward or lateral head tilt |
| `sustained_droop` | Larger deviation held for longer; also triggers when lateral (yaw) deviation exceeds 0.16 |
| `nodding` | Three or more down-then-up pitch reversals within 60 seconds |

### How it is measured

- **Pitch** — ratio of nose-tip-to-eye-midpoint distance relative to face height. Increases when head droops forward.
- **Yaw** — asymmetry of the nose tip relative to face width (left vs right cheek distance). Increases when head turns or tilts laterally.
- Both axes are smoothed with EMA (alpha = 0.15) before classification.
- Combined deviation = `max(pitchDeviation, yawDeviation × 0.75)`

### Testing posture

1. Start monitoring (real webcam or Demo Mode)
2. Open the Debug toggle (top-left)
3. Watch **Pitch**, **Yaw**, **Baseline pitch**, **Deviation**, and **Posture state** update live
4. Slowly drop your chin forward — state should move through `slight_droop` → `sustained_droop`
5. Tilt your head left or right — yaw deviation should trigger the same states

---

## Nod Detection

Head nods are counted separately from posture state. A nod is detected when:
- Pitch increases (chin drops) then reverses upward
- The motion must exceed a minimum amplitude (> 0.04 radians)
- Nod timestamps are tracked in a 60-second rolling window
- Three or more nods in 60 seconds sets posture state to `nodding`

Nod detection does not override posture classification from pitch/yaw deviation — both are evaluated independently.

---

## Yawn Detection

The yawn detector uses a simple state machine to avoid false positives:

```
mouth_closed → mouth_open_candidate → confirmed_yawn → cooldown → mouth_closed
```

- **mouth_closed**: MAR (Mouth Aspect Ratio) below open threshold
- **mouth_open_candidate**: MAR exceeds threshold; timer starts
- **confirmed_yawn**: MAR stayed high long enough AND peak MAR strong enough
- **cooldown**: after confirmed yawn, a short cooldown prevents re-counting the same yawn

Only **confirmed yawns** count. Quick mouth movements and speech are ignored.

Debug panel shows: yawn state, mouth open duration (ms), peak MAR, smoothed MAR.

---

## Wellness Reminder System

Reminders fire at most every **5 minutes per reminder type**. They are context-aware:

| Trigger condition | Reminder shown |
|---|---|
| `sustained_droop` or `nodding` posture | Sit Straight |
| `slight_droop` posture | Lift Your Chin Slightly |
| Session > 30 min + non-focused | Roll Your Shoulders Back |
| PERCLOS > 20% | Blink and Relax Your Eyes |
| Session > 45 min | Take a Short Screen Break |
| Moderate or high fatigue level | Stretch for 30 Seconds |
| Session > 60 min + non-focused | Hydrate Soon |

When browser notifications are granted, the active reminder is also delivered as a notification (subject to the 60-second notification cooldown).

Dismiss the card at any time — the same reminder will not re-appear for another 5 minutes.

### Testing reminders

Use **Demo Mode** (toggle in the top bar) — it simulates rising fatigue over ~50 seconds. Reminders will appear as fatigue indicators escalate. You can also force a reminder in the browser console:

```js
// In browser devtools console:
import('/fatigue-guard/src/lib/reminder-manager.ts').then(m => {
  m.reminderManager.resetCooldowns();
});
```

---

## Browser Notifications

1. Click **Enable** in the Notification Status card
2. Allow the browser permission prompt
3. Use the **Test** button to verify delivery works
4. Alerts fire when fatigue reaches mild/moderate/high levels
5. Wellness reminders are also sent as notifications when permission is granted
6. Minimum **60 seconds** between any two notifications
7. Notifications fire even when the tab is in the background

If notifications are blocked, open browser settings → Site Settings → Notifications and allow this site.

### Testing notifications

1. Grant permission with the Enable button
2. Click the **Test** button in the Notification Status card — a test notification should appear immediately
3. Switch to a different tab, then wait for fatigue to rise in Demo Mode — alert notifications should fire in the background

---

## Background / Hidden Tab Handling

When the tab is hidden, full webcam CV is paused to conserve resources (browsers throttle JS timers in background tabs anyway). The monitoring badge shows one of:

- **Active Monitoring** — tab is visible and webcam is running
- **Limited Background Monitoring** — tab is not focused; notifications still fire
- **Paused** — camera or browser stopped CV processing

Session analytics are not recorded while the tab is hidden, preventing corrupt data. When you return to the tab, monitoring resumes immediately.

---

## Git Workflow

### Current state

This project is on the `master` branch. The only remote is Replit's internal backup (`gitsafe-backup`) — it is **not** linked to a GitHub repository.

```
branch: master
remote: gitsafe-backup (Replit internal — not GitHub)
```

### Linking to GitHub

1. Go to your GitHub account and create a new repository (do not initialize it with a README)
2. In the Replit shell, run:
   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git push -u origin master
   ```
3. For subsequent pushes: `git push origin master`

### Safe commit workflow

Replit creates automatic checkpoints on your behalf (visible in the checkpoint history). For manual commits:

```bash
# Check what has changed
git status
git diff --stat

# Stage specific files
git add artifacts/fatigue-guard/src/

# Commit with a clear message
git commit -m "feat: add wellness reminder system"

# Push to GitHub (once linked)
git push origin master
```

**Do not use force-push** (`git push --force`) unless you are certain — it rewrites remote history. Always review `git diff` or `git status` before pushing.

---

## Setup & Running

```bash
# Install dependencies
pnpm install

# Start the frontend (FatigueGuard web app)
pnpm --filter @workspace/fatigue-guard run dev

# Start the API server (session metrics storage)
pnpm --filter @workspace/api-server run dev
```

The app will be available at the URL shown in the Replit preview pane.

A PostgreSQL database is required for the API server (provided automatically by Replit via `DATABASE_URL`).

---

## File structure (key files)

```
artifacts/fatigue-guard/src/
  hooks/
    use-fatigue-engine.ts     — main CV loop, scoring, demo mode
  lib/
    detectors.ts              — EyeTracker, YawnDetector, PostureAnalyzer
    math-utils.ts             — EAR, MAR, getHeadPose, EMA, rolling average
    mode-config.ts            — per-mode thresholds and messages
    notification-manager.ts   — browser notification singleton
    monitoring-controller.ts  — tab visibility state machine
    reminder-manager.ts       — wellness reminder engine
    FatigueContext.tsx         — global state provider
  components/
    WebcamFeed.tsx            — camera feed + monitoring badge
    FatigueGauge.tsx          — score arc gauge
    MetricsCards.tsx          — PERCLOS, blink rate, yawns, posture
    WellnessNudgeCard.tsx     — active reminder card
    NotificationStatusCard.tsx — permission + test button
    DebugPanel.tsx            — live dev diagnostic panel
    AlertHistory.tsx          — history of all alerts
    ...mode panels
  pages/
    Dashboard.tsx             — main layout
```

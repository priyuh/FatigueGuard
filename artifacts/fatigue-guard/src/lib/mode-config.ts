export type OperatingMode = 'work' | 'study' | 'driving';

export interface ModeConfig {
  earThreshold: number;
  marThreshold: number;
  perclosWarn: number;
  perclosHigh: number;
  yawnWarn: number;
  yawnHigh: number;
  nodWarn: number;
  scoreMultiplier: number;
  focusLabel: string;
  description: string;
  recommendations: {
    mild: string;
    moderate: string;
    high: string;
  };
  alertMessages: {
    mild: string;
    moderate: string;
    high: string;
  };
  reasons: {
    perclosHigh: string;
    perclosWarn: string;
    yawnHigh: string;
    yawnWarn: string;
    nod: string;
    blinkAbnormal: string;
    droopSustained: string;
    droopSlight: string;
    ok: string;
  };
}

export const MODE_CONFIGS: Record<OperatingMode, ModeConfig> = {
  work: {
    earThreshold: 0.22,
    marThreshold: 0.50,
    perclosWarn: 20,
    perclosHigh: 30,
    yawnWarn: 1,
    yawnHigh: 3,
    nodWarn: 2,
    scoreMultiplier: 1.0,
    focusLabel: 'Productivity',
    description: 'Optimised for desk work, meetings and sustained screen tasks.',
    recommendations: {
      mild: 'Consider switching from deep work to lighter admin tasks.',
      moderate: 'Productivity dip likely. Take a 5-minute break, stand up, hydrate.',
      high: 'Burnout risk detected. Step away from the screen for 15+ minutes.',
    },
    alertMessages: {
      mild: 'Early fatigue — productivity may be slipping.',
      moderate: 'Meeting or screen fatigue detected.',
      high: 'High fatigue risk — stop current task.',
    },
    reasons: {
      perclosHigh: 'High eye-closure rate detected — productivity is at risk.',
      perclosWarn: 'Frequent eye closures — focus is drifting.',
      yawnHigh: 'Repeated yawning suggests a significant energy dip.',
      yawnWarn: 'Yawning detected — consider a short break.',
      nod: 'Head nodding detected — fatigue is impacting alertness.',
      blinkAbnormal: 'Abnormal blink rate — possible eye strain.',
      droopSustained: 'Sustained forward head droop detected.',
      droopSlight: 'Slight head droop — consider checking posture.',
      ok: 'Productivity looks good — keep it up.',
    },
  },

  study: {
    earThreshold: 0.21,
    marThreshold: 0.48,
    perclosWarn: 15,
    perclosHigh: 25,
    yawnWarn: 1,
    yawnHigh: 2,
    nodWarn: 1,
    scoreMultiplier: 1.1,
    focusLabel: 'Study Focus',
    description: 'Optimised for reading, memory work and focused learning sessions.',
    recommendations: {
      mild: 'Take a short walk before continuing memory-heavy work.',
      moderate: 'Learning effectiveness may be dropping — switch to verbal review.',
      high: 'Stop studying. Retention is severely impacted. Rest before continuing.',
    },
    alertMessages: {
      mild: 'Study focus is starting to drift.',
      moderate: 'Learning effectiveness may be dropping.',
      high: 'Critical study fatigue — end this session.',
    },
    reasons: {
      perclosHigh: 'High eye-closure rate — retention is likely dropping.',
      perclosWarn: 'Frequent eye closures — reading comprehension may be affected.',
      yawnHigh: 'Repeated yawning — memory consolidation is at risk.',
      yawnWarn: 'Yawning detected — take a break before continuing.',
      nod: 'Head nodding — learning capacity is significantly reduced.',
      blinkAbnormal: 'Abnormal blink rate — extended screen reading may be causing eye strain.',
      droopSustained: 'Sustained head droop — posture is affecting study quality.',
      droopSlight: 'Slight head droop — reset posture before next study block.',
      ok: 'Study focus is strong — great concentration.',
    },
  },

  driving: {
    earThreshold: 0.24,
    marThreshold: 0.45,
    perclosWarn: 15,
    perclosHigh: 22,
    yawnWarn: 1,
    yawnHigh: 2,
    nodWarn: 1,
    scoreMultiplier: 1.2,
    focusLabel: 'Driver Alertness',
    description: 'Safety-first monitoring with stricter thresholds for driving.',
    recommendations: {
      mild: 'Reduce speed and increase following distance.',
      moderate: 'Pull over safely and rest. Do not continue driving fatigued.',
      high: 'STOP DRIVING IMMEDIATELY. Pull over to a safe location.',
    },
    alertMessages: {
      mild: 'Drowsiness signs detected — stay alert.',
      moderate: 'Driving fatigue detected — pull over.',
      high: 'CRITICAL: Stop driving now.',
    },
    reasons: {
      perclosHigh: 'High eye-closure rate — dangerous for driving.',
      perclosWarn: 'Frequent eye closures — increased collision risk.',
      yawnHigh: 'Repeated yawning — pull over immediately.',
      yawnWarn: 'Yawning detected — reduce speed and stay vigilant.',
      nod: 'Head nodding — microsleep risk. Pull over now.',
      blinkAbnormal: 'Abnormal blink rate — vision may be impaired.',
      droopSustained: 'Head drooping forward — critical drowsiness sign.',
      droopSlight: 'Slight head droop detected.',
      ok: 'Driver alertness looks normal.',
    },
  },
};

export function getModeConfig(mode: OperatingMode): ModeConfig {
  return MODE_CONFIGS[mode];
}

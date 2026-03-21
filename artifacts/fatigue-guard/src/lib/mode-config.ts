export type OperatingMode = 'work' | 'study' | 'driving' | 'sleep';

export interface ModeConfig {
  isBeta: boolean;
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
  betaNote?: string;
  levelLabels: {
    focused: string;
    mild: string;
    moderate: string;
    high_risk: string;
  };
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
  notificationMessages: {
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
    isBeta: false,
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
    levelLabels: {
      focused: 'Focused',
      mild: 'Mild Fatigue',
      moderate: 'Moderate Fatigue',
      high_risk: 'High Risk',
    },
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
    notificationMessages: {
      mild: 'Break recommended: fatigue indicators rising during work session.',
      moderate: 'Performance dip likely — take a short break now.',
      high: 'High fatigue risk detected — step away from work immediately.',
    },
    reasons: {
      perclosHigh: 'High eye-closure rate detected — productivity is at risk.',
      perclosWarn: 'Frequent eye closures — focus is drifting.',
      yawnHigh: 'Repeated yawning suggests a significant energy dip.',
      yawnWarn: 'Yawning detected — consider a short break.',
      nod: 'Head nodding detected — fatigue is impacting alertness.',
      blinkAbnormal: 'Abnormal blink rate — possible eye strain.',
      droopSustained: 'Sustained forward head droop detected.',
      droopSlight: 'Slight head droop — check posture.',
      ok: 'Productivity looks good — keep it up.',
    },
  },

  study: {
    isBeta: false,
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
    levelLabels: {
      focused: 'Focused',
      mild: 'Drifting',
      moderate: 'Attention Fading',
      high_risk: 'Learning Impaired',
    },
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
    notificationMessages: {
      mild: 'Short recovery break recommended before continuing study.',
      moderate: 'Learning effectiveness may be dropping — take a break now.',
      high: 'Study fatigue critical — rest before continuing.',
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
    isBeta: true,
    earThreshold: 0.24,
    marThreshold: 0.45,
    perclosWarn: 12,
    perclosHigh: 20,
    yawnWarn: 1,
    yawnHigh: 2,
    nodWarn: 1,
    scoreMultiplier: 1.3,
    focusLabel: 'Driver Alertness',
    description: 'Safety-first monitoring with strict thresholds for simulated driving scenarios.',
    betaNote: 'Driving Mode is experimental and not a certified road safety product. For demonstration and awareness purposes only.',
    levelLabels: {
      focused: 'Alert',
      mild: 'Caution',
      moderate: 'Drowsy',
      high_risk: 'DANGER',
    },
    recommendations: {
      mild: 'Reduce speed and increase following distance.',
      moderate: 'Pull over safely and rest. Do not continue driving fatigued.',
      high: 'STOP DRIVING. Pull over to a safe location immediately.',
    },
    alertMessages: {
      mild: 'Drowsiness signs detected — stay alert.',
      moderate: 'Driving fatigue detected — pull over soon.',
      high: 'HIGH FATIGUE RISK — pull over safely if driving.',
    },
    notificationMessages: {
      mild: 'FatigueGuard Driving Beta: drowsiness signs detected — stay alert.',
      moderate: 'FatigueGuard Driving Beta: fatigue rising — pull over safely if needed.',
      high: 'FatigueGuard Driving Beta: HIGH FATIGUE RISK — prioritise safety.',
    },
    reasons: {
      perclosHigh: 'Extended eye closure detected — high driving risk.',
      perclosWarn: 'Frequent eye closures — increased driving risk.',
      yawnHigh: 'Repeated yawning while driving — pull over immediately.',
      yawnWarn: 'Yawning detected — reduce speed and stay vigilant.',
      nod: 'Head nodding detected — microsleep risk. Pull over now.',
      blinkAbnormal: 'Abnormal blink rate — vision may be impaired.',
      droopSustained: 'Head drooping — critical drowsiness sign while driving.',
      droopSlight: 'Slight head droop detected — increase alertness.',
      ok: 'Driver alertness looks normal.',
    },
  },

  sleep: {
    isBeta: true,
    earThreshold: 0.20,
    marThreshold: 0.45,
    perclosWarn: 25,
    perclosHigh: 45,
    yawnWarn: 1,
    yawnHigh: 3,
    nodWarn: 2,
    scoreMultiplier: 0.9,
    focusLabel: 'Wakefulness',
    description: 'Tracks drowsiness and sleep-onset behaviour. Wellness demo — not a medical diagnostic tool.',
    betaNote: 'Sleep Mode is a wellness demonstration feature. It is not a medical-grade sleep diagnostic tool and should not be used as one.',
    levelLabels: {
      focused: 'Awake',
      mild: 'Drowsy',
      moderate: 'Near Sleep Onset',
      high_risk: 'Sleep Risk',
    },
    recommendations: {
      mild: 'Drowsiness increasing — consider a short rest.',
      moderate: 'Possible sleep onset behaviour detected — rest soon.',
      high: 'Session indicates reduced wakefulness — stop and sleep if safe.',
    },
    alertMessages: {
      mild: 'Drowsiness increasing.',
      moderate: 'Possible sleep onset behaviour detected.',
      high: 'Session indicates significantly reduced wakefulness.',
    },
    notificationMessages: {
      mild: 'FatigueGuard Sleep Beta: drowsiness increasing.',
      moderate: 'FatigueGuard Sleep Beta: possible sleep onset detected.',
      high: 'FatigueGuard Sleep Beta: significantly reduced wakefulness detected.',
    },
    reasons: {
      perclosHigh: 'Prolonged eye closure — strong sleep-onset indicator.',
      perclosWarn: 'Extended eye closure periods detected — drowsiness increasing.',
      yawnHigh: 'Repeated yawning — wakefulness is declining.',
      yawnWarn: 'Yawning detected — drowsiness rising.',
      nod: 'Head nodding — near-sleep behaviour detected.',
      blinkAbnormal: 'Slow blink rate — eyes closing more frequently.',
      droopSustained: 'Sustained head droop — relaxation/sleep posture.',
      droopSlight: 'Slight head droop — early drowsiness indicator.',
      ok: 'Wakefulness appears normal.',
    },
  },
};

export function getModeConfig(mode: OperatingMode): ModeConfig {
  return MODE_CONFIGS[mode];
}

export function getLevelLabel(mode: OperatingMode, level: string): string {
  const cfg = getModeConfig(mode);
  return cfg.levelLabels[level as keyof typeof cfg.levelLabels] ?? level;
}

/**
 * Core mathematical and signal processing utilities for Fatigue Engine
 */

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getDistance(p1: Point3D, p2: Point3D): number {
  return Math.sqrt(
    Math.pow(p1.x - p2.x, 2) +
    Math.pow(p1.y - p2.y, 2) +
    Math.pow(p1.z - p2.z, 2)
  );
}

/**
 * Eye Aspect Ratio (EAR)
 * Calculates the openness of an eye based on 6 landmarks.
 */
export function getEAR(landmarks: Point3D[], indices: number[]): number {
  const p1 = landmarks[indices[0]];
  const p2 = landmarks[indices[1]];
  const p3 = landmarks[indices[2]];
  const p4 = landmarks[indices[3]];
  const p5 = landmarks[indices[4]];
  const p6 = landmarks[indices[5]];

  const v1 = getDistance(p2, p6);
  const v2 = getDistance(p3, p5);
  const h = getDistance(p1, p4);

  // Avoid division by zero
  if (h === 0) return 0;
  return (v1 + v2) / (2.0 * h);
}

/**
 * Mouth Aspect Ratio (MAR)
 * Calculates how open the mouth is to detect yawning.
 */
export function getMAR(landmarks: Point3D[], indices: number[]): number {
  const topLip = landmarks[indices[0]];
  const bottomLip = landmarks[indices[1]];
  const leftCorner = landmarks[indices[2]];
  const rightCorner = landmarks[indices[3]];

  const v = getDistance(topLip, bottomLip);
  const h = getDistance(leftCorner, rightCorner);

  if (h === 0) return 0;
  return v / h;
}

/**
 * Head Pitch Estimation
 * Extremely simplified estimation based on nose tip vs eye center vertical distance.
 */
export function getHeadPitch(landmarks: Point3D[]): number {
  const noseTip = landmarks[1];
  const noseTop = landmarks[4]; // Between eyes
  
  // Return the normalized vertical distance
  // A negative or rapidly dropping value indicates head nodding down
  return noseTip.y - noseTop.y;
}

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
    (p1.x - p2.x) ** 2 +
    (p1.y - p2.y) ** 2 +
    (p1.z - p2.z) ** 2
  );
}

export function ema(prev: number, next: number, alpha: number): number {
  return alpha * next + (1 - alpha) * prev;
}

export function rollingAverage(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function getEAR(landmarks: Point3D[], indices: number[]): number {
  const [i0, i1, i2, i3, i4, i5] = indices;
  const v1 = getDistance(landmarks[i1], landmarks[i5]);
  const v2 = getDistance(landmarks[i2], landmarks[i4]);
  const h  = getDistance(landmarks[i0], landmarks[i3]);
  if (h === 0) return 0;
  return (v1 + v2) / (2.0 * h);
}

export function getMAR(landmarks: Point3D[], indices: number[]): number {
  const [topIdx, botIdx, leftIdx, rightIdx] = indices;
  const v = getDistance(landmarks[topIdx], landmarks[botIdx]);
  const h = getDistance(landmarks[leftIdx], landmarks[rightIdx]);
  if (h === 0) return 0;
  return v / h;
}

export interface HeadPose {
  pitch: number;
  yaw: number;
}

export function getHeadPose(landmarks: Point3D[]): HeadPose {
  const noseTip  = landmarks[4];
  const leftEye  = landmarks[33];
  const rightEye = landmarks[263];
  const chin     = landmarks[152];
  const leftCheek  = landmarks[234];
  const rightCheek = landmarks[454];

  const eyeMidX = (leftEye.x + rightEye.x) / 2;
  const eyeMidY = (leftEye.y + rightEye.y) / 2;

  const faceHeight = chin.y - eyeMidY;
  const pitch = faceHeight > 0
    ? (noseTip.y - eyeMidY) / faceHeight
    : 0;

  const faceWidth = rightCheek.x - leftCheek.x;
  const leftHalf  = noseTip.x - leftCheek.x;
  const rightHalf = rightCheek.x - noseTip.x;
  const yaw = faceWidth > 0
    ? (rightHalf - leftHalf) / faceWidth
    : 0;

  return { pitch, yaw };
}

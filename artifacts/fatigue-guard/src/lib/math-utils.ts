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
  // Positive = head drooping forward (chin lowers, nosetip approaches chin)

  yaw: number;
  // Measured as nosetip offset from face horizontal centre, normalised by half-face-width.
  // Raw-image convention (MediaPipe non-mirrored webcam feed):
  //   Positive = nosetip shifted toward image-RIGHT = person turned to their OWN LEFT
  //   Negative = nosetip shifted toward image-LEFT  = person turned to their OWN RIGHT
  // After baseline subtraction the deviation sign is used the same way.

  roll: number;
  // Slope of the eye line, normalised by inter-eye distance.
  // Positive = RIGHT eye (landmark 263, image-left) is LOWER than LEFT eye (landmark 33, image-right)
  //          = person tilting toward THEIR RIGHT shoulder
  // Negative = person tilting toward THEIR LEFT shoulder
}

export function getHeadPose(landmarks: Point3D[]): HeadPose {
  // ── Landmarks ──────────────────────────────────────────────────────────────
  // In a front-facing (non-mirrored) webcam image:
  //   Anatomical "left"  = image RIGHT (higher x)
  //   Anatomical "right" = image LEFT  (lower x)
  //
  // MediaPipe labels landmarks from the face's own perspective:
  //   33  = LEFT  eye outer corner → image-right (higher x)
  //   263 = RIGHT eye outer corner → image-left  (lower x)
  //   234 = LEFT  cheek            → image-right (higher x)
  //   454 = RIGHT cheek            → image-left  (lower x)
  //   4   = nose tip
  //   152 = chin

  const noseTip    = landmarks[4];
  const leftEye    = landmarks[33];   // person's anatomical left eye → high x in raw image
  const rightEye   = landmarks[263];  // person's anatomical right eye → low x in raw image
  const chin       = landmarks[152];
  const leftCheek  = landmarks[234];  // person's left cheek  → high x in raw image
  const rightCheek = landmarks[454];  // person's right cheek → low x in raw image

  // ── Pitch ──────────────────────────────────────────────────────────────────
  const eyeMidX = (leftEye.x + rightEye.x) / 2;
  const eyeMidY = (leftEye.y + rightEye.y) / 2;
  const faceHeight = chin.y - eyeMidY;
  const pitch = faceHeight > 0 ? (noseTip.y - eyeMidY) / faceHeight : 0;

  // ── Yaw ────────────────────────────────────────────────────────────────────
  // Face horizontal centre = midpoint between the two cheek landmarks.
  // Offset of the nosetip from that centre, normalised by half-face-width.
  // Uses absolute half-width so the formula is correct regardless of which
  // cheek landmark is at higher/lower x.
  const faceCenter    = (leftCheek.x + rightCheek.x) / 2;
  const faceHalfWidth = Math.abs(leftCheek.x - rightCheek.x) / 2;
  const yaw = faceHalfWidth > 0 ? (noseTip.x - faceCenter) / faceHalfWidth : 0;
  // yaw > 0 → nose right of centre in raw image → person turned to their LEFT
  // yaw < 0 → nose left  of centre in raw image → person turned to their RIGHT

  // ── Roll ───────────────────────────────────────────────────────────────────
  // Slope of the line connecting the two outer eye corners, normalised by
  // their horizontal separation.
  // leftEye.x > rightEye.x (person's left eye is on image-right).
  // When person tilts to their RIGHT, rightEye (image-left) drops (higher y),
  // leftEye (image-right) rises (lower y) → (rightEye.y − leftEye.y) > 0.
  const eyeHorizSep = Math.abs(leftEye.x - rightEye.x);
  const roll = eyeHorizSep > 0 ? (rightEye.y - leftEye.y) / eyeHorizSep : 0;
  // roll > 0 → tilted toward person's RIGHT shoulder
  // roll < 0 → tilted toward person's LEFT shoulder

  return { pitch, yaw, roll };
}

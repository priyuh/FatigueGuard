import { Request, Response, NextFunction } from "express";
import { verifySupabaseToken } from "../lib/supabase-admin";

// Extend Express Request with optional userId
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

/**
 * Middleware: extract and verify the Supabase Bearer token.
 * If verification fails, returns 401.
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers["authorization"];
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or invalid Authorization header" });
    return;
  }

  const token = header.slice(7);
  const userId = await verifySupabaseToken(token);

  if (!userId) {
    res.status(401).json({ error: "Invalid or expired auth token" });
    return;
  }

  req.userId = userId;
  next();
}

/**
 * Middleware: optionally extract auth. Does NOT return 401 if missing.
 */
export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers["authorization"];
  if (header?.startsWith("Bearer ")) {
    const token = header.slice(7);
    const userId = await verifySupabaseToken(token);
    if (userId) req.userId = userId;
  }
  next();
}

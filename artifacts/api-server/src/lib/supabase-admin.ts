import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { logger } from "./logger";

let _client: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (_client) return _client;

  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];

  if (!url || !key) {
    logger.warn(
      "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set — auth verification will be unavailable",
    );
    return null;
  }

  _client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return _client;
}

/** Verify a Supabase access token and return the user ID, or null if invalid. */
export async function verifySupabaseToken(
  token: string,
): Promise<string | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;

  try {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) {
      logger.warn({ err: error?.message }, "Supabase token verification failed");
      return null;
    }
    return data.user.id;
  } catch (err) {
    logger.error({ err }, "Supabase token verification threw");
    return null;
  }
}

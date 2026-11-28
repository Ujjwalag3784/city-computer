/**
 * "Remember this device for 14 days" for the admin two-factor step.
 *
 * After a correct 6-digit (or backup) code, the browser gets an httpOnly
 * cookie holding a random token. Only a hash of that token is stored
 * (`kv_entries`, 14-day expiry), with the user id and a fingerprint of the
 * account's current password hash + 2FA secret. On a later sign-in from the
 * same browser, `/admin/verify-2fa` accepts the device instead of asking for
 * a code, as long as:
 *   - the cookie's token is known and not expired,
 *   - it belongs to the account signing in, and
 *   - the password and 2FA secret haven't changed since (changing either
 *     silently revokes every trusted device).
 *
 * The password is still required every time; only the code is skipped.
 */
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/server/db";
import { env } from "@/env";
import { kvGet, kvSet } from "@/server/kv-store";

export const TRUSTED_DEVICE_DAYS = 14;
const TRUSTED_DEVICE_TTL_SECONDS = TRUSTED_DEVICE_DAYS * 24 * 60 * 60;
const COOKIE_NAME = "cc_admin_trusted_device";

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function storeKey(token: string): string {
  return `2fa-trust:${sha256(token)}`;
}

async function accountFingerprint(userId: string): Promise<string | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true, twoFactorSecret: true },
  });
  if (!user?.passwordHash || !user.twoFactorSecret) return null;
  return sha256(`${user.passwordHash}|${user.twoFactorSecret}`).slice(0, 32);
}

/** Marks the current browser as trusted for this account for 14 days. Call only after a verified code, from a Server Action. */
export async function trustThisDevice(userId: string): Promise<void> {
  const fingerprint = await accountFingerprint(userId);
  if (!fingerprint) return;
  const token = randomBytes(32).toString("base64url");
  await kvSet(storeKey(token), `${userId}|${fingerprint}`, TRUSTED_DEVICE_TTL_SECONDS);
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TRUSTED_DEVICE_TTL_SECONDS,
  });
}

/** True when this browser was trusted by this account within the last 14 days and the account's password/2FA haven't changed since. */
export async function isTrustedDevice(userId: string): Promise<boolean> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token || token.length > 100) return false;
  const stored = await kvGet(storeKey(token));
  if (!stored) return false;
  const [storedUserId, storedFingerprint] = stored.split("|");
  if (storedUserId !== userId || !storedFingerprint) return false;
  return storedFingerprint === (await accountFingerprint(userId));
}

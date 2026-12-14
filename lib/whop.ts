import { getIronSession } from "iron-session";
import { cookies } from "next/headers";

type Session = { userId?: string };

export function config() {
  const { WHOP_CLIENT_ID, WHOP_CLIENT_SECRET, WHOP_API_KEY, WHOP_PRODUCT_ID, SESSION_SECRET, NEXT_PUBLIC_APP_URL } = process.env;
  if (!WHOP_CLIENT_ID || !WHOP_CLIENT_SECRET || !WHOP_API_KEY || !WHOP_PRODUCT_ID || !SESSION_SECRET || SESSION_SECRET.length < 32 || !NEXT_PUBLIC_APP_URL) {
    throw new Error("Whop authentication is not configured");
  }
  const origin = new URL(NEXT_PUBLIC_APP_URL).origin;
  return { clientId: WHOP_CLIENT_ID, clientSecret: WHOP_CLIENT_SECRET, apiKey: WHOP_API_KEY, productId: WHOP_PRODUCT_ID, sessionSecret: SESSION_SECRET, origin,
    base: process.env.WHOP_SANDBOX === "true" ? "https://sandbox-api.whop.com" : "https://api.whop.com" };
}

export async function session() {
  return getIronSession<Session>(await cookies(), {
    password: config().sessionSecret,
    cookieName: "sla_whop_session",
    ttl: 86400,
    cookieOptions: { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" },
  });
}

export async function checkAccess(userId: string): Promise<boolean> {
  const env = config();
  const response = await fetch(`${env.base}/api/v1/users/${encodeURIComponent(userId)}/access/${encodeURIComponent(env.productId)}`, {
    headers: { Authorization: `Bearer ${env.apiKey}` }, cache: "no-store", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Whop access verification failed");
  const result = await response.json();
  return result.has_access === true;
}

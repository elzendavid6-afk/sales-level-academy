import { NextRequest, NextResponse } from "next/server";
import { config, session } from "@/lib/whop";

export async function GET(request: NextRequest) {
  let origin: string;
  try { origin = config().origin; } catch { return new NextResponse("Sign-in is not configured.", { status: 503 }); }
  const done = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin));
    response.cookies.set("sla_whop_pkce", "", { path: "/api/auth", maxAge: 0 });
    return response;
  };
  try {
    const raw = request.cookies.get("sla_whop_pkce")?.value;
    if (!raw) return done("/?auth=failed");
    const pkce = JSON.parse(raw);
    const state = request.nextUrl.searchParams.get("state");
    const code = request.nextUrl.searchParams.get("code");
    if (!code || !state || state !== pkce.state || !pkce.verifier || !pkce.nonce) return done("/?auth=failed");
    const env = config();
    const tokenResponse = await fetch(`${env.base}/oauth/token`, { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000), body: JSON.stringify({ grant_type: "authorization_code", code, redirect_uri: `${env.origin}/api/auth/callback`, client_id: env.clientId, client_secret: env.clientSecret, code_verifier: pkce.verifier }) });
    if (!tokenResponse.ok) return done("/?auth=failed");
    const tokens = await tokenResponse.json();
    if (typeof tokens.access_token !== "string") return done("/?auth=failed");
    if (tokens.id_token) {
      const payload = JSON.parse(Buffer.from(tokens.id_token.split(".")[1], "base64url").toString());
      if (payload.nonce !== pkce.nonce) return done("/?auth=failed");
    }
    const userResponse = await fetch(`${env.base}/oauth/userinfo`, { headers: { Authorization: `Bearer ${tokens.access_token}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!userResponse.ok) return done("/?auth=failed");
    const user = await userResponse.json();
    if (typeof user.sub !== "string" || !user.sub.startsWith("user_")) return done("/?auth=failed");
    const login = await session();
    login.userId = user.sub;
    await login.save();
    return done("/");
  } catch {
    return done("/?auth=failed");
  }
}

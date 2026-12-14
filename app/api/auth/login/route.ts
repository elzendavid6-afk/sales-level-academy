import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { config } from "@/lib/whop";

export async function GET() {
  try {
    const env = config();
    const verifier = randomBytes(32).toString("base64url");
    const state = randomBytes(32).toString("base64url");
    const nonce = randomBytes(32).toString("base64url");
    const params = new URLSearchParams({ response_type: "code", client_id: env.clientId, redirect_uri: `${env.origin}/api/auth/callback`, scope: "openid profile", state, nonce, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" });
    const response = NextResponse.redirect(`${env.base}/oauth/authorize?${params}`);
    response.cookies.set("sla_whop_pkce", JSON.stringify({ verifier, state, nonce }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth", maxAge: 600 });
    return response;
  } catch {
    return new NextResponse("Sign-in is not configured. Please contact support.", { status: 503 });
  }
}

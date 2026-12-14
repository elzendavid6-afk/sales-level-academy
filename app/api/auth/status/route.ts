import { NextResponse } from "next/server";
import { checkAccess, session } from "@/lib/whop";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const login = await session();
    if (!login.userId) return NextResponse.json({ state: "signed_out" });
    return NextResponse.json({ state: (await checkAccess(login.userId)) ? "active" : "no_access" });
  } catch {
    return NextResponse.json({ state: "unavailable" }, { status: 503 });
  }
}

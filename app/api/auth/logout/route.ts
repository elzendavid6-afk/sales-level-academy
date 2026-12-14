import { NextResponse } from "next/server";
import { config, session } from "@/lib/whop";

export async function POST() {
  try {
    const login = await session();
    login.destroy();
    return NextResponse.redirect(new URL("/", config().origin), 303);
  } catch { return new NextResponse("Sign-out unavailable", { status: 503 }); }
}

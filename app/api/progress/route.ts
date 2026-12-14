import { NextResponse } from "next/server";
import { session, checkAccess } from "@/lib/whop";
import { getProgress } from "@/lib/progress";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const auth = await session();
    if (!auth.userId) return NextResponse.json({error:"Please sign in."}, {status:401});
    if (!(await checkAccess(auth.userId))) return NextResponse.json({error:"An active membership is required."}, {status:403});
    return NextResponse.json(await getProgress(auth.userId), {headers:{"Cache-Control":"no-store"}});
  } catch {
    return NextResponse.json({error:"Progress is temporarily unavailable."}, {status:503});
  }
}

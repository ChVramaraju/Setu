import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";

export async function GET() {
  const state = await getServerSession();
  return NextResponse.json(state, {
    headers: { "Cache-Control": "no-store" },
  });
}

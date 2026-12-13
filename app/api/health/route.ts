import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    status: "ok",
    storage: process.env.DATABASE_URL ? "postgres" : "memory",
  });
}

import { NextResponse, type NextRequest } from "next/server";
import { getStore, remainingViews } from "@/lib/store";
import { parseCreateInput, ValidationError } from "@/lib/validation";

export const dynamic = "force-dynamic";

// Generous per-IP limit to blunt abuse without bothering real users or tests.
const RATE_LIMIT = 120;
const RATE_WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(request: NextRequest): boolean {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

export async function POST(request: NextRequest) {
  if (rateLimited(request)) {
    return NextResponse.json(
      { error: "Too many pastes created. Please wait a minute." },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("application/json")) {
      body = (await request.json()) as Record<string, unknown>;
    } else if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      body = Object.fromEntries((await request.formData()).entries());
    } else {
      // Plain-text body is treated as the paste content itself.
      body = { content: await request.text() };
    }
  } catch {
    return NextResponse.json(
      { error: "Request body could not be read." },
      { status: 400 },
    );
  }

  try {
    const input = parseCreateInput(body);
    const paste = await getStore().create(input);
    const path = `/p/${paste.id}`;
    const url = new URL(path, request.url).toString();
    return NextResponse.json(
      {
        id: paste.id,
        url,
        path,
        title: paste.title,
        createdAt: paste.createdAt.toISOString(),
        expiresAt: paste.expiresAt?.toISOString() ?? null,
        maxViews: paste.maxViews,
        viewCount: paste.viewCount,
        remainingViews: remainingViews(paste),
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    console.error("Failed to create paste", error);
    return NextResponse.json(
      { error: "Something went wrong while creating the paste." },
      { status: 500 },
    );
  }
}

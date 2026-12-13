import { NextResponse, type NextRequest } from "next/server";
import { isValidId } from "@/lib/id";
import { getStore, remainingViews } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Fetching a paste through the API counts as one view, exactly like opening
 * the share link. Returns 404 if it never existed, 410 if it has expired
 * (by time or by view limit).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isValidId(id)) {
    return NextResponse.json({ error: "Paste not found." }, { status: 404 });
  }

  const result = await getStore().consumeView(id);
  if (result.status === "not_found") {
    return NextResponse.json({ error: "Paste not found." }, { status: 404 });
  }
  if (result.status === "expired") {
    return NextResponse.json(
      { error: "This paste has expired." },
      { status: 410 },
    );
  }

  const { paste } = result;
  if (request.nextUrl.searchParams.get("format") === "raw") {
    return new NextResponse(paste.content, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return NextResponse.json({
    id: paste.id,
    title: paste.title,
    content: paste.content,
    createdAt: paste.createdAt.toISOString(),
    expiresAt: paste.expiresAt?.toISOString() ?? null,
    maxViews: paste.maxViews,
    viewCount: paste.viewCount,
    remainingViews: remainingViews(paste),
  });
}

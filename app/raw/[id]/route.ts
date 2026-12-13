import { NextResponse } from "next/server";
import { isValidId } from "@/lib/id";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Plain-text view of a paste. Counts as one view, like the share link. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isValidId(id)) {
    return new NextResponse("Paste not found.", { status: 404 });
  }
  const result = await getStore().consumeView(id);
  if (result.status === "not_found") {
    return new NextResponse("Paste not found.", { status: 404 });
  }
  if (result.status === "expired") {
    return new NextResponse("This paste has expired.", { status: 410 });
  }
  return new NextResponse(result.paste.content, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

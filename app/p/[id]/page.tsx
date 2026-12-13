import CopyButton from "@/components/CopyButton";
import { isValidId } from "@/lib/id";
import { getStore, remainingViews } from "@/lib/store";

// Every request must hit the store: viewing consumes one view and expiry
// must be checked fresh, so this page is never cached or prerendered.
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default async function PastePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!isValidId(id)) {
    return <Unavailable message="Paste not found." />;
  }

  const result = await getStore().consumeView(id);
  if (result.status === "not_found") {
    return <Unavailable message="Paste not found." />;
  }
  if (result.status === "expired") {
    return (
      <Unavailable message="This paste has expired and is no longer available." />
    );
  }

  const { paste } = result;
  const remaining = remainingViews(paste);

  return (
    <section className="card">
      <h1>{paste.title ?? "Untitled paste"}</h1>
      <div className="meta">
        <span>
          Created {paste.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
        </span>
        <span>{`Views: ${paste.viewCount}`}</span>
        {remaining !== null && (
          <span>
            {`Remaining views: ${remaining}${remaining === 0 ? " (this was the last view)" : ""}`}
          </span>
        )}
        {paste.expiresAt && (
          <span>
            Expires{" "}
            {paste.expiresAt.toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            })}
          </span>
        )}
      </div>

      <pre className="paste-content" data-testid="paste-view-content">
        {paste.content}
      </pre>

      <div className="actions">
        <CopyButton text={paste.content} label="Copy content" />
        {/* Plain anchor, no prefetch: raw view also counts as a view. */}
        <a className="button-link secondary" href={`/raw/${paste.id}`}>
          Raw text
        </a>
        <a className="button-link secondary" href="/">
          Create a new paste
        </a>
      </div>
    </section>
  );
}

function Unavailable({ message }: { message: string }) {
  return (
    <section className="card" style={{ textAlign: "center" }}>
      <div className="expired-icon" aria-hidden="true">
        🔒
      </div>
      <h1>{message}</h1>
      <p className="subtitle">
        The link may be wrong, or the paste reached its time or view limit.
      </p>
      <a className="button-link" href="/">
        Create a new paste
      </a>
    </section>
  );
}

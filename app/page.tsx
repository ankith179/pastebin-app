"use client";

import { useState, type FormEvent } from "react";
import CopyButton from "@/components/CopyButton";

interface CreatedPaste {
  id: string;
  url: string;
  expiresAt: string | null;
  maxViews: number | null;
}

export default function HomePage() {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [expiry, setExpiry] = useState("never");
  const [customMinutes, setCustomMinutes] = useState("");
  const [maxViews, setMaxViews] = useState("");
  const [burnAfterReading, setBurnAfterReading] = useState(false);
  const [created, setCreated] = useState<CreatedPaste | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setCreated(null);

    if (!content.trim()) {
      setError("Please enter some content to share.");
      return;
    }

    const payload: Record<string, unknown> = { content };
    if (title.trim()) payload.title = title.trim();

    if (customMinutes.trim()) {
      payload.expiresInMinutes = Number(customMinutes);
    } else if (expiry !== "never") {
      payload.expiresInMinutes = Number(expiry);
    }

    if (burnAfterReading) {
      payload.maxViews = 1;
    } else if (maxViews.trim()) {
      payload.maxViews = Number(maxViews);
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/pastes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error ?? "Could not create the paste.");
      }
      setCreated(data as CreatedPaste);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create the paste.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setTitle("");
    setContent("");
    setExpiry("never");
    setCustomMinutes("");
    setMaxViews("");
    setBurnAfterReading(false);
    setCreated(null);
    setError(null);
  }

  return (
    <>
      {created && (
        <section className="success" aria-live="polite">
          <h2>Your paste is ready to share</h2>
          <p>
            Anyone with this link can view it
            {created.maxViews !== null &&
              `, up to ${created.maxViews} view${created.maxViews === 1 ? "" : "s"}`}
            {created.expiresAt &&
              `, until ${new Date(created.expiresAt).toLocaleString()}`}
            .
          </p>
          <div className="share-row">
            <input
              type="text"
              readOnly
              value={created.url}
              aria-label="Shareable link"
              data-testid="share-link"
              onFocus={(e) => e.target.select()}
            />
            <CopyButton text={created.url} label="Copy link" />
            {/* Plain anchor (no prefetch) so opening it is a deliberate view. */}
            <a className="button-link" href={created.url}>
              Open paste
            </a>
          </div>
          <p>
            <a href={created.url} data-testid="share-link-anchor">
              {created.url}
            </a>
          </p>
        </section>
      )}

      <section className="card">
        <h1>Create a new paste</h1>
        <p className="subtitle">
          Paste your text, get a shareable link. Optionally make it expire
          after a time limit or a number of views.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="title">Title (optional)</label>
          <input
            id="title"
            name="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Untitled"
            maxLength={200}
          />

          <label htmlFor="content">Paste content</label>
          <textarea
            id="content"
            name="content"
            data-testid="paste-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Type or paste your text here..."
            required
          />

          <div className="options-grid">
            <div>
              <label htmlFor="expiry">Expires after</label>
              <select
                id="expiry"
                name="expiry"
                value={expiry}
                onChange={(e) => setExpiry(e.target.value)}
              >
                <option value="never">Never</option>
                <option value="10">10 minutes</option>
                <option value="60">1 hour</option>
                <option value="1440">1 day</option>
                <option value="10080">7 days</option>
                <option value="43200">30 days</option>
              </select>
              <label htmlFor="custom-minutes">
                Or custom expiry (minutes)
              </label>
              <input
                id="custom-minutes"
                name="customMinutes"
                type="number"
                min={1}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                placeholder="e.g. 5"
              />
            </div>

            <div>
              <label htmlFor="max-views">Maximum views (optional)</label>
              <input
                id="max-views"
                name="maxViews"
                type="number"
                min={1}
                value={maxViews}
                onChange={(e) => setMaxViews(e.target.value)}
                placeholder="Unlimited"
                disabled={burnAfterReading}
              />
              <p className="hint">
                The paste stops working once it has been viewed this many
                times.
              </p>
              <label className="checkbox-row" htmlFor="burn">
                <input
                  id="burn"
                  name="burnAfterReading"
                  type="checkbox"
                  checked={burnAfterReading}
                  onChange={(e) => setBurnAfterReading(e.target.checked)}
                />
                Burn after reading (only 1 view)
              </label>
            </div>
          </div>

          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}

          <div className="actions">
            <button
              type="submit"
              data-testid="create-paste"
              disabled={submitting}
            >
              {submitting ? "Creating..." : "Create paste"}
            </button>
            {(created || content) && (
              <button type="button" className="secondary" onClick={reset}>
                Create another paste
              </button>
            )}
          </div>
        </form>
      </section>
    </>
  );
}

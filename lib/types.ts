export interface Paste {
  id: string;
  title: string | null;
  content: string;
  createdAt: Date;
  expiresAt: Date | null;
  maxViews: number | null;
  viewCount: number;
}

export interface CreatePasteInput {
  title: string | null;
  content: string;
  expiresAt: Date | null;
  maxViews: number | null;
}

/** Result of trying to view a paste: exactly one view is consumed on success. */
export type ConsumeResult =
  | { status: "ok"; paste: Paste }
  | { status: "not_found" }
  | { status: "expired" };

export interface PasteStore {
  create(input: CreatePasteInput): Promise<Paste>;
  /** Atomically check expiry/view-limit and record one view. */
  consumeView(id: string, now?: Date): Promise<ConsumeResult>;
}

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { generateId } from "./id";
import type {
  ConsumeResult,
  CreatePasteInput,
  Paste,
  PasteStore,
} from "./types";

/* ------------------------------------------------------------------ */
/* In-memory store: local development and tests only.                  */
/* Serverless instances do not share memory, so production must set   */
/* DATABASE_URL (Neon Postgres) for links to work reliably.           */
/* ------------------------------------------------------------------ */

export class MemoryStore implements PasteStore {
  private pastes = new Map<string, Paste>();

  async create(input: CreatePasteInput): Promise<Paste> {
    let id = generateId();
    while (this.pastes.has(id)) id = generateId();
    const paste: Paste = {
      id,
      title: input.title,
      content: input.content,
      createdAt: new Date(),
      expiresAt: input.expiresAt,
      maxViews: input.maxViews,
      viewCount: 0,
    };
    this.pastes.set(id, paste);
    return { ...paste };
  }

  async consumeView(id: string, now = new Date()): Promise<ConsumeResult> {
    const paste = this.pastes.get(id);
    if (!paste) return { status: "not_found" };
    if (paste.expiresAt && paste.expiresAt <= now) {
      this.pastes.delete(id);
      return { status: "expired" };
    }
    if (paste.maxViews !== null && paste.viewCount >= paste.maxViews) {
      return { status: "expired" };
    }
    paste.viewCount += 1;
    return { status: "ok", paste: { ...paste } };
  }
}

/* ------------------------------------------------------------------ */
/* Neon Postgres store (production).                                   */
/* ------------------------------------------------------------------ */

interface PasteRow {
  id: string;
  title: string | null;
  content: string;
  created_at: string;
  expires_at: string | null;
  max_views: number | null;
  view_count: number;
}

function rowToPaste(row: PasteRow): Paste {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    createdAt: new Date(row.created_at),
    expiresAt: row.expires_at ? new Date(row.expires_at) : null,
    maxViews: row.max_views,
    viewCount: row.view_count,
  };
}

export class NeonStore implements PasteStore {
  private sql: NeonQueryFunction<false, false>;
  private schemaReady: Promise<void> | null = null;

  constructor(connectionString: string) {
    this.sql = neon(connectionString);
  }

  private ensureSchema(): Promise<void> {
    if (!this.schemaReady) {
      this.schemaReady = (async () => {
        await this.sql`
          CREATE TABLE IF NOT EXISTS pastes (
            id         TEXT PRIMARY KEY,
            title      TEXT,
            content    TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            expires_at TIMESTAMPTZ,
            max_views  INTEGER CHECK (max_views IS NULL OR max_views > 0),
            view_count INTEGER NOT NULL DEFAULT 0
          )`;
        await this.sql`
          CREATE INDEX IF NOT EXISTS pastes_expires_at_idx
          ON pastes (expires_at) WHERE expires_at IS NOT NULL`;
      })();
    }
    return this.schemaReady;
  }

  async create(input: CreatePasteInput): Promise<Paste> {
    await this.ensureSchema();
    // Retry a few times on the (astronomically unlikely) id collision.
    for (let attempt = 0; attempt < 5; attempt++) {
      const id = generateId();
      const rows = (await this.sql`
        INSERT INTO pastes (id, title, content, expires_at, max_views)
        VALUES (${id}, ${input.title}, ${input.content},
                ${input.expiresAt?.toISOString() ?? null}, ${input.maxViews})
        ON CONFLICT (id) DO NOTHING
        RETURNING *`) as PasteRow[];
      if (rows.length > 0) return rowToPaste(rows[0]);
    }
    throw new Error("Could not generate a unique paste id.");
  }

  async consumeView(id: string): Promise<ConsumeResult> {
    await this.ensureSchema();
    // One atomic UPDATE does the expiry check, the view-limit check and the
    // increment together, so two simultaneous viewers can never both take
    // the last allowed view.
    const rows = (await this.sql`
      UPDATE pastes
      SET view_count = view_count + 1
      WHERE id = ${id}
        AND (expires_at IS NULL OR expires_at > now())
        AND (max_views IS NULL OR view_count < max_views)
      RETURNING *`) as PasteRow[];
    if (rows.length > 0) return { status: "ok", paste: rowToPaste(rows[0]) };

    // No row updated: distinguish "never existed" (404) from "expired" (410),
    // and clean up the dead row so expired content does not linger.
    const existing = (await this.sql`
      DELETE FROM pastes WHERE id = ${id} RETURNING id`) as { id: string }[];
    return existing.length > 0
      ? { status: "expired" }
      : { status: "not_found" };
  }
}

/* ------------------------------------------------------------------ */

const globalForStore = globalThis as unknown as { pasteStore?: PasteStore };

export function getStore(): PasteStore {
  if (!globalForStore.pasteStore) {
    const url = process.env.DATABASE_URL;
    globalForStore.pasteStore = url ? new NeonStore(url) : new MemoryStore();
  }
  return globalForStore.pasteStore;
}

export function remainingViews(paste: Paste): number | null {
  return paste.maxViews === null
    ? null
    : Math.max(0, paste.maxViews - paste.viewCount);
}

import { describe, expect, it } from "vitest";
import { generateId, isValidId } from "../lib/id";
import { MemoryStore } from "../lib/store";
import { parseCreateInput, ValidationError } from "../lib/validation";

describe("id generation", () => {
  it("generates valid, unique-looking ids", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => generateId()));
    expect(ids.size).toBe(1000);
    for (const id of ids) expect(isValidId(id)).toBe(true);
  });
});

describe("validation", () => {
  it("rejects empty content", () => {
    expect(() => parseCreateInput({ content: "   " })).toThrow(
      ValidationError,
    );
    expect(() => parseCreateInput({})).toThrow(ValidationError);
  });

  it("accepts aliases and computes expiry", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const input = parseCreateInput(
      { text: "hello", ttlMinutes: 60, viewLimit: 3 },
      now,
    );
    expect(input.content).toBe("hello");
    expect(input.maxViews).toBe(3);
    expect(input.expiresAt?.toISOString()).toBe("2026-01-01T01:00:00.000Z");
  });

  it("rejects invalid maxViews and past expiry", () => {
    expect(() => parseCreateInput({ content: "x", maxViews: 0 })).toThrow(
      ValidationError,
    );
    expect(() => parseCreateInput({ content: "x", maxViews: 1.5 })).toThrow(
      ValidationError,
    );
    expect(() =>
      parseCreateInput({ content: "x", expiresAt: "2020-01-01T00:00:00Z" }),
    ).toThrow(ValidationError);
  });
});

describe("memory store", () => {
  it("creates and views a paste, counting views", async () => {
    const store = new MemoryStore();
    const paste = await store.create({
      title: "t",
      content: "hello world",
      expiresAt: null,
      maxViews: null,
    });
    const first = await store.consumeView(paste.id);
    expect(first.status).toBe("ok");
    if (first.status === "ok") {
      expect(first.paste.content).toBe("hello world");
      expect(first.paste.viewCount).toBe(1);
    }
    const second = await store.consumeView(paste.id);
    if (second.status === "ok") expect(second.paste.viewCount).toBe(2);
  });

  it("expires after the view limit (burn after reading)", async () => {
    const store = new MemoryStore();
    const paste = await store.create({
      title: null,
      content: "secret",
      expiresAt: null,
      maxViews: 1,
    });
    expect((await store.consumeView(paste.id)).status).toBe("ok");
    expect((await store.consumeView(paste.id)).status).toBe("expired");
  });

  it("expires after the time limit", async () => {
    const store = new MemoryStore();
    const paste = await store.create({
      title: null,
      content: "short lived",
      expiresAt: new Date(Date.now() + 60_000),
      maxViews: null,
    });
    const later = new Date(Date.now() + 61_000);
    expect((await store.consumeView(paste.id, later)).status).toBe("expired");
  });

  it("returns not_found for unknown ids", async () => {
    const store = new MemoryStore();
    expect((await store.consumeView("doesnotexist")).status).toBe(
      "not_found",
    );
  });

  it("preserves content exactly, including whitespace and unicode", async () => {
    const store = new MemoryStore();
    const content = "line 1\n  indented\tline 2\nemoji 🚀 <script>alert(1)</script>";
    const paste = await store.create({
      title: null,
      content,
      expiresAt: null,
      maxViews: null,
    });
    const result = await store.consumeView(paste.id);
    if (result.status === "ok") expect(result.paste.content).toBe(content);
  });
});

/**
 * Drafts of the forms, kept in this browser only: what was typed and not saved yet outlives a reload, a
 * closed tab and the end of the session. Nothing goes to the server: each save of an experiment there makes
 * a version and notifies the collaborators.
 */
const PREFIX = "variamos-laboratory:draft:v1:";

/** A draft nobody came back to is forgotten this long after its last change. */
export const DRAFT_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export interface Draft<T> {
  savedAt: number;
  /** The version the form started from; null for what is not saved anywhere yet. */
  baseVersion: number | null;
  data: T;
}

/** One draft per account and per object, e.g. "experiment:new" or "experiment:<id>". */
export const draftKey = (userId: string, object: string) => `${PREFIX}${encodeURIComponent(userId)}:${object}`;

/** The browser refuses its storage in some private modes: a draft is then missing, never an error. */
export function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** False when the browser could not keep it (storage full or refused). */
export function writeRaw(key: string, raw: string): boolean {
  try {
    localStorage.setItem(key, raw);
    return true;
  } catch {
    return false;
  }
}

export function removeRaw(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // nothing was kept
  }
}

/** The draft of a stored text; null when it is expired or is not a draft. */
export function parseDraft<T>(raw: string | null, now = Date.now()): Draft<T> | null {
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw);
    if (typeof draft?.savedAt !== "number" || typeof draft.data !== "object" || draft.data === null) return null;
    return now - draft.savedAt < DRAFT_LIFETIME_MS ? draft : null;
  } catch {
    return null;
  }
}

export interface StoredDraft {
  key: string;
  /** What the draft is of, as given to draftKey. */
  object: string;
  raw: string;
  draft: Draft<Record<string, any>>;
}

/** The drafts of one account, the latest first. */
export function listDrafts(userId: string, now = Date.now()): StoredDraft[] {
  const prefix = draftKey(userId, "");
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .flatMap((key) => {
        const raw = readRaw(key);
        const draft = parseDraft<Record<string, any>>(raw, now);
        return draft ? [{ key, object: key.slice(prefix.length), raw: raw as string, draft }] : [];
      })
      .sort((a, b) => b.draft.savedAt - a.draft.savedAt);
  } catch {
    return [];
  }
}

/** Removes the drafts, of any account, that are expired or cannot be read. */
export function purgeExpiredDrafts(now = Date.now()): void {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX) && !parseDraft(readRaw(key), now))
      .forEach(removeRaw);
  } catch {
    // no storage, no draft
  }
}

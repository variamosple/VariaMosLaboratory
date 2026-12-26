import { useCallback, useEffect, useRef, useState } from "react";
import { useSession, useUnsavedInput } from "@variamosple/variamos-components";
import { Draft, draftKey, parseDraft, readRaw, removeRaw, writeRaw } from "./draftStore";

const WRITE_DELAY_MS = 500;

/** The draft found when a form opens, with its exact stored text: only that text may be erased later. */
export interface OpenedDraft<T> {
  key: string;
  raw: string | null;
  draft: Draft<T> | null;
}

/** Reads the draft of an object once, when its form opens: the form starts from it. */
export function useOpenedDraft<T>(object: string): OpenedDraft<T> {
  const { user } = useSession();
  const [opened] = useState<OpenedDraft<T>>(() => {
    const key = draftKey(user?.id ?? "", object);
    const raw = readRaw(key);
    const draft = parseDraft<T>(raw);
    return { key, raw: draft ? raw : null, draft };
  });
  return opened;
}

/**
 * - `none`: nothing written yet;
 * - `kept`: the stored draft is the one of this form;
 * - `elsewhere`: another tab wrote or removed the draft after this form;
 * - `failed`: the browser could not store it.
 */
export type DraftStatus = "none" | "kept" | "elsewhere" | "failed";

/**
 * Keeps what a form holds as a draft: the first change at once, the next ones shortly after, and at once when
 * the page is left. When the stored draft is not the one of this form, or could not be stored, the form is said
 * to hold unsaved input: the page then stays when the session ends, and the browser asks before the tab is
 * closed. Either way, nothing typed is lost.
 */
export function useDraft<T>({ opened, value, holdsInput, baseVersion = null }: {
  opened: OpenedDraft<T>;
  value: T;
  /** The form differs from what is saved: otherwise there is no draft to keep. */
  holdsInput: boolean;
  baseVersion?: number | null;
}) {
  const { key } = opened;
  const [status, setStatus] = useState<DraftStatus>(opened.draft ? "kept" : "none");
  // When the draft the form opened with was kept, until that draft is saved or dropped
  const [restoredAt, setRestoredAt] = useState<number | null>(opened.draft?.savedAt ?? null);
  // The stored text this form read or wrote last
  const mine = useRef(opened.raw);
  const pending = useRef<{ data: T; baseVersion: number | null } | null>(null);
  const content = JSON.stringify(value);
  const lastContent = useRef(content);
  const latest = useRef({ value, baseVersion, status });
  latest.current = { value, baseVersion, status };

  const flush = useCallback(() => {
    if (!pending.current) return;
    const raw = JSON.stringify({ savedAt: Date.now(), ...pending.current });
    pending.current = null;
    if (writeRaw(key, raw)) {
      mine.current = raw;
      setStatus("kept");
    } else {
      setStatus("failed");
    }
  }, [key]);

  /** Forgets the draft: saved, or discarded. The draft of another tab stays. */
  const clear = useCallback(() => {
    pending.current = null;
    if (mine.current !== null && readRaw(key) === mine.current) removeRaw(key);
    mine.current = null;
    setStatus("none");
    setRestoredAt(null);
  }, [key]);

  useEffect(() => {
    if (!holdsInput) {
      lastContent.current = content;
      clear();
      return;
    }
    if (content === lastContent.current) return;
    lastContent.current = content;
    pending.current = { data: latest.current.value, baseVersion: latest.current.baseVersion };
    if (latest.current.status !== "kept") {
      flush();
      return;
    }
    const timer = setTimeout(flush, WRITE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [content, holdsInput, clear, flush]);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const onStorage = (event: StorageEvent) => {
      // A null key: the whole storage was cleared
      if (event.key !== null && event.key !== key) return;
      if (readRaw(key) !== mine.current) setStatus("elsewhere");
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("storage", onStorage);
      // The page of an ended session is removed: its last words are kept
      flush();
    };
  }, [key, flush]);

  useUnsavedInput(holdsInput && (status === "elsewhere" || status === "failed"));

  // A form without any change has nothing to say about a draft
  return holdsInput ? { status, restoredAt, clear } : { status: "none" as const, restoredAt: null, clear };
}

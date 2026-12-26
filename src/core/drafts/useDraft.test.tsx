import { act, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import DraftNotice from "./DraftNotice";
import { draftKey } from "./draftStore";
import { useDraft, useOpenedDraft } from "./useDraft";

let mockUser = { id: "u1" };
const mockUnsaved = jest.fn();
jest.mock("@variamosple/variamos-components", () => ({
  useSession: () => ({ user: mockUser }),
  useUnsavedInput: (holds: boolean) => mockUnsaved(holds),
  DiscardInputPrompt: ({ onDiscard }: any) => <button onClick={onDiscard}>Discard</button>,
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = draftKey("u1", "note:1");
const stored = () => JSON.parse(localStorage.getItem(KEY));
const storedDraft = (text: string) => JSON.stringify({ savedAt: Date.now(), baseVersion: 2, data: { text } });

function Form({ saved = "" }: { saved?: string }) {
  const opened = useOpenedDraft<{ text: string }>("note:1");
  const [text, setText] = useState(opened.draft?.data.text ?? saved);
  const draft = useDraft({ opened, value: { text }, holdsInput: text !== saved, baseVersion: 2 });
  return (
    <>
      <DraftNotice restoredAt={draft.restoredAt} status={draft.status} onDiscard={() => { setText(saved); draft.clear(); }} />
      <input value={text} onChange={(e) => setText(e.target.value)} />
      <button onClick={draft.clear}>Save</button>
    </>
  );
}

describe("useDraft", () => {
  let container: HTMLDivElement;
  let root: Root;

  const open = async (saved?: string) => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(<Form saved={saved} />));
  };
  const close = () => act(async () => root.unmount());
  const type = (text: string) => act(async () => {
    const input = container.querySelector("input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const wait = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });
  const click = (label: string) => act(async () => {
    Array.from(container.querySelectorAll("button")).find((b) => b.textContent === label).click();
  });
  const otherTab = (raw: string | null) => act(async () => {
    if (raw === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, raw);
    window.dispatchEvent(new StorageEvent("storage", { key: KEY, newValue: raw }));
  });
  const value = () => container.querySelector("input").value;
  const guarded = () => mockUnsaved.mock.calls[mockUnsaved.mock.calls.length - 1][0];

  beforeEach(() => {
    jest.useFakeTimers();
    mockUnsaved.mockClear();
    localStorage.clear();
    mockUser = { id: "u1" };
  });
  afterEach(async () => {
    await close();
    jest.restoreAllMocks();
    jest.useRealTimers();
    document.body.innerHTML = "";
  });

  test("nothing is written for a form nobody typed in", async () => {
    await open("saved");
    await wait(1000);
    expect(localStorage).toHaveLength(0);
  });

  test("the first change is kept at once, the next ones half a second later, with the version it started from", async () => {
    await open();
    await type("a");
    expect(stored()).toMatchObject({ baseVersion: 2, data: { text: "a" } });
    // Kept: the browser never asks before the page is left, not even for a moment
    expect(mockUnsaved).not.toHaveBeenCalledWith(true);
    await type("ab");
    await type("abc");
    await wait(499);
    expect(stored().data.text).toBe("a");
    await wait(1);
    expect(stored().data.text).toBe("abc");
  });

  test.each([
    ["the page is left", () => act(async () => { window.dispatchEvent(new Event("pagehide")); })],
    ["the session ends and the page is removed", () => close()],
  ])("the last words are kept at once when %s", async (_, leave) => {
    await open();
    await type("last");
    await type("last words");
    await leave();
    expect(stored().data.text).toBe("last words");
    if (!container.querySelector("input")) await open();
  });

  test("the form opens with its draft, and says so", async () => {
    localStorage.setItem(KEY, storedDraft("draft"));
    await open("saved");
    expect(value()).toBe("draft");
    expect(container.textContent).toContain("Draft restored: unsaved changes from");
    expect(guarded()).toBe(false);
  });

  test("saving a restored draft erases it, even without typing again", async () => {
    localStorage.setItem(KEY, storedDraft("draft"));
    await open();
    await click("Save");
    await close();
    expect(localStorage).toHaveLength(0);
    await open();
  });

  test("Discard draft erases it and puts the saved text back", async () => {
    localStorage.setItem(KEY, storedDraft("draft"));
    await open("saved");
    await click("Discard draft");
    expect(stored().data.text).toBe("draft");
    await click("Discard");
    await wait(1000);
    expect(value()).toBe("saved");
    expect(localStorage).toHaveLength(0);
    expect(container.textContent).not.toContain("Draft restored");
  });

  test("typing the saved text again leaves no draft", async () => {
    await open("saved");
    await type("other");
    await wait(500);
    expect(localStorage).toHaveLength(1);
    await type("saved");
    expect(localStorage).toHaveLength(0);
  });

  test("a restored draft that was emptied is not announced again", async () => {
    localStorage.setItem(KEY, storedDraft("draft"));
    await open();
    await type("");
    await type("new text");
    expect(container.textContent).not.toContain("Draft restored");
  });

  test("another account does not see the draft", async () => {
    localStorage.setItem(KEY, storedDraft("draft"));
    mockUser = { id: "u2" };
    await open();
    expect(value()).toBe("");
  });

  test("two tabs: the one whose draft was replaced says so and is guarded, until it types again", async () => {
    await open();
    await type("mine");
    await wait(500);
    await otherTab(storedDraft("theirs"));
    expect(container.textContent).toContain("This form is also open in another tab.");
    expect(guarded()).toBe(true);

    // Saving here leaves the draft of the other tab
    await click("Save");
    expect(stored().data.text).toBe("theirs");

    await type("mine again");
    await wait(500);
    expect(stored().data.text).toBe("mine again");
    expect(container.textContent).not.toContain("another tab");
    expect(guarded()).toBe(false);
  });

  test("two tabs: a draft erased by the other tab leaves this one guarded", async () => {
    await open();
    await type("mine");
    await wait(500);
    await otherTab(null);
    expect(guarded()).toBe(true);
  });

  test("a browser that cannot store says so, and the page is guarded", async () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    await open();
    await type("a");
    await wait(500);
    expect(container.textContent).toContain("This browser could not keep a draft");
    expect(guarded()).toBe(true);
  });
});

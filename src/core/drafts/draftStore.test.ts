import { DRAFT_LIFETIME_MS, draftKey, listDrafts, parseDraft, purgeExpiredDrafts, writeRaw } from "./draftStore";

const NOW = 1_800_000_000_000;
const stored = (savedAt: number) => JSON.stringify({ savedAt, baseVersion: null, data: { name: "A" } });

describe("draft store", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => jest.restoreAllMocks());

  test("the key separates the accounts, whatever their id holds", () => {
    expect(draftKey("u1", "experiment:new")).toBe("variamos-laboratory:draft:v1:u1:experiment:new");
    expect(draftKey("u1:experiment", "new")).not.toBe(draftKey("u1", "experiment:new"));
  });

  test("a draft lasts 30 days after its last change", () => {
    expect(parseDraft(stored(NOW), NOW + DRAFT_LIFETIME_MS - 1)?.data).toEqual({ name: "A" });
    expect(parseDraft(stored(NOW), NOW + DRAFT_LIFETIME_MS)).toBeNull();
  });

  test.each([null, "", "not json", "null", "3", '{"savedAt":"x","data":{}}', `{"savedAt":${NOW}}`, `{"savedAt":${NOW},"data":null}`])(
    "%p is not a draft", (raw) => expect(parseDraft(raw, NOW)).toBeNull()
  );

  test("the purge removes what is expired or unreadable, for every account, and nothing else", () => {
    localStorage.setItem(draftKey("u1", "experiment:new"), stored(NOW));
    localStorage.setItem(draftKey("u2", "experiment:new"), stored(NOW - DRAFT_LIFETIME_MS));
    localStorage.setItem(draftKey("u1", "metric:new"), "broken");
    localStorage.setItem("another-application", "broken");
    purgeExpiredDrafts(NOW);
    expect(Object.keys(localStorage).sort()).toEqual(["another-application", draftKey("u1", "experiment:new")].sort());
  });

  test("the list holds the readable drafts of one account, the latest first", () => {
    localStorage.setItem(draftKey("u1", "metric:new"), stored(NOW - 1));
    localStorage.setItem(draftKey("u1", "experiment:new"), stored(NOW));
    localStorage.setItem(draftKey("u1", "experiment:e1"), stored(NOW - DRAFT_LIFETIME_MS));
    localStorage.setItem(draftKey("u1", "comment-edit:c1"), "broken");
    localStorage.setItem(draftKey("u10", "experiment:new"), stored(NOW));
    expect(listDrafts("u1", NOW).map((d) => d.object)).toEqual(["experiment:new", "metric:new"]);
  });

  test("a full storage is said, not thrown", () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    expect(writeRaw("k", "v")).toBe(false);
  });
});

import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { draftKey } from "../../../core/drafts/draftStore";
import DraftList from "./DraftList";

jest.mock("@variamosple/variamos-components", () => ({
    DiscardInputPrompt: ({ onDiscard }: any) => <button onClick={onDiscard}>Yes, discard</button>,
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const keep = (user: string, object: string, data: object, age = 0) =>
    localStorage.setItem(draftKey(user, object), JSON.stringify({ savedAt: Date.now() - age, baseVersion: null, data }));

let container: HTMLDivElement;
let root: Root;
const onResumeNew = jest.fn();
const onResumeEdit = jest.fn();
const onOpenExperiment = jest.fn();

const open = async () => act(async () => root.render(
    <DraftList userId="u1" onResumeNew={onResumeNew} onResumeEdit={onResumeEdit} onOpenExperiment={onOpenExperiment} />
));
const rows = () => Array.from(container.querySelectorAll("li"));
const click = (row: number, label: string) => act(async () =>
    Array.from(rows()[row].querySelectorAll("button")).find((b) => b.textContent === label).click());

beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
});
afterEach(async () => {
    await act(async () => root.unmount());
    document.body.innerHTML = "";
});

test("nothing is shown without a draft of this account", async () => {
    keep("u2", "experiment:new", { name: "Theirs" });
    await open();
    expect(container.innerHTML).toBe("");
});

test("each draft is named, the latest first, and leads to where it is resumed", async () => {
    keep("u1", "experiment:new", { name: "My study" });
    keep("u1", "experiment:e1", { name: "Car study" }, 1000);
    keep("u1", "comment:e2:experiment:e2:", { body: "Half a comment that goes on well after forty characters" }, 2000);
    keep("u1", "metric:new", { name: "Error rate" }, 3000);
    keep("u1", "comment-edit:c1", { body: "Reworded" }, 4000);
    await open();
    expect(rows().map((row) => row.textContent.split(",")[0])).toEqual([
        "New experiment “My study”",
        "Changes to “Car study”",
        "Comment “Half a comment that goes on well after f…”",
        "New metric “Error rate”",
        "Edit of a comment “Reworded”",
    ]);
    expect(rows()[3].textContent).toContain("in Select metrics, Create Metric tab");
    await click(0, "Resume");
    await click(1, "Resume");
    await click(2, "Open experiment");
    expect(onResumeNew).toHaveBeenCalled();
    expect(onResumeEdit).toHaveBeenCalledWith("e1");
    expect(onOpenExperiment).toHaveBeenCalledWith("e2");
});

test("Discard asks first, and leaves a draft changed since it was listed", async () => {
    keep("u1", "experiment:new", { name: "My study" });
    await open();
    await click(0, "Discard");
    expect(localStorage).toHaveLength(1);
    keep("u1", "experiment:new", { name: "Typed in another tab" });
    await click(0, "Yes, discard");
    expect(container.textContent).toContain("Typed in another tab");
    await click(0, "Discard");
    await click(0, "Yes, discard");
    expect(localStorage).toHaveLength(0);
    expect(container.innerHTML).toBe("");
});

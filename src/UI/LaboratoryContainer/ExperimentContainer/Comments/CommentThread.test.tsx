import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { draftKey } from "../../../../core/drafts/draftStore";
import { addComment, editComment, getComments } from "../../../../DataProvider/Services/commentService";
import { CommentsProvider } from "./CommentsContext";
import CommentThread from "./CommentThread";

jest.mock("@variamosple/variamos-components", () => ({
    useSession: () => ({ user: { id: "u1", roles: [] } }),
    useUnsavedInput: jest.fn(),
    isUnsavedInput: (saved: object, current: object) => JSON.stringify(saved) !== JSON.stringify(current),
    DiscardInputPrompt: ({ onKeepEditing, onDiscard }: any) => <><button onClick={onKeepEditing}>Keep editing</button><button onClick={onDiscard}>Discard</button></>,
}));
jest.mock("../../../../core/notifications/notifications", () => ({
    notify: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), info: jest.fn(), dismissAll: jest.fn() },
}));
jest.mock("../../../../DataProvider/Services/commentService", () => ({
    addComment: jest.fn(), editComment: jest.fn(), deleteComment: jest.fn(), getComments: jest.fn(),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const render = async (element: JSX.Element) => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(element));
};
const close = () => act(async () => root.unmount());
const type = (field: Element, text: string) => act(async () => {
    const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
});
const button = (label: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent.trim() === label);
const click = (label: string) => act(async () => button(label).click());

beforeEach(() => localStorage.clear());
afterEach(async () => {
    await close();
    document.body.innerHTML = "";
});

const COMMENT = {
    id: "c1", targetType: "run", targetId: "r1", metricId: null, targetLabel: "Run 1", body: "First words", author: "u1",
    authorName: "Dana", createdAt: null, editedAt: null, deleted: false,
};
const thread = (metricId: string | null = null) => (
    <CommentsProvider experimentId="e1" canModerate={false}>
        <CommentThread targetType="run" targetId="r1" metricId={metricId} title="run 1" />
    </CommentsProvider>
);
const box = () => container.querySelector<HTMLInputElement>('input[placeholder="Add a comment"]');
const editor = () => container.querySelector("textarea");

beforeEach(() => {
    jest.clearAllMocks();
    (getComments as jest.Mock).mockResolvedValue([COMMENT]);
});

test("a comment being written comes back, stays when it is refused, and is erased once sent", async () => {
    await render(thread());
    await type(box(), "Look at this");
    await close();
    await render(thread());
    expect(box().value).toBe("Look at this");

    (addComment as jest.Mock).mockRejectedValueOnce(new Error("401")).mockResolvedValueOnce({});
    await click("Comment");
    expect(box().value).toBe("Look at this");
    await click("Comment");
    expect(addComment).toHaveBeenLastCalledWith("e1", { targetType: "run", targetId: "r1", metricId: null, body: "Look at this" });
    expect(box().value).toBe("");
    expect(localStorage).toHaveLength(0);
});

test("each element has its own text", async () => {
    await render(thread());
    await type(box(), "On the run");
    await act(async () => root.render(thread("m1")));
    expect(box().value).toBe("");
    await act(async () => root.render(thread()));
    expect(box().value).toBe("On the run");
    expect(localStorage.getItem(draftKey("u1", "comment:e1:run:r1:"))).not.toBeNull();
});

test("the edit of a comment is kept too, and the comment says so", async () => {
    await render(thread());
    await click("Edit");
    await type(editor(), "Better words");
    await close();
    await render(thread());
    await click("Edit (unsaved draft)");
    expect(editor().value).toBe("Better words");

    (editComment as jest.Mock).mockResolvedValue({});
    await click("Save");
    expect(editComment).toHaveBeenCalledWith("e1", "c1", "Better words");
    expect(editor()).toBeNull();
    expect(button("Edit")).toBeTruthy();
    expect(localStorage).toHaveLength(0);
});

test("Cancel asks before it drops the edit", async () => {
    await render(thread());
    await click("Edit");
    await click("Cancel");
    expect(editor()).toBeNull();
    await click("Edit");
    await type(editor(), "Better words");
    await click("Cancel");
    expect(editor()).not.toBeNull();
    await click("Discard");
    expect(editor()).toBeNull();
    expect(localStorage).toHaveLength(0);
});

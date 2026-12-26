import { webcrypto } from "crypto";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { draftKey } from "../../../../../../core/drafts/draftStore";
import CreateMetricForm from "./CreateMetricForm";

jest.mock("@variamosple/variamos-components", () => ({
    useSession: () => ({ user: { id: "u1", roles: [] } }),
    useUnsavedInput: jest.fn(),
    isUnsavedInput: (saved: object, current: object) => JSON.stringify(saved) !== JSON.stringify(current),
    DiscardInputPrompt: ({ onKeepEditing, onDiscard }: any) => <><button onClick={onKeepEditing}>Keep editing</button><button onClick={onDiscard}>Discard</button></>,
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has none; the browsers of the interface do
Object.defineProperty(globalThis, "crypto", { value: webcrypto });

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

const KEY = draftKey("u1", "metric:new");
const fields = () => Array.from(container.querySelectorAll<HTMLInputElement>("input, textarea"));
const fill = async () => {
    for (const [i, text] of ["Error rate", "What it measures", "e / n", "%", "return 1"].entries()) await type(fields()[i], text);
};

test("a metric being written comes back when the form is opened again", async () => {
    await render(<CreateMetricForm onCreate={async () => true} />);
    await fill();
    await close();
    await render(<CreateMetricForm onCreate={async () => true} />);
    expect(fields().map((field) => field.value)).toEqual(["Error rate", "What it measures", "e / n", "%", "return 1"]);
    expect(container.textContent).toContain("Draft restored");
});

test("a refused metric stays in the form and in its draft; a created one leaves both empty", async () => {
    const onCreate = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await render(<CreateMetricForm onCreate={onCreate} />);
    await fill();
    await click("Create Metric");
    expect(onCreate.mock.calls[0][0]).toMatchObject({ name: "Error rate", unit: "%", userId: "u1" });
    expect(fields()[0].value).toBe("Error rate");

    await click("Create Metric");
    expect(fields()[0].value).toBe("");
    expect(localStorage.getItem(KEY)).toBeNull();
});

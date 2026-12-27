import { act, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import LabelsInput from "./LabelsInput";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let labels: string[];
let replace: (next: string[]) => void;

function Form() {
    const [value, setValue] = useState<string[]>(["a"]);
    labels = value;
    replace = setValue;
    return <LabelsInput id="labels" labels={value} onChange={setValue} />;
}

const field = () => container.querySelector("input");
const type = (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
});

beforeEach(async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(<Form />));
});
afterEach(async () => {
    await act(async () => root.unmount());
    document.body.innerHTML = "";
});

test("a comma and a space typed at the end stay in the field", async () => {
    await type("a,");
    expect(field().value).toBe("a,");
    await type("a, ");
    expect(field().value).toBe("a, ");
    await type("a, machine ");
    expect(field().value).toBe("a, machine ");
    await type("a, machine learning");
    expect(labels).toEqual(["a", "machine learning"]);
});

test("the text is tidied when the field is left", async () => {
    await type("a,, b,");
    expect(labels).toEqual(["a", "b"]);
    await act(async () => { field().dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    expect(field().value).toBe("a, b");
});

test("labels set from elsewhere replace what was typed", async () => {
    await type("mine,");
    await act(async () => replace(["theirs"]));
    expect(field().value).toBe("theirs");
});

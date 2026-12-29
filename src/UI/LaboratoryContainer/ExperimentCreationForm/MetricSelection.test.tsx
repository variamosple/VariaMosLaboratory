import { webcrypto } from "crypto";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { draftKey } from "../../../core/drafts/draftStore";
import { createExperiment } from "../../../DataProvider/Services/experimentService";
import ExperimentCreationForm from "./ExperimentCreationForm";

jest.mock("@variamosple/variamos-components", () => ({
    useSession: () => ({ user: { id: "u1", roles: [] } }),
    useUnsavedInput: jest.fn(),
    isUnsavedInput: (saved: object, current: object) => JSON.stringify(saved) !== JSON.stringify(current),
    DiscardInputPrompt: ({ onDiscard }: any) => <button onClick={onDiscard}>Discard</button>,
}));
jest.mock("../../../core/notifications/notifications", () => ({
    notify: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), info: jest.fn(), dismissAll: jest.fn() },
}));
jest.mock("../../../DataProvider/Services/experimentService", () => ({
    createExperiment: jest.fn(), updateExperiment: jest.fn(), getExperimentDetailed: jest.fn(),
}));
jest.mock("../../../DataProvider/Services/catalogService", () => ({ getSolvers: async () => [] }));
jest.mock("../../../DataProvider/Services/metricService", () => ({
    getPublicMetrics: async () => [
        { id: "m1", name: "Coverage", unit: "%", formula: "a", userId: null },
        { id: "m2", name: "Latency", unit: "ms", formula: "b", userId: null },
    ],
    getUserMetrics: async () => [],
}));
jest.mock("./Scenario/SelectModelModal/SelectModelModal", () => () => null);
jest.mock("./SelectTemplateModal/SelectTemplateModal", () => () => null);

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(globalThis, "crypto", { value: webcrypto });

const NEW = draftKey("u1", "experiment:new");
const PROJECTS = [{ id: "p1", name: "Cars" }] as any[];
const NOT_APPLIED = "Metric selection not applied yet";

let container: HTMLDivElement;
let root: Root;

const open = async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root.render(
        <ExperimentCreationForm mode="create" projects={PROJECTS} defaultProjectId="p1" onSuccess={jest.fn()} onCancel={jest.fn()} />
    ));
};
const close = () => act(async () => root.unmount());
const button = (start: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent.trim().startsWith(start));
const click = (start: string) => act(async () => button(start).click());
const card = (name: string) => Array.from(document.querySelectorAll<HTMLElement>(".metric-card")).find((c) => c.textContent.includes(name));
const toggle = (name: string) => act(async () => card(name).click());
const dismiss = () => act(async () => document.querySelector<HTMLButtonElement>(".modal-header .btn-close").click());
const stored = () => JSON.parse(localStorage.getItem(NEW))?.data;

beforeEach(() => localStorage.clear());
afterEach(async () => {
    await close();
    document.body.innerHTML = "";
});

test("metrics checked and not applied come back checked, and are not saved before Apply", async () => {
    await open();
    await click("Select metrics");
    await toggle("Coverage");
    await dismiss();
    expect(container.textContent).toContain(NOT_APPLIED);
    await close();
    expect(stored().metricSelection.map((m: any) => m.id)).toEqual(["m1"]);
    expect(stored().metrics).toEqual([]);

    await open();
    expect(container.textContent).toContain(NOT_APPLIED);
    await click("Select metrics");
    expect(card("Coverage").className).toContain("selected");
    await click("Apply");
    expect(container.textContent).not.toContain(NOT_APPLIED);
    expect(button("Select metrics").textContent).toContain("Coverage");
    (createExperiment as jest.Mock).mockRejectedValue({});
    const name = container.querySelector<HTMLInputElement>('input[placeholder="Name of the experiment"]');
    await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(name, "Study");
        name.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click("Create Experiment");
    expect((createExperiment as jest.Mock).mock.calls[0][0].metrics.map((m: any) => m.id)).toEqual(["m1"]);
});

test("Cancel and Clear forget the selection that was not applied", async () => {
    await open();
    await click("Select metrics");
    await toggle("Coverage");
    await act(async () => Array.from(document.querySelectorAll<HTMLButtonElement>(".modal-footer button"))
        .find((b) => b.textContent.trim() === "Cancel").click());
    expect(container.textContent).not.toContain(NOT_APPLIED);
    expect(localStorage).toHaveLength(0);

    await click("Select metrics");
    await toggle("Latency");
    await click("Apply");
    await click("Select metrics");
    await toggle("Coverage");
    await click("Clear");
    await dismiss();
    expect(container.textContent).not.toContain(NOT_APPLIED);
    expect(button("Select metrics").textContent).not.toContain("Latency");
});

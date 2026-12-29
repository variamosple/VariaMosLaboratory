import { webcrypto } from "crypto";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { draftKey } from "../../../core/drafts/draftStore";
import { createExperiment, updateExperiment } from "../../../DataProvider/Services/experimentService";
import { ExperimentDetailed } from "../../../Domain/Laboratory/Entities/Experiment";
import ExperimentCreationForm from "./ExperimentCreationForm";

jest.mock("@variamosple/variamos-components", () => ({
    useSession: () => ({ user: { id: "u1", roles: [] } }),
    useUnsavedInput: jest.fn(),
    isUnsavedInput: (saved: object, current: object) => JSON.stringify(saved) !== JSON.stringify(current),
    DiscardInputPrompt: ({ onKeepEditing, onDiscard }: any) => <><button onClick={onKeepEditing}>Keep editing</button><button onClick={onDiscard}>Discard</button></>,
}));
jest.mock("../../../core/notifications/notifications", () => ({
    notify: { error: jest.fn(), success: jest.fn(), warning: jest.fn(), info: jest.fn(), dismissAll: jest.fn() },
}));
jest.mock("../../../DataProvider/Services/experimentService", () => ({
    createExperiment: jest.fn(), updateExperiment: jest.fn(), getExperimentDetailed: jest.fn(),
}));
jest.mock("../../../DataProvider/Services/catalogService", () => ({ getSolvers: async () => [] }));
jest.mock("./Scenario/SelectModelModal/SelectModelModal", () => () => null);
jest.mock("./ExperimentInfoForm/SelectMetricModal/SelectMetricModal", () => () => null);
jest.mock("./SelectTemplateModal/SelectTemplateModal", () => () => null);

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

const NEW = draftKey("u1", "experiment:new");
const EDIT = draftKey("u1", "experiment:e1");
const PROJECTS = [{ id: "p1", name: "Cars" }] as any[];
const MODEL = { id: "m1", name: "Car model", type: "FeatureModel", elements: [{ id: "x", name: "GPS", properties: [{ name: "heavy" }] }], relationships: [{ id: "r" }] };
const saved = (version: number) => ({
    id: "e1", name: "Saved", description: "", hypothesis: "", projectId: "p1", version, labels: [], metrics: [],
    scenarios: [{ id: "s1", name: "One", models: [{ modelId: "m1", model: MODEL }], solverConfigs: {} }],
}) as unknown as ExperimentDetailed;
const onSuccess = jest.fn();
const onCancel = jest.fn();
const name = () => container.querySelector<HTMLInputElement>('input[placeholder="Name of the experiment"]');
const openNew = () => render(<ExperimentCreationForm mode="create" projects={PROJECTS} defaultProjectId="p1" onSuccess={onSuccess} onCancel={onCancel} />);
const openEdit = (version: number) => render(<ExperimentCreationForm mode="edit" projects={PROJECTS} initialExperiment={saved(version)} onSuccess={onSuccess} onCancel={onCancel} />);

beforeEach(() => jest.clearAllMocks());

test("a new experiment comes back as it was typed, and its creation erases the draft", async () => {
    await openNew();
    await type(name(), "My study");
    await close();
    await openNew();
    expect(name().value).toBe("My study");
    expect(container.textContent).toContain("Draft restored");

    (createExperiment as jest.Mock).mockResolvedValue({ id: "e9" });
    await click("Create Experiment");
    expect(onSuccess).toHaveBeenCalledWith({ id: "e9" });
    expect(localStorage).toHaveLength(0);
});

test("a refused save keeps the draft", async () => {
    await openNew();
    await type(name(), "My study");
    (createExperiment as jest.Mock).mockRejectedValue({ response: { status: 401 } });
    await click("Create Experiment");
    await close();
    expect(JSON.parse(localStorage.getItem(NEW)).data.name).toBe("My study");
    await openNew();
});

test("opening an experiment to edit it writes nothing, and Cancel does not ask", async () => {
    await openEdit(3);
    await click("Cancel");
    expect(onCancel).toHaveBeenCalled();
    expect(localStorage).toHaveLength(0);
});

test("the draft of an edit keeps the version it started from, so that a newer one is not overwritten", async () => {
    await openEdit(3);
    await type(name(), "Changed");
    await close();
    const draft = JSON.parse(localStorage.getItem(EDIT));
    expect(draft.baseVersion).toBe(3);
    // The names the form shows, without the drawing of the model
    expect(draft.data.scenarios[0].models).toEqual([
        { modelId: "m1", model: { id: "m1", name: "Car model", type: "FeatureModel", elements: [{ id: "x", name: "GPS" }], relationships: [] } },
    ]);

    await openEdit(5);
    expect(container.textContent).toContain("it is now at version 5, and this draft started from version 3");
    (updateExperiment as jest.Mock).mockRejectedValue({ response: { status: 409, data: { message: "Newer", details: ["Eli: update"] } } });
    await click("Save Changes");
    expect((updateExperiment as jest.Mock).mock.calls[0][0]).toMatchObject({ name: "Changed", expectedVersion: 3 });
    expect(localStorage).toHaveLength(1);

    await click("Discard mine, see theirs");
    expect(onCancel).toHaveBeenCalled();
    expect(localStorage).toHaveLength(0);
});

test("Discard draft shows the saved experiment again, saved from its own version", async () => {
    await openEdit(3);
    await type(name(), "Changed");
    await close();
    await openEdit(5);
    await click("Discard draft");
    await click("Discard");
    expect(name().value).toBe("Saved");
    (updateExperiment as jest.Mock).mockResolvedValue({ id: "e1" });
    await click("Save Changes");
    expect((updateExperiment as jest.Mock).mock.calls[0][0].expectedVersion).toBe(5);
});

test("Cancel asks before it drops changes", async () => {
    await openNew();
    await type(name(), "My study");
    await click("Cancel");
    expect(onCancel).not.toHaveBeenCalled();
    await click("Keep editing");
    expect(name().value).toBe("My study");
    await click("Cancel");
    await click("Discard");
    expect(onCancel).toHaveBeenCalled();
    await close();
    expect(localStorage).toHaveLength(0);
    await openNew();
});

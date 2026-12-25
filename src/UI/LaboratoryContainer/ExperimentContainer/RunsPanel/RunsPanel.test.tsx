import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { AttemptOutcome, ReasoningResult, Run, ScenarioRun } from "../../../../Domain/Laboratory/Entities/Run";
import DashboardTab from "../Results/DashboardTab";
import RunsPanel from "./RunsPanel";
import { answerText } from "./runResult";

jest.mock("@variamosple/variamos-components", () => ({ useSession: () => ({ user: { id: "u1" } }) }));
jest.mock("../Comments/CommentThread", () => () => null);
jest.mock("../../../../DataProvider/Services/runService", () => ({ getRunPackage: jest.fn(), permanentLink: (id: string) => id }));
jest.mock("../../../../DataProvider/Services/resultService", () => ({ saveFile: jest.fn() }));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const LOWER_BOUND = "At least 5 configurations: only a lower bound is known; raise maxSolutions.";
const LIMIT = "Failed (resource limit): semantic_translator: time limit reached.";

const scenarioRun = (id: string, result: ReasoningResult | null, failure?: { outcome: AttemptOutcome; error: string }): ScenarioRun => ({
    id,
    position: 0,
    scenarioId: id,
    scenarioName: `Scenario ${id}`,
    solverId: "z3",
    solverVersion: "4",
    status: failure ? "failed" : "completed",
    jobId: null,
    attempts: 1,
    progress: 1,
    result,
    error: failure?.error ?? null,
    startedAt: null,
    finishedAt: null,
    metrics: [{ metricId: "m1", value: null, reason: failure ? `The scenario run failed: ${failure.error}` : "Only a lower bound is known: at least 5 products.", inputs: {}, simulated: false }],
    attemptLog: [{ attempt: 1, jobId: null, outcome: failure?.outcome ?? "completed", error: failure?.error ?? null, startedAt: "", finishedAt: "" }],
});

const runOf = (...scenarioRuns: ScenarioRun[]): Run => ({
    id: "r1",
    experimentId: "e1",
    number: 1,
    experimentVersion: 1,
    status: "completed",
    persistentId: null,
    startedBy: "u1",
    startedByName: null,
    failureReason: null,
    cancelledBy: null,
    cancelledByName: null,
    cancelledAt: null,
    createdAt: null,
    startedAt: null,
    finishedAt: null,
    provenance: {
        experiment: { id: "e1", name: "E", version: 1, projectId: null },
        startedBy: "u1",
        laboratoryVersion: "1",
        reasoning: { gateway: "semantic_translator" },
        metrics: [{ id: "m1", code: null, name: "Number of products", unit: "products", formula: null, requires: null }],
        scenarios: [],
    },
    scenarioRuns,
});

describe("answerText", () => {
    test.each<[string, ReasoningResult, string | null]>([
        ["the Satisfiability mode", { satisfiable: true }, "Satisfiable"],
        ["no valid configuration", { satisfiable: false }, "Not satisfiable"],
        ["an exact count", { satisfiable: true, products: 8, configurations: 8 }, "Satisfiable · 8 configurations"],
        ["one configuration out of several products", { satisfiable: true, products: 8, configurations: 1 }, "Satisfiable · 1 configuration · 8 products"],
        ["a count cut short", { satisfiable: true, productsAtLeast: 5, configurationsAtLeast: 5 }, "Satisfiable · at least 5 configurations"],
        ["products cut short, configurations exact", { satisfiable: true, productsAtLeast: 5, configurations: 5 }, "Satisfiable · 5 configurations · at least 5 products"],
        ["nothing found in time", { satisfiable: true, productsAtLeast: 0, configurationsAtLeast: 0, complete: false }, "Satisfiable · number of configurations unknown"],
        ["an answer without any known field", {}, null],
    ])("%s", (_case, result, expected) => expect(answerText(result)).toBe(expected));
});

describe("Results of the runs, readable without hovering", () => {
    let container: HTMLDivElement;
    let root: Root;

    const render = (element: JSX.Element) => act(async () => root.render(element));
    const list = (run: Run, open = false) => render(<RunsPanel experimentId="e1" runs={[run]} loaded initialOpenRunId={open ? run.id : null} />);

    beforeEach(() => {
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
    });

    test("a lower bound and its warning, in the list and in the details", async () => {
        const run = runOf(scenarioRun("A", { satisfiable: true, productsAtLeast: 5, configurationsAtLeast: 5, warnings: [LOWER_BOUND] }));
        await list(run);
        expect(container.textContent).toContain("Satisfiable · at least 5 configurations");
        expect(container.textContent).toContain("1 warning");
        expect(container.textContent).not.toContain(LOWER_BOUND);

        act(() => container.querySelector("button")!.click());
        expect(container.querySelector('[aria-label="Warnings"]')!.textContent).toContain(LOWER_BOUND);
    });

    test("a resource limit: named in the list, with its reason in the details", async () => {
        const run = runOf(scenarioRun("A", null, { outcome: "resource_limit", error: LIMIT }));
        await list(run);
        expect(container.textContent).toContain("resource limit");
        expect(container.textContent).not.toContain(LIMIT);

        act(() => container.querySelector("button")!.click());
        expect(container.textContent).toContain(LIMIT);
    });

    test("another failure sends to the details", async () => {
        await list(runOf(scenarioRun("A", null, { outcome: "failed", error: "Refused." })));
        expect(container.textContent).toContain("Failed: see details");
        expect(container.textContent).not.toContain("resource limit");
    });

    test("several scenario runs: three lines, then how many more", async () => {
        await list(runOf(...["A", "B", "C", "D", "E"].map((id) => scenarioRun(id, { satisfiable: true }))));
        expect(container.textContent).toContain("Scenario C · z3: Satisfiable");
        expect(container.textContent).not.toContain("Scenario D");
        expect(container.textContent).toContain("+2 more in the details");
    });

    test("the dashboard writes why a metric has no value, once for the scenario runs that share the reason", async () => {
        await render(<DashboardTab run={runOf(scenarioRun("A", {}), scenarioRun("B", {}), scenarioRun("C", null, { outcome: "resource_limit", error: LIMIT }))} />);
        const reasons = [...container.querySelectorAll('[aria-label="Values not available"] li')].map((li) => li.textContent);
        expect(reasons).toEqual([
            "Number of products (Scenario A · z3, Scenario B · z3): Only a lower bound is known: at least 5 products.",
            `Number of products (Scenario C · z3): The scenario run failed: ${LIMIT}`,
        ]);
    });
});

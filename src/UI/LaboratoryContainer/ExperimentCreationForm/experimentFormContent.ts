import { Metric } from "../../../Domain/Laboratory/Entities/Metric";
import { Scenario, ScenarioModel } from "../../../Domain/Laboratory/Entities/Scenario";
import { TemplateOrigin } from "../../../Domain/Laboratory/applyTemplate";

/** What the experiment form holds, as its draft keeps it. */
export interface ExperimentFormContent {
    name: string;
    description: string;
    hypothesis: string;
    projectId: string;
    labels: string[];
    metrics: Metric[];
    /** Checked in the metric window and not applied; null when there is nothing to apply. */
    metricSelection: Metric[] | null;
    scenarios: Scenario[];
    templateOrigin: TemplateOrigin | null;
    templateNotes: string[];
}

/** The form shows the name of a model and those of its elements; the service only reads its id. */
const lightModel = ({ modelId, model, pinned }: ScenarioModel): ScenarioModel => ({
    modelId,
    ...(model ? {
        model: {
            id: model.id,
            name: model.name,
            type: model.type,
            elements: (model.elements ?? []).map(({ id, name }) => ({ id, name })),
            relationships: [],
        } as ScenarioModel["model"],
    } : {}),
    ...(pinned ? { pinned } : {}),
});

const ids = (metrics: Metric[]) => JSON.stringify(metrics.map((metric) => metric.id).sort((a, b) => a.localeCompare(b)));

/** The selection when it differs from the applied metrics, else null. */
export const pendingSelection = (selection: Metric[] | null, applied: Metric[]) =>
    selection && ids(selection) !== ids(applied) ? selection : null;

/** The content without the drawing of the models: a large model would fill the storage of the browser. */
export const experimentFormContent = (content: ExperimentFormContent): ExperimentFormContent => ({
    ...content,
    scenarios: content.scenarios.map((scenario) => ({
        ...scenario,
        solverConfigs: scenario.solverConfigs ?? {},
        models: (scenario.models ?? []).map(lightModel),
    })),
});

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

/** The content without the drawing of the models: a large model would fill the storage of the browser. */
export const experimentFormContent = (content: ExperimentFormContent): ExperimentFormContent => ({
    ...content,
    scenarios: content.scenarios.map((scenario) => ({
        ...scenario,
        solverConfigs: scenario.solverConfigs ?? {},
        models: (scenario.models ?? []).map(lightModel),
    })),
});

import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Modal } from "react-bootstrap";
import { getExperimentDetailed } from "../../../DataProvider/Services/experimentService";
import { errorDetails } from "../../errorMessage";
import { Experiment, ExperimentDetailed } from "../../../Domain/Laboratory/Entities/Experiment";
import "./ExperimentCreationForm.css";
import CreateExperimentButton from "../../Buttons/CreateExperimentButton/CreateExperimentButton";
import CancelButton from "../../Buttons/CancelButton/CancelButton";
import TemplateButton from "../../Buttons/TemplateButton/TemplateButton";
import ExperimentInfoForm from "./ExperimentInfoForm/ExperimentInfoForm";
import { Scenario } from "../../../Domain/Laboratory/Entities/Scenario";
import ScenarioForm from "./Scenario/ScenarioForm";
import SelectTemplateModal from "./SelectTemplateModal/SelectTemplateModal";
import { createExperiment, updateExperiment } from "../../../DataProvider/Services/experimentService";
import { notify } from "../../../core/notifications/notifications";
import { errorMessage } from "../../errorMessage";
import { Metric } from "@domain/Laboratory/Entities/Metric";
import { ExperimentRoleEnum } from "../../../Domain/Laboratory/Entities/Collaborator";
import { getUserProjects, ProjectSummary } from "../../../DataProvider/Services/userProjectsService";
import { getSolvers } from "../../../DataProvider/Services/catalogService";
import { applyTemplate, TemplateOrigin } from "../../../Domain/Laboratory/applyTemplate";
import { DiscardInputPrompt, isUnsavedInput, useSession } from "@variamosple/variamos-components";
import DraftNotice from "../../../core/drafts/DraftNotice";
import { useDraft, useOpenedDraft } from "../../../core/drafts/useDraft";
import { ExperimentFormContent, experimentFormContent, pendingSelection } from "./experimentFormContent";

type ExperimentCreationFormProps = {
    mode: "create" | "edit";
    initialExperiment?: ExperimentDetailed;
    /** LAB-EX-01: projects the experiment can belong to; loaded here when not given. */
    projects?: ProjectSummary[];
    defaultProjectId?: string;
    /** LAB-COL-02: a version saved by someone else while this form is open. */
    newerVersion?: { version: number; lines: string[] } | null;
    onSuccess: (experiment: Experiment) => void;
    onCancel: () => void;
}

export default function ExperimentCreationForm({ mode, initialExperiment, projects, defaultProjectId = "", newerVersion = null, onSuccess, onCancel }: ExperimentCreationFormProps) {
    // What is saved, or an empty form: the content without any change of the user
    const [saved] = useState<ExperimentFormContent>(() => ({
        name: initialExperiment?.name ?? "",
        description: initialExperiment?.description ?? "",
        hypothesis: initialExperiment?.hypothesis ?? "",
        projectId: initialExperiment?.projectId ?? defaultProjectId,
        labels: initialExperiment?.labels ?? [],
        metrics: initialExperiment?.metrics ?? [],
        metricSelection: null,
        scenarios: initialExperiment?.scenarios ?? [new Scenario(crypto.randomUUID())],
        templateOrigin: null,
        templateNotes: [],
    }));
    const opened = useOpenedDraft<ExperimentFormContent>(`experiment:${mode === "edit" ? initialExperiment?.id : "new"}`);
    const [start] = useState<ExperimentFormContent>(() => ({ ...saved, ...opened.draft?.data }));
    const [isCancelling, setIsCancelling] = useState(false);

    const [experimentName, setExperimentName] = useState(start.name);
    const [experimentDescription, setExperimentDescription] = useState(start.description);
    const [experimentHypothesis, setExperimentHypothesis] = useState(start.hypothesis);
    const [scenarios, setScenarios] = useState<Scenario[]>(start.scenarios);
    const [isTemplateImporting, setIsTemplateImporting] = useState(false);
    const [metrics, setMetrics] = useState<Metric[]>(start.metrics);
    const [metricSelection, setMetricSelection] = useState<Metric[] | null>(start.metricSelection);
    const [labels, setLabels] = useState<string[]>(start.labels);
    const [nameError, setNameError] = useState(false);
    const [projectId, setProjectId] = useState(start.projectId);
    const [projectError, setProjectError] = useState(false);
    const [loadedProjects, setLoadedProjects] = useState<ProjectSummary[]>([]);
    // LAB-COL-02: the save was refused, someone saved in between
    const [conflict, setConflict] = useState<{ message: string; details: string[]; experiment: ExperimentDetailed } | null>(null);
    // LAB-CF-05: the template applied to this form, sent with the creation, and what the user still has to do
    const [templateOrigin, setTemplateOrigin] = useState<TemplateOrigin | null>(start.templateOrigin);
    const [templateNotes, setTemplateNotes] = useState<string[]>(start.templateNotes);
    // The scenario tabs start again on the first scenario of an applied template
    const [scenarioFormKey, setScenarioFormKey] = useState(0);
    const { user } = useSession();

    // LAB-COL-02: the version this form started from. A draft keeps its own, so that saving it later over
    // a version of someone else shows the conflict.
    const savedVersion = initialExperiment?.version ?? null;
    const [baseVersion, setBaseVersion] = useState<number | null>(opened.draft?.baseVersion ?? savedVersion);

    const content = useMemo(() => experimentFormContent({
        name: experimentName, description: experimentDescription, hypothesis: experimentHypothesis,
        projectId, labels, metrics, metricSelection: pendingSelection(metricSelection, metrics), scenarios, templateOrigin, templateNotes,
    }), [experimentName, experimentDescription, experimentHypothesis, projectId, labels, metrics, metricSelection, scenarios, templateOrigin, templateNotes]);
    const holdsInput = useMemo(() => isUnsavedInput({ ...experimentFormContent(saved) }, { ...content }), [saved, content]);
    const draft = useDraft({ opened, value: content, holdsInput, baseVersion });

    const discardDraft = () => {
        draft.clear();
        setExperimentName(saved.name);
        setExperimentDescription(saved.description);
        setExperimentHypothesis(saved.hypothesis);
        setProjectId(saved.projectId);
        setLabels(saved.labels);
        setMetrics(saved.metrics);
        setMetricSelection(null);
        setScenarios(saved.scenarios);
        setTemplateOrigin(null);
        setTemplateNotes([]);
        setScenarioFormKey((key) => key + 1);
        setBaseVersion(savedVersion);
    };

    const leave = () => {
        draft.clear();
        onCancel();
    };

    useEffect(() => {
        if (projects) return;
        getUserProjects()
            .then(setLoadedProjects)
            .catch(() => setLoadedProjects([]));
    }, [projects]);

    /** LAB-CF-05: fills the form with the base configuration of the template; nothing is saved yet. */
    const handleTemplateSelected = async (template: Experiment) => {
        try {
            const [detailed, catalog] = await Promise.all([getExperimentDetailed(template.id), getSolvers()]);
            const applied = applyTemplate(detailed, { projectId, userId: user?.id, catalog, newId: () => crypto.randomUUID() });
            setExperimentName(applied.name);
            setNameError(false);
            setExperimentDescription(applied.description);
            setExperimentHypothesis(applied.hypothesis);
            setLabels(applied.labels);
            setMetrics(applied.metrics);
            setMetricSelection(null);
            setScenarios(applied.scenarios);
            setScenarioFormKey((key) => key + 1);
            setTemplateOrigin(applied.origin);
            setTemplateNotes([
                ...(applied.modelsLeftOut > 0 ? ["Pick the input models of each scenario: the template's models stay in its project."] : []),
                ...(applied.metricsLeftOut.length > 0 ? [`Left out, private metrics of another user: ${applied.metricsLeftOut.join(", ")}.`] : []),
            ]);
        } catch (error) {
            notify.error(errorMessage(error, "The template could not be applied."));
        }
    };

    const handleCreateExperiment = async () => {
        const missingName = !experimentName.trim();
        const missingProject = !projectId;
        setNameError(missingName);
        setProjectError(missingProject);
        if (missingName || missingProject) {
            return;
        }

        let experiment: ExperimentDetailed;

        if (mode === "edit") {
            experiment = {
                ...initialExperiment,
                name: experimentName,
                description: experimentDescription,
                hypothesis: experimentHypothesis,
                projectId,
                scenarios,
                metrics,
                labels,
                // LAB-COL-02: the version this form started from
                expectedVersion: baseVersion ?? undefined,
            } as ExperimentDetailed;
        } else {
            experiment = new ExperimentDetailed(
                crypto.randomUUID(),
                experimentName,
                experimentDescription,
                experimentHypothesis,
                scenarios,
                metrics,
                labels,
                ExperimentRoleEnum.OWNER,
            );
            experiment.projectId = projectId;
        }

        try {
            // The server returns the saved experiment: its ids, version and state
            const saved = mode === "edit"
                ? await updateExperiment(experiment)
                : await createExperiment(templateOrigin
                    ? { ...experiment, templateId: templateOrigin.id, templateVersion: templateOrigin.version }
                    : experiment);
            draft.clear();
            onSuccess(saved);
        } catch (error: any) {
            if (mode === "edit" && error?.response?.status === 409 && errorDetails(error).length > 0) {
                setConflict({ message: errorMessage(error, "Someone saved a newer version."), details: errorDetails(error), experiment });
                return;
            }
            notify.error(errorMessage(error, "The experiment could not be saved."));
        }
    };

    /** Saves this form over the newer version, knowingly. */
    const overwrite = async () => {
        if (!conflict || !initialExperiment) return;
        try {
            const latest = await getExperimentDetailed(initialExperiment.id);
            const saved = await updateExperiment({ ...conflict.experiment, expectedVersion: latest.version } as ExperimentDetailed);
            setConflict(null);
            draft.clear();
            onSuccess(saved);
        } catch (error) {
            setConflict(null);
            notify.error(errorMessage(error, "The experiment could not be saved."));
        }
    };

    return (
        <>
        <div className="container py-4">
            <div className="row justify-content-center">
                <div className="col-lg-8">

                    <DraftNotice restoredAt={draft.restoredAt} status={draft.status} onDiscard={discardDraft}>
                        {baseVersion !== savedVersion && (
                            <div className="small mt-1">
                                The experiment changed since: it is now at version {savedVersion}, and this draft started from version {baseVersion}. Saving will show you what changed.
                            </div>
                        )}
                    </DraftNotice>

                    {newerVersion && (
                        <Alert variant="warning" role="status">
                            Version {newerVersion.version} was saved by another user while you edit. Saving will show you what changed.
                        </Alert>
                    )}

                    {mode === "create" && (
                        <div className="text-center mb-4">
                            <TemplateButton onClick={() => setIsTemplateImporting(true)} />
                        </div>
                    )}

                    {templateOrigin && (
                        <Alert variant="info" role="status">
                            Configuration of the template <strong>{templateOrigin.name}</strong> applied; the new experiment will record it as its origin.
                            {templateNotes.map((note) => <div key={note} className="small mt-1">{note}</div>)}
                        </Alert>
                    )}

                    <ExperimentInfoForm
                        experimentName={experimentName}
                        setExperimentName={setExperimentName}
                        experimentDescription={experimentDescription}
                        setExperimentDescription={setExperimentDescription}
                        experimentHypothesis={experimentHypothesis}
                        setExperimentHypothesis={setExperimentHypothesis}
                        metrics={metrics}
                        setMetrics={setMetrics}
                        metricSelection={metricSelection}
                        setMetricSelection={setMetricSelection}
                        labels={labels}
                        setLabels={setLabels}
                        nameError={nameError}
                        setNameError={setNameError}
                        projects={projects ?? loadedProjects}
                        projectId={projectId}
                        setProjectId={(id) => {
                            setProjectId(id);
                            if (id) setProjectError(false);
                        }}
                        projectError={projectError}
                    />

                    <ScenarioForm key={scenarioFormKey} scenarios={scenarios} setScenarios={setScenarios} />
                    
                    <div className="d-flex justify-content-end gap-3">
                        {mode === "edit" ? (
                            <button className="btn btn-primary" onClick={handleCreateExperiment}>
                                Save Changes
                            </button>
                        ) : (
                            <CreateExperimentButton onClick={handleCreateExperiment} />
                        )}
                        <CancelButton onClick={() => (holdsInput ? setIsCancelling(true) : leave())} />
                    </div>
                    {isCancelling && (
                        <div className="mt-3">
                            <DiscardInputPrompt onKeepEditing={() => setIsCancelling(false)} onDiscard={leave} />
                        </div>
                    )}
                </div>
            </div>
        </div>
        {conflict && (
            <Modal show onHide={() => setConflict(null)}>
                <Modal.Header closeButton>
                    <Modal.Title>Someone saved a newer version</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <p>{conflict.message}</p>
                    <ul className="small">
                        {conflict.details.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                    <p className="small text-muted mb-0">Your changes are not saved yet.</p>
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="outline-secondary" onClick={() => { setConflict(null); leave(); }}>Discard mine, see theirs</Button>
                    <Button variant="warning" onClick={overwrite}>Save mine over theirs</Button>
                </Modal.Footer>
            </Modal>
        )}
        {isTemplateImporting && (
            <SelectTemplateModal 
                show={isTemplateImporting} 
                onClose={() => setIsTemplateImporting(false)} 
                onTemplateSelected={handleTemplateSelected}
            />
        )}
    </>
    );
}
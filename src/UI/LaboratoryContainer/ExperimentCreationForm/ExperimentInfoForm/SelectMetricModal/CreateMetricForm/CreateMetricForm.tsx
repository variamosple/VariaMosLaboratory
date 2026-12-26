import { Form, Row, Col, InputGroup, Button } from "react-bootstrap";
import { useEffect, useState } from "react";
import "./CreateMetricForm.css";
import { Metric } from "@domain/Laboratory/Entities/Metric";
import { isUnsavedInput, useSession } from "@variamosple/variamos-components";
import DraftNotice from "../../../../../../core/drafts/DraftNotice";
import { useDraft, useOpenedDraft } from "../../../../../../core/drafts/useDraft";

const EMPTY = { name: "", description: "", formula: "", unit: "", script: "" };

type CreateMetricFormProps = {
    /** Resolves to true once the metric is created: what was typed is kept until then. */
    onCreate: (newMetric: Metric) => Promise<boolean>;
};

export default function CreateMetricForm({ onCreate }: CreateMetricFormProps) {
    const opened = useOpenedDraft<typeof EMPTY>("metric:new");
    const start = { ...EMPTY, ...opened.draft?.data };
    const [name, setName] = useState(start.name);
    const [description, setDescription] = useState(start.description);
    const [formula, setFormula] = useState(start.formula);
    const [unit, setUnit] = useState(start.unit);
    const [script, setScript] = useState(start.script);
    const [isCreating, setIsCreating] = useState(false);
    const content = { name, description, formula, unit, script };
    const draft = useDraft({ opened, value: content, holdsInput: isUnsavedInput(EMPTY, content) });
    const [userId, setUserId] = useState("currentUserId"); 
    const { user } = useSession();

    useEffect(() => {
        const userId = user.id
        setUserId(userId);
    }, [user]);

    const clearForm = () => {
        draft.clear();
        setName("");
        setDescription("");
        setFormula("");
        setUnit("");
        setScript("");
    };

    const handleCreate = async () => {
        if (!name || !formula || !unit || !script) {
            alert("Please fill in all required fields (marked with *)");
            return;
        }
        const newMetric: Metric = {
            id: crypto.randomUUID(),
            name,
            description,
            formula,
            unit,
            script,
            userId: userId, // Replace with actual user ID
        };
        setIsCreating(true);
        const created = await onCreate(newMetric);
        setIsCreating(false);
        if (created) clearForm();
    };

    return (
        <>
        <DraftNotice restoredAt={draft.restoredAt} status={draft.status} onDiscard={clearForm} />
        <Form>
            <Row className="g-4">
                <Col md={6}>
                    <Form.Group>
                        <Form.Label>
                            Metric name <span className="text-danger">*</span>
                        </Form.Label>

                        <Form.Control
                            type="text"
                            placeholder="e.g. Error Rate"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </Form.Group>
                </Col>

                <Col md={6}>
                    <Form.Group>
                        <Form.Label>Description</Form.Label>

                        <Form.Control
                            as="textarea"
                            rows={3}
                            placeholder="Describe what this metric measures and when it is useful..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />
                    </Form.Group>
                </Col>
            </Row>

            <Form.Group className="mt-5">
                <Form.Label>
                    Formula & Unit <span className="text-danger">*</span>
                </Form.Label>

                <div className="d-flex flex-column flex-md-row gap-2">
                    <Form.Control
                        type="text"
                        placeholder="e.g. (errors / total) * 100"
                        value={formula}
                        onChange={(e) => setFormula(e.target.value)}
                    />

                    <InputGroup className="flex-shrink-0" style={{ width: "auto" }}>
                        <InputGroup.Text>Unit</InputGroup.Text>

                        <Form.Control
                            type="text"
                            placeholder="%"
                            value={unit}
                            onChange={(e) => setUnit(e.target.value)}
                            style={{ width: "100px" }}
                        />
                    </InputGroup>
                </div>
            </Form.Group>

            <Form.Group className="mt-5">
                <Form.Label>
                    Script input <span className="text-danger">*</span>
                </Form.Label>

                <Form.Control
                    as="textarea"
                    rows={10}
                    placeholder="Write your script here..."
                    value={script}
                    onChange={(e) => setScript(e.target.value)}
                    className="metric-script-editor"
                />
            </Form.Group>
        </Form>
        <div className="d-flex justify-content-end mt-4">
            <Button
                variant="primary"
                onClick={handleCreate}
                disabled={isCreating}
            >
                Create Metric
            </Button>
        </div>
    </>
    );
}
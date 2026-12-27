import { useCallback, useEffect, useState } from "react";
import { Alert, Button } from "react-bootstrap";
import { DiscardInputPrompt } from "@variamosple/variamos-components";
import { when } from "../../../core/drafts/DraftNotice";
import { listDrafts, readRaw, removeRaw, StoredDraft } from "../../../core/drafts/draftStore";

type DraftListProps = {
    userId: string;
    onResumeNew: () => void;
    onResumeEdit: (experimentId: string) => void;
    onOpenExperiment: (experimentId: string) => void;
};

const quoted = (text?: string) => {
    const line = (text ?? "").trim().replace(/\s+/g, " ");
    if (!line) return "";
    return `“${line.length > 40 ? `${line.slice(0, 40)}…` : line}”`;
};

/** The drafts waiting in this browser, so that one is found again after a new sign-in. */
export default function DraftList({ userId, onResumeNew, onResumeEdit, onOpenExperiment }: DraftListProps) {
    const [drafts, setDrafts] = useState<StoredDraft[]>([]);
    const [confirming, setConfirming] = useState<string | null>(null);
    const refresh = useCallback(() => setDrafts(listDrafts(userId)), [userId]);

    useEffect(() => {
        // Read here, not while rendering: the form that was just left writes its last words as it goes
        refresh();
        window.addEventListener("storage", refresh);
        return () => window.removeEventListener("storage", refresh);
    }, [refresh]);

    if (!drafts.length) return null;

    const describe = ({ object, draft: { data } }: StoredDraft): { title: string; hint?: string; action?: [string, () => void] } => {
        const [kind, id] = object.split(":");
        if (kind === "experiment" && id === "new") {
            return { title: `New experiment ${quoted(data.name) || "(no name yet)"}`, action: ["Resume", onResumeNew] };
        }
        if (kind === "experiment") {
            return { title: `Changes to ${quoted(data.name) || "an experiment"}`, action: ["Resume", () => onResumeEdit(id)] };
        }
        if (kind === "comment") {
            return { title: `Comment ${quoted(data.body)}`, action: ["Open experiment", () => onOpenExperiment(id)] };
        }
        if (kind === "metric") {
            return { title: `New metric ${quoted(data.name)}`, hint: "in Select metrics, Create Metric tab" };
        }
        return { title: `Edit of a comment ${quoted(data.body)}`, hint: "next to that comment, under Edit" };
    };

    const discard = ({ key, raw }: StoredDraft) => {
        // Changed since it was listed, by another tab: it stays
        if (readRaw(key) === raw) removeRaw(key);
        setConfirming(null);
        refresh();
    };

    return (
        <Alert variant="info" aria-label="Unsaved drafts" role="region">
            <div className="fw-semibold mb-1">Unsaved drafts in this browser</div>
            <ul className="list-unstyled mb-0">
                {drafts.map((entry) => {
                    const { title, hint, action } = describe(entry);
                    return (
                        <li key={entry.key} className="py-1">
                            <div className="d-flex flex-wrap align-items-center gap-2">
                                <div className="me-auto">
                                    {title}, {when(entry.draft.savedAt)}
                                    {hint && <span className="small text-muted"> ({hint})</span>}
                                </div>
                                {action && <Button size="sm" onClick={action[1]}>{action[0]}</Button>}
                                <Button size="sm" variant="outline-secondary" onClick={() => setConfirming(entry.key)}>Discard</Button>
                            </div>
                            {confirming === entry.key && (
                                <div className="mt-1">
                                    <DiscardInputPrompt
                                        question="Discard this draft? Its unsaved changes will be lost."
                                        onKeepEditing={() => setConfirming(null)}
                                        onDiscard={() => discard(entry)}
                                    />
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </Alert>
    );
}

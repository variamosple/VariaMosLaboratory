import { useState } from "react";
import { Button, Form } from "react-bootstrap";
import { DiscardInputPrompt, isUnsavedInput, useSession } from "@variamosple/variamos-components";
import DraftNotice from "../../../../core/drafts/DraftNotice";
import { draftKey, parseDraft, readRaw } from "../../../../core/drafts/draftStore";
import { useDraft, useOpenedDraft } from "../../../../core/drafts/useDraft";
import { CommentTargetType, ExperimentComment } from "../../../../Domain/Laboratory/Entities/Comment";
import { useComments } from "./CommentsContext";

const when = (value: string | null) => (value ? new Date(value).toLocaleString() : "");

const editObject = (commentId: string) => `comment-edit:${commentId}`;

/** A comment text and its draft. `saved` is the text without any change: empty for a new comment. */
function useCommentText(object: string, saved: string) {
    const opened = useOpenedDraft<{ body: string }>(object);
    const [text, setText] = useState(opened.draft?.data.body ?? saved);
    const content = { body: text };
    const holdsInput = isUnsavedInput({ body: saved }, content);
    const draft = useDraft({ opened, value: content, holdsInput });

    /** Forgets the draft, once the comment is saved or given up. */
    const reset = () => {
        draft.clear();
        setText(saved);
    };
    const notice = <DraftNotice restoredAt={draft.restoredAt} status={draft.status} onDiscard={reset} />;
    return { text, setText, holdsInput, reset, notice };
}

function CommentEditor({ comment, onClose }: { comment: ExperimentComment; onClose: () => void }) {
    const state = useComments();
    const { text, setText, holdsInput, reset, notice } = useCommentText(editObject(comment.id), comment.body ?? "");
    const [isCancelling, setIsCancelling] = useState(false);
    const close = () => {
        reset();
        onClose();
    };

    return (
        <Form
            onSubmit={async (e) => {
                e.preventDefault();
                if (await state?.edit(comment.id, text)) close();
            }}
        >
            {notice}
            <Form.Control as="textarea" rows={2} value={text} onChange={(e) => setText(e.target.value)} aria-label="Edit the comment" />
            <div className="d-flex gap-2 mt-1">
                <Button size="sm" type="submit" disabled={!text.trim()}>Save</Button>
                <Button size="sm" variant="secondary" onClick={() => (holdsInput ? setIsCancelling(true) : close())}>Cancel</Button>
            </div>
            {isCancelling && (
                <div className="mt-2">
                    <DiscardInputPrompt onKeepEditing={() => setIsCancelling(false)} onDiscard={close} />
                </div>
            )}
        </Form>
    );
}

export function CommentItem({ comment, showTarget = false }: { comment: ExperimentComment; showTarget?: boolean }) {
    const state = useComments();
    const { user } = useSession();
    const [editing, setEditing] = useState(false);
    const mine = comment.author === user?.id;
    const hasDraft = mine && !editing && !!parseDraft(readRaw(draftKey(user.id, editObject(comment.id))));

    return (
        <li className="list-group-item small" aria-label={`Comment by ${comment.authorName ?? comment.author}`}>
            <div className="d-flex justify-content-between gap-2">
                <span>
                    <strong>{comment.authorName ?? comment.author}</strong>
                    <span className="text-muted"> · {when(comment.createdAt)}{comment.editedAt ? " · edited" : ""}</span>
                    {showTarget && <span className="badge bg-light text-dark border ms-2">{comment.targetLabel}</span>}
                </span>
                {!comment.deleted && !editing && (
                    <span className="d-flex gap-1">
                        {mine && <Button size="sm" variant="link" className="p-0" onClick={() => setEditing(true)}>{hasDraft ? "Edit (unsaved draft)" : "Edit"}</Button>}
                        {(mine || state?.canModerate) && (
                            <Button size="sm" variant="link" className="p-0 text-danger" onClick={() => state?.remove(comment.id)}>Delete</Button>
                        )}
                    </span>
                )}
            </div>
            {comment.deleted ? (
                <em className="text-muted">Comment deleted.</em>
            ) : editing ? (
                <CommentEditor comment={comment} onClose={() => setEditing(false)} />
            ) : (
                <div style={{ whiteSpace: "pre-wrap" }}>{comment.body}</div>
            )}
        </li>
    );
}

type CommentThreadProps = {
    targetType: CommentTargetType;
    targetId: string;
    metricId?: string | null;
    /** Shown above the thread and in the input label. */
    title: string;
};

type NewCommentProps = CommentThreadProps & { object: string };

/** The box of a new comment. Mounted again for another element: each one has its own text and draft. */
function NewComment({ targetType, targetId, metricId, title, object }: NewCommentProps) {
    const state = useComments();
    const { text, setText, reset, notice } = useCommentText(object, "");

    return (
        <>
            {notice}
            <Form
                className="d-flex gap-2"
                onSubmit={async (e) => {
                    e.preventDefault();
                    if (await state.add({ targetType, targetId, metricId }, text)) reset();
                }}
            >
                <Form.Control size="sm" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" aria-label={`Comment on ${title}`} />
                <Button size="sm" type="submit" disabled={!text.trim()}>Comment</Button>
            </Form>
        </>
    );
}

/** LAB-COL-03: the comments on one element, and a box to add one. */
export default function CommentThread({ targetType, targetId, metricId = null, title }: CommentThreadProps) {
    const state = useComments();
    if (!state) return null;
    const object = `comment:${state.experimentId}:${targetType}:${targetId}:${metricId ?? ""}`;

    const comments = state.comments.filter(
        (c) => c.targetType === targetType && c.targetId === targetId && (c.metricId ?? null) === metricId
    );

    return (
        <section className="mt-3" aria-label={`Comments on ${title}`}>
            <h6 className="small fw-semibold mb-2">Comments on {title} ({comments.filter((c) => !c.deleted).length})</h6>
            {comments.length > 0 && (
                <ul className="list-group mb-2">
                    {comments.map((comment) => <CommentItem key={comment.id} comment={comment} />)}
                </ul>
            )}
            <NewComment key={object} object={object} targetType={targetType} targetId={targetId} metricId={metricId} title={title} />
        </section>
    );
}

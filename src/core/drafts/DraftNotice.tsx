import { ReactNode, useState } from "react";
import { Alert, Button } from "react-bootstrap";
import { DiscardInputPrompt } from "@variamosple/variamos-components";
import { DraftStatus } from "./useDraft";

export const when = (savedAt: number) =>
  new Date(savedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

type DraftNoticeProps = {
  /** When the draft the form started from was kept; null when it started without one, or dropped it. */
  restoredAt: number | null;
  status: DraftStatus;
  /** Puts the saved values back in the form. */
  onDiscard: () => void;
  /** What else to know about the restored draft. */
  children?: ReactNode;
};

/** What a form says about its draft: where its content comes from, and when it is not kept. */
export default function DraftNotice({ restoredAt, status, onDiscard, children }: DraftNoticeProps) {
  const [isConfirming, setIsConfirming] = useState(false);

  return (
    <>
      {restoredAt !== null && (isConfirming ? (
        <div className="mb-3">
          <DiscardInputPrompt
            question="Discard this draft? Its unsaved changes will be lost."
            onKeepEditing={() => setIsConfirming(false)}
            onDiscard={() => {
              setIsConfirming(false);
              onDiscard();
            }}
          />
        </div>
      ) : (
        <Alert variant="info" role="status" className="d-flex flex-wrap align-items-center gap-2">
          <div className="me-auto">
            Draft restored: unsaved changes from {when(restoredAt)}.
            {children}
          </div>
          <Button size="sm" variant="outline-secondary" onClick={() => setIsConfirming(true)}>Discard draft</Button>
        </Alert>
      ))}
      {status === "elsewhere" && (
        <Alert variant="warning" role="status">
          This form is also open in another tab. Only the latest changes are kept as a draft.
        </Alert>
      )}
      {status === "failed" && (
        <Alert variant="warning" role="status">
          This browser could not keep a draft: save your changes before you leave this page.
        </Alert>
      )}
    </>
  );
}

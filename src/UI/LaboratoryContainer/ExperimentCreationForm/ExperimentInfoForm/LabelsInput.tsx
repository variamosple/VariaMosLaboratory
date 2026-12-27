import { useState } from "react";

const parse = (text: string) => text.split(",").map((label) => label.trim()).filter((label) => label.length > 0);

type LabelsInputProps = {
    id: string;
    labels: string[];
    onChange: (labels: string[]) => void;
};

/**
 * The labels typed as one text, separated by commas. The field shows what is typed, a comma or a space at the
 * end included, as long as it says the same labels; it is tidied when left.
 */
export default function LabelsInput({ id, labels, onChange }: LabelsInputProps) {
    const [typed, setTyped] = useState(() => labels.join(", "));
    // Labels set from elsewhere (a template, a discarded draft) replace what was typed
    const text = JSON.stringify(parse(typed)) === JSON.stringify(labels) ? typed : labels.join(", ");

    return (
        <input
            id={id}
            type="text"
            className="form-control"
            placeholder="Ex: biology, chemistry, physics"
            value={text}
            onChange={(e) => {
                setTyped(e.target.value);
                onChange(parse(e.target.value));
            }}
            onBlur={() => setTyped(labels.join(", "))}
        />
    );
}

export interface MissingValue {
    metric: string;
    /** The scenario run without a value. */
    label: string;
    reason: string | null | undefined;
}

/** Why the "n/a" of a metric table have no value, readable without hovering: one line for each metric and reason. */
export default function MissingValues({ values }: { values: MissingValue[] }) {
    const groups = new Map<string, { metric: string; reason: string; labels: string[] }>();
    values.forEach(({ metric, label, reason }) => {
        if (!reason) return;
        const key = JSON.stringify([metric, reason]);
        const group = groups.get(key) ?? { metric, reason, labels: [] };
        group.labels.push(label);
        groups.set(key, group);
    });
    if (groups.size === 0) return null;

    return (
        <div className="small text-muted mb-3">
            <div>Values not available (n/a):</div>
            <ul className="mb-0 ps-3" aria-label="Values not available">
                {[...groups.entries()].map(([key, { metric, reason, labels }]) => (
                    <li key={key}>{metric} ({labels.join(", ")}): {reason}</li>
                ))}
            </ul>
        </div>
    );
}

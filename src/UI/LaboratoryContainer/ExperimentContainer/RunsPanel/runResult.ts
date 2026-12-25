import { ReasoningResult, ScenarioRun } from "../../../../Domain/Laboratory/Entities/Run";

type Counted = "configurations" | "products";

const counted = (n: number, field: Counted) => `${n.toLocaleString("en-US")} ${n === 1 ? field.slice(0, -1) : field}`;

/** The number found, "at least" when the count stopped early, or null when it was not asked for. */
function countText(result: ReasoningResult, field: Counted): string | null {
    const exact = result[field];
    if (exact !== undefined) return counted(exact, field);
    const atLeast = result[`${field}AtLeast`];
    if (atLeast === undefined) return null;
    // Nothing found before the count stopped says nothing about the number
    return atLeast === 0 ? `number of ${field} unknown` : `at least ${counted(atLeast, field)}`;
}

/** The answer in words: satisfiable or not, then the counts of the Enumeration mode. */
export function answerText(result: ReasoningResult): string | null {
    const parts: string[] = [];
    if (result.satisfiable !== undefined) parts.push(result.satisfiable ? "Satisfiable" : "Not satisfiable");
    const configurations = countText(result, "configurations");
    if (configurations) parts.push(configurations);
    // The same number twice without an operational context
    const sameNumber = result.products === result.configurations && result.productsAtLeast === result.configurationsAtLeast;
    const products = sameNumber ? null : countText(result, "products");
    if (products) parts.push(products);
    return parts.length > 0 ? parts.join(" · ") : null;
}

export const warningsOf = (scenarioRun: ScenarioRun): string[] => scenarioRun.result?.warnings ?? [];

/** LAB-R-05: its last attempt was stopped by a time limit. */
export const hitResourceLimit = (scenarioRun: ScenarioRun) =>
    scenarioRun.status === "failed" && scenarioRun.attemptLog[scenarioRun.attemptLog.length - 1]?.outcome === "resource_limit";

import { notify } from "../../../core/notifications/notifications";
import { getExperimentDetailed } from "../../../DataProvider/Services/experimentService";
import { ExperimentRoleEnum } from "../../../Domain/Laboratory/Entities/Collaborator";
import { ExperimentDetailed } from "../../../Domain/Laboratory/Entities/Experiment";
import { errorMessage } from "../../errorMessage";

/**
 * Loads the experiment a draft of the list belongs to, to open it or, with `edit`, its form.
 * Null, said to the user, when it cannot be opened or no longer edited: the draft stays.
 */
export async function openDraftedExperiment(id: string, edit: boolean): Promise<ExperimentDetailed | null> {
    let detailed: ExperimentDetailed;
    try {
        detailed = await getExperimentDetailed(id);
    } catch (error) {
        notify.error(errorMessage(error, "This experiment could not be opened. Its draft is kept."));
        return null;
    }
    const writable = detailed.permissions?.write ?? detailed.userRole !== ExperimentRoleEnum.VIEWER;
    if (edit && (!writable || detailed.status === "archived")) {
        notify.warning("You can no longer edit this experiment. Its draft is kept.");
        return null;
    }
    return detailed;
}

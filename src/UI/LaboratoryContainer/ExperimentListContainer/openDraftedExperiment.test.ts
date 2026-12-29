import { notify } from "../../../core/notifications/notifications";
import { getExperimentDetailed } from "../../../DataProvider/Services/experimentService";
import { openDraftedExperiment } from "./openDraftedExperiment";

jest.mock("../../../core/notifications/notifications", () => ({
    notify: { error: jest.fn(), warning: jest.fn() },
}));
jest.mock("../../../DataProvider/Services/experimentService", () => ({ getExperimentDetailed: jest.fn() }));

const load = getExperimentDetailed as jest.Mock;
beforeEach(() => jest.clearAllMocks());

test.each([
    { permissions: { write: true }, status: "draft" },
    { userRole: "owner", status: "ready" },
])("an experiment that can be edited opens its form: %p", async (experiment) => {
    load.mockResolvedValue(experiment);
    expect(await openDraftedExperiment("e1", true)).toBe(experiment);
    expect(load).toHaveBeenCalledWith("e1");
});

test.each([
    { permissions: { write: false }, status: "draft" },
    { userRole: "viewer", status: "draft" },
    { permissions: { write: true }, status: "archived" },
])("one that can no longer be edited is only opened to be read: %p", async (experiment) => {
    load.mockResolvedValue(experiment);
    expect(await openDraftedExperiment("e1", true)).toBeNull();
    expect(notify.warning).toHaveBeenCalled();
    expect(await openDraftedExperiment("e1", false)).toBe(experiment);
});

test("one that cannot be loaded is said", async () => {
    load.mockRejectedValue({ response: { status: 404 } });
    expect(await openDraftedExperiment("e1", true)).toBeNull();
    expect(notify.error).toHaveBeenCalled();
});

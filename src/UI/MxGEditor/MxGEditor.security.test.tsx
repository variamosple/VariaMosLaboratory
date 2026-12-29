import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import MxGEditor from "./MxGEditor";
import mx from "./mxgraph";
import { getLanguagesByUser } from "../../DataProvider/Services/languageService";

const setHtmlLabels = jest.fn();
const setAllowEval = jest.fn();

jest.mock("@variamosple/variamos-components", () => ({
  useSession: () => ({ user: { id: "user-1", roles: [] } }),
}));

jest.mock("../../DataProvider/Services/languageService", () => ({
  getLanguagesByUser: jest.fn(),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe("MxGEditor security configuration", () => {
  let container: HTMLDivElement;
  let root: Root;
  let originalMxGraph: any;
  let originalMxRubberband: any;
  let originalDisableContextMenu: any;

  beforeEach(() => {
    setHtmlLabels.mockClear();
    setAllowEval.mockClear();
    (getLanguagesByUser as jest.Mock).mockResolvedValue([]);
    originalMxGraph = (mx as any).mxGraph;
    originalMxRubberband = (mx as any).mxRubberband;
    originalDisableContextMenu = mx.mxEvent.disableContextMenu;

    (mx as any).mxRubberband = jest.fn().mockImplementation(() => ({
      setEnabled: jest.fn(),
    }));
    mx.mxEvent.disableContextMenu = jest.fn();
    (mx as any).mxGraph = jest.fn().mockImplementation(() => ({
      setEnabled: jest.fn(),
      setConnectable: jest.fn(),
      setCellsMovable: jest.fn(),
      setCellsResizable: jest.fn(),
      setCellsEditable: jest.fn(),
      setCellsDisconnectable: jest.fn(),
      setPanning: jest.fn(),
      setTooltips: jest.fn(),
      setHtmlLabels,
      getView: () => ({ setAllowEval }),
      destroy: jest.fn(),
    }));

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    (mx as any).mxGraph = originalMxGraph;
    (mx as any).mxRubberband = originalMxRubberband;
    mx.mxEvent.disableContextMenu = originalDisableContextMenu;
  });

  test("disables stencil eval, view eval, and HTML labels on graph initialization", async () => {
    await act(async () => {
      root.render(
        <MxGEditor
          model={{
            id: "m1",
            name: "Model 1",
            type: "FeatureModel",
            elements: [],
            relationships: [],
          } as any}
        />
      );
    });

    expect((mx.mxStencil as any).allowEval).toBe(false);
    expect(mx.mxStencil.prototype.allowEval).toBe(false);
    expect(setAllowEval).toHaveBeenCalledWith(false);
    expect(setAllowEval).not.toHaveBeenCalledWith(true);
    expect(setHtmlLabels).toHaveBeenCalledWith(false);
    expect(setHtmlLabels).not.toHaveBeenCalledWith(true);
  });
});

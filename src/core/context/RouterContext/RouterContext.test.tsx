import { act, useContext } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { RouterContext } from "@variamosple/variamos-components";
import { RouterProvider } from "./RouterContext";

jest.mock("@variamosple/variamos-components", () => ({
  RouterContext: jest.requireActual("react").createContext(undefined),
  Events: { subscribe: jest.fn(), unsubscribe: jest.fn() },
  getBasePath: () => "/variamos_laboratory/",
  isAbsoluteUrl: (url: string) => /^https?:\/\//.test(url),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe("RouterProvider, navigate", () => {
  let container: HTMLDivElement;
  let root: Root;
  let navigate: (url: string, options?: any) => void;
  let route: string;

  const Probe = () => {
    navigate = (useContext(RouterContext as any) as any).navigate;
    route = useLocation().pathname;
    return null;
  };

  beforeEach(async () => {
    jest.spyOn(window, "open").mockImplementation(() => null);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    container = document.createElement("div");
    root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter>
          <RouterProvider>
            <Probe />
          </RouterProvider>
        </MemoryRouter>
      );
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    jest.restoreAllMocks();
  });

  it("refuses a scheme other than http(s): nothing opens, the page stays", async () => {
    await act(async () => navigate("javascript://x%0aalert(1)"));

    expect(window.open).not.toHaveBeenCalled();
    expect(route).toBe("/");
    expect(console.warn).toHaveBeenCalledWith("Navigation refused: not a web address");
  });

  it("opens another site", async () => {
    await act(async () => navigate("https://example.org/a", { target: "_blank" }));

    expect(window.open).toHaveBeenCalledWith("https://example.org/a", "_blank");
    expect(route).toBe("/");
  });

  it("routes an address of the application", async () => {
    await act(async () => navigate(`${window.location.origin}/variamos_laboratory/#/runs/1`));

    expect(window.open).not.toHaveBeenCalled();
    expect(route).toBe("/runs/1");
  });
});

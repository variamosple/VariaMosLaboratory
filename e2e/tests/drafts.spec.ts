import fs from "fs";
import { APIRequestContext, Page } from "@playwright/test";
import { test, expect, env, showInList } from "../support/fixtures";

const API = `http://127.0.0.1:${env.BACKEND_PORT}`;
const unique = (name: string) => `${name} ${Date.now().toString(36)}`;

const api = (request: APIRequestContext) => {
  const headers = { Authorization: `Bearer ${fs.readFileSync(env.TOKEN_FILE, "utf8").trim()}` };
  return {
    get: (url: string) => request.get(API + url, { headers }),
    post: (url: string, data?: object) => request.post(API + url, { headers, data }),
    put: (url: string, data?: object) => request.put(API + url, { headers, data }),
  };
};
/** The list, on a page loaded anew: nothing of the previous one is left but the browser storage. */
const openList = async (page: Page) => {
  if (page.url().includes("/variamos_laboratory/")) await page.reload();
  else await page.goto("");
  await expect(page.getByRole("button", { name: "Create Experiment" })).toBeVisible();
};
const newExperiment = async (page: Page) => {
  await openList(page);
  await page.getByRole("button", { name: "Create Experiment" }).click();
};
const nameField = (page: Page) => page.getByRole("textbox", { name: "Name of the experiment" });
const restored = (page: Page) => page.getByRole("status").filter({ hasText: "Draft restored: unsaved changes from" });
const drafts = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("variamos-laboratory:draft:")));

test("a new experiment survives a reload, and its creation erases the draft", async ({ page }) => {
  const name = unique("Draft study");
  await newExperiment(page);
  await nameField(page).fill(name);
  await page.getByRole("textbox", { name: "Hypothesis of the experiment" }).fill("Kept");
  await page.getByRole("combobox", { name: "Project" }).selectOption({ label: env.PROJECTS[0].name });
  await page.getByLabel("Extra constraints").fill("gps = 1");

  await newExperiment(page);
  await expect(restored(page)).toBeVisible();
  await expect(nameField(page)).toHaveValue(name);
  await expect(page.getByRole("textbox", { name: "Hypothesis of the experiment" })).toHaveValue("Kept");
  await expect(page.getByRole("combobox", { name: "Project" })).toHaveValue(env.PROJECTS[0].id);
  await expect(page.getByLabel("Extra constraints")).toHaveValue("gps = 1");
  await page.getByRole("button", { name: "Create Experiment" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  expect(await drafts(page)).toEqual([]);
});

test("the session ends while an experiment is written: the text is there after a new sign-in", async ({ page }) => {
  const name = unique("Cut short");
  await page.clock.install();
  await newExperiment(page);
  await nameField(page).fill(name);

  // The Administration module says the session is over at the next check, a minute later at most
  const over = (url: URL) => url.href.startsWith(`${env.ADMIN_URL}/auth/session-info`);
  await page.route(over, (route) => route.fulfill({ status: 401, json: { errorCode: 401, message: "Unauthorized" } }));
  await page.clock.runFor(61_000);
  await page.waitForURL(`${env.ADMIN_URL}/login?**`);

  await page.unroute(over);
  await newExperiment(page);
  await expect(restored(page)).toBeVisible();
  await expect(nameField(page)).toHaveValue(name);
});

test("the draft of an edit does not overwrite a newer version", async ({ page, request }) => {
  const name = unique("Edited draft");
  const created = await (await api(request).post("/experiments", { name, projectId: env.PROJECTS[0].id, metrics: [], scenarios: [] })).json();
  const open = async () => {
    await openList(page);
    await showInList(page, name);
    await page.getByRole("cell", { name, exact: true }).click();
    await page.getByRole("button", { name: "Edit Experiment" }).click();
  };
  await open();
  await page.getByRole("textbox", { name: "Description of the experiment" }).fill("From the draft");
  await openList(page);
  expect((await api(request).put(`/experiments/${created.id}`, { expectedVersion: 1, hypothesis: "Newer" })).status()).toBe(200);

  await open();
  await expect(restored(page)).toContainText("it is now at version 2, and this draft started from version 1");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByRole("dialog")).toContainText("Someone saved version 2 while you were editing version 1.");
  await page.getByRole("dialog").getByRole("button", { name: "Discard mine, see theirs" }).click();
  await expect(page.getByRole("button", { name: "Edit Experiment" })).toBeVisible();
  expect(await drafts(page)).toEqual([]);
});

test("a metric and a comment being written come back", async ({ page, request }) => {
  const name = unique("Commented draft");
  await api(request).post("/experiments", { name, projectId: env.PROJECTS[0].id, metrics: [], scenarios: [] });
  const openMetric = async () => {
    await newExperiment(page);
    await page.getByRole("button", { name: "Select metrics" }).click();
    await page.getByRole("dialog").getByRole("tab", { name: "Create Metric" }).click();
  };
  await openMetric();
  await page.getByPlaceholder("e.g. Error Rate").fill("Half a metric");
  await openMetric();
  await expect(page.getByPlaceholder("e.g. Error Rate")).toHaveValue("Half a metric");

  const openComment = async () => {
    await openList(page);
    await showInList(page, name);
    await page.getByRole("cell", { name, exact: true }).click();
    return page.getByRole("textbox", { name: "Comment on the experiment" });
  };
  await (await openComment()).fill("Half a comment");
  const box = await openComment();
  await expect(box).toHaveValue("Half a comment");
  await page.locator("#discussion").getByRole("button", { name: "Comment", exact: true }).click();
  await expect(box).toHaveValue("");
  await expect(page.locator("#discussion")).toContainText("Half a comment");
});

test("two tabs: the one whose draft was replaced says so", async ({ page, context }) => {
  await newExperiment(page);
  await nameField(page).fill("First tab");
  await expect.poll(() => drafts(page)).toHaveLength(1);

  // The routes of the fixture belong to its page: this tab only plays the other writer
  const other = await context.newPage();
  await other.goto(`http://127.0.0.1:${env.FRONT_PORT}/variamos_laboratory/robots.txt`);
  await other.evaluate(() => {
    const key = Object.keys(localStorage).find((candidate) => candidate.startsWith("variamos-laboratory:draft:"));
    localStorage.setItem(key!, localStorage.getItem(key!)!.replace("First tab", "Second tab"));
  });
  await expect(page.getByRole("status").filter({ hasText: "This form is also open in another tab." })).toBeVisible();
  await expect(nameField(page)).toHaveValue("First tab");
});

test("a waiting draft is named above the list, resumed or discarded", async ({ page, request }) => {
  const name = unique("Waiting draft");
  await api(request).post("/experiments", { name, projectId: env.PROJECTS[0].id, metrics: [], scenarios: [] });
  await openList(page);
  await showInList(page, name);
  await page.getByRole("cell", { name, exact: true }).click();
  await page.getByRole("button", { name: "Edit Experiment" }).click();
  await page.getByRole("textbox", { name: "Description of the experiment" }).fill("Not saved");
  await newExperiment(page);
  await nameField(page).fill("Unfinished");

  await openList(page);
  const list = page.getByRole("region", { name: "Unsaved drafts" });
  await list.getByRole("listitem").filter({ hasText: `Changes to “${name}”` }).getByRole("button", { name: "Resume" }).click();
  await expect(restored(page)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Description of the experiment" })).toHaveValue("Not saved");

  await openList(page);
  await list.getByRole("listitem").filter({ hasText: "New experiment “Unfinished”" }).getByRole("button", { name: "Resume" }).click();
  await expect(nameField(page)).toHaveValue("Unfinished");

  await openList(page);
  for (let left = 2; left > 0; left--) {
    await list.getByRole("listitem").first().getByRole("button", { name: "Discard" }).click();
    await list.getByRole("alert").getByRole("button", { name: "Discard" }).click();
  }
  await expect(list).toBeHidden();
  expect(await drafts(page)).toEqual([]);
});

test("metrics checked and not applied come back checked", async ({ page }) => {
  await newExperiment(page);
  await nameField(page).fill("Picking metrics");
  await page.getByRole("button", { name: "Select metrics" }).click();
  const card = page.getByRole("dialog").locator(".metric-card").first();
  await card.click();
  await expect(card).toHaveClass(/selected/);

  await newExperiment(page);
  await expect(page.getByText("Metric selection not applied yet")).toBeVisible();
  await page.getByRole("button", { name: "Select metrics" }).click();
  await expect(card).toHaveClass(/selected/);
  await page.getByRole("dialog").getByRole("button", { name: /^Apply/ }).click();
  await expect(page.getByText("Metric selection not applied yet")).toBeHidden();
});

test("labels are typed with their commas and spaces", async ({ page }) => {
  await newExperiment(page);
  const labels = page.getByRole("textbox", { name: "Labels" });
  await labels.pressSequentially("biology, machine learning,");
  await expect(labels).toHaveValue("biology, machine learning,");
  await labels.blur();
  await expect(labels).toHaveValue("biology, machine learning");
});

# VariaMosLaboratory
This project contains the Laboratory module of the VariaMos platform.

The interface of the Laboratory: experiments (creation, versions, lifecycle, sharing, comments), runs with their
dashboard, results (comparison, charts, export, solver benchmark) and reproducibility (packages, persistent
links, runs side by side). It talks to the Laboratory backend (`variamos_ms_laboratory`), to the Administration
module for the session, and to vms_projects for projects and models.

## Deployment

Each merge on `main` builds `jasotov/variamoslaboratory:main` and recreates the service on the production server
(`.github/workflows/deploy.yml`). The addresses of the services are built into the interface, and the `Dockerfile`
holds those of production: without any argument, the image is the production one. The build argument
`VARIAMOS_ORIGIN` gives the address of another platform, for example `http://localhost:8090` for the development
kit. No `.env` file is read, the one written by the workflow included: a change of address is a change of the
`Dockerfile`.
The checklist, with the backend, is `DEPLOYMENT.md` in `variamos_ms_laboratory`.

## Tests

```bash
CI=true npx react-scripts test --watchAll=false   # entities, services and contract (no browser)
```

## Drafts

What is typed in the experiment form, in a new metric and in a comment is kept as a draft in the browser
(`localStorage`), so that a reload, a closed tab or the end of the session loses nothing. Nothing goes to the server:
each save of an experiment there makes a version and notifies the collaborators.

- One draft per account and per object: `variamos-laboratory:draft:v1:<account>:<object>`.
- It is erased once saved or discarded, and 30 days after its last change. Signing out keeps it.
- The draft of an edit keeps the version it started from: saving it over a newer version shows the conflict.
- The list of experiments names the drafts of the account that wait in this browser, to resume or discard them.
- The metrics checked in "Select metrics" and not applied are part of the draft of the experiment.
- A form whose draft is not kept (written over by another tab, or storage full) says so, and the page then stays when
  the session ends.

A new form uses `useOpenedDraft`, `useDraft` and `DraftNotice` (`src/core/drafts/`).

## End-to-end tests

`e2e/` runs the real Laboratory backend on a test PostgreSQL database and the production build of this
interface in Chromium (Playwright). The Administration module and vms_projects are answered by the tests:
the session of two researchers, the projects and one model. The backend clone is expected next to this one
(`../variamos_ms_laboratory`, or `LAB_BACKEND_DIR`); Chromium is `/usr/bin/chromium` (or `E2E_CHROMIUM`).

```bash
cd e2e
npm install
./run.sh                          # database, backend build and migrations, interface build, all tests
./run.sh tests/runs.spec.ts       # extra arguments go to "playwright test"
```

Every pull request to `main` runs these tests (`.github/workflows/e2e.yml`) against the `main` branch of the
service; a run by hand can name another branch or commit of it (`backend_ref`). The walkthrough below stays by hand.

The functional walkthrough plays one long journey through the whole interface: two researchers, from an empty
project to runs, results, exports, a reproduced run, comments, concurrent edits, archive and delete. Each step
names its requirement, and a failed step does not stop the journey. Run it after `./run.sh`, on the same build:

```bash
npx playwright test -c playwright.walkthrough.config.ts
```

The report is `e2e/.work/walkthrough/report.json`, with a screenshot of each step and the exported files next
to it.

The experiment list is sorted by name and paginated: a test that opens its experiment from the list searches
for it first (`showInList` in `e2e/support/fixtures.ts`).

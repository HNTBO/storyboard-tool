---
tags: [guide, typescript, migration, planning]
created: 2026-05-06
description: Step-by-step plan for gradually migrating the Storyboard Tool from JavaScript to TypeScript
---

# TypeScript Migration Plan

## Goal

Migrate the Storyboard Tool from plain JavaScript to TypeScript without stopping normal feature work, without forcing a large rewrite, and without changing the app architecture before the codebase is ready.

The current app is:

- Express server in `server.js`
- Electron main/preload files in `electron/`
- Browser JavaScript in `public/js/`
- Plain HTML in `public/`
- Shared project data stored as JSON files inside each Storyboard Tool project folder

The migration should make project data, storyboard cards, entity cards, API payloads, Electron IPC payloads, and filesystem JSON schemas explicit and type-checked.

## Principles

1. Keep the app runnable after every phase.
2. Add type checking before renaming large files.
3. Define shared domain types before converting implementation code.
4. Convert small boundary modules before converting `server.js`.
5. Validate disk JSON at runtime; TypeScript alone cannot protect old or corrupt project files.
6. Preserve feature parity across Storyboard, Characters, Locations, and Objects whenever shared card behavior is touched.
7. Keep packaging separate from daily development. Use local server plus Electron dev mode for iteration, and package `.exe` builds only at release checkpoints.

## Target End State

At the end of the migration:

- TypeScript is installed and enforced by `npm run typecheck`.
- All maintained application source files are `.ts`.
- Browser scripts are served and built through Vite without adding React.
- Electron files are compiled from `src/electron/**/*.ts`.
- Server files are split from the current large `server.js` into typed modules under `src/server/`.
- Shared domain contracts live under `src/shared/`.
- API request and response types are shared between server, renderer, and local agents such as Openclaw.
- The app exposes a documented local-agent API that can perform the same project mutations as the UI through the same service layer.
- Project JSON files are parsed through runtime validators before the app trusts them.
- CI or local quality checks run type checking before packaging.

## Autonomy Model

The migration should be planned so an agent can keep moving for long stretches without waiting for manual approval.

Default rule:

- Proceed autonomously when checks are objective and reproducible.
- Stop for the user only when the next step needs judgment, credentials, external account access, destructive real project data operations, or acceptance of visible UI changes that cannot be validated confidently through automated screenshots.

The agent can usually test autonomously:

- TypeScript compiler checks
- Node syntax checks
- Unit tests
- API smoke tests against a temporary project folder
- Vite dev server startup
- Express server startup
- Electron dev startup
- Browser checks against localhost
- Screenshot-based checks for page load, blank screens, console errors, and basic layout regressions
- Windows package command completion

The agent should usually ask before:

- Deleting or rewriting real project folders outside a disposable test project
- Publishing, uploading, or distributing packaged builds
- Accepting subjective UI/design changes when screenshots show meaningful visual differences
- Continuing after a migration step exposes ambiguous data shape conflicts in existing project JSON

## Local Agent API Goal

The app should expose an API that Openclaw can use from the Mac Mini over the local network while the app, project data, and media live on the main PC. The important rule is that Openclaw must not write project JSON directly or mount/edit the media folders itself. It should call the same application operations the UI calls, so a change made by Openclaw produces the same resulting data as a change made through the UI.

Target behavior:

- UI actions and Openclaw API actions share the same typed service functions.
- Project mutations are validated before writing to disk.
- File writes still use the app's locking/atomic-write rules.
- Agent operations return structured success/error responses.
- Agent operations are testable against a disposable project folder.
- API contracts are documented well enough that an agent can discover how to create, update, reorder, and inspect app data safely.
- The Openclaw integration includes a companion skill/client that knows how to call the Storyboard Tool API.
- Media path handling stays PC-owned: Openclaw sends commands and metadata over the API; the app resolves and writes files on the PC.

Recommended API shape:

- Keep existing UI API routes where they are already clean and typed.
- Add an explicit `/api/agent/*` namespace for agent-oriented commands when a UI endpoint is too screen-specific.
- Prefer command-style endpoints for multi-step app actions, for example:
  - `POST /api/agent/projects/:projectName/activate`
  - `POST /api/agent/storyboard/cards`
  - `PATCH /api/agent/storyboard/cards/:id`
  - `POST /api/agent/storyboard/cards/reorder`
  - `POST /api/agent/entities/:kind`
  - `PATCH /api/agent/entities/:kind/:id`
  - `POST /api/agent/media/import`
- Include a read endpoint for the agent to inspect current state before mutating it.
- Include a dry-run option for risky commands where practical.
- Include stable error codes, not only human-readable error strings.

Local network security baseline:

- Bind to `127.0.0.1` by default for ordinary app use.
- Provide an explicit LAN mode for the Openclaw setup.
- In LAN mode, bind to a configured host such as `0.0.0.0` or the PC's LAN IP.
- Require an agent API token for all `/api/agent/*` write endpoints in LAN mode.
- Prefer requiring the token for read endpoints too, unless a read-only endpoint is deliberately made public on the trusted LAN.
- Never expose write endpoints on the LAN without authentication.
- Allow CORS only for the Mac Mini/Openclaw origin if browser-based calls are needed. If Openclaw calls from a server-side process, CORS is not the main control; token auth still is.
- Log agent mutations with enough detail to audit what changed.

Network exposure model:

- `127.0.0.1` means only the same computer can call the API.
- LAN access means other devices on the same trusted network can call the API, usually through an address like `192.168.x.x`.
- This project requires LAN access because Openclaw runs on the Mac Mini while the Storyboard Tool and media live on the main PC.
- Internet access means machines outside the trusted network can call the API. That changes the problem from local tooling to public service security.
- If internet access is ever needed, prefer a private VPN, Tailscale-style mesh network, or authenticated tunnel over opening a raw port on the router.
- A public API would require TLS, strong authentication, authorization, rate limiting, audit logs, request size limits, careful file upload handling, and a plan for abuse or accidental destructive calls.

Out of scope:

- Public internet hosting.
- VPS deployment.
- Cloud multi-user access.
- Opening the API to unauthenticated clients outside the trusted local environment.

## Phase 0: Baseline and Safety Net

Purpose: make sure the current JavaScript app has a known-good state before TypeScript is introduced.

Steps:

1. Record the current development workflow.
   - `npm run dev` starts the Express server with watch mode.
   - `npm run electron:dev` opens the Electron app in development mode.
   - `npm run electron:build:win` packages Windows artifacts.

2. Add or confirm a simple quality-check script.
   - Current repo does not have `test`, `lint`, or `typecheck` scripts.
   - Before the migration, add a lightweight `check` script that can be expanded later.
   - Initial acceptable check can be:

   ```json
   {
     "scripts": {
       "check": "node --check server.js && node --check electron/main.js && node --check electron/preload.js"
     }
   }
   ```

3. Manually verify the critical flows before making type-system changes.
   - Open or create a project in Electron.
   - Load Storyboard.
   - Load Characters.
   - Load Locations.
   - Load Objects.
   - Switch projects.
   - Create a new project.
   - Open a shot or entity detail page.

4. Capture current runtime assumptions.
   - Project folders contain `storyboard-data.json`.
   - Project folders should contain `characters-data.json`, `locations-data.json`, `objects-data.json`, and `shares.json`.
   - Media and generated files live in project-relative folders such as `shots/`, `assets/images/`, and `assets/videos/`.

Exit criteria:

- The existing app runs locally.
- The current Electron dev path is understood.
- A basic syntax check exists.
- No TypeScript files have been introduced yet.

## Phase 1: Install TypeScript Without Changing Runtime Code

Purpose: add the TypeScript compiler as a checker while keeping the app JavaScript-first.

Steps:

1. Install TypeScript and Node/Express types.

   ```powershell
   npm install --save-dev typescript @types/node @types/express
   ```

2. Create `tsconfig.json`.

   Recommended first version:

   ```json
   {
     "compilerOptions": {
       "target": "ES2022",
       "module": "CommonJS",
       "moduleResolution": "Node",
       "allowJs": true,
       "checkJs": false,
       "noEmit": true,
       "strict": false,
       "esModuleInterop": true,
       "forceConsistentCasingInFileNames": true,
       "skipLibCheck": true,
       "types": ["node"]
     },
     "include": [
       "server.js",
       "middleware/**/*.js",
       "electron/**/*.js",
       "public/js/**/*.js",
       "src/**/*.ts",
       "types/**/*.d.ts"
     ],
     "exclude": [
       "node_modules",
       "dist-electron",
       "public/js/sortable.min.js",
       "public/js/*.sync-conflict-*.js"
     ]
   }
   ```

3. Add scripts.

   ```json
   {
     "scripts": {
       "typecheck": "tsc --noEmit",
       "check": "npm run typecheck"
     }
   }
   ```

4. Run `npm run typecheck`.
   - At this phase it should not inspect JavaScript deeply because `checkJs` is still `false`.
   - Fix only configuration problems.

Exit criteria:

- `npm run typecheck` runs successfully.
- The app still starts with `npm run dev`.
- Electron still starts with `npm run electron:dev`.

## Phase 2: Define Shared Domain Types

Purpose: make the project model explicit before changing code.

Add a new shared type area:

```text
src/
  shared/
    domain.ts
    api-types.ts
    electron-types.ts
```

Start with the domain objects the app already depends on.

Suggested first contracts:

```ts
export type ProjectName = string;
export type EntityKind = "characters" | "locations" | "objects";

export interface StoryboardProject {
  name: ProjectName;
  projectsDir: string;
  projectDir: string;
}

export interface ProjectsConfigFile {
  defaultProjectsDir?: string;
  lastUsedProject?: ProjectName;
  projects?: Record<ProjectName, string>;
}

export interface DesktopConfigFile {
  projectsDir?: string;
  activeProject?: ProjectName;
}

export interface StoryboardData {
  version: number;
  gridConfig: GridConfig;
  cards: StoryboardCard[];
}

export interface GridConfig {
  columns: number;
  layout: "fixed" | "responsive" | string;
  totalSlots: number;
}

export interface StoryboardCard {
  id: string;
  position?: number;
  title?: string;
  folderName?: string;
  thumbnail?: string | null;
  status?: string;
  [key: string]: unknown;
}

export interface EntityCollection<TItem extends EntityCard = EntityCard> {
  version: number;
  items: TItem[];
}

export interface EntityCard {
  id: string;
  name?: string;
  title?: string;
  thumbnail?: string | null;
  position?: number;
  [key: string]: unknown;
}

export interface SharesFile {
  shares: ShareLink[];
}

export interface ShareLink {
  token: string;
  createdAt?: string;
  expiresAt?: string | null;
  readOnly?: boolean;
  [key: string]: unknown;
}
```

Then define API contracts in `src/shared/api-types.ts`:

```ts
import type {
  EntityCollection,
  EntityKind,
  ProjectName,
  StoryboardData
} from "./domain";

export interface ProjectsResponse {
  projects: ProjectName[];
  active: ProjectName;
}

export interface CreateProjectRequest {
  name: string;
  initialSlots?: number;
}

export interface CreateProjectResponse {
  success: boolean;
  project: ProjectName;
}

export interface SwitchProjectRequest {
  name: ProjectName;
}

export interface RenameProjectRequest {
  newName: string;
}

export interface RenameProjectResponse {
  success: boolean;
  oldName: ProjectName;
  newName: ProjectName;
}

export interface StoryboardResponse extends StoryboardData {}

export interface EntityCollectionResponse extends EntityCollection {}

export interface ApiErrorResponse {
  error: string;
}

export interface EntityRouteParams {
  kind: EntityKind;
  id?: string;
}
```

Define Electron IPC contracts in `src/shared/electron-types.ts`:

```ts
export interface GetProjectsDirResult {
  projectsDir: string | null;
  activeProject: string | null;
}

export interface ChooseProjectResult {
  success?: boolean;
  projectsDir?: string;
  activeProject?: string;
  projectDir?: string;
  error?: string;
}

export interface CreateStoryboardProjectOptions {
  name: string;
  initialSlots?: number;
}
```

Exit criteria:

- Shared type files compile.
- No runtime files depend on them yet.
- The first definition of "project" is documented in code.

## Phase 3: Add Runtime Validators for Project JSON

Purpose: make JSON files safe to load before relying on types.

TypeScript only checks source code. It does not verify files like `storyboard-data.json`. The app needs runtime validation at file boundaries.

Recommended implementation:

1. Add a validation library.

   ```powershell
   npm install zod
   ```

2. Create:

   ```text
   src/
     shared/
       schemas.ts
   ```

3. Define schemas that match the domain types.
   - `StoryboardDataSchema`
   - `EntityCollectionSchema`
   - `SharesFileSchema`
   - `DesktopConfigFileSchema`
   - `ProjectsConfigFileSchema`

4. Add parse helpers.

   ```ts
   export function parseStoryboardData(input: unknown): StoryboardData {
     return StoryboardDataSchema.parse(input);
   }
   ```

5. Do not rewrite every file read yet.
   - First create schemas and tests/checks.
   - Then replace file reads one module at a time in later phases.

Exit criteria:

- Project JSON schemas exist.
- Schemas compile.
- Invalid JSON can produce clear validation errors.

## Phase 4: Type-Check JavaScript With JSDoc

Purpose: get useful type checking before moving files.

Steps:

1. Keep `allowJs: true`.
2. Turn on `checkJs` only for selected files using `// @ts-check`.
3. Start with the smallest boundary file: `public/js/api.js`.
4. Import shared types into JSDoc comments.

Example:

```js
// @ts-check

/** @typedef {import("../../src/shared/api-types").ProjectsResponse} ProjectsResponse */

const API = {
  /**
   * @returns {Promise<ProjectsResponse>}
   */
  async getProjects() {
    const response = await fetch('/api/projects');
    if (!response.ok) {
      throw new Error('Failed to fetch projects');
    }
    return response.json();
  }
};
```

Recommended file order:

1. `public/js/api.js`
2. `electron/preload.js`
3. `middleware/clerk-auth.js`
4. `electron/main.js`
5. `public/js/storyboard.js`
6. `public/js/characters.js`
7. `public/js/locations.js`
8. `public/js/objects.js`
9. Detail pages:
   - `public/js/storyboard-detail.js`
   - `public/js/character-detail.js`
   - `public/js/location-detail.js`
   - `public/js/object-detail.js`
10. `server.js`

Exit criteria:

- At least `public/js/api.js` is checked with `// @ts-check`.
- Type errors found by the checker are fixed or documented.
- No build step is required yet.

## Phase 5: Type API Boundaries

Purpose: make client/server/agent contracts explicit before moving implementation files.

Steps:

1. Add typed JSDoc return values to every function in `public/js/api.js`.
2. Add typed request bodies and response shapes for:
   - Projects
   - Storyboard
   - Shots
   - Characters
   - Locations
   - Objects
   - Shares
   - Snapshots
   - Media
3. Add typed request and response shapes for local-agent API commands.
4. Add matching route response comments in `server.js`.
5. For repeated fetch error handling, introduce a typed helper.

Example target shape:

```js
/**
 * @template T
 * @param {Response} response
 * @param {string} fallbackMessage
 * @returns {Promise<T>}
 */
async function parseApiResponse(response, fallbackMessage) {
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || fallbackMessage);
  }
  return response.json();
}
```

Exit criteria:

- Renderer API calls have declared response types.
- Project-related API routes have matching request and response types.
- Local-agent API contracts are represented in `src/shared/api-types.ts`.
- The app still uses plain browser scripts.

## Phase 5A: Design the Openclaw Agent API

Purpose: define how Openclaw can safely use the app over API and produce the same data results as the UI.

Steps:

1. Inventory current UI actions.
   - project create/switch/rename/delete
   - storyboard load/save/reorder
   - shot create/update/delete
   - character/location/object create/update/delete/reorder
   - media import/upload/resolve
   - shares and snapshots if they remain active features

2. Group actions into service-level commands.
   - The agent API should call service functions, not duplicate route logic.
   - The UI API should call the same service functions.

3. Define agent request/response types.

   ```ts
   export interface AgentCommandResponse<TData = unknown> {
     ok: boolean;
     data?: TData;
     error?: {
       code: string;
       message: string;
       details?: unknown;
     };
   }

   export interface AgentMutationMetadata {
     source: "ui" | "openclaw" | "test";
     requestId?: string;
     dryRun?: boolean;
   }
   ```

4. Choose the first supported agent endpoints.
   - Start with read-only inspection.
   - Then add one safe mutation flow.
   - Expand only after tests prove parity with the UI.

5. Add authentication and binding rules.
   - Default: listen only on `127.0.0.1`.
   - LAN mode: required for this setup because Openclaw runs on the Mac Mini.
   - LAN mode must require explicit configuration and an API token.
   - Do not enable unauthenticated write endpoints on the local network.

6. Define the Openclaw skill/client deliverable.
   - The migration should produce the skill or tool wrapper Openclaw will use.
   - The skill should keep API base URL and token in local configuration, not hard-code them.
   - The skill should expose high-level operations, not raw JSON file editing.
   - The skill should explain how to inspect current project state before mutation.
   - The skill should include examples for prompting workflows, such as creating or updating shot prompts from Openclaw.

7. Document the API for agent use.
   - Endpoint
   - Method
   - Request body
   - Response body
   - Example
   - Equivalent UI action
   - Data files affected
   - Required Openclaw skill command/helper

Testing before moving on:

- Unit-test agent command handlers with disposable project data.
- For each supported command, compare UI-route output and agent-route output against the same initial fixture.
- Verify invalid payloads fail with stable error codes.
- Verify write commands require an API token when LAN mode is enabled.
- Verify the server binds only to `127.0.0.1` unless LAN mode is explicitly enabled.
- Verify LAN mode is reachable from another device or from a local network simulation.
- Verify the Openclaw skill/client can call at least one read endpoint and one mutation endpoint against a disposable project.

Exit criteria:

- The first Openclaw-facing API contract is documented.
- Agent routes call the same service layer as UI routes.
- At least one read flow and one mutation flow are tested.
- LAN exposure is implemented as an explicit authenticated mode.
- The Openclaw skill/client has an initial implementation or complete scaffold tied to the documented API.

## Phase 6: Type Electron IPC

Purpose: prevent drift between `electron/main.js`, `electron/preload.js`, and renderer usage.

Steps:

1. Define preload API types in `src/shared/electron-types.ts`.
2. Add a browser global declaration:

   ```text
   types/
     electron-api.d.ts
   ```

3. Declare `window.electronAPI`.

   ```ts
   import type {
     ChooseProjectResult,
     CreateStoryboardProjectOptions,
     GetProjectsDirResult
   } from "../src/shared/electron-types";

   declare global {
     interface Window {
       electronAPI?: {
         isElectron: boolean;
         getProjectsDir(): Promise<GetProjectsDirResult>;
         chooseProjectsDir(): Promise<ChooseProjectResult>;
         createStoryboardProject(
           options: CreateStoryboardProjectOptions
         ): Promise<ChooseProjectResult>;
       };
     }
   }

   export {};
   ```

4. Add `// @ts-check` to `electron/preload.js`.
5. Add JSDoc return types to IPC handlers in `electron/main.js`.
6. Confirm renderer code that uses `window.electronAPI` type-checks.

Exit criteria:

- IPC channel payloads are typed.
- Renderer code no longer treats Electron integration as `any`.

## Phase 7: Introduce a Build Step for TypeScript Modules

Purpose: prepare for real `.ts` files without forcing all browser code through a bundler yet.

Recommended approach:

1. Use TypeScript for Node/Electron first.
2. Keep browser files as checked JavaScript until a renderer build decision is made.
3. Add a separate compile config:

   ```text
   tsconfig.json
   tsconfig.build.json
   ```

4. `tsconfig.json` remains for checking.
5. `tsconfig.build.json` emits Node/Electron code into `dist/`.

Example `tsconfig.build.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "noEmit": false,
    "outDir": "dist",
    "rootDir": "."
  },
  "include": [
    "src/**/*.ts"
  ]
}
```

6. Add scripts:

```json
{
  "scripts": {
    "build:ts": "tsc -p tsconfig.build.json",
    "typecheck": "tsc --noEmit",
    "check": "npm run typecheck"
  }
}
```

Exit criteria:

- `.ts` files can be emitted to `dist/`.
- Existing runtime remains unchanged.
- No Electron packaging changes yet.

## Phase 8: Extract Server Modules Before Renaming `server.js`

Purpose: reduce risk before converting the largest file.

The current `server.js` is large and owns many responsibilities. Convert it by extraction, not by renaming it immediately.

Suggested module split:

```text
src/
  server/
    config.ts
    paths.ts
    project-service.ts
    json-store.ts
    storyboard-service.ts
    entity-service.ts
    share-service.ts
    snapshot-service.ts
    media-service.ts
    routes/
      projects.ts
      storyboard.ts
      entities.ts
      shares.ts
      snapshots.ts
      media.ts
```

Migration order:

1. Extract pure helpers first.
   - `slugifyForFolder`
   - path resolution helpers
   - safe project path guards
   - JSON read/write helpers

2. Extract project service.
   - list projects
   - create project
   - delete project
   - rename project
   - switch active project

3. Extract typed JSON store.
   - read JSON
   - write JSON
   - atomic writes if needed
   - schema validation

4. Extract storyboard service.
   - read storyboard
   - save storyboard
   - create shot
   - update shot
   - migrate shot folders

5. Extract entity service.
   - shared logic for Characters, Locations, Objects
   - enforce UX consistency when card behavior changes

6. Extract media service.
   - upload handling
   - resolve media paths
   - metadata
   - asset pool migration

7. Extract route modules last.
   - route files become thin Express wiring around typed services.

During this phase, `server.js` can stay as the entry file and require compiled modules from `dist/` only after the build path is ready. If that creates too much friction, keep extracted files as `.js` with `// @ts-check` first, then rename each extracted module to `.ts`.

Exit criteria:

- `server.js` is smaller.
- New service modules have type coverage.
- Project JSON reads go through validators.
- Existing API routes still behave the same.

## Phase 9: Convert Electron Main and Preload to TypeScript

Purpose: convert the desktop shell after IPC types are already stable.

Steps:

1. Rename:
   - `electron/main.js` to `src/electron/main.ts`
   - `electron/preload.js` to `src/electron/preload.ts`

2. Compile them into an output folder such as:

   ```text
   dist/electron/main.js
   dist/electron/preload.js
   ```

3. Update `package.json`:

   ```json
   {
     "main": "dist/electron/main.js"
   }
   ```

4. Update Electron path references.
   - Be careful with paths that currently depend on `__dirname`.
   - In development, the server source may be at repo root.
   - In packaged mode, files may be under `process.resourcesPath`.

5. Update `electron-builder` files list.

   ```json
   {
     "build": {
       "files": [
         "dist/electron/**/*",
         "electron/welcome.html",
         "electron/icons/**/*",
         "public/**/*",
         "server.js",
         "middleware/**/*",
         "package.json",
         "node_modules/**/*"
       ]
     }
   }
   ```

6. Verify:
   - `npm run build:ts`
   - `npm run electron:dev`
   - Windows package build at a checkpoint

Exit criteria:

- Electron entry and preload compile from TypeScript.
- Dev Electron still opens.
- Packaged Electron still starts and finds the server.

## Phase 10: Convert Server Entry to TypeScript

Purpose: move the backend runtime fully to typed source.

Steps:

1. Rename the server entry only after most services are already typed.
   - `server.js` to `src/server/main.ts`

2. Compile to:

   ```text
   dist/server/main.js
   ```

3. Update scripts:

   ```json
   {
     "scripts": {
       "start": "node -r dotenv/config dist/server/main.js",
       "dev": "npm run build:ts -- --watch",
       "server:dev": "node -r dotenv/config dist/server/main.js"
     }
   }
   ```

4. Consider using a dev runner to avoid manual build/watch complexity.
   - Conservative option: `tsx`

   ```powershell
   npm install --save-dev tsx
   ```

   Then:

   ```json
   {
     "scripts": {
       "dev": "tsx watch -r dotenv/config src/server/main.ts"
     }
   }
   ```

5. Update Electron server startup.
   - In dev, Electron should spawn the TypeScript dev server or `tsx`.
   - In packaged mode, Electron should spawn compiled `dist/server/main.js`.

6. Update `electron-builder` files:

   ```json
   {
     "build": {
       "files": [
         "dist/**/*",
         "public/**/*",
         "electron/welcome.html",
         "electron/icons/**/*",
         "package.json",
         "node_modules/**/*"
       ]
     }
   }
   ```

Exit criteria:

- Server runs from compiled TypeScript or `tsx` in development.
- Electron packaged app starts the compiled server.
- Root `server.js` is removed only when no script references it.

## Phase 11: Adopt Vite for the Renderer

Purpose: migrate browser JavaScript to TypeScript with a modern dev server and build pipeline, without introducing React.

This app does not need React to use TypeScript. The renderer can stay plain DOM code.

Decision:

- Use Vite.
- Do not add React as part of this migration.
- Keep the renderer as plain TypeScript, HTML, CSS, and DOM APIs.
- Use Vite for local development, TypeScript transpilation, module loading, static asset handling, and production renderer builds.

Steps:

1. Install Vite.

   ```powershell
   npm install --save-dev vite
   ```

2. Create a renderer source tree.

   ```text
   src/
     renderer/
       api.ts
       auth.ts
       auth-fetch.ts
       storyboard.ts
       storyboard-detail.ts
       characters.ts
       character-detail.ts
       locations.ts
       location-detail.ts
       objects.ts
       object-detail.ts
   ```

3. Decide where HTML lives.
   - Conservative option: keep existing HTML files in `public/` initially and update script tags gradually.
   - Cleaner final option: move page HTML into a Vite app structure where each HTML file imports its TypeScript entry module directly.

4. Add a `vite.config.ts`.
   - Configure multiple HTML entry points if the app keeps separate pages.
   - Configure output so Electron and Express can serve the built renderer files.
   - Avoid React plugins.

5. Add scripts.

   ```json
   {
     "scripts": {
       "renderer:dev": "vite --host 127.0.0.1",
       "renderer:build": "vite build",
       "renderer:preview": "vite preview --host 127.0.0.1"
     }
   }
   ```

6. Adjust Electron development behavior.
   - In renderer dev mode, Electron should load the Vite dev URL.
   - In packaged mode, Electron should load the built renderer output.
   - The Express API server can continue running separately during this transition.

7. Adjust Express static serving.
   - During local browser development, Vite serves the renderer and proxies API calls to Express.
   - In production/server mode, Express can serve Vite's built output.

8. Add Vite proxy configuration for API calls.

   Example:

   ```ts
   export default defineConfig({
     server: {
       host: "127.0.0.1",
       port: 5173,
       proxy: {
         "/api": "http://127.0.0.1:3765",
         "/share": "http://127.0.0.1:3765"
       }
     }
   });
   ```

9. Convert one renderer entry first.
   - Start with a low-risk page or shared utility.
   - Keep other pages working through the old scripts until their turn.

10. Remove generated or old renderer JavaScript only after the Vite entry is the source of truth.

Testing before moving on:

- `npm run renderer:dev` starts.
- `npm run renderer:build` succeeds.
- `npm run renderer:preview` serves the built output.
- API calls from Vite dev pages reach Express through the proxy.
- Electron dev can load the Vite renderer URL.
- A production-like run can load built renderer assets.

Exit criteria:

- Vite is the chosen renderer build tool.
- No React dependency is added.
- At least one page can run from a TypeScript renderer entry.
- The old and new renderer paths are not both edited for the same behavior.

## Phase 12: Convert Renderer Shared Utilities

Purpose: convert low-risk frontend modules before page scripts.

Recommended order:

1. `public/js/api.js` to `src/renderer/api.ts`
2. `public/js/auth-fetch.js` to `src/renderer/auth-fetch.ts`
3. `public/js/auth.js` to `src/renderer/auth.ts`

Important:

- `sortable.min.js` is a vendor file. Do not convert it.
- Add a small declaration file for Sortable instead.

Example:

```text
types/
  sortable.d.ts
```

Exit criteria:

- Shared renderer utilities compile.
- Existing pages still call the same API helper or are updated to import the new one consistently.

## Phase 13: Convert Card-Based Views Together

Purpose: respect the repo rule that card-based behavior must stay consistent across entity views.

Do not convert Storyboard drag/reposition logic in isolation without planning Characters, Locations, and Objects.

Recommended subphases:

1. Identify common card behavior.
   - rendering
   - selection
   - drag/reposition
   - thumbnail handling
   - empty states
   - read-only mode behavior

2. Create shared renderer types.

   ```ts
   export interface CardViewModel {
     id: string;
     title: string;
     thumbnail: string | null;
     position: number;
     href: string;
     kind: "storyboard" | "characters" | "locations" | "objects";
   }
   ```

3. Convert `characters.js`, `locations.js`, and `objects.js` as a group because they are structurally similar.

4. Convert `storyboard.js` after shared entity behavior is clear.

5. Keep detail pages for the next phase unless shared types force small changes.

Exit criteria:

- Characters, Locations, and Objects have equivalent typed card behavior.
- Storyboard card behavior remains compatible.
- TypeScript changes do not create feature imbalance across card views.

## Phase 14: Convert Detail Pages

Purpose: migrate detail pages after list/card contracts are stable.

Recommended order:

1. `character-detail.js`
2. `location-detail.js`
3. `object-detail.js`
4. `storyboard-detail.js`

Reason:

- Entity detail pages are likely more similar to each other.
- Storyboard detail usually has more media, prompt, notes, and shot-specific behavior.

Steps:

1. Define typed detail payloads.
2. Convert repeated DOM helpers.
3. Type file upload and media metadata responses.
4. Verify navigation from list to detail and back.

Exit criteria:

- All maintained renderer page scripts are TypeScript source files.
- Detail pages compile.
- Upload and media flows still work.

## Phase 15: Tighten TypeScript Strictness

Purpose: move from "TypeScript is present" to "TypeScript is protecting us."

Do this gradually. Do not turn on every strict flag at once.

Suggested order:

1. `"noImplicitAny": true`
2. `"strictNullChecks": true`
3. `"noImplicitReturns": true`
4. `"noFallthroughCasesInSwitch": true`
5. `"noUncheckedIndexedAccess": true`
6. `"exactOptionalPropertyTypes": true`
7. `"strict": true`

Each flag should be its own commit or task.

Exit criteria:

- `npm run typecheck` passes with strict mode.
- Any intentional loose data is represented as `unknown` and validated before use.
- `any` usage is rare, local, and documented.

## Phase 16: Add Focused Tests Around Typed Boundaries

Purpose: protect the migration from regressions.

Recommended test targets:

1. Project name sanitization.
2. Project folder validation.
3. JSON schema parsing.
4. API response helpers.
5. Entity collection read/write.
6. Storyboard card migration behavior.
7. Safe path guards that prevent escaping the project root.

Suggested tooling:

```powershell
npm install --save-dev vitest
```

Suggested scripts:

```json
{
  "scripts": {
    "test": "vitest run",
    "check": "npm run typecheck && npm test"
  }
}
```

Exit criteria:

- Core type/runtime boundary helpers have tests.
- `npm run check` includes typecheck and tests.

## Phase 17: Update Packaging and Documentation

Purpose: make all operational paths use the migrated source.

Steps:

1. Update `README.md`.
   - Development server command.
   - Electron development command.
   - Typecheck command.
   - Build/package command.

2. Update `docs/guides/electron-desktop-app.md`.
   - Explain TypeScript build outputs.
   - Explain dev server vs packaged `.exe`.

3. Update Electron Builder config.
   - Include compiled files.
   - Exclude TypeScript source if desired.
   - Confirm `welcome.html`, icons, public assets, and server output are packaged.

4. Update local-agent API documentation.
   - Explain localhost vs LAN mode.
   - Explain the agent API token.
   - Include Openclaw-oriented examples.
   - Document which API actions are equivalent to which UI actions.

5. Update Openclaw skill/client documentation.
   - Installation location on the Mac Mini.
   - Required environment variables or local config file.
   - API base URL format, for example `http://<pc-lan-ip>:3765`.
   - Token setup and rotation.
   - Smoke-test command against the PC-hosted app.

Exit criteria:

- Local development docs match reality.
- Electron package still works.
- Local-agent API docs match the implemented routes.
- Openclaw skill/client docs are sufficient to configure the Mac Mini.

## Phase 18: Remove Legacy JavaScript Entry Points

Purpose: finish the migration cleanly.

Steps:

1. Confirm no scripts reference old files.

   ```powershell
   rg "server\\.js|electron/main\\.js|electron/preload\\.js|public/js/api\\.js"
   ```

2. Remove old generated or hand-maintained JavaScript only after compiled replacements are in use.

3. Add generated output folders to `.gitignore` if they should not be committed.

4. If `public/js/` contains generated files, add a clear header to generated output or move output to a clearer folder.

5. Remove obsolete JSDoc-only declarations that are now represented by TypeScript source.

Exit criteria:

- Source of truth is TypeScript.
- Old JavaScript source files are gone or explicitly generated.
- The repo no longer has two competing versions of the same app logic.

## Phase 19: Final Verification Matrix

Purpose: prove the migration is complete.

Run:

```powershell
npm run check
npm run dev
npm run electron:dev
npm run electron:build:win
```

Manually verify:

- Create a new project.
- Open an existing project.
- Switch active project.
- Rename a project.
- Delete a non-active project.
- Load Storyboard.
- Reposition Storyboard cards.
- Load Characters and verify equivalent card behavior.
- Load Locations and verify equivalent card behavior.
- Load Objects and verify equivalent card behavior.
- Open all detail pages.
- Upload media.
- Resolve media paths.
- Create and load share links.
- Create and restore snapshots if that flow is currently active.
- Start from packaged Windows artifact and open a project.

Exit criteria:

- All checks pass.
- Electron packaged artifact works.
- Local-agent API behavior is documented and tested.
- TypeScript is the source language for maintained app code.

## Phase Gate Matrix

Use this matrix during the migration. A phase is not complete until its checks pass or the remaining risk is explicitly documented.

| Phase | Required testing before moving on | Can agent test autonomously? | User intervention required? |
|-------|-----------------------------------|------------------------------|-----------------------------|
| Phase 0: Baseline and Safety Net | Run the existing app, open Electron dev mode, verify Storyboard/Characters/Locations/Objects load, create or open a disposable project, switch project, open a detail page. | Mostly. The agent can start servers and use browser/Electron smoke checks if the app has a usable disposable project path. | Only if no valid project folder exists or the app opens native dialogs that cannot be completed automatically. |
| Phase 1: Install TypeScript | Run `npm install`, `npm run typecheck`, `npm run dev`, and `npm run electron:dev`. Confirm no runtime behavior changed. | Yes. | No, unless dependency installation fails because of network/auth/environment issues. |
| Phase 2: Shared Domain Types | Run `npm run typecheck`. Review exported type names against current data files and API responses. | Yes for compiler checks. Mostly for shape comparison by reading local JSON and routes. | Only if existing data reveals ambiguous business meaning, such as two competing definitions of project identity. |
| Phase 3: Runtime Validators | Run schema unit tests against valid fixtures, invalid fixtures, and existing disposable project JSON. Confirm validation errors are readable. | Yes, using test fixtures and disposable project copies. | Only if real project files fail validation and need a product decision: migrate, tolerate legacy shape, or reject. |
| Phase 4: JSDoc Type-Checked JavaScript | Run `npm run typecheck`, `npm run dev`, browser smoke tests for touched pages, and Electron dev smoke tests if Electron files were touched. | Yes. | No, unless a discovered type error exposes unclear intended behavior. |
| Phase 5: API Boundaries | Run `npm run typecheck`, API smoke tests for touched endpoints, agent API contract checks, and browser smoke tests for pages that call those endpoints. | Yes. The agent can create a temporary project folder and call local endpoints. | Only for destructive operations against real projects. Test deletes/renames must use disposable projects. |
| Phase 5A: Openclaw Agent API | Run command-handler tests, route smoke tests, UI-vs-agent parity tests against the same fixture, invalid-payload tests, API-token checks, host-binding checks, and Openclaw skill/client smoke tests. | Mostly. The agent can test local and LAN-mode configuration locally, and can scaffold or implement the Openclaw skill/client once its expected format is known. | Required if Openclaw itself must be connected from the Mac Mini for an end-to-end LAN test, if firewall prompts need manual approval, or if deciding which commands should be exposed first. |
| Phase 6: Electron IPC | Run `npm run typecheck`, `npm run electron:dev`, verify welcome/open-project/create-project flows, and verify renderer access to `window.electronAPI`. | Partly. The agent can test Electron startup and renderer IPC, but native folder picker dialogs may be hard to automate. | Required if a native dialog blocks automation or if choosing a real project folder is necessary. |
| Phase 7: TypeScript Build Step | Run `npm run build:ts`, `npm run typecheck`, and confirm existing runtime commands still use the intended files. | Yes. | No. |
| Phase 8: Extract Server Modules | Run `npm run typecheck`, unit tests for extracted helpers/services, API smoke tests for each moved route group, and browser checks for impacted flows. | Yes, if disposable test project data is available. | Only if existing real project data has edge cases not represented by fixtures and needs a policy decision. |
| Phase 9: Electron Main/Preload TypeScript | Run `npm run build:ts`, `npm run electron:dev`, confirm server spawn, preload availability, welcome screen, app launch into a project, and at least one Windows package build at checkpoint. | Partly. Dev Electron can be tested autonomously. Package build command can run autonomously. Confirming installer/portable artifact launch may require manual help if automation cannot open it cleanly. | Possibly for packaged artifact acceptance and native file dialog flows. |
| Phase 10: Server Entry TypeScript | Run server dev command, compiled server command, `npm run typecheck`, API smoke tests, agent API smoke tests, and Electron dev startup. | Mostly. | Required only if native Electron behavior cannot be automated. |
| Phase 11: Vite Renderer | Run Vite dev, Vite build, Vite preview, API proxy checks, browser page-load checks, Electron dev loading Vite URL, and production-like built renderer load. | Yes for local dev/build/preview/browser checks. Mostly for Electron. | Only if visual diffs need subjective acceptance or native Electron behavior cannot be automated. |
| Phase 12: Renderer Shared Utilities | Run Vite build, typecheck, API helper tests, and smoke-test all pages that depend on shared utilities. | Yes. | No, unless authentication with a real external Clerk session is needed. |
| Phase 13: Card-Based Views | Run Vite build, typecheck, screenshot checks for Storyboard/Characters/Locations/Objects, drag/reposition tests for all card views, read-only checks where applicable. | Mostly. Browser automation can validate core behavior. | Required for subjective UI acceptance if screenshots reveal visual changes, and for any manual drag behavior automation cannot prove. |
| Phase 14: Detail Pages | Run Vite build, typecheck, open every detail page, edit/save representative fields, upload media into a disposable project, verify navigation back to list pages. | Mostly. Uploads can use generated disposable files. | Required only if real media/project examples are needed for confidence beyond disposable fixtures. |
| Phase 15: Strictness | Run `npm run typecheck`, tests, and targeted smoke checks for files changed to satisfy stricter flags. | Yes. | Only if strictness exposes uncertain domain rules. |
| Phase 16: Focused Tests | Run `npm test`, `npm run check`, coverage or test inventory review if added, and make sure tests fail for known-bad fixtures. | Yes. | No. |
| Phase 17: Packaging and Docs | Run `npm run check`, Vite build, server build, Electron package build, local-agent API doc examples, Openclaw skill/client smoke-test docs, and verify documented commands. | Mostly. Local package builds and doc-example checks can be attempted autonomously. | Required for publishing or distributing package artifacts, and for final Mac Mini configuration if it cannot be accessed from this workspace. |
| Phase 18: Remove Legacy JavaScript | Run `rg` for removed entry points, `npm run check`, Vite build, Electron dev, server dev, and package build. | Yes. | No, unless there is uncertainty about whether generated files should be committed. |
| Phase 19: Final Verification | Run the full verification matrix: checks, dev server, Electron dev, Vite preview, package build, disposable project CRUD, LAN-mode API checks, Openclaw skill/client checks, agent API parity checks, card behavior across all views, detail pages, media, shares, snapshots if active. | Mostly. The agent can run objective local checks and browser automation. | Required for final human acceptance, Openclaw live integration from the Mac Mini, firewall/network approval if needed, and any real-project destructive validation. |

## Long-Run Operating Plan

For the longest practical autonomous migration run, use this working pattern:

1. Work in small commits or clearly separable work chunks.
2. Keep a disposable project folder for automated testing.
3. Prefer adding tests before large refactors when a helper or data boundary is being extracted.
4. After each phase, run the phase gate checks from the matrix.
5. Continue automatically when all checks pass and no user-only decision is listed.
6. Stop and ask only when the matrix says user intervention is required.

Recommended autonomous checkpoints:

1. Stop after Phase 2 if the first shared domain model exposes ambiguous project concepts.
2. Stop after Phase 3 if existing project JSON does not fit the schemas.
3. Stop after Phase 6 if native Electron project selection cannot be automated.
4. Stop after Phase 11 if the Vite integration creates visible routing/layout changes.
5. Stop after Phase 13 for acceptance if card behavior screenshots or drag tests differ from the current app.
6. Stop after Phase 17 before distributing builds.
7. Stop at Phase 19 for final acceptance.

## Recommended Migration Timeline

Suggested work packages:

1. Foundation
   - Phase 0
   - Phase 1
   - Phase 2

2. Runtime safety
   - Phase 3
   - Phase 5
   - Phase 5A
   - Phase 6

3. Backend cleanup
   - Phase 8
   - Phase 10

4. Electron migration
   - Phase 9

5. Renderer migration
   - Phase 11
   - Phase 12
   - Phase 13
   - Phase 14

6. Hardening
   - Phase 15
   - Phase 16
   - Phase 17
   - Phase 18
   - Phase 19

## First Practical Step

The first implementation task should be small:

1. Install TypeScript and type packages.
2. Add `tsconfig.json`.
3. Add `npm run typecheck`.
4. Add `src/shared/domain.ts`.
5. Define the first project and storyboard types.
6. Run `npm run typecheck`.
7. Start the app and verify that nothing about runtime behavior changed.

This creates value immediately without committing the project to a risky rewrite.

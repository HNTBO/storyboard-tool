---
tags: [guide, dependencies, security, npm]
created: 2026-05-06
description: Dependency vulnerability remediation plan for the Storyboard Tool
---

# Dependency Security Remediation

## Policy

Do not leave `npm audit` findings unresolved indefinitely. Also do not run `npm audit fix --force` as a routine cleanup step, because it can combine unrelated major upgrades and make regressions hard to isolate.

Handle dependency security work in small passes with checks after each pass.

## Pass 1: Safe Audit Fix

Run the non-forcing fix:

```powershell
npm audit fix
```

Expected scope:

- compatible patch/minor updates
- direct runtime fixes such as `@clerk/express` and `multer` if npm can update them without a major bump
- transitive parser, glob, route, and querystring fixes where npm can resolve them safely

Verification:

```powershell
npm run check
node --check server.js
node --check electron/main.js
node --check electron/preload.js
node --check openclaw-skills/storyboard-tool-api/scripts/storyboard-api-client.mjs
```

Then run:

```powershell
npm audit
```

Exit criteria:

- checks pass
- remaining audit findings are documented
- no `--force` changes have been applied

## Pass 2: Electron Builder Upgrade

If audit still reports build-tool vulnerabilities under `electron-builder`, handle them separately.

Likely change:

```powershell
npm install --save-dev electron-builder@26
```

Verification:

```powershell
npm run check
npm run electron:build:win
```

Risk:

- packaging config compatibility
- Windows NSIS/portable output behavior
- file inclusion/exclusion differences

Do not mix this with an Electron runtime major upgrade.

## Pass 3: Electron Runtime Upgrade

If audit still reports Electron runtime vulnerabilities, handle the Electron major upgrade as its own task.

Likely change:

```powershell
npm install --save-dev electron@latest
```

Verification:

```powershell
npm run check
npm run electron:dev
npm run electron:build:win
```

Manual verification:

- app launches
- welcome/open-project flow works
- selected project opens
- Storyboard, Characters, Locations, and Objects load
- Openclaw agent API still works when the app is running
- packaged Windows artifact launches and can open a project

Risk:

- preload behavior
- BrowserWindow/security defaults
- app packaging behavior
- process spawning behavior for the local Express server

## Pass 4: Re-Audit

After each pass:

```powershell
npm audit
```

If any findings remain, classify them as:

- runtime dependency
- local-only development dependency
- packaging-only dependency
- transitive dependency blocked by a major upgrade
- not applicable because the vulnerable API is not used

Document any accepted residual risk with a reason and a planned revisit date.

## 2026-05-06 Remediation Result

Completed passes:

1. Ran `npm audit fix` without `--force`.
2. Upgraded `electron-builder` from `25.1.8` to `26.8.1`.
3. Upgraded `electron` from `35.7.5` to `42.0.0`.

Verification completed:

```powershell
npm run check
node --check server.js
node --check electron/main.js
node --check electron/preload.js
node --check openclaw-skills/storyboard-tool-api/scripts/storyboard-api-client.mjs
npm run electron:build:win
npm audit --json
```

Result:

- `npm audit` reports 0 vulnerabilities.
- Windows Electron package build completed successfully.
- Remaining outdated packages are not audit findings:
  - `@clerk/express` 1.x has a newer 2.x major.
  - `express` 4.x has a newer 5.x major.
  - `dotenv`, `cross-env`, and `@types/express` also have newer majors.

Remaining manual verification:

- Launch Electron dev mode with Electron 42.
- Open or create a project.
- Verify Storyboard, Characters, Locations, and Objects pages.
- Verify the packaged Windows portable or installer artifact launches.
- Verify Openclaw LAN API setup from the Mac Mini when available.

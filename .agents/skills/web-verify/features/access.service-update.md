---
route: /settings/$section
selectors:
  - 'Computers'
  - 'Open This computer:'
  - 'Update'
  - 'Up to date'
  - 'Reload'
  - 'Could not check for updates'
  - 'Try again'
tests:
  - apps/web/spec/integration/access-service-update.test.tsx
  - packages/client/src/features/access/queries/settings-update-matrix.spec.ts
api:
  - GET /api/service/update
  - POST /api/service/update
---

# access.service-update

Browser Settings → Computers → Open This computer: <name> shows the current service version, latest offer and Update action.

## How to get to it (user POV)

- Settings → Computers → This computer; Update badge → Updates available.

## Driving it with browser

Preconditions: [surface baseline](README.md).

These controls and global Update all retain the same update progress. A Mac app host uses its app updater instead of this API. Unmanaged services remain visible with the explanatory text and are excluded from Update all.

Use the sandbox's scripted updater: 1.0.0 → 1.1.0, with the first attempt failing and the next succeeding. Open This computer: <name>, verify the installed/latest versions, and click Update <computer name>. Progress and then the literal failure reason appear while the installed version remains unchanged. Retry. Wait for Updated to 1.1.0., installed version 1.1.0, Up to date and Reload. Reload is offered for the current browser after a successful update.

For the API-state matrix, write a canonical service-update response to the disposable server's `state/service-update-fixture.json`; write the JSON string `"error"` for a failed read. Remove the file to restore the scripted updater before starting an update. This controls only the test updater port; trust remains governed by the actual paired device. Check available/unavailable, older/equal/newer installed versions, missing latest, unmanaged and untrusted offers, request failures and an empty connection list. Opening Update or entering Computers refreshes the existing status query. Failed reads must drop stale offers and the footer badge even while the popover stays open. The open popover says Could not check for updates, explains the failure and offers Try again. Restore the fixture, retry, and verify the fresh offer and enabled Update all count return. A service read failure in Computers also offers Try again. An unmanaged service never creates an offer badge, even if its response reports available:true. An already-running batch must retain its badge and progress through a read failure until the updater confirms its outcome. Repeat at desktop and 414-pixel widths.

Automated coverage: `access-service-update.test.tsx`, `settings-update-matrix.spec.ts`.

## Gotchas

- Use only the disposable scripted updater; never run a real installed service update for this journey.
- The installer cutover belongs to server verification. With a disposable managed-service fixture, interrupt startup before the update journal records readiness and check that the replacement cannot accept writes. Interrupt after a paired write succeeds, then run `porcelain service recover` and read that write back from the active database.
- If an older standalone server writes to the same data directory during a managed update, recovery preserves the changed database after that server exits. Fix or complete the replacement startup before retrying recovery.
- For a legacy update journal, verify that recovery refuses rollback after a database change and resumes a managed unit it stopped, with the newer write still readable over paired HTTP. A unit already stopped stays stopped on refusal. With matching databases, verify that a zero-byte WAL and an absent WAL permit rollback without replacing the active SQLite file.
- Verify that a replacement which migrates SQLite and then fails to bind rolls back to the previous service. Kill a replacement after the migration and before the journal commit, then verify that recovery restores the previous service when the trial still owns the stale data-directory lease.
- Simulate a prior boot by changing only the killed trial's boot ID. With its ownership record intact, verify rollback succeeds. Separately, fail backup staging and then remove the fault. A fresh recovery command should restore the previous service.

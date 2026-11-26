# Change management

## Enterprise feasibility — 12 November 2026

**Feasible in stages; not enterprise-ready today.** The current UI and reporting engine can be retained. Shared sensitive-data hosting needs a production backend, identity integration, and infrastructure. Do not expose the loopback server through a proxy or network tunnel as an enterprise deployment.

| Improvement | Feasible now in this codebase | Remaining work / dependency | Release gate |
| --- | --- | --- | --- |
| Identity and access | Session checks, explicit service grants, registration control | Corporate OIDC/SSO tenant and MFA; server-owned datasets, roles and row/column policies | Direct API and cross-user isolation tests against identity provider |
| Privacy | Preserve local processing; minimise logged content | Classification, masking before browser delivery, retention/deletion, managed encryption keys; replace raw-row delivery where inappropriate | Restricted values absent from network responses, exports and backups |
| AI governance | Provider allowlist, per-user access, server plan validation | Per-workspace policy, sensitive-content filtering, approved region/retention contracts, adversarial evaluations | Injection and disclosure suite; no unauthorised side effects |
| Deployment/connectivity | Exact wizard destination allowlist and encrypted wizard connections | Production HTTP stack, TLS termination, secret store, egress firewall, query/concurrency budgets, saved-query TLS review | Load/security tests against actual databases and infrastructure |
| Audit/recovery | Structured API outcome events without request content | Central tamper-resistant retention, dataset/report lineage, client export auditing, backup/restore and penetration tests | Restore drill and independent security review |

Recommended sequence: access foundations → server-owned dataset/privacy model → SSO and deployment → AI governance → operational release validation. Infrastructure owner must supply the identity tenant, deployment target, secret store, logging destination and data classifications before those integrations can be completed and validated. No delivery estimate is committed until these choices are known.

## Implemented: phase 1 — local security foundations

- Database loads, wizard operations and model planning require an authenticated session plus an exact administrator grant.
- New accounts receive no service privileges automatically. Missing policy denies protected services; malformed/unreadable policy fails closed.
- Source availability refreshes after account changes. Configured sources without a grant are unavailable.
- Wizard connections require an approved engine/host/port/database/CA tuple. Oracle plaintext connections are rejected. DNS and actual network destinations still need infrastructure egress controls.
- AI requires both a user grant and an approved provider. Returned plans reject unknown actions, extra fields and unavailable field references before reaching the browser. Existing browser semantic checks remain in place.
- Login/registration share a ten-attempt-per-minute process-local budget. Registration can be disabled.
- API outcome events go to standard error; request bodies and URL queries are excluded. Added frame, referrer and device-permission headers.

### Behaviour changes and rollout

1. Back up the project and `.relatovue` directory securely while the server is stopped. Do not put the backup in Git or a distribution ZIP.
2. Read the administrator setup in README. Create a local account, then assign only required grants in `.relatovue/security.json`.
3. Restart the server to load the new code. Policy edits are read on subsequent requests; already-running requests and already-downloaded browser data are not revoked retroactively.
4. Check guest demo, sign-in, permitted source, denied source and AI policy before using real data.

Existing accounts/settings require no database migration. Database/AI access now fails closed until granted. File uploads and the offline assistant remain local and available to guests; this is **not** an enterprise guest-data restriction. Source grants apply to an entire configured saved query, and wizard grants permit the catalog/data allowed by the supplied database account at approved destinations. Workspaces still isolate settings, not independently authorised datasets. Use source-side restricted views and read-only credentials.

### Verification

Run `python -B -m unittest discover -s tests -p '*_test.py'` and `node tests/assistant.test.cjs`.

Verified: eight Python test cases covering workspace ownership, guest denial, grant revocation, logout/expiry, missing/malformed policy, cross-origin wizard requests, destination denial, provider denial, model-plan rejection, registration controls, throttling and log content minimisation. The existing 100-question analytical suite and integration checks pass. HTTP tests use a temporary loopback server and isolated temporary account stores; database/provider calls are mocked and make no paid requests.

Not verified: live RDS/Oracle connectivity, paid model services, corporate SSO, penetration testing, browser visual interaction, production concurrency or backup recovery. Tests reduce risk; they do not establish absence of bugs or compliance certification.

### Rollback

Stop the server and restore the prior code/package and backed-up local directory if necessary. No schema migration is introduced. **The prior version lacks these endpoint access controls**: rollback must remain local and must not be treated as a secure enterprise alternative.

### Known boundaries

Local OS users able to edit the policy or server files are trusted administrators. The policy file must be protected by OS permissions; credentials remain environment-managed. Audit output is neither persistent nor tamper-proof unless collected externally. The rate limit resets on restart and is shared by local users. AI prompts/metadata may contain confidential text; provider approval is not DLP. Existing sessions are not centrally administered. No claim of SSO, encrypted SQLite storage, tenant isolation or compliance certification is made.

## Proposed phase 2 — natural-language reporting and dashboard separation

**Status: implemented and regression tests passed.**

Extend the existing report assistant so a user can request a contextual custom dashboard in natural language, including adding/removing report sections or charts and changing fields, grouping, and aggregation. Render reports from a validated, declarative plan using the already-loaded data; do not execute model-generated code or SQL. Add a distinct raw-data dashboard as an in-app view, preserving the existing local server setup and the data-quality outcomes report.

Add a sample outcomes input with rule results, population totals, and domain types such as customers and organizations. Add project-scoped agent instructions based on repository documentation and the user's project requirements.

**Compatibility and safeguards:** retain existing provider approval and server-side plan validation, keep raw records and database credentials local, preserve the current configuration and setup flow, and avoid database migrations. Update README and this change record to reflect delivered behavior only after implementation.

**Verification gate:** add focused tests for generated dashboard plans/rendering, raw-data navigation, and domain-segregated outcomes; run `node tests/assistant.test.cjs` and `python -B -m unittest discover -s tests -p '*_test.py'`.

**Rollback:** revert the feature code, sample input, and related documentation as one release; no persistent schema change is planned.

The user approved this proposal before implementation began.

### Delivered

- Added validated `customDashboard` and `clearDashboard` plans. Each custom report contains up to six declarative widgets with approved fields, aggregation, and chart type; computations stay local and chart selections retain record drill-through.
- Added natural-language follow-ups to add/remove charts and clear the custom report, with the current report plan passed as field-only context.
- Raw records, data-quality outcomes/checks, and aggregate data now have distinct in-app dashboard navigation labels.
- Added `samples/dq_rule_outcomes.csv` with customer and organization domain types, population totals, and rule outcomes. Added project-scoped `instructions.md`.
- Updated README with the dashboard modes, custom-report behavior, sample input, and Copilot plan contract.

### Verification and boundaries

Passed `node tests/assistant.test.cjs` (100 distinct analytical questions plus assistant, custom dashboard, domain-segregated outcomes, drill-through, and navigation integration checks), `python -B -m unittest discover -s tests -p '*_test.py'` (10 tests), and `git diff --check`.

The assistant provider and database tests use mocks; no live Copilot Studio/model or database connection was exercised. The change adds no server configuration, database migration, or dependency to the project. Roll back by restoring the prior app/server/security code, sample data, instructions, and documentation together.

## Proposed phase 3 — data-quality stewardship dashboard

**Status: approved by user and implemented.**

### Purpose and scope

Refine the executed data-quality outcomes dashboard for data stewards and data owners. Preserve RelatoVue's existing blue, orange, and gold colors, local setup, report calculations, and raw-data dashboard. This is a visual and insight-navigation improvement: remediation plans, owners, assignments, and due dates remain outside the tool.

### Proposed changes

- Replace the current visual hierarchy with a more compact overview, clearer scorecards, and a prominent area for investigation. Reduce filter clutter while keeping every existing filter accessible.
- Default the investigation view to reported outcomes with the largest **individual** invalid counts. Show each outcome's rule, population/domain, reported counts, and score or calculated pass rate where available. Selecting an outcome will lead to its existing details or drill-through, not create a remediation task.
- Refine the existing interactive failure-ranking and score-distribution charts, their labels, and responsive layout so they support stewardship decisions without decorative or misleading graphics.
- Preserve filtering, outcome column mapping, breakdowns, source-row details, exports, and existing score/count semantics. Do not sum populations or invalid counts across potentially overlapping rules, dates, or populations; do not infer business priority, owners, targets, or thresholds.
- Improve readable typography, spacing, keyboard access, and small-screen behavior, including avoiding the assistant panel obscuring dashboard controls.

### Implementation and verification

Update the outcome-dashboard rendering in `dist/app.js` and shared styling in `dist/index.html`, with focused checks in the existing assistant integration test and a concise README update. No database or AI-provider change is planned. Use the existing example data to verify empty and filtered results, separate score scales, large counts, excluded rows, chart selection, drill-through, and CSV exports. Run `node tests/assistant.test.cjs` and `python -B -m unittest discover -s tests -p '*_test.py'`; inspect the dashboard at desktop and mobile widths in a browser.

**Rollback:** restore the prior dashboard rendering, styling, tests, and documentation together; no migration is planned.

### Delivered and verified

- Added a compact scorecard, collapsible filters with an active-filter count, and an investigation list of up to five individual failed outcomes ranked by invalid count. Relative bars compare those outcome counts without adding potentially overlapping populations.
- Selecting an outcome narrows the reported results to that exact source row; existing chart selections, filtering, drill-through, and exports remain available.
- Kept the existing palette and made the assistant non-overlapping on small screens. No remediation assignments or tasks are created.
- Passed the JavaScript assistant suite, the Python regression suite (10 tests), and `git diff --check`. Browser checks with sample data covered desktop and mobile layouts, a domain filter, a selected outcome and its drill-through, a chart selection, and the filtered CSV content. The browser check used the offline file version; database and live AI connections were not exercised.

## Proposed phase 4 — compact data-quality report grid

**Status: approved by user and implemented.**

### Purpose and layout

Reshape the data-quality outcomes dashboard into a compact, enterprise-style report canvas. Replace its large file-name banner with a small title/source strip, then arrange the existing KPI cards, filter access, outcome priorities, and interactive ranking and score-distribution charts in a responsive grid. The full breakdown table and detailed results remain accessible below the overview.

For the built-in outcome sample at a 1366 × 768 desktop viewport and 100% browser zoom, aim to show the KPI cards, filter access, both chart titles and visualizations, and at least the first investigation item without scrolling. Longer labels, expanded filters, different data, and smaller screens may require scrolling; do not hide data or reduce legibility to force a fit.

Use the existing blue/orange/gold palette. Apply the principles of [Power BI's dashboard design guidance](https://learn.microsoft.com/en-us/power-bi/create-reports/service-dashboards-design-tips) and [Qlik's visualization guidance](https://help.qlik.com/en-US/sense/November2026/Subsystems/Hub/Content/Sense_Hub/Visualizations/create-viz-best-practices.htm): important information at a glance, consistent positioning, and appropriate interactive visualizations. Do not copy their proprietary designs.

### Safeguards and verification

Preserve all existing metric definitions, filters, active-filter indications, chart selections, priority selection, mapping, excluded-row reporting, detailed results, drill-through, and exports. Keep raw-data and other dashboard modes unchanged. Do not add a backend, setup steps, or invented data-quality thresholds.

Update the existing dashboard rendering/styling and focused integration tests; document the new layout in README. Verify desktop geometry, mobile stacking, keyboard access, chart/priority selections, filters and exports using representative samples. Run `node tests/assistant.test.cjs`, `python -B -m unittest discover -s tests -p '*_test.py'`, and `git diff --check`.

**Rollback:** restore the previous outcome-dashboard rendering, styling, tests, and related documentation; no data migration is planned.

### Delivered and verified

- Replaced the outcomes banner with a compact title and source strip. Arranged scorecards, filter access, investigation items, and both interactive charts in a responsive overview; moved the breakdown selector above the charts and retained the tables below.
- At 1366 × 768 and 100% zoom, both the built-in sample and the uploaded domain sample showed the scorecards, filter access, first investigation item, and both chart visualizations without scrolling. On a 390-pixel viewport, the overview stacked without page-level horizontal overflow and the assistant remained in the document flow.
- Verified a domain filter, chart selection, keyboard selection of an investigation item, record details, and the filtered CSV contents in the offline browser. The browser did not emit a download event, so the generated CSV blob and filename were inspected rather than verifying an OS-level download.
- Passed the JavaScript assistant suite, the Python regression suite (10 tests), and `git diff --check`. No live database or AI connection was tested.

## Proposed phase 5 — focused dashboard cards

**Status: approved by user and implemented.**

### Purpose and behavior

Replace the detailed data-quality overview with a clean grid of clickable summary cards for outcomes to investigate, the failure ranking, score distribution, outcome breakdown, and reported results. Each card will use a concise, noninteractive thumbnail or summary based on the currently filtered data, not illustrative or invented values. The existing title, KPI scorecards, filter access, and active-filter indication remain available.

Selecting a card opens its full interactive subsection in a focused page area, replacing the card grid, with a clear **Back to overview** control. Keep the report heading and filters accessible. Selecting an outcome, chart item, or breakdown row opens the corresponding filtered reported results; returning to the overview must not silently clear the user's filters. Make card navigation and back controls keyboard-accessible and provide useful empty states. On smaller screens, stack cards and focused content without obscuring controls.

### Safeguards and verification

Preserve mapping, exclusions, all existing report calculations and score scales, grouping, filters, selected-row drill-through, and both exports. Keep chart and breakdown selections tied to their actual outcome rows; do not aggregate overlapping counts as unique records or introduce business-priority thresholds. Keep raw-data and other dashboard modes, local setup, and AI configuration unchanged.

Update the outcome-dashboard rendering and styling, existing focused integration tests, and README. Use the built-in and domain-population samples to verify thumbnails, card navigation and return, filters, grouping, chart and priority selections, detailed results, drill-through, exports, empty states, keyboard operation, and desktop/mobile layouts. Run `node tests/assistant.test.cjs`, `python -B -m unittest discover -s tests -p '*_test.py'`, and `git diff --check`.

**Rollback:** restore the previous outcome-dashboard rendering, styling, tests, and related documentation together; no migration is planned.

### Delivered and verified

- Added five data-driven summary cards with focused interactive views and keyboard-accessible return navigation. Filters remain visible and selections open the corresponding reported results.
- Checked the built-in and uploaded domain samples at desktop and mobile widths, including filtered and empty cards, grouping, chart and priority selections, record details, source-row drill-through, and both CSV contents. The integrated browser did not expose a download event, so CSV blobs and filenames were checked instead of OS-level downloads.
- Passed the JavaScript assistant suite, the Python regression suite (10 tests), and `git diff --check`. No live database or AI connection was tested.

## Proposed phase 6 — informative card previews and domain card

**Status: approved by user and implemented.**

### Purpose and behavior

Replace the unlabeled thumbnail bars with compact, readable previews using actual filtered report data. Show up to two labeled entries per card: individual rule/population and invalid count for investigation; group and relevant count for the ranking; score-range boundaries and outcome counts for distribution; group and failed/distinct rule counts for breakdown; and rule and invalid count for reported results. Keep full labels and values accessible rather than relying on color or unlabeled graphics. Each card continues to open its existing focused report.

Add a sixth card, **Failed rules by data domain**, to complete the desktop grid. Show domain names and distinct failed-rule counts, with a focused view that also includes zero-failure domains and lets users select a domain to open matching reported results. A mapped but blank domain is identified as missing; when no domain column is mapped, show an explicit unavailable state. This view does not change the grouping selected for the existing ranking or breakdown.

### Safeguards and verification

Preserve the current filters, selections, mappings, exclusions, score scales, drill-through, exports, focused navigation, existing palette, and local setup. Count each failed rule once within each domain; do not combine potentially overlapping populations or present counts as unique affected records. Score-range previews use the same reported-score or calculated-pass-rate buckets as the full chart.

Update the existing dashboard rendering, styling, focused tests, and README. Verify actual preview labels and values, bucket boundaries, filters, unmapped and missing domains, empty and zero-failure states, domain drill-through, exports, keyboard navigation, and responsive layouts using the built-in and domain-population samples. Run `node tests/assistant.test.cjs`, `python -B -m unittest discover -s tests -p '*_test.py'`, and `git diff --check`.

**Rollback:** restore the previous card rendering, styling, tests, and related documentation together; no data migration is planned.

### Delivered and verified

- Added labeled values and proportional bars to all six previews, including actual score-bucket boundaries. The new domain card opens a separate domain table and preserves the existing breakdown grouping.
- Checked both samples at desktop and mobile widths, filtered previews, keyboard navigation, domain selections, record details, source-row drill-through, and generated CSV contents. The integrated browser CSV blob and filename were inspected; OS-level download was not verified.
- Focused tests cover duplicate rules, blank and unmapped domains, zero-failure domains, and empty selections. The JavaScript assistant suite, Python regression suite (10 tests), and `git diff --check` passed. No live database or AI connection was tested.

## Proposed phase 7 — tabbed analytics workspaces

**Status: approved by user and implemented.**

### Purpose and behavior

Replace report-card grids with a reusable, horizontally scrollable tab bar and full-width content panes. Keep the existing palette and typography, dashboard header, applicable KPI indicators, and global filters above the tabs. Only the active pane is visible; tabs have distinct active styling and keyboard navigation. Switching tabs hides and reveals existing content without reloading data or resetting filters, selections, sorting, pagination, or unsaved form inputs.

- **Executed outcomes:** provide tabs for investigation, failure ranking, score/pass-rate distribution, breakdown, results, and domain failures. Show the existing full interactive reports rather than previews. Selecting an outcome, chart item, or group opens the results tab with its matching rows. The ranking and breakdown retain their grouping control; a missing domain mapping remains explicit.
- **Raw data and reported checks:** use the same tab navigation for available performance report panels, underlying-records preview, field profile, and individual data-quality dimensions. Keep applicable global controls and KPI summaries accessible, along with profile setup, reference-file controls, exports, and drill-through.
- **Custom reports:** create tabs dynamically for the existing generated widgets; retain their chart interactions and removal controls. If a widget is removed, select a remaining tab; adding widgets must not discard the current report.
- Keep KPI buttons as indicators, not report tabs. Single-preview aggregate data and source-selection screens do not gain unnecessary tabs.

The existing full reports retain their current limits and semantics: investigation shows up to five outcomes, ranking shows up to six groups, and generated widgets retain existing group limits. This is a layout change, not a change to data processing, calculations, reporting scope, or backend behavior.

### Safeguards and verification

Preserve selected tab and pane state across ordinary rerenders where the tab remains available; provide a predictable fallback when a tab disappears. Retain filtered result selection until the existing filter-change behavior clears it. Preserve all mapping, excluded-row handling, quality-check setup, exports, assistant-driven reports, and raw-record drill-through.

Update the existing rendering and styles, relevant integration tests, and README. Verify tab switching, keyboard access, horizontal overflow, responsive layouts, filter and pane-state retention, outcome/chart/domain drill-through, CSV exports, quality-check setup, raw performance controls, and dynamic custom widgets. Use both built-in samples and the domain-population sample; run `node tests/assistant.test.cjs`, `python -B -m unittest discover -s tests -p '*_test.py'`, and `git diff --check`.

**Rollback:** restore the previous dashboard rendering, styling, tests, and related documentation together; no migration is planned.

### Delivered and verified

- Replaced the report-card navigation with reusable keyboard-accessible tabs for outcomes, raw performance and profile reports, reported checks, and dynamically generated custom-report widgets. Existing report limits, data calculations, filters, and drill-through remain unchanged.
- Checked the built-in outcome and sales samples in the offline browser, including tab switching, keyboard navigation, domain drill-through, sorting, retained selections, chart controls, a freshness check, and custom-chart drill-through. At 390 pixels the tab bar scrolled horizontally without page-level overflow.
- Inspected the generated outcome-results and breakdown CSV contents and filenames. The integrated browser did not verify an operating-system download. Dynamic widget addition and removal and domain edge cases were also exercised by the JavaScript integration suite.
- Passed the JavaScript assistant suite, the Python regression suite (10 tests), and `git diff --check`. No live database or AI connection was tested.

## Proposed phase 8 — responsive, configurable report tabs

**Status: approved by user and implemented.**

### Purpose and behavior

- Make dashboard layouts adapt to screen width without horizontal scrollbars. Wrap the report tabs onto multiple lines; wrap wide tables and long values rather than changing table rows into cards. Keep all columns, labels, controls, and drill-through accessible, even if a report becomes taller.
- Remove the duplicated successful-load message above the data-quality heading while retaining the source and row count beneath the heading. Keep loading and error feedback accessible.
- Let users reorder tabs using pointer and keyboard-accessible controls without changing the selected report or its state. Keep guest ordering for the current session. Automatically save signed-in users' tab order separately in their selected workspace and restore it on subsequent visits.
- Add per-tab visualization choices where meaningful for the underlying data, reusing existing chart and table rendering where possible. Offer trend lines only for ordered time data, and donuts only for valid parts of a whole; do not present overlapping failed-rule counts as mutually exclusive slices. Keep detailed tables and setup forms available where a chart would not faithfully represent the information. Preserve chart selections while switching tabs; existing workspace-save behavior for chart settings remains unchanged.

### Safeguards and verification

Preserve the current palette, metrics, filters, sorting, pagination, mappings, exports, and record-level interactions. Reordering must not reorder or discard report data, reload the dataset, or change existing unsaved workspace settings. Save failures must be visible and allow retry; handle workspace switches and rapid reorder operations without saving the wrong workspace's order. Validate bounded tab-order preferences on the server and handle added, removed, and renamed tabs safely.

Update the tab component, dashboard styling and visualizations, workspace preference handling and validation, focused regression tests, and README. Test guest and signed-in persistence, failed saves, keyboard and pointer reorder, dynamic widgets, chart choices and drill-through, long values, wide tables, and desktop/mobile viewport overflow. Run the existing JavaScript and Python regression suites and `git diff --check` using representative outcome and raw-data samples.

**Rollback:** restore the previous tab, styling, visualization, workspace preference, test, and documentation changes together. Existing workspaces and data remain usable; no data migration is planned.

### Delivered and verified

- Wrapped report tabs and tables to fit the available width. Wide source tables use column groups with the first column repeated; the duplicate successful-load message was removed.
- Added accessible tab-move controls, guest session storage, and automatic workspace-specific ordering for signed-in users. The server validates order preferences and updates them without replacing unrelated workspace settings; failed saves can be retried.
- Added suitable chart/table choices for outcome reports, profile rules, field completeness, and custom widgets. Chart selections retain their underlying results and drill-through.
- Checked all six outcome tabs at a 320-pixel viewport, a 30-column source table and record drill-through, guest reload, and signed-in save, restore, failure/retry, and workspace switching using an isolated local test server. Verified custom charts and outcome drill-through.
- Passed the JavaScript assistant suite, the Python regression suite (12 tests), and `git diff --check`. No live database or AI connection was tested.

## Phase 9 — draggable, capability-driven tabs and demo slides

**Status: approved by user and implemented.**

### Purpose and behavior

- Remove the visible Move earlier/later controls. Reorder tabs directly with mouse drag and drop, with a clear drop indication. Keep a keyboard equivalent using Alt+Left/Right, existing arrow-key selection, guest session persistence, and automatic signed-in workspace saving.
- Fit tab headers in a single width-adaptive navigation strip: wrap the text inside each tab rather than wrapping tabs into multiple rows. Preserve full labels and avoid horizontal scrolling, including on small screens.
- Generate navigation from the loaded source's available fields and report capabilities. Omit population/domain-specific views when unsupported and use rule-based rankings and breakdowns when population names are absent. Keep useful accuracy/freshness/key setup tabs available. Do not make tabs disappear merely because a filter returns no results.
- Preserve tab state, chart choices, filtering, sorting, exports, record drill-through, palette, local setup, and calculations. Fall back predictably when a previously selected tab is not supported by a new source.
- Create an illustrative three-slide PowerPoint using synthetic data and real screenshots of the updated tool: what RelatoVue is and does; a data-quality stewardship walkthrough; raw-data exploration and configurable reporting. Do not imply live AI connectivity or automated remediation.

### Verification and rollback

Test mouse and keyboard reorder, persistence, cancelled and external drags, responsive geometry, missing/blank population and domain fields, new-source fallback, filtered empty states, and existing chart/drill-through behavior. Run the JavaScript and Python suites and `git diff --check`. Inspect the slide content and presentation structure; keep presentation-generation dependencies outside the application setup.

### Delivered and verified

- Shared tabs use mouse pointer capture, a movement threshold and before/after drop markers. Reordering changes tab order without rebuilding panes or reloading data. Cancellation/outside drops clear markers without moving tabs. Visible move buttons are removed; Alt+Left/Right remains the keyboard alternative.
- Tab text wraps inside a single flexible strip. Real-browser checks at 320, 390 and 1366 pixels confirmed equal tab top positions, no clipped tab text and no horizontal page overflow.
- Outcome tab capabilities come from the entire loaded source, separate from the filtered results. Sources without usable population names use rule-based ranking; blank/missing domains and unavailable distributions do not create empty tabs. Raw-data/profile and reported-check navigation use supported capabilities, retaining meaningful setup options and stable tabs during filtering.
- Passed the JavaScript suite (100 analytical questions plus integration checks), including new pointer reorder/cancellation and blank optional-field assertions. Passed all 12 Python regression tests and `git diff --check`. Real-browser checks covered moving a nonselected tab while retaining the active pane, first/last placement, dropping outside navigation, subsequent normal clicks, stored guest ordering, missing populations, blank optional fields and zero-result filters. Existing signed-in preference persistence and isolated workspace endpoint remain unchanged from phase 8.
- Delivered [RelatoVue_User_Demo.pptx](RelatoVue_User_Demo.pptx): three widescreen slides with embedded screenshots from built-in synthetic DQ/sales samples, user walkthroughs and presenter notes. Reopened the generated deck to verify three slides, embedded images, notes and shape bounds. Screenshots were visually inspected; the deck was not rendered in PowerPoint. Generation libraries and temporary browser tooling were isolated outside the application.
- No calculations, backend behavior, provider connections or setup requirements changed in this phase. No commit was created. The user's additional sample file was left untouched.

**Rollback:** restore the previous tab rendering, event handlers, styling, tests, and documentation together. No workspace or data migration is needed.

## Phase 10 — Ask RelatoVue outcome score rankings

**Status: approved by user and implemented.** The user selected lowest observed reported score per rule as the default for lowest-score rankings and approved the targeted fix before code changes.

### Observed problem

Reproduced against the user's expanded population CSV (1,280 outcomes, 20 distinct rules):

- "give me the top five rules with the lowest reported scores" produces no local plan.
- Adding "data quality" produces a generic quality summary instead of a ranking because that intent takes precedence.
- Using exact column names produces a rank plan, but the generic executor sums scores and returns only the extreme group/ties; the outcomes view then rejects that action. It cannot correctly answer top-five outcome score questions.
- The generic unmatched-question reply suggests quarter/date repairs even when the question has no date restriction.

The offline assistant is a bounded, pattern-based planner, not a general-purpose conversational model. This proposal improves supported outcome analytics; it does not activate or replace any optional AI provider.

### Approved code-level changes

- `dist/report-assistant.js`: recognize outcome-specific ranking intent before the generic quality summary; resolve natural aliases through mapped outcome fields; support explicit top-N values in digits/common number words, direction and an explicit score aggregation. Keep generic raw-data ranking behavior unchanged.
- `dist/app.js`: supply local outcome capability metadata and execute/render outcome rankings through existing parsed outcomes, active filters, supplied score parsing and record drill-through. Return the ranked rules with their score basis and scope, rather than summing scores or redirecting to a generic summary.
- Rank distinct rules using their rule key where available. Lowest-score requests default to the lowest observed supplied score per rule; highest-score requests use the highest observed supplied score. Explicit minimum, maximum and unweighted average bases are supported. Do not silently substitute calculated pass rates, sum scores, or imply that overlapping populations are disjoint.
- Exclude missing/non-numeric scores explicitly; explain no-score and empty-filter cases. Use deterministic rule-label ordering to resolve equal boundary scores for an exact top-N list, and identify that tie policy in the response.
- Replace unrelated quarter guidance for unsupported outcome questions with relevant capability/clarification guidance. Preserve explicit provider failures and existing provider validation; no provider credentials, setup, backend changes or raw-data transmission are required.
- `tests/assistant.test.cjs`: add regressions for the reported wording, plural aliases, top-N, quality-intent precedence, score basis, ties, missing scores, active scope and drill-through. Verify that raw-data rankings and existing questions retain their behavior.
- `README.md`: document supported outcome questions and score aggregation semantics.

### Verification and rollback

Validate against the supplied CSV and focused synthetic edge cases, check answers independently from source scores, exercise the chat in the browser, and run both existing regression suites plus `git diff --check`. No commit or push is included without a separate request.

Rollback restores the changed planner, chat handler, tests and documentation together. No saved-data or workspace migration is required.

### Delivered and verified

- Added a local, validated `outcomeRank` action ahead of generic quality-summary intent. It recognizes the reported wording, plural rule/score aliases and mapped field names, supports bounded top-N requests (1-100), and leaves raw-data ranking calculations unchanged. Ranking intent with unsupported scope/aggregation gets outcome-specific guidance rather than unrelated quarter instructions.
- Reused parsed outcomes, rule identities and dashboard filters. Rules without numeric supplied scores do not rank; responses explain exclusions, aggregation, scope, tie ordering and the supplied score scale. Empty selections and missing scores have explicit messages.
- Chat results include responsive, keyboard-accessible rule buttons that drill through to the scored source rows behind each aggregate. Buttons wrap long names instead of introducing horizontal overflow. Existing export and record exploration remain available.
- Supported outcome rankings do not call an AI provider. Internal outcome metadata and the local ranking action are not added to the server/provider contract or sent as conversational history. No backend, credentials, dependency manifest or startup configuration changed.
- Passed the JavaScript suite (100 existing analytical questions plus integration assertions), including the exact reported phrases, average/highest/minimum bases, ties at the top-N boundary, same-name/different-key rules, zero and percent scores, invalid outcome rows, missing scores, count boundaries, active filters, drill-through and unsupported scope guidance. Passed all 12 Python regression tests and `git diff --check`.
- Real-browser checks against the supplied 1,280-row CSV returned the five lowest per-rule scores: `VALD_BSNNumber_11Proof` (0), `VALD_DeathDate_AfterBirthdate` (75), `VALD_Email_Format` (75.05), `TIMN_LastUpdate_NotFuture` (75.83), and `VALD_BSNNumber_Digits` (76.43). Independently checked those minima directly from CSV with PowerShell. Clicking the first rule opened its 64 scored outcomes. Population/date-filtered average results matched an independent source-row calculation; zero-result filters displayed the expected explanation.
- Changes are local and uncommitted. The supplied CSV was not modified. No live external AI or database connection was used for validation.

### Follow-up proposal — "lowest scoring rules" wording

**Status: approved by user and implemented.**

Reproduced both "give me top 10 lowest scoring rules" and "show top 5 lowest scoring rules" in the browser: both produce no plan. The new outcome-ranking parser recognizes "score"/"scores", but not the equally valid adjective "scoring". This is an incomplete language-alias fix, not a missing data or date issue.

- Extend the outcome score-intent check and nonnumeric count-token handling in `dist/report-assistant.js` to recognize "scoring" consistently. Preserve requested counts, ordering, aggregation, filters, score scales and drill-through.
- Add regression assertions for both reported phrases and equivalent highest-scoring, hyphenated and spelled-out-count wording. Update the documented example in `README.md`.
- Verify that the top-10 request returns ten entries and top-5 returns five, in the same order as the existing lowest-reported-score wording. Run the existing JavaScript suite and `git diff --check`, and recheck both phrases against the supplied CSV in the browser.
- No backend, AI provider, configuration, score calculation or tie-policy changes. Rollback removes the added alias and its focused tests/documentation. No commit or push is included.

The five highest-score results at 100 are expected under the approved highest-observed-score semantics: ties use rule-name ordering. This follow-up does not switch that request to average scores.

**Verification:** passed the JavaScript regression suite with both reported phrases and additional highest-scoring, hyphenated, spelled-out-count and no-count assertions. Real-browser checks against the supplied CSV returned exactly ten and five entries respectively, matching independently calculated per-rule minima from the source rows. `git diff --check` passed. No calculations or filters changed; the changes remain local and uncommitted.

## Phase 11 — file-aware stewardship question catalogue

**Status: approved by user and implemented.** The user requested core stewardship questions plus date trends/period comparisons, selected clarification rather than an implicit definition of "failure rate", and approved the stated score/date defaults before code changes.

### Problem and approach

The offline assistant currently supports a narrow set of question patterns. Population failure-rate questions have no supported intent, and incremental score-wording fixes do not provide a coherent analytical experience. Introduce a bounded, capability-driven outcome question framework with shared entity, metric, ranking, comparison and time-scope interpretation. Keep calculations local and the existing startup unchanged. This is not a general-purpose AI integration.

### Supported question families

- **Summaries:** distinct rules, assessed/failed rules, reported outcomes and outcomes with invalid records.
- **Rankings:** rules/populations/domains by supplied score, failed-rule count or explicitly defined failure rate; largest invalid count from an individual outcome, never a sum presented as distinct impacted records.
- **Group comparisons:** compare two named populations or domains using the supported metrics. Resolve names against available values; clarify ambiguous population/domain identities.
- **Trends:** supplied scores and distinct failed-rule counts by reporting date.
- **Period comparisons:** compare two explicit loaded reporting dates, or the latest two available reporting dates in the active scope; identify score improvements/deterioration by rule. Calendar-quarter interpretation and arbitrary date arithmetic are outside this initial catalogue and must receive explicit guidance rather than guessed scope.
- **Clarification:** "which population has the highest failure rate" asks whether the user means failed distinct rules divided by assessed distinct rules, or invalid divided by valid plus invalid for an individual outcome. If comparing populations using outcome invalid rates, explicitly use the worst individual outcome per population, not a pooled distinct-record rate. A follow-up applies the chosen definition to the pending question.

Only offer question families supported by the mapped fields and usable source values. Population/domain questions require usable identifiers, score questions require numeric supplied scores, and time comparisons require at least two usable reporting dates. Empty filters produce an explicit empty-scope explanation.

### Proposed defaults and safeguards for approval

- Retain the approved rule-score ranking defaults and exact top-N/tie behavior. Show scope, metric, aggregation and any exclusions in every answer.
- Score trends and date comparisons use an explicitly labelled unweighted average of supplied scores within each group/date. These are not population-weighted rates. Missing numeric scores are excluded, not replaced with pass rates.
- "Latest two reporting dates" means the latest two dates present after active dashboard filters, not dates inferred from the computer clock. Explicit dates must be available; never silently substitute other dates.
- For failed-rule proportions, a distinct rule is assessed when at least one included outcome has a positive valid-plus-invalid count, and fails if any included outcome has invalid records. Preserve existing dashboard calculations; make the assistant denominator explicit.
- Reuse mapped fields, parsed outcomes, rule identities, active filters, existing chart/table styles and source-row exploration/export. Do not add across potentially overlapping populations/rules to claim unique impacted records.
- Keep pending clarification local and clear it on data/workspace changes or a new unrelated question. Do not execute an ambiguous request or change the report before clarification.
- Show file-aware example questions in Ask RelatoVue, and return relevant supported alternatives when a question is outside the catalogue. Recognize synonyms and word ordering through shared intent/metric/entity handling rather than adding a separate complete-sentence rule for every example.
- No new provider, backend endpoint, credentials, dependency manifest or startup step. Preserve optional provider authorization/validation and do not send raw rows or internal clarification state to external providers.

### Code-level scope

- `dist/report-assistant.js`: shared outcome query interpretation, bounded validation, capability catalogue, explicit metric execution and ambiguity handling. Route existing outcome score rankings through shared behavior without regressing their approved semantics.
- `dist/app.js`: mapped source capabilities, current scoped outcomes, pending clarification lifecycle, dynamic suggested questions, response rendering and source drill-through.
- `dist/index.html`: minimal responsive styling for suggested questions and clarification choices, retaining the current palette.
- `tests/assistant.test.cjs`: representative paraphrases across question families, capability omissions, exact source-derived answers, both failure-rate definitions, clarification follow-ups/reset, date selection, missing scores, ties, empty filters and drill-through.
- `README.md` and this document: supported examples, formulas, defaults, limitations and verified results.

### Verification and rollback

Independently calculate expected answers from the supplied CSV and small focused fixtures. Test representative paraphrases and the exact population-failure question through the chat, including clarification before answering. Validate trends/date differences, active filters, unsupported dates/fields, and source drill-through in the browser. Run the existing JavaScript and Python suites plus `git diff --check`.

Rollback restores the changed local planner, UI, tests and documentation together; no saved-data migration is required. Earlier uncommitted fixes remain separate in the working tree. No commit or push is included without a separate request.

### Delivered and verified

- Added shared outcome intent/entity/metric interpretation, strict bounded query validation and local execution for summaries, group rankings/comparisons, reporting-date trends/comparisons, and per-rule score changes. Existing rule score rankings reuse the shared score calculation and retain their approved defaults. Raw-data analytical behavior and dashboard calculations remain unchanged.
- Added **Questions for this file** with up to ten clickable, source-aware examples. Population/domain identities and numeric score/date capabilities determine which examples appear; score time-analysis examples require numeric scores on two dates. Suggestions remain stable while filtering, and answers use current filters.
- The exact question "which population has the highest failure rate" now offers two explicit definitions instead of guessing. Click, number and short-label follow-ups are supported. Group-name ambiguity also prompts for an identity. File/workspace/mode/mapping changes, cancellation, scope clearing and unrelated questions clear pending clarification; stale buttons display an explicit explanation and cannot answer a newer question.
- Reused parsed outcomes, distinct rule identities, scoped filtering, source-row exploration/export and existing button styles. Answers show formulas, denominators, score scale, missing-value exclusions, selected reporting dates and tie/truncation policies. Nonpositive assessment denominators are not treated as zero failure rates. Population/domain restrictions for time queries and nested rankings require dashboard filters rather than being silently ignored.
- Passed the JavaScript suite (100 existing analytical questions plus expanded integration assertions) and all 12 Python regression tests. Focused fixtures cover both failure-rate definitions, unassessed outcomes, invalid source rows, distinct keys, group comparisons, duplicate population names, date differences, improvement/deterioration, missing scores/dates, day-first source dates, source capabilities, invalid plans, empty scope, clarification lifecycle, provider-call avoidance and source drill-through. `git diff --check` passed.
- Exercised all ten generated questions through the real browser against the supplied 1,280-row CSV. Independently checked failure proportions and worst outcome rates from source rows. Default/ALL, Deceased/NP and Minors/NP each have 20/20 failed assessed rules; Inactief/NP has 9/20, but also contains a 100% invalid-rate outcome. This demonstrates why the two definitions must not be conflated.
- Independently verified all 16 score-trend dates, the latest-date means (2026-11-07: 92.92775; 2026-11-14: 93.112375), and the top five deteriorating rules. With Default population and November filters, date means were 93.3525 and 92.7485. Keyboard activation opened exactly the 20 supporting rows for the first filtered date without clearing those filters. Checked generated question/result buttons for horizontal text overflow.
- No new application dependencies, provider setup, backend changes or external data transmission were introduced. The supplied CSV was not changed. Temporary validation tooling was kept outside the repository. Changes remain local and uncommitted; no push was attempted.

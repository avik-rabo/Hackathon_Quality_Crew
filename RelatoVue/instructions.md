# RelatoVue project instructions

These are project-specific instructions for agents and contributors. They do not reproduce hidden global instructions.

## Project goals and boundaries

- Keep RelatoVue usable by non-technical users and preserve its simple local-server setup.
- Ground changes in the README and relevant project documentation/code; keep investigations and responses concise and avoid unrelated work.
- Keep report calculations and raw records local. AI providers may receive a question and limited field metadata, but never send raw rows or database credentials.
- Treat AI output as untrusted. Use bounded, declarative report plans, validate every field and operation, and never execute model-generated code or SQL.
- Preserve existing data-quality reporting, raw-data reporting, filtering, and record drill-through when changing dashboards.
- Keep changes focused. Update README and `CHANGE_MANAGEMENT.md` for user-visible behavior and operational impact.

## Change approval

- Before changing code, present a concise explanation of the proposed change, its behavior, safeguards, tests, and rollback in `CHANGE_MANAGEMENT.md`.
- Wait for explicit user review and approval before editing code.
- Use representative sample data for data-quality outcomes, including population totals grouped by data domain type.
- Run the project regression checks before finalizing or committing changes.

## Security and configuration

- Do not commit credentials, secrets, local security policies, or user/workspace data.
- Preserve provider allowlists, server-side authorization, and plan validation.
- Do not add setup steps, infrastructure, or configuration unless the approved scope requires them.

## Verification

- Run `node tests/assistant.test.cjs`.
- Run `python -B -m unittest discover -s tests -p '*_test.py'`.
- Add focused tests for new report behavior and verify that existing file, quality-outcome, and drill-through flows remain functional.

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

A feature is finished when every ticket in its `issues/` folder has `Status: done`; check with `grep -r "Status:" .scratch/<feature>/issues/`. Do not read the `spec.md` of a finished feature: it can be out of date. Learn how the feature works from the code, `README.md` and `docs/adr/`.

### Triage labels

The five default triage roles, recorded on each issue's `Status:` line. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket completion

After `implement`, leave the changes uncommitted, even though the skill says to commit: the ticket waits for the user's review. Mark it done only when the user says the review has passed. Then:

1. Commit all uncommitted changes that belong to the ticket.
2. Complete the ticket in its tracker:
   - **Markdown file**: set `Status:` to `done` and check off (`- [x]`) every acceptance criterion that is met, commit that change, then push the commits. Leave an unmet criterion unchecked and tell the user about it.
   - **GitHub Issues**: push the commits, then close the issue.

Write commit messages in English, in Conventional Commits format. In every ticket commit, include the ticket's number and name, for example `01-register`. For GitHub Issues, include the issue number.

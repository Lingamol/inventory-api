## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`, recorded on the `Status:` line of each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

After `implement`, the ticket waits for the user's review. Do not commit or push ticket changes before that review, even if a skill such as `implement` says to commit. Leave its status unchanged and the issue open until the user says that the review has passed.

Exception for `implement-spec`: it may commit and merge locally on its ticket branches and its integration branch before the review. Do not push these branches or merge them into `main` before the review, unless the user asks. The tickets still keep their status until the review has passed.

When the user says that the review has passed:

1. Commit all uncommitted changes that belong to the ticket.
2. Close the ticket in its tracker:
   - **Markdown file**: set its status to `done`, commit that change, then push the commits.
   - **GitHub Issues**: push the commits, then close the issue.

Write commit messages in English, in the Conventional Commits format. In every ticket commit, name the ticket: its number and name for a Markdown ticket (for example `01-register`), or the issue number for GitHub Issues (for example `#42`).

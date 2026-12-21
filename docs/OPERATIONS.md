# Testing and deployment

## Verification strategy

The most important invariant is that a simulation result follows from the selected rule and input history. A machine that generates a case and then runs itself can miss its own mistake. The ticket checker therefore tracks a separate admission ledger and guest list. Compare it to the transition table and the five required outcomes below.

| History | Owner only | Single admission | One holder inside |
|---|---|---|---|
| Kidist enters | Allow | Allow | Allow |
| Kidist enters, leaves, returns | Allow | Deny | Allow |
| Kidist enters, leaves, then a friend enters | Deny | Deny | Allow |
| Kidist enters and a friend tries to enter too | Deny | Deny | Deny |
| A friend presents the unused ticket | Deny | Allow | Allow |

The end-to-end test also changes all policies to the same rule, searches until the reachable graph is exhausted, and checks that no false disagreement appears. In the studio, edited tests are marked for manual review because editing prose does not change the stored event IDs. For additional models, build another independent test target before using pass counts as evidence about an implementation.

| Suite | Evidence |
|---|---|
| [Engine tests](../tests/engine.test.ts) | Reachable states, deterministic transitions, equivalence, shortest paths, model and UI translations |
| [Independent gate](../tests/ticketCheck.test.ts) | Direct checks of the five examples and exhaustive sequences through depth five |
| [API tests](../tests/api.test.ts) | Sessions, storage, sealed answers, roles, isolation, versions, invitations, exports and demo boundaries |
| [Live update tests](../tests/events.test.ts) | Authenticated HTTP streams, rollback and membership filtering |
| [Provider tests](../tests/providers.test.ts) | Mocked OpenAI responses, output rejection, local fallbacks and output files |
| [Chrome tests](../tests/browser.spec.ts) | UI journeys through registered and guest sessions, team and phone responses, downloads, languages, compact screens and saved traces |

Run the commands in the [installation guide](../README.md). Keep test servers separate from the real database. Use Chrome's device toolbar to inspect additional sizes. For a manual confidentiality check, open two fresh browser profiles, submit an answer in one, and inspect the other profile's state and downloaded JSON while the round is collecting. Neither should contain the first answer. Verify that the answer becomes visible to both profiles only after reveal.

An engineer reviewing the language experience should check a mixed-script requirement with Amharic text, an English rule ID and Afaan Oromoo comments. Switch languages during a trace, compare the event IDs, and inspect a PDF and DOCX in the target readers. Automated tests cannot establish the naturalness of translations.

## Troubleshooting

* **Port in use** — Close the existing Tegebaban instance before running another. Run `Get-NetTCPConnection -LocalPort 4180 -State Listen` to identify the listener. Do not stop unrelated services. Changing PORT for a built server changes its local URL. Update the proxy target in vite.config.ts too if using development mode.
* **Missing frontend** — Run `npm.cmd run build` before `npm.cmd start`. Development mode uses Vite directly.
* **No automatic translation** — An offline match requires a known template. A manager can expand the original/translation section, choose a different destination language and save a reviewed version. Hosted translation is available only when configured and requested.
* **Cannot approve** — Reveal the round, confirm any uncertain rule in Interpretations, submit a proposal, then use an authorized role and enter a reason.
* **Browser tests cannot find Chrome** — Select the installed Edge channel as described in the root guide. Do not copy browser profile data into the repository.
* **Unexpected SQLite version** — Stop and inspect database/001.sql, database/002.sql and the migration logic in Store. Back up the previous database before upgrading. Deleting the database destroys accounts and decisions.

## Single-machine deployment

Use the production frontend built by Vite and the Node server from the project root. Express serves the SPA and API on the same origin. Keep the default loopback binding. The database is a file on E and includes human submissions. Store backups separately with restricted access. Stop all app processes before a file copy, or take a SQLite online backup. Restore to an alternative DB_PATH, then check a known account, version history and test export before rotating the active file.

The optional [Compose definition](../compose.yaml) builds the [container](../docker/Dockerfile) and uses a separate named volume. With an existing Docker installation and port 4180 free, run `docker compose up --build` from the root. Stop with `docker compose down`. The container defaults to offline mode. Its volume is managed by Docker and may be on C depending on your installation. Prefer the native Node path on a space-constrained computer.

## Release checklist

The included [GitHub Actions workflow](../.github/workflows/check.yml) defines checks for a future repository. It installs from the lockfile, runs the migration and seed, tests, builds the UI, runs browser checks and builds an image. No publishing, hosting or automatic external deployment is configured.

1. Have stakeholders review the policy library, translation quality, accessibility and required sign-off process. Introduce separate proposers and approvers or a quorum where needed.
2. Add email verification, password recovery, multi-factor authentication, member and invite revocation, guest quotas and data expiry. Provide consent before sending confidential submissions to a configured AI service.
3. Put the service behind TLS, preserve the incoming Host, enable secure cookies, configure proxy trust for the exact network path and disable buffering of the event stream. Keep keys in the server environment. Redact cookies, invitation URLs and request bodies from logs.
4. Establish monitored backups, retention, deletion and incident response. Review third-party dependencies and lockfile updates. Run security and accessibility reviews with representative users.
5. For growth, add pagination, asynchronous report rendering, PostgreSQL migrations, concurrent update tests and a shared event bus and rate-limit store before running replicas. Current live notifications work within one API process.
6. Stage releases on a separate environment and rehearse rollback. Publish only with explicit project-owner approval.

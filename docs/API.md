# Tegebaban HTTP API

The web app and API share an origin. Use the Vite URL during development or the Express URL after building. Vite forwards `/api` to Express on port 4180. Each route below begins with `/api/`.

The checked-in contract in [packages/shared/api.ts](../packages/shared/api.ts) gives exact response objects and the TypeScript `Inputs` map for every POST body. Zod validates bodies again in [app.ts](../apps/api/app.ts). A TypeScript interface alone provides no protection against a hand-crafted HTTP request.

## Transport and identity

- GET `state` reads the current session. Anonymous callers get a null user and empty collections. The authenticated payload includes the member's profile, accessible projects with nested requirements, recent project activity and personal notifications. It omits all password hashes, session digests and invitation digests.
- POST methods require `Content-Type: application/json`, even for `{}`. Success normally returns `{"ok":true}` and HTTP 200. Creation responses also return a numeric `id`. After a change, fetch `state` again. The report endpoint returns a file.
- Keep the HTTP-only `sid` cookie between requests. A successful sign-in replaces the current session. Sign-out deletes it. The server uses a seven-day absolute expiry.
- All timestamps are UTC ISO strings on the wire. The supported language identifiers are `en`, `am`, `om` and `ti`. The model identifiers are `ticket`, `seat`, `appointment`, `order`, `course` and `file`. Obtain a model's rule and event identifiers from [the engine](../packages/simulation-engine/index.ts).
- A requirement target contains `requirementId` and optionally `version`. Send the version from the screen being edited. A mismatched version returns 409, preventing a response written for one version from being attached to a replacement. If omitted, the latest version is used.

## Live collaboration

GET `events` opens a server-sent events (SSE) stream with the same session cookie. The server sends a single `refresh` signal when a different member commits a logged action in a shared project. Use `new EventSource('/api/events')`, then call GET `state` when `event.data === 'refresh'`. The writing client refreshes after its own POST. Close the stream on sign-out.

No identifiers, names or answer text travel in the signal. The normal state endpoint still applies all disclosure checks. Each delivery rechecks the session and project membership. Heartbeat comments every 20 seconds keep idle connections open and close expired sessions. Anonymous requests receive HTTP 401.

This stream operates within a single API process. A reconnect should fetch a fresh snapshot to cover missed messages. Keep periodic refresh as a fallback and disable proxy buffering for the stream. A horizontally scaled deployment would need a shared event transport. Run `npm test -- tests/events.test.ts` to exercise three real HTTP streams, rollback, membership changes and session revocation.

## Run one complete approval in PowerShell

Start the API first. This script uses a new private demo project, needs no paid service and leaves existing accounts untouched. Run it from the project root.

```powershell
$base = 'http://127.0.0.1:4180/api'
New-Item -ItemType Directory -Force -Path .cache | Out-Null
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
function Invoke-TegebabanAction($route, $payload) {
    $json = ConvertTo-Json -InputObject $payload -Depth 8
    Invoke-RestMethod -WebSession $session -Method Post -Uri "$base/$route" -ContentType 'application/json' -Body $json
}
Invoke-TegebabanAction demo @{lang='en'}
$state = Invoke-RestMethod -Uri "$base/state" -WebSession $session
$project = $state.projects[0]
$ticket = $project.requirements | Where-Object domain -eq 'ticket'
$ticket.answers | Format-Table name,role,ruleId,text
$ticket.shortest
$target = @{requirementId=$ticket.id; version=$ticket.version}
$proposal = Invoke-TegebabanAction propose ($target + @{ruleId='owner'; text='Only Kidist may enter and re-enter.'})
Invoke-TegebabanAction vote ($target + @{decisionId=$proposal.id; action='approve'; reason='The campus checks IDs at the gate.'})
$export = @{projectId=$project.id; requirementId=$ticket.id; lang='en'; kind='tests'; format='feature'}
Invoke-RestMethod -Method Post -Uri "$base/report" -WebSession $session -ContentType 'application/json' -Body (ConvertTo-Json $export) -OutFile ".cache/ticket-$($ticket.id).feature"
Invoke-TegebabanAction logout @{}
```

## Account and project operations

| POST route | Input | Server behavior |
|---|---|---|
| `demo` | `lang` | Creates a private guest session with simulated participants and six requirements. Guest sign-in cannot be recovered after logout. |
| `signup` | `name, email, password, lang` | Creates a user, private workspace and session. Passwords require at least eight characters and at most 72 UTF-8 bytes. |
| `signin` | `email, password` | Verifies the stored bcrypt hash and opens a session. |
| `logout` | `{}` | Invalidates the session and clears the cookie. |
| `profile` | `name` or `lang` or both | Updates only the caller. |
| `projects` | `name, languages` plus optional `description, objectives, appType` | Creates a project under the caller's workspace. Creator becomes admin. |
| `invite` | `projectId, role` | Returns a 48-hour, single-use `token` to include in `/?invite=...`. It grants the selected role to the first eligible account that redeems it. Share the URL privately. |
| `join` | `token` | Redeems an unexpired invitation and returns the project ID. Demo guests cannot join live projects. Existing members cannot elevate their role with an invitation. |
| `notify` | optional `id` | Marks one personal notification as read, or all personal notifications when omitted. |

## Requirement lifecycle

| POST route | Input | Server behavior |
|---|---|---|
| `requirements` | `projectId, domain, text, lang, mode` plus optional `structured` string map | Stores the original, questionnaire answers and an independent AI or demo interpretation. `mode` is `team` or `phone`. |
| `revise` | Target plus submission fields. For custom models include the full `domain` object and `confirmedModel: true`. | Appends a version and starts collection again. Superseded approvals, pending decisions and their tests enter review. The model family stays fixed. |
| `interpret` | target, `text, lang, ruleId`. Phone mode also needs `name, role`. | Stores one member's answer. Team identity and role come from the session and database. Only the author can record phone participants. |
| `reveal` | target | Requires every current human team member, or two phone participants, to have submitted. Reveals the comparison and computes the shortest divergence. |
| `confirm` | target, `answerId, ruleId` | Confirms the uncertain mapping, recomputes disagreement and clears obsolete analysis. Original submitted text stays intact. |
| `translate` | target, destination `lang`, optional `answerId`, optional `text` | Without text, stores an automatic translation or an exact demo template match. Supplied text requires a manager and becomes human-reviewed. Answer translation is disabled until reveal. |
| `analyze` | target, `lang` | Generates language-specific review suggestions after disclosure. Inspect the result's `source`. Provider choices cannot approve decisions. |
| `simulate` | target, `rules` and `events` arrays | Validates identifiers and replays the trace server-side. The current member's most recent trace appears as `lastRun`. Up to 100 rules and 200 events. |
| `comment` | target, `text` | Adds a dated discussion entry after disclosure. |
| `propose` | target, `text, ruleId` | Creates a pending decision and returns its ID. Uncertain AI mappings require confirmation first. |
| `vote` | target, `decisionId, action, reason` | Accepts `approve`, `reject` or `changes`. A single authorized sign-off finalizes the decision and generates cases in the approver's language. Other actions reopen discussion. |
| `test` | case `id` and edited fields | Allows title, preconditions, steps, data, expected, priority or status. Status can be `draft` or `reviewed`. Superseded cases stay locked. |
| `report` | `projectId, kind, format, lang`, optional `requirementId` | Returns an attachment. PDF and DOCX accept an additional `extraLangs` array, such as `["am","om","ti"]`, to include multiple languages in one document. |

Report kinds are `srs`, `conflicts`, `agreement`, `acceptance`, `tests`, `traceability`, `security` and `summary`. Formats are `pdf`, `docx`, `csv`, `json`, `xlsx`, plus `feature` for tests or acceptance. Decision and test arrays include superseded versions. Filter by `version` when computing current coverage.

### Custom model submission

For `POST /api/requirements`, supply a model object in place of the preset domain name. An author reviews the options before setting `confirmedModel`. The server validates all dimensions, labels and destinations. For example, use the ID of a project you belong to in this request.

```json
{
  "projectId": 1,
  "mode": "team",
  "lang": "en",
  "text": "Only managers can approve requests.",
  "confirmedModel": true,
  "domain": {
    "kind": "custom",
    "name": "Request approval",
    "states": ["Pending", "Approved"],
    "events": [
      {"actor": "Manager", "action": "Approve"},
      {"actor": "Other user", "action": "Approve"}
    ],
    "rules": [
      {"label": "Managers only", "cells": [[1,-1],[-1,-1]]},
      {"label": "Both roles", "cells": [[1,1],[-1,-1]]}
    ]
  }
}
```

The table uses zero-based state rows and event columns. A destination of `-1` denies an action. All other cells point to allowed destination states. The initial state is always the first one. In the example, applying `e1` immediately distinguishes `r0` from `r1`. Use the returned requirement ID and current version on subsequent requests. For a custom revision send the full updated model and confirmation with `requirementId` and `version` instead of `projectId`. Every custom revision after the first requires the current version on targeted writes. The `versions` array includes each historical domain for review.

## Authorization matrix

Every human role can read its own projects, submit requirements and team answers, run comparisons, request translations and analysis, comment, propose decisions, export reports and create a separate project. Additional permissions are project-scoped.

| Capability | Admin | Manager | Client | Developer | Analyst | QA | Security |
|---|---|---|---|---|---|---|---|
| Invite ordinary members | Yes | Yes | | | | | |
| Invite an admin or manager | Yes | | | | | | |
| Revise, confirm uncertain mappings, review translations | Yes | Yes | | | | | |
| Reveal a complete team round | Yes | Yes | Author | Author | Author | Author | Author |
| Run a phone round | Author | Author | Author | Author | Author | Author | Author |
| Approve, reject or request changes | Yes | Yes | Yes | | | | |
| Edit or review test cases | Yes | Yes | | | | Yes | |

The AI role has no login, invitation, vote or management privileges. A phone participant's self-selected role is a discussion label. Only the signed-in account possesses permissions. Phone mode protects answers during handoff but cannot authenticate the two people independently. For accountability, use separate accounts in team mode.

## Error handling

Responses have an `error` key with a stable code for translation. HTTP 400 covers invalid inputs including unknown rule IDs. 401 covers a missing session or incorrect credentials. 403 covers a forbidden operation. 404 hides inaccessible resources. 409 covers duplicate submission, stale version, incomplete phase, closed phase or uncertainty. An expired or used invitation returns 410. An unsupported offline translation returns 422. Request limits return 429. A failed configured provider returns 502. After a conflict, refetch and show the current state before retrying.

## Security and deployment considerations

The server binds to loopback by default. Use a TLS terminator, preserve the original Host header, set `COOKIE_SECURE=true` and serve the built app from the same origin before remote use. Keep `OPENAI_ENABLED` off for local-only work. Invited users in a demo-owned project always use the offline provider. Database access is parameterized. Test field names come from a fixed server allowlist. The API accepts JSON only, limits body size, rejects cross-origin browser writes and supplies HTTP-only SameSite cookies. Rate limits are in memory per IP and process. API responses carry `Cache-Control: no-store`.

This implementation targets a single local instance. Before public deployment, add account recovery and verification, invitation revocation and member removal, a data retention policy, abuse controls for guest creation, consent and quotas for hosted AI, signed-off backup procedures and monitoring. Review policy for who can finalize decisions. The current single-signature model allows an authorized proposer to approve their own proposal. Neither multi-party quorum nor separation of duties is enforced.

Run `npm test -- tests/api.test.ts` for HTTP-level examples. Test setup disables paid providers. A test deliberately supplies a fake key and a blocked network stub to verify the offline boundary.

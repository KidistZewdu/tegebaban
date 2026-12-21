# Engineering guide

**Project owner and lead software engineer** — Kidist Zewdu, Bahir Dar University

## The problem

A client may think that one ticket identifies one person. A developer may count successful scans. An agent may count simultaneous occupants. These distinctions affect real people at the gate. Agreeing to the wording alone leaves the dispute unresolved.

Tegebaban asks each person for a private explanation and a behavioral rule. It runs the rules against identical events, finds a witness to the disagreement, then records an explicit decision. Anyone reviewing the project can follow a decision to the tests generated from it.

## Who does what

```mermaid
flowchart LR
  Owner[Project administrator] --> Create([Create project and invite members])
  Owner --> Manage([Revise requirements and review mappings])
  PM[Project manager] --> Manage
  Person[All project members] --> Submit([Write a requirement])
  Person --> Interpret([Answer privately])
  Person --> Compare([Compare scenarios and discuss])
  Person --> Propose([Propose a decision])
  Agent[Simulated or hosted AI] --> Suggest([Interpret original and suggest questions])
  Client[Client] --> Vote([Approve, reject or request changes])
  PM --> Vote
  Owner --> Vote
  Vote --> Generate([Generate tests after approval])
  Dev[Developer] --> Compare
  Analyst[Business analyst] --> Propose
  QA[QA engineer] --> Review([Edit and review generated tests])
  Security[Security reviewer] --> Audit([Review permissions and privacy])
  Person --> Export([Download reports])
```

The [authorization matrix](API.md#authorization-matrix) defines the complete access rules. The owner is the initial administrator of a project. Every new account also has its own workspace. Permissions follow membership in each project.

## Functional requirements and evidence

| Requirement | Implementation | How to check |
|---|---|---|
| FR-01 Keep different teams' work separate | Session-based reads, project memberships and permission rows | Try an unrelated user's project ID in the API tests |
| FR-02 Capture original text and translations | Versioned originals, locale on each submission, translations stored separately | Expand the original and translation panel in the room |
| FR-03 Avoid influencing answers | Independent AI call, sealed collection, explicit reveal | Compare two signed-in sessions before and after reveal |
| FR-04 Demonstrate behavior | Six preset families and user-defined state tables, versioned rules, replayable traces | Compare the same action across all lanes |
| FR-05 Find a short counterexample | Breadth-first search with a visited set | Compare the three festival rules and then only single and holder |
| FR-06 Document decisions | Discussion, proposals, approval rationale, author and timestamp | Request a change, then approve a replacement |
| FR-07 Keep tests traceable | Generate from the approved rule in the vote transaction | Compare the test, decision and version IDs |
| FR-08 Identify outdated evidence | Revision invalidates old tests and active decisions | Open Test cases after revising an approved requirement |
| FR-09 Make results portable | Eight projections and six download formats | Open the four-language [conflict example](ticket-conflict.pdf) |
| FR-10 Show progress | Workspace metrics, event history and notifications | Submit a team answer and watch the response count change |

## System architecture

```mermaid
flowchart TB
  Web[React client] -->|JSON and cookie| HTTP[Express routes and Zod]
  HTTP -->|Refresh events| Web
  HTTP --> Workflow[Workflow service]
  HTTP --> AI[Provider selection and validation]
  AI --> Preset[Offline presets]
  AI -. Optional .-> OpenAI[OpenAI Responses]
  Workflow --> Engine[Deterministic state machines]
  Web --> Engine
  Workflow --> Store[SQLite store]
  Store --> DB[(Database and migration version)]
  Store --> Projection[Project-scoped read model]
  Projection --> HTTP
  Projection --> Reports[Report generator]
  Reports -->|Download| Web
  Web --> Gate[Independent ticket gate]
```

### Read the source in this order

1. Start with [the model definitions](../packages/simulation-engine/models.ts). For the owner policy, a visitor must be Kidist and the gate must be empty. Compare this with the independent [ledger-based gate](../packages/simulation-engine/ticketCheck.ts).
2. Read the [search walkthrough](../packages/simulation-engine/README.md) and the [engine](../packages/simulation-engine/index.ts). Finite inputs and pure transitions let both the server and the browser compute the same result.
3. Follow [the shared API types](../packages/shared/api.ts) into [the routes](../apps/api/app.ts). A role submitted in a phone answer labels the answer. The authenticated project membership controls what the caller may do.
4. Inspect [workflow.ts](../apps/api/workflow.ts) for transitions and [store.ts](../apps/api/store.ts) for which data may leave the server. Compare the SQL to [the ER diagram](DATABASE.md).
5. Open [main.tsx](../apps/web/src/main.tsx), [requirement.tsx](../apps/web/src/requirement.tsx), [studio.tsx](../apps/web/src/studio.tsx) and [tests.tsx](../apps/web/src/tests.tsx). Track how a user's choice becomes a proposed policy, then a reviewed case.
6. Read the [AI and report guide](providers.md) to distinguish generated suggestions, preset behavior and approved requirements.

### Deliberate engineering choices

The React and TypeScript frontend uses native controls, Lucide icons, a small hash router and ordinary CSS. The application has a single session tree and a short list of screens. Hash links work on refresh without a route-specific server. Forms use browser validation plus Zod at the actual API boundary. The explicit studio lanes and event timeline expose the output of each transition. The structured rule view includes the underlying graph.

Node 24 includes the SQLite driver used here. Direct SQL makes joins, indexes, partial uniqueness and transactions visible to a student reading the implementation. A single-process database keeps local setup small. This choice means synchronous queries and writes share the API event loop. Move expensive exports to workers and use a connection-pooled PostgreSQL repository for a multi-instance service. The current runtime has no Prisma or PostgreSQL path.

An authenticated server-sent event asks affected members to refetch their authorized state. A heartbeat and an occasional refresh handle sleeping tabs and dropped connections. An event carries no answer text. A collaboration session needs one-way change notifications, while writes already use HTTP. Separate cookies require separate browser profiles for two people on one computer.

### Main workflow

```mermaid
stateDiagram-v2
  [*] --> Collecting: Original saved
  Collecting --> Revealed: All required people answered and authorized person reveals
  Revealed --> Revealed: Confirm uncertain mapping or comment
  Revealed --> Pending: Propose rule
  Pending --> Revealed: Reject or request changes
  Pending --> Approved: Authorized approval and generated tests
  Approved --> Collecting: New version marks earlier evidence for review
  Pending --> Collecting: Revise
  Revealed --> Collecting: Revise
```

A simulated agent offers one preset policy when no key is enabled. An unrecognized requirement receives an uncertainty flag. The reviewer must confirm a policy before anyone can propose a final decision. A person can adjust the proposal's explanation. The chosen rule determines execution, so read the rule and explanation together. A human reviewer must reconcile contradictions between them.

### Language design

The interface catalogue uses one stable key per line followed by English, Amharic, Afaan Oromoo and Tigrinya. Model phrases, assistant messages and export labels live in their respective packages. The UI reads the language from the profile, with a local preference for signed-out users. The event IDs, selected policies, form values and cursor stay independent of the language. The browser serves Inter, Manrope and Noto Sans Ethiopic locally. The API stores original text, original language and translation provenance.

To add a language, extend the language types and checks, add entries to all four catalogues, update the UI selector and locale tests, and check font coverage in HTML, Word, spreadsheets and PDF. Have a fluent reviewer check domain-specific terms, especially denial, permission and refund wording.

### Dashboard arithmetic

Metrics run over projects visible to the signed-in account. Approval progress counts approved current versions divided by all current requirements. Test coverage counts requirements with at least one current-version test divided by all requirements. Both use one vote per requirement regardless of how many tests it has. An empty workspace displays 0/0 and an empty bar.

Pending responses sum missing human answers in collecting rounds. Unresolved disagreements count divergent requirements without a current approval. The ambiguity indicator counts requirements with divergent revealed rules or a mapping flagged uncertain. It measures evidence in this model and cannot infer every possible ambiguity from prose. Generated test count includes historical cases. Version history counts edits after the initial submissions. The activity feed displays recent recorded events. No confidence percentage is inferred.

## Non-functional goals and limits

| Concern | Current approach | Remaining validation |
|---|---|---|
| Correctness | Pure transitions, BFS, independent festival gate, version guards | Add independent targets for the five other domains |
| Privacy | Membership-scoped data, confidential phase, restricted reports | Separate production operations and define retention |
| Reliability | SQLite transactions, foreign keys and restart tests | Restore drills and fault injection under load |
| Accessibility | Semantic controls, keyboard focus, text alongside colors, responsive layout | Screen reader study and formal WCAG audit |
| Performance | Finite search, local assets, change notifications | Pagination and benchmarks on representative team sizes |
| Maintainability | Shared types, SQL migration, isolated packages and CI definition | Exercise release procedures on a staging environment |

## Security review exercise

An outsider tries to use an invitation twice. Locate the digest lookup, expiry and redemption condition. A member tries to inspect an unrevealed answer through a report. Locate the state projection and the renderer's additional check. A developer submits an approval request directly. Trace the decision permission check before the database write. Each example is a useful small integration test.

The server accepts bounded JSON payloads and exports data from an authorized projection. It does not accept file uploads or run model-generated scripts. Passwords use bcrypt with a 72-byte limit, sessions use HTTP-only cookies and random tokens, and invitation links are single-use for 48 hours. Audit and notification records link actions to members and projects. Rate limits are process-local. An operator with disk access can read submissions. Protect the database, backups and traces. Signing out ends the session. Closing a tab alone leaves a session active until its cookie expires.

## Presentation exercise

Ask the audience to predict what happens on the first scan, the second scan after an exit, and a friend's first scan. Let the class commit to a prediction. Run the scenarios and ask why one policy spends the admission while another checks identity. Show the shortest disagreement, approve a rule, export its feature file, then change the requirement and show the previous tests marked for review.

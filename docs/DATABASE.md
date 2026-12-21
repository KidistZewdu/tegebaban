# Data model and migrations

The local application uses SQLite through the Node.js 24 `node:sqlite` driver. Open [database/001.sql](../database/001.sql) alongside [store.ts](../apps/api/store.ts) to follow the relationships and the authorized read model. [workflow.ts](../apps/api/workflow.ts) contains the transactional domain operations.

## Local database

From the repository root, run either command as needed.

```powershell
.\node_modules\.bin\tsx.cmd apps/api/index.ts --migrate
.\node_modules\.bin\tsx.cmd apps/api/index.ts --seed
```

Ordinary startup applies pending migrations too. The default database is `database/tegebaban.sqlite`. An explicit `DB_PATH` can point to another private location on the E drive. Never put the database inside the frontend's public or build directories. The seed command adds an idempotent reference project with a synthetic identity. Try Demo creates fresh project data from the same generator for each guest. There is no reusable guest password.

Reference rows and guest rows remain on disk across restarts. Session expiry removes access, without deleting the corresponding project. This helps students inspect activity after a test. A public service should have a separate expiration and deletion policy for abandoned demos.

## Entity relationships

Mermaid renders the following diagram in compatible Markdown viewers. Each intermediate join table explicitly records membership, privileges or a versioned child relationship.

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : opens
    USERS ||--o| WORKSPACES : owns
    USERS ||--o{ WORKSPACE_MEMBERS : joins
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : contains
    WORKSPACES ||--o{ PROJECTS : contains
    USERS ||--o{ PROJECTS : owns
    USERS ||--o{ PROJECT_MEMBERS : joins
    PROJECTS ||--o{ PROJECT_MEMBERS : contains
    ROLES ||--o{ PROJECT_MEMBERS : assigns
    ROLES ||--o{ PERMISSIONS : grants
    PROJECTS ||--|{ PROJECT_LANGUAGES : supports
    PROJECTS ||--o{ INVITATIONS : issues
    ROLES ||--o{ INVITATIONS : grants
    PROJECTS ||--o{ REQUIREMENTS : contains
    SIMULATION_MODELS ||--o{ REQUIREMENTS : models
    REQUIREMENTS ||--|{ REQUIREMENT_VERSIONS : preserves
    REQUIREMENT_VERSIONS ||--|{ INTERPRETATIONS : collects
    INTERPRETATIONS ||--|| BUSINESS_RULES : maps
    REQUIREMENT_VERSIONS ||--o{ TRANSLATIONS : localizes
    INTERPRETATIONS o|--o{ TRANSLATIONS : localizes
    REQUIREMENT_VERSIONS ||--o{ SIMULATION_RUNS : explores
    SIMULATION_RUNS ||--o{ SIMULATION_EVENTS : orders
    REQUIREMENT_VERSIONS ||--o| CONFLICTS : exposes
    REQUIREMENT_VERSIONS ||--o{ ANALYSES : reviews
    ANALYSES ||--o{ CLARIFICATION_QUESTIONS : asks
    REQUIREMENT_VERSIONS ||--o{ COMMENTS : discusses
    REQUIREMENT_VERSIONS ||--o{ DECISIONS : proposes
    DECISIONS ||--o{ APPROVALS : records
    DECISIONS ||--o{ TEST_CASES : generates
    PROJECTS ||--o{ REPORTS : exports
    PROJECTS ||--o{ AUDIT_LOGS : records
    AUDIT_LOGS ||--o{ NOTIFICATIONS : signals
    USERS ||--o{ NOTIFICATIONS : receives
```

The diagram omits repeated user references for readability. The SQL migration also links authors, reviewers, simulation operators, voters, invitation issuers, redeemers and report requesters to users.

## How a requirement evolves

1. An authenticated member creates a requirement. The server executes independent interpretation before writing the initial revision. The provider receives the requirement text and domain rules. Human answers do not exist at this stage. A transaction inserts the requirement, immutable version text, independent answer, structured mapping and audit event together.
2. The active revision is identified by `(requirementId, version)`. A team answer is unique per revision and user. The two phone answers have null user IDs, with participation count enforced by the transactional service. The live response target is the current count of non-synthetic members. Adding a person to a collecting team round increases the required count.
3. Collection exposes aggregate progress and whether the caller answered. Both the state endpoint and report renderer use the redacted read model. Answer-dependent routes also check disclosure before accessing any answer. A signed-in member cannot reveal until the required count has submitted. Data remains legible to operators with direct database access.
4. On reveal, deterministic breadth-first search stores the shortest divergent sequence, when present, in `conflicts`. A confirmed change to an uncertain mapping recomputes the comparison. Speculative rule changes in the studio record a trace without changing human answers.
5. A proposed decision refers to one rule and one revision. A partial unique index prevents concurrent active proposals or approvals for that revision. An authorized vote records account, timestamp, reason and outcome. Approval and generated test insertion share a transaction. A failure rolls back both.
6. An edit inserts a new version. Old pending or approved decisions and the associated test cases become `review`. Previous original text and approval records remain available. Current answers, translations, discussions and traces are selected by active version. Old versions' detailed answers and comments remain in storage but are excluded from the current response.

The UI can follow `test_cases.decisionId → decisions.(requirementId, version) → requirement_versions` to explain which exact proposal caused a test to exist. Test rows store executable event identifiers separately from localized prose. JSON columns capture bounded model-specific structures such as questionnaire fields, graph representations and event outcomes. Membership, versions, decisions and traceability relationships use relational keys.

## Transactions and migration practice

Foreign-key enforcement and write-ahead logging are enabled for each connection. The process uses `BEGIN IMMEDIATE` for short groups of writes. AI requests and file rendering run outside these transactions. Version checks protect asynchronous results from being applied to a superseded revision. The default read model is designed for small teams and currently returns the accessible project tree in one request. A larger installation will need paginated queries, scoped subscriptions and database-specific concurrency testing.

The initial migration sets SQLite's `user_version` to 1. [Migration 002](../database/002.sql) upgrades it to 2 and registers the custom model family. Preset versions retain null snapshots. For custom requirements, each version stores an immutable `customModel` JSON snapshot. The API validates the table before writing and when hydrating the version. Read the snapshot for the relevant version when interpreting an event or rule ID. Startup applies missing migrations in order inside a transaction. Unknown versions stop startup. Back up the database before an upgrade. Version 1 application code requires a version 1 database.

Treat the main database and its `-wal` / `-shm` companions as private. Use SQLite's online backup facility, or close all app connections cleanly before copying the database. Validate restoration using a separate `DB_PATH`. File permissions and host storage encryption matter because ordinary requirement data is stored as readable text. Passwords use bcrypt hashes. Sessions and invitations store only digests of randomly generated opaque keys.

For a PostgreSQL deployment, port SQLite-specific types, auto-generated keys, JSON functions and indexes, then replace the synchronous Store with a transaction-aware PostgreSQL repository. Repeat the isolation, duplicate-write, versioning and approval tests with multiple connections. The current schema and runtime target SQLite exclusively.

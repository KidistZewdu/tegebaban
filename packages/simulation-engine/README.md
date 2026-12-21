# How Tegebaban finds a disagreement

Think of the festival gate as a small machine. It remembers just enough to decide the next request. An **event** is one request, such as Kidist entering the festival. A **state** records the facts left after a request. A **rule** determines which requests succeed and how the state changes.

## Try an experiment

From the project root on Node.js 24, run this in PowerShell.

```powershell
node -e "import {shortest,run} from './packages/simulation-engine/index.ts'; const rules=['single','holder']; const path=shortest('ticket',rules); console.log(path); console.table(run('ticket',rules,path).flatMap(s=>s.results.map((r,i)=>({event:s.event,rule:rules[i],state:r.state,allowed:r.allowed}))))"
```

This compares the developer's single-admission policy with the AI participant's one-person-at-a-time policy. Both accept the first scan. Both let Kidist leave. The shortest way to demonstrate their disagreement requires three requests.

| Request | Single admission | One at a time | Current decision |
| --- | --- | --- | --- |
| Kidist enters | Inside | Inside | Both admit |
| Kidist leaves | Outside, spent | Outside, reusable | Both record exit |
| Kidist enters | Outside, spent | Inside | Deny vs allow |

Now include `'owner'` in the array. One request is enough. A friend who presents the unused ticket before Kidist is rejected by the owner-only rule and admitted under the other two.

## What counts as disagreement?

The engine compares each event's decision and effect using stable IDs. The explanations, translations and private state of each model can differ even when both issue the same response. On exit, both rules emit `exit`. The next scan makes the difference visible. A refund to store credit and a refund to the original payment method have distinct effects even when both are approved.

The following diagram shows the states of a **pair** of interpretations. The nodes contain the state of the single-use machine followed by that of the holder machine. For clarity only Kidist's scans are shown.

```mermaid
flowchart LR
    A["unused, unused"] -->|enter| B["kidist, kidist"]
    B -->|enter again, both deny| B
    B -->|leave| C["spent, outside"]
    C -->|enter| D["spent, kidist"]
    D -->|leave| C
    classDef difference fill:#fef3c7,stroke:#b45309,color:#7c2d12
    class D difference
```

## Breadth-first search

1. Remove duplicate rule IDs. Identical rules starting from the same state always produce identical traces.
2. Put the tuple of initial states in a first-in, first-out queue with an empty path. Record the tuple in a visited set.
3. Remove the next tuple. For each possible event, ask every machine for its response to that same event.
4. If an output differs, return the current path followed by the event. Check this **before** consulting the visited set. Reading a file can expose different permissions even though neither machine changes state.
5. Otherwise, enqueue each previously unseen tuple once with its new path. Continue until the queue is empty. An exhausted queue means the chosen rules agree on all reachable event sequences within the model.

Every step costs one event. The queue examines paths in increasing length, so the first disagreement has the fewest events. Event declaration order breaks ties. A nine-minute clock advance counts as one event. Shortest refers to the number of user actions, independent of elapsed simulated time.

For `k` distinct rules with reachable state counts `s₁…sₖ`, at most `s₁ × … × sₖ` tuples exist. If `V` tuples are visited and `A` event types are possible, at most `V × A × k` transition evaluations run. The small built-in domains keep the queue manageable. The queue stores paths for readability. With a maximum search depth `D`, memory is bounded by `O(V × (k + D))` for these bounded state IDs. For larger models, store a predecessor pointer and one event per tuple, reconstruct the path on demand, and enforce a resource budget with a distinct inconclusive result.

## Where to read and change the code

| File | What to inspect |
| --- | --- |
| [models.ts](models.ts) | Actors, action IDs, synthetic fixtures, state transitions and scenario traces for each domain |
| [index.ts](index.ts) | Input checks, replay, search, structured descriptions and generation of tests |
| [translations.ts](translations.ts) | Domain text in Amharic, Afaan Oromoo and Tigrinya keyed by English phrases |
| [ticketCheck.ts](ticketCheck.ts) | Independent guest-list and admissions ledger for checking the generated gate tests |
| [engine.test.ts](../../tests/engine.test.ts) | Boundary tests, locale invariants and exhaustive shorter-path checks |
| [ticketCheck.test.ts](../../tests/ticketCheck.test.ts) | Cross-checks against the independent gate implementation |

The `describeRule` function enumerates reachable states. Its transition table lists allowed actions with their next state and effect. Missing transitions are denied and leave the state unchanged. `permissions[event]` lists the states where its actor may execute that event. The UI and API pass IDs to these checked-in models. No text, translation, or AI output is interpreted as code.

## Model assumptions

| Domain | Deliberate simplification |
| --- | --- |
| Festival | One ticket, its registered owner and one friend. Exits must match the current occupant. |
| Appointment | One slot. An instant request, staff confirmation or a deposit can secure it. |
| Last seat | Customers A and B can act in any order. Checkout and payment are simulated. A hold expires exactly at minute ten. |
| Order | A single prepaid order can be packed, dispatched, cancelled or refunded. Refunds are all-or-nothing. |
| Course | One student and one seat. An approved waiver may substitute for a grade. A full course may allow a waiting list. |
| File | A shared link, one named guest and one outsider. Revocation clears both invitation and link. |

Every preset domain also models denial of an outsider's request for personal contact information. That domain rule illustrates a privacy requirement. Actual account and project access checks belong to the API.

## Custom models

[custom.ts](custom.ts) compiles a reviewed table into the same machine interface. [The draft helper](../shared/draft.ts) recognizes a small set of affirmative English phrases or a list of explicit transitions in any language. It suggests an alternative by changing access for a second actor or changing the outcome of repeating the first action. Treat those alternatives as questions to discuss. Check each state before confirming the model. See the [API example](../../docs/API.md#custom-model-submission) for the storage shape.

Each revision assigns state IDs `s0…`, action IDs `e0…` and rule IDs `r0…` by index. User labels remain plain text. The initial state is `s0`. An allowed action can return to the same state. A denied action leaves the current state unchanged. The comparison examines both permission and destination. Until the first disagreement all alternatives must be in the same state, so the search visits at most six agreeing tuples for this table format. The live preview checks all options, while the studio compares participants' submitted choices.

For each reachable state the engine remembers a shortest prefix. It appends each action in turn and records the expected outcome, including denials and loops. The 6 × 6 bound gives at most 36 cases per approved table. Changes to the model open a new private round. Historical decisions keep the original snapshot, and old test cases move to review. Model replay checks consistency with the approved table. A separate application adapter is needed to evaluate a real implementation.

## Extending and testing a model

To add a rule, give it a unique stable ID, specify its constraints and edit the domain's transition function. Add cases where the rule permits, denies and reaches a boundary. Keep time and other state dimensions finite. Regenerate the relevant translations, including any new reason phrases. Editing an existing rule's semantics requires a plan for historical replay, such as versioning the model ID. Persisted traces depend on stable semantics.

The generated cases exercise the approved policy on predefined traces, including functional, positive, negative, permission, privacy, boundary and business behavior. They are examples of expected results. Only the festival has a second implementation for executable comparison. Other domains need a test adapter to a real product before the tests can validate that product.

Run the focused checks from the project root.

```powershell
npm test -- tests/engine.test.ts tests/ticketCheck.test.ts
```

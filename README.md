# Tegebaban — ተግባባን?

[**Launch Tegebaban**](https://kidistzewdu.github.io/tegebaban/) · [Watch the 30-second demo](https://kidistzewdu.github.io/tegebaban/tegebaban.mp4) · [View a sample report](docs/ticket-conflict.pdf) · [Run the full app](#run-the-full-app)

[![Tegebaban festival ticket simulation. When a guest returns, two rules allow entry and one denies it.](apps/demo/public/preview.png)](https://kidistzewdu.github.io/tegebaban/)

**“One ticket is valid for one person.”** If the guest leaves the festival and comes back, should the gate open? The answer depends on whether the ticket belongs to its owner, admits someone just once, or allows one person inside at a time.

Tegebaban lets a team compare interpretations of a software requirement before writing code. Run the same events under different rules, find the shortest sequence where the results disagree and turn a decision into acceptance tests.

Project owner and lead software engineer — Kidist Zewdu, Bahir Dar University.

## Try the interactive demo

1. Open [the festival example](https://kidistzewdu.github.io/tegebaban/) and select **Replay**. On the third step, only the single-use rule refuses re-entry.
2. Select **Find Shortest Disagreement**. A friend tries to enter first. Now only the owner-only rule refuses admission.
3. Open **Test cases** under any rule. Choose **Download JSON** to save its expected outcomes.

The public demo runs the same simulation engine in your browser. Try festival tickets, appointments, seat reservations, refunds, course registration and file sharing in English, Amharic, Afaan Oromoo or Tigrinya. It uses fictional examples and requires no account or API key. Reloading resets the simulation.

## Run the full app

The full app adds private team responses, custom models, approvals, persistent SQLite projects and report exports. Install Node.js 24 and npm, then run these commands from the repository directory.

```sh
npm ci
npm run build
npm start
```

Open [Tegebaban on port 4180](http://127.0.0.1:4180/) and follow the [two-minute demo](#two-minute-demo). Startup applies missing migrations. Press Ctrl+C to stop the server. The [session endpoint](http://127.0.0.1:4180/api/state) returns JSON. Do not share its signed-in contents.

### Build the public demo locally

After `npm ci`, run `npm run build:demo` and `npm run preview:demo`. Open [the demo on port 4287](http://127.0.0.1:4287/). To test the built bundle in Chrome, stop the preview first, then run `npm run test:demo`. The [demo workflow](.github/workflows/demo.yml) publishes only `apps/demo/dist` to GitHub Pages after checks pass on `main`.

### Windows installation with a project-local cache

Run these optional PowerShell commands from the repository directory if you prefer to keep npm and temporary files together.

```powershell
New-Item -ItemType Directory -Force -Path .cache\tmp | Out-Null
$env:TEMP = (Resolve-Path .cache\tmp).Path
$env:TMP = $env:TEMP
$env:npm_config_cache = (Join-Path (Get-Location) '.cache\npm')
npm.cmd ci
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run build
npm.cmd start
```

These environment variables apply to this PowerShell session. The local .npmrc also directs npm's cache into the project. The database lives at database/tegebaban.sqlite. Startup applies missing migrations automatically. The seed command creates a private reference dataset once. Visitors use their own separate sample project. No Docker, database service, AI key or subscription is needed. The initial dependency installation requires access to the npm registry unless the cache is complete.

### Development

Stop the built server before using the two-server development command.

```powershell
npm.cmd run dev
```

Open [Vite on port 5198](http://127.0.0.1:5198/). Vite forwards /api to [Express on port 4180](http://127.0.0.1:4180/api/state). Use one origin throughout a test. The built-in script watches changes to both applications. Set environment variables in an optional .env copied from [.env.example](.env.example). Keep OPENAI_ENABLED=false for offline operation.

## Two-minute demo

1. Choose **Try Demo**. No credentials are required. Each new guest gets a private Campus Festival project with fictional collaborators. Sign out before starting a fresh guest session.
2. Read “One ticket is valid for one person.” Select **Use this interpretation** under the rule you expect. This preselects a proposal without changing any stakeholder answer.
3. Select **Kidist returns** and **Run simulation**. The second scan fails under the developer's single-use interpretation. Try **Step**, **Replay** and **Save simulation**.
4. Select **Find Shortest Disagreement**. A friend presents the unused ticket before Kidist. The client refuses entry. The developer and the simulated agent admit the friend.
5. Open **Edit rules**. Set all three to **Owner only** and search again. The search reports agreement. Restore the original rules. These experiments affect only your simulation.
6. In **Resolution**, review the consequence and question, choose a rule, propose a resolution, and give a reason for approval. For a demonstration, use a rationale such as “The festival checks the registered student's ID on each entry.” Click **Approve and generate tests**.
7. Open **Test cases**, choose **Run tests**, then download Gherkin or a spreadsheet. The festival gate is an independent executable demonstration. The other models replay their event traces.
8. Use the requirement picker to explore appointments, the last seat, refunds, course registration and file permissions. All payments and identities in the examples are simulated.

### Independent answers

Use **Get started** for a persistent account. Create a project. In **Team**, choose a role and generate a link. Open it in another browser profile or a private browser on the same computer and sign up or sign in. Invite all participants before submitting the requirement. An invitation to a loopback address only works on that computer.

Choose **Requirements → New requirement**. Select one of the six built-in models or **Build your own**. Each person chooses a rule and explains their understanding privately. Once everyone answers, the author or a manager can reveal a team round. An uncertain suggestion needs confirmation in **Interpretations**.

On one device, select **Pass the phone** while creating a requirement. Submit the first response, hand over the device at the privacy screen, and choose **Start next response**. Reveal together after two submissions. This mode protects against seeing the previous answer in the normal UI. It does not authenticate two people or protect against device administrators or browser developer tools. Use separate accounts for attributable responses.

### Build a custom simulation

1. In **New requirement**, choose **Build your own**. Select **Try an example** and **Draft rules** to load a library loan. You can also type “Only managers can approve requests.” to explore a permission rule.
2. For a workflow in any language, write one transition per line. The first state is the start. Use either arrow style shown below.

   ```text
   Available → Student: Borrow book → On loan
   On loan -> Librarian: Return book -> Available
   ```

3. Check the states and actions. Choose **On loan** to compare what each rule does if a student tries to borrow the book again. A colored dot marks an outcome that differs. Change a destination to permit an action, or select **Deny** to block it. A denial preserves the current state.
4. The preview shows the shortest disagreement across all alternatives. Use **Reset** to try your own sequence. **Find Shortest Disagreement** restores the automatic comparison. Check the review box before saving. Everyone sees the available options, while individual choices and explanations stay private until reveal.
5. Choose the second option when answering. Reveal the responses and review the simulated agent's suggestion. Confirm **As written** for the library example. In **Simulation studio**, find the shortest disagreement between the submitted interpretations. The second borrow attempt should divide them.
6. Propose and approve a rule in **Resolution**. The four cases for the original library policy cover both actions from both reachable states. **Run tests** replays the approved model. Download Gherkin to use the cases in an external test suite.

The editor accepts 2–6 states, 1–6 actor/action pairs and 2–4 rules. Simple affirmative English phrases can suggest an actor and action. For unfamiliar text the editor shows editable placeholders. Always check the table. Prose alone never changes the execution logic. Custom models run locally, including their interpretation and analysis. The [model guide](packages/simulation-engine/README.md) explains the algorithm.

## Checks and documentation

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
```

Browser checks use installed Google Chrome and start a temporary API on port 4297 with an in-memory database and the paid provider disabled. To use installed Edge, set `$env:CHROME_CHANNEL = 'msedge'` in that shell. The optional `npm.cmd run preview:check` captures desktop and mobile screenshots under .cache after a build.

| Study material | What it covers |
|---|---|
| [Engineering guide](docs/ENGINEERING.md) | Requirements, architecture, use cases, workflow, security and multilingual design |
| [Simulation guide](packages/simulation-engine/README.md) | State machines, BFS, shortest-path examples, complexity and extending the models |
| [Database guide](docs/DATABASE.md) | ER diagram, migrations, data isolation and history |
| [HTTP API](docs/API.md) | Endpoints, role matrix and a runnable PowerShell approval example |
| [AI and reports](docs/providers.md) | Configuration, structured outputs, translations, export formats and limitations |
| [Four-language conflict report](docs/ticket-conflict.pdf) | A sample report generated from the ticket scenario |
| [Testing and deployment](docs/OPERATIONS.md) | Test strategy, troubleshooting, containers and release checklist |

## Scope

This is a working local MVP. The deterministic engine supports six preset model families and user-defined finite state tables. A reviewer must check that the selected rule matches the intended behavior. The offline assistant uses deterministic suggestions and exact translations of known phrases. Human-reviewed translations can be added for original text. Hosted interpretation and translation for presets require explicit server configuration and can incur charges.

One authorized client, manager or administrator can sign off, including the proposer. There is no configurable quorum. Project administration covers memberships, invitations, activity and counts. Account recovery, member removal, guest expiry cleanup and organization-wide administration remain future work. Use synthetic data while evaluating. Read [the release checklist](docs/OPERATIONS.md) before hosting externally.

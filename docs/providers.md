# AI, language support and report generation

## What is being compared

The ticket examples have three different kinds of evidence. A participant writes a sentence in their own language, selects a policy identifier such as `owner`, and then sees what that policy does when a friend presents the ticket. The sentence explains intent. The identifier selects a finite state machine. The event trace is reproducible evidence of behavior.

Amharic and English descriptions of the same policy should agree at every step. The engine compares the outcome and effect of a transition, independently of the sentence, translation or punctuation. Two people can also choose identical policies while meaning different things in prose. The deterministic check cannot detect every such mismatch. Review the original words and the policy mapping before signing off.

## Follow the data

```mermaid
sequenceDiagram
    participant U as Participant
    participant S as Server
    participant A as Demo or OpenAI provider
    participant DB as SQLite
    U->>S: Submit original, language and model
    S->>A: Interpret original with supported policies
    A-->>S: Suggested policy, explanation, uncertainty flag
    S->>DB: Save original and separate suggestion
    U->>S: Submit a private human response
    S->>DB: Save response and selected policy
    Note over S,DB: No exposure of other answers before reveal
    U->>S: Reveal the completed round
    S->>DB: Save shortest disagreement
    U->>S: Request analysis in my language
    S->>A: Compare revealed text, policy IDs and behavior
    A-->>S: Draft questions, risks and tests
    S->>DB: Store labeled suggestions
    U->>S: Propose and approve a policy
    S->>DB: Generate tests from the approved behavior
```

The server calls [the AI service](../packages/ai-service/index.ts). Its `AIProvider` interface has three operations. The independent interpretation function destructures the original sentence, language and domain only. Translation receives one text at a time. Analysis receives revealed text, policy IDs and a flag distinguishing an agent from a person. The service strips account names, database identifiers and other record fields. A person can still enter personal information directly into prose. Use synthetic text for teaching and demos.

### Offline by default

No credentials are required. Guest sessions and projects owned by demo users force the offline provider. The service returns `source: "demo"`.

Custom models always use offline interpretation, translation and analysis. The local draft editor recognizes simple English actor/action patterns and explicit arrow paths in any language. It proposes two alternatives that the author can edit. The simulated participant independently ranks the reviewed alternatives against the original wording using exact rule phrases, shared words and first-step destinations. A tie defaults to the first option. Every custom suggestion requires a manager or administrator to confirm or correct it after reveal. Participants can then propose any of the reviewed alternatives for final approval.

* For a built-in model, a sentence identical to a policy description selects that policy. Otherwise the simulated agent demonstrates the model's third policy. An unrecognized requirement sets `uncertain`, requiring human confirmation before a resolution can be proposed.
* Offline analysis compares every selected rule through the shared engine. It explains the shortest difference, highlights an agent assumption when the agent and a person differ, and illustrates possible criteria using the first participant's policy. This choice is a draft for discussion. An authorized human must approve the final rule.
* The defensive review looks for words related to identity, access, retention and refusal in the original requirement. It asks about missing details and inconsistent outcomes. It is a checklist with possible false positives and false negatives. It does not certify a system or inspect running applications.
* Offline translations use exact matches against known model text. Unknown prose receives HTTP 422 with `translationUnavailable`. An authorized reviewer can enter a translation manually. Existing translations can be reused.

### Optional OpenAI provider

The paid path was verified with mocked HTTP responses. No live request is necessary to study or demonstrate this project. To keep all work local, leave the following values in the server environment.

```dotenv
OPENAI_ENABLED=false
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4.1-mini
```

After obtaining authorization, assessing data handling and setting spending limits, a deployment operator can set `OPENAI_ENABLED=true` and provide a nonempty server key. Keep secrets outside source control and client-side Vite variables. Restart the server after changing its configuration. A regular project's requirement creation and revision can then incur charges automatically for independent interpretation. Translation and analysis run on request. The model must support [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs/). Review [OpenAI's developer quickstart](https://developers.openai.com/api/docs/quickstart/) and [the configured model](https://developers.openai.com/api/docs/models/gpt-4.1-mini) before enabling a deployment.

The server sends JSON through the Responses API using `store: false`, a fixed HTTPS endpoint, a 30-second timeout and a 4,000-token output cap. The store setting does not keep the request local. Review provider policies before sending private information. A strict JSON Schema restricts the output. Zod then checks the full shape, lengths, allowed rule IDs and unexpected fields locally. The provider rejects incomplete replies, refusals, API failures and malformed JSON with a generic error. The API maps that error to HTTP 502. It never presents fallback data as a live response.

Schema validation cannot establish that a suggestion is correct. The application does not execute generated text. An AI suggestion cannot vote, edit the state machine or change the stored business decision. The authoritative test generator runs on the approved policy.

## Languages and exports

The server retains the original requirement and answer text. A translation belongs to a version, a target language and optionally an answer. A translation's source distinguishes a preset, a machine translation and a human review. The simulation module owns translated scenario descriptions. The [analysis copy](../packages/ai-service/text.ts) and [report headings](../packages/report-generator/labels.ts) are separate from transition logic. Language codes are `en`, `am`, `om` and `ti`. Ask native speakers to review vocabulary before a public release.

The report route authorizes a project through the same read boundary used by the web application. [The projection function](../packages/report-generator/index.ts) selects the requested fields, filters outdated versions and suppresses answers from collecting rooms. No renderer receives passwords, session cookies or a raw database connection. Every renderer works on the same set of report records. A requirement filter limits the report to one requirement and also scopes its totals.

| Report | Information to check |
| --- | --- |
| SRS | Original and available translation, questionnaire answers, current proposed or approved rule and acceptance criteria |
| Conflicts | Revealed interpretations, shortest witness, consequences, follow-up question and resolution when present |
| Agreement | Current-version proposals and their authors, votes, reasons and UTC times |
| Acceptance | Preconditions, actions and expected results from current approved tests |
| Tests | Requirement and decision references, case identifiers, categories, priority, data, status and expected results |
| Traceability | Links between requirements, decisions and active tests, including gaps |
| Security | Requirements review prompts, simulated permission and privacy checks for disclosed policies and any matching-language online security suggestions |
| Summary | Project goals, approval totals, response counts and tests in scope |

The conflict report retains disagreements after resolution so a reviewer can see what prompted a decision. The requirement status identifies approved items. Test reports exclude superseded cases. Unedited generated cases use localized model descriptions, while edited text remains exactly as supplied by the reviewer.

### Example for a combined document

Open the [four-language ticket conflict report](./ticket-conflict.pdf). Its four pages show the same first-entry disagreement in English, Amharic, Afaan Oromoo and Tigrinya. To rebuild the PDF after installing the project dependencies, run the [sample generator](../tests/generate-sample-report.ts) from the project root.

```powershell
node --import tsx tests/generate-sample-report.ts
```

The script uses a fresh in-memory database and only synthetic project data. It replaces the example PDF and updates the export date. It does not need a running server, an account or a provider key.

Send this JSON to `POST /api/report` with the signed-in cookie and a project ID returned by `GET /api/state`. The route sends the attachment in the response.

```json
{
  "projectId": 1,
  "kind": "conflicts",
  "format": "pdf",
  "lang": "am",
  "extraLangs": ["en", "om", "ti"]
}
```

PDF and DOCX start each language on a new page, in the requested order, omitting repeated language codes. A report does not contact any AI service. Custom prose appears in its original language when no translation is saved. Technical identifiers remain stable.

* PDFKit wraps text based on embedded Latin and Ethiopic font metrics from Fontsource. Check long mixed-script names in your target reader.
* Word files embed regular and bold [Noto Sans Ethiopic](https://github.com/notofonts/noto-fonts/tree/main/hinted/ttf/NotoSansEthiopic). The bundled fonts carry their [SIL Open Font License](../packages/report-generator/fonts/LICENSE). Some readers ignore embedded fonts.
* Excel workbooks use text values, frozen headings and filters. Spreadsheet applications require an installed Ethiopic font or suitable system fallback. Very long fields may need an expanded row or JSON export to read comfortably.
* CSV uses quoted UTF-8 cells and a byte order mark. A leading apostrophe neutralizes potential formula prefixes. Use JSON to preserve exact editable values.
* JSON contains localized titles, a column map and rows with stable field names. The server builds exports in memory. Add streaming or a bounded background queue before allowing very large projects.
* Gherkin keeps the `Feature`, `Scenario`, `Given`, `When` and `Then` keywords in English and localizes the scenario content. Tags identify the requirement, test and version. A downstream Cucumber project needs matching step definitions. The app's controlled model tests run separately.

## Verification exercise

From the project directory run `npm test -- tests/providers.test.ts`. The tests include invalid AI responses, forced offline mode, consent flags, multilingual equivalence, incompatible agent assumptions, report privacy, spreadsheet protections, Word fonts, PDF pages and a workbook round trip. Then open the campus project, download the multilingual conflicts report and compare the first scenario in every language. The shortest ticket disagreement should remain the friend's first entry.

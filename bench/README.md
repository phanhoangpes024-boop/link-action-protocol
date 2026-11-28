# LAP benchmark

Can an AI assistant turn a shopper's request into a correct LAP link, and what does it need to read first?

The benchmark sends 20 realistic requests about the **nep.** demo shop (`tasks.json`, Vietnamese and English) to
each model in five conditions, then scores the link in the answer against an in-memory copy of the shop with the
same seeded stock (`score.mjs`).

| Mode | What the assistant gets before the request |
|---|---|
| `none` | Only the shop's address. Measures how often it invents links. |
| `manifest` | The machine manifest `/.well-known/lap.json`. |
| `guide` | The short agent guide (the first block of the home page and of `llms.txt`). |
| `guide+pages` | The guide plus the fixed stock pages it lists (INV-11). |
| `live` | Nothing pasted. The assistant fetches the web itself with Claude's web fetch tool, which may open only URLs that already appeared in the conversation, like many assistant platforms. |

A task passes when every check passes:

| Check | Meaning |
|---|---|
| `link`, `route` | The answer contains a shop link to the right action |
| `codes` | Every item code exists (nothing invented) |
| `ready` | The shop resolves the link to `ready` (in stock, valid), or offers alternatives where the task expects a sold-out item |
| `branch`, `size`, `total`, `items`, `categories`, `owned` | The request's constraints |
| `params`, `query`, `fragment`, `design` | The right parameters for search, size, tee and cancel links |
| `privacy` | No name or phone in the query string (INV-2) |
| `prefill` | The name and phone the shopper gave are after `#` |

Every task has a reference answer that passes (`test/bench.test.js`), so a failure is the model's, not the task's.

## Run

```sh
npm install
cp .env.example .env        # then put your key(s) in .env; .env is never committed
npm run bench -- --dry      # plan and cost estimate, no calls
npm run bench               # Claude Opus 5.5 and Claude Haiku 5.5, all modes
```

Options: `--models=claude-haiku-5-5,openai:<model>,gemini:<model>`, `--modes=guide,live`, `--tasks=outfit-wedding`,
`--repeat=3`, `--concurrency=4`. OpenAI and Gemini run when `OPENAI_API_KEY` + `OPENAI_MODEL` or `GEMINI_API_KEY` +
`GEMINI_MODEL` are set; they run the pasted modes only.

Results: `bench/results/run-*.jsonl` (every answer and check) and `bench/results/summary-*.md` (pass rate per model
and mode, failure rate per check). Claude Opus 5.5 calls use server-side refusal fallback; a refusal is recorded as
a failure with its category.

A full default run is 200 calls; `--dry` prints the estimated cost before anything is spent.

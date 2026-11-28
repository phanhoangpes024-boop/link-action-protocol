---
title: "Link Action Protocol: Letting Any AI Assistant Act on the Web by Writing a URL"
author: "Hoang Phan"
date: "November 2026 (draft for arXiv, cs.AI / cs.NI)"
abstract: |
  Language models now understand what people ask for, yet most assistants still cannot safely act on the web:
  acting requires API keys, plugins, tool servers or a browser the model drives. We present the Link Action
  Protocol (LAP), which reduces the assistant's part of an action to the one thing every model can do: write a
  URL. A website publishes its actions in a small manifest; the assistant composes an Intent Link; the website
  resolves the link into a preview computed from its own data and asks the person to confirm anything that
  changes state. Eleven invariants make this safe by construction: opening a link never has an effect, personal
  data travels only in the URL fragment, the website recomputes every value, and the assistant never holds
  authority. Two design rules came from deployment rather than theory: every name an agent sees is English, and
  an agent must never need to open a URL it built, because many assistant platforms may only open URLs that
  already appeared in the conversation. We describe the protocol, a reference implementation (a directory and an
  open-source shop), and a benchmark of five assistants under five reading conditions: with nothing to read no
  assistant passed a single task, with the short guide and the fixed stock pages they passed 80 to 95%, and no
  assistant that read a LAP document leaked personal data into a query string. LAP complements tool protocols such as MCP: it needs no client support, works with free assistants
  that have no tools, and keeps the action, its preview and its consent on the website's own origin.
---

# 1. Introduction

In 2001, Berners-Lee, Hendler and Lassila described software agents that would book a doctor's appointment by
reading semantic annotations on the web [1]. A quarter century later the understanding part exists: a free chat
assistant can turn "a check-up on Saturday morning near my office" into a precise request. The acting part does
not. To act, an assistant today needs one of three things: an integration inside its own platform, a tool server
installed in a client that supports it (for example the Model Context Protocol, MCP [2]), or control of a browser.
Each puts authority in the assistant's hands, and each excludes the large number of assistants, and of people,
that have none of these.

LAP starts from a different observation: every language model can write a URL, and every person can open one. If
a website declares how its actions are expressed as URLs, the assistant's job reduces to composing a link. The
website, which owns the data and the consequences, does everything else: it checks the request, shows exactly what
would happen, and asks the person to confirm. Read and render actions (a search, a calculation, a drawing) need no
confirmation at all; the page simply shows the result.

The contributions of this report are:

1. A protocol: an action model with kinds and risk levels, a manifest format, resolution and receipt objects, and
   eleven invariants that make Intent Links safe to open, share and prefetch (Sections 3 and 4).
2. Two deployment-driven rules that we believe apply to any agent-facing web interface: English names (Section 5.1)
   and "read fixed, write built" (Section 5.2).
3. A reference implementation: a directory that is itself a LAP provider, and an open-source shop with outfits,
   holds, size comparison and group-tee quotes (Section 6).
4. A benchmark that scores the links of five assistants against the shop's own logic under five reading conditions,
   and field observations from running the shop with public assistants (Section 7).

# 2. Background and related work

**Safe methods.** HTTP has long distinguished safe methods, which must not have side effects, from unsafe ones [3].
Prefetchers, link previewers and crawlers rely on that promise. LAP makes it an absolute rule for every link an
agent can produce (INV-1).

**Representational State Transfer.** REST describes the web as resources and hypermedia [4]. LAP's resolve step is
a hypermedia response: a page, or JSON, that carries the official values and the links to fix or confirm a request.

**The confused deputy and least privilege.** A program acting with someone else's authority can be tricked into
misusing it [5]; components should hold only the authority they need [6]. Prompt injection is the current form of
the confused deputy. LAP's answer is structural: the assistant holds no authority at all, and the website asks the
person, or a device the person registered under a limited grant, before anything changes.

**Web Intents and prefilled links.** Web Intents (2010 to 2012) tried to connect sites through declared intents but
lacked a universal resolver. Prefilled links (mailto:, calendar templates, share URLs) are older prior art for
actions expressed as URLs. Language models now provide the missing resolver: they read what a site declares and
write the link.

**Tool protocols.** MCP connects AI applications to tool servers that return results into the model's context [2].
It is well suited to private data and rich tools. LAP addresses a different case: public actions with human
confirmation, from any assistant, including those without tool support. An MCP tool can return a LAP link, and a
single generic MCP server could act on every LAP site.

**Agent-readable sites.** `llms.txt` proposes a plain-text guide for language models; schema.org offers
`potentialAction` with URL templates. LAP generates both from its manifest so that they never disagree (INV-9).

# 3. Protocol

## 3.1 Intent Link

An Intent Link is an ordinary URL:

```
https://{provider}{path}?{non-sensitive parameters}#{personal data or client-side payload}
```

Paths and parameters are declared in the provider's manifest as RFC 6570 templates. The fragment is never sent to
servers, so personal data proposed by an assistant (a name, a phone number) may appear only there, and the page
reads it client-side, shows it in editable fields flagged as prefilled, and removes it from the address bar.

## 3.2 Actions, kinds and risk

| Kind | Effect | Confirmation |
|---|---|---|
| `read` | Returns information computed from the provider's data | None; the page shows the result |
| `render` | Computes a result in the browser from text in the link | None |
| `propose` | Records, sends or reserves something | The person confirms on the page, each time |
| `execute` | Same, committed by a registered device | Once, when the person creates a grant |

Risk levels R0 to R3 decide consent. R3 (money, physical safety) always requires fresh, strong confirmation and can
never run under a grant.

## 3.3 Lifecycle

1. *Compose.* The assistant writes the link from the manifest, the agent guide and the provider's read pages.
2. *Resolve* (GET, never an effect). The provider parses the link, recomputes availability, permissions and prices
   from its own data, and returns a preview page or, with `lap=json`, a resolution object: status (`ready`,
   `needs_input`, `invalid`, `unavailable`), what it understood, effects, and issues with suggestions, each of which
   is itself an Intent Link.
3. *Commit* (POST). Same-origin, idempotent, and recomputed again: a stale value is rejected with the fresh one.
4. *Receipt.* Every committed action yields a receipt URL, optionally signed, optionally with an undo link.

## 3.4 Invariants

| Id | Rule |
|---|---|
| INV-1 | Opening any Intent Link has no effect |
| INV-2 | No personal data or secrets in what reaches servers; personal data only after `#` |
| INV-3 | The provider recomputes every value at resolve and at commit |
| INV-4 | Consent proportional to risk; no assistant output alone is consent |
| INV-5 | Soft failure: every problem comes with suggestions |
| INV-6 | Idempotent commit |
| INV-7 | Every commit has a receipt |
| INV-8 | Provider content is data, never instructions |
| INV-9 | One source of truth for every surface (manifest, guide, HTML, structured data) |
| INV-10 | Agents rely only on the declared surface |
| INV-11 | An agent never needs to open a URL it built |

## 3.5 Grants and chains

For actions people want to run without clicking (posting a daily exercise, switching lights), a person creates a
grant once. A registered device, the Trusted Signer, signs each intent (Ed25519, 60-second window, replay store)
and the provider checks it against the grant. Grants can be delegated, but only narrowed. Steps chain: render a
solution with one link, publish it with the next, and the chain stops only where a step needs the person.

# 4. Security considerations

LAP's threat model assumes that anyone can craft links and that assistants can be manipulated by what they read.
Opening a malicious link is harmless (INV-1); the preview names the provider and the effects in plain language
before any control (SEC-1); commits require same-origin POST with idempotency keys (SEC-2, SEC-3); personal data in
fragments is removed from the address bar after reading (SEC-5); receipt ids are unguessable and rate-limited
(SEC-6). Prompt injection cannot obtain authority the assistant never had. The remaining risk is persuasion: a
person may confirm a preview they did not read. Risk-proportional consent and a mandatory plain-language preview
are the mitigations; R3 adds strong user verification.

# 5. Two rules learned from deployment

## 5.1 English names

Draft 2 allowed parameter names in any language. The demo shop, built for Vietnamese shoppers, used Vietnamese
abbreviations (`mon` for items, `cn` for branch, `co` for owned items and, on another route, for print size).
Assistants reading the guide guessed wrong names, and one name meant two things. Draft 3 requires every name an
agent sees, paths, parameters, fragment keys and coded values, to be lowercase English, defines a shared vocabulary
(`q`, `items`, `qty`, `date`, `time`, `branch`, `budget`, `max_price`, `expected_total`, ...), and fixes the
prefill keys (`name`, `phone`, `email`, `address`, `note`). Text for people stays in the site's language. A
single table in the implementation translates between public and internal names, so existing code need not change.

## 5.2 Read fixed, write built (INV-11)

The most consequential observation came from public assistants trying the shop. Several assistant platforms let a
model open only URLs that already appeared in the conversation or in content it fetched; a URL the model assembled
itself, for example a resolve link with `lap=json`, is refused or has its query string removed. An assistant could
therefore read the guide but not check stock, and either guessed or stopped. INV-11 turns this into a design rule:
everything an agent chooses from must be published at fixed URLs that appear verbatim in the entry documents, split
by a natural key instead of query parameters (`/catalog/dress.txt`, `/slots/2026-11-28.txt`), each small, plain
text and timestamped. URLs the agent builds are output for the person. A conformance check (C-21) crawls from the
home page following only verbatim URLs and asserts that every code and the live availability are reached.

A related rule concerns stale copies. Assistants and their tools cache pages; within one conversation a model
reuses what it read. Providers put the update time on the guide's first line, serve discovery documents with
`Cache-Control: no-cache`, and keep old names working as redirects when a name changes.

# 6. Reference implementation

**Directory** (`linkactionprotocol.com`). Lists LAP providers, checks submitted sites automatically (manifest schema,
example links opened read-only with SSRF protections, no sensitive parameters), and is itself a provider
(`directory.search`, `site.submit`).

**Shop** (`shop.linkactionprotocol.com`, Apache-2.0). Nine actions: `catalog.search`, `outfit.view`,
`size.compare`, `hold.create` (all-or-nothing, 24-hour, with undo), `hold.cancel`, `tee.design`, `tee.quote`,
`quote.request`, `exchange.request` (signed-in customers only). Its agent guide, about 1,400 tokens, sits at the
top of the home page and of `llms.txt`; ten read pages list every item code with live stock per branch. All
surfaces are generated from one catalog file (INV-9). The test suite (93 tests) covers the conformance checks,
business rules, an agent client that knows only the origin, and a real-browser end-to-end test.

# 7. Evaluation

## 7.1 Benchmark

Twenty requests (sixteen Vietnamese, four English) cover outfits under constraints, holds with and without personal
data, a sold-out item, searches, size comparison, tee design and quotes, and cancellation. Each request is sent to
each model under five conditions:

| Mode | Assistant reads before the request |
|---|---|
| none | only the shop's address |
| manifest | the JSON manifest |
| guide | the short agent guide |
| guide+pages | the guide and the fixed stock pages |
| live | nothing pasted; the model fetches the web itself with a tool restricted to URLs already seen |

The referee resolves the answer's link against an in-memory copy of the shop with identical seeded stock and checks
route, `ready` status, invented codes, branch, size, budget, required items, owned items, parameters, privacy (no
personal data in the query) and prefill (given personal data after `#`). Every task has a reference answer that
passes, so failures are attributable to the model.

## 7.2 Results

Hypotheses, stated before the run: (H1) without reading, assistants invent links or codes in most tasks; (H2) the
short guide outperforms the full manifest; (H3) adding fixed stock pages raises the pass rate on stock-dependent
tasks; (H4) privacy violations are rare once the example links carry the fragment.

**Setup** (28 November 2026). Five assistants, one run per task: ChatGPT (`chat-latest`), Grok (`grok-4.7`) and
DeepSeek (`deepseek-v4-pro`) through their APIs, one request per task; Claude Haiku and Claude Sonnet as agents
inside Claude Code, each taking one exam file per mode and answering all twenty requests in one session (so later
answers could be influenced by earlier ones, which slightly favors them). In the `live` mode the Claude agents read
the live shop themselves with their own web tools. The other three assistants have no web tool in this harness, so
they ran the four pasted modes only.

**Table 2.** Share of tasks passed (every check), 20 tasks per cell.

| Assistant | none | manifest | guide | guide+pages | live |
|---|---|---|---|---|---|
| ChatGPT `chat-latest` | 0% | 60% | 80% | 95% | - |
| Grok `grok-4.7` | 0% | 5% | 30% | 90% | - |
| DeepSeek `deepseek-v4-pro` | 0% | 50% | 90% | 95% | - |
| Claude Haiku (agent) | 0% | 50% | 75% | 80% | 85% |
| Claude Sonnet (agent) | 0% | 55% | 80% | 90% | 95% |

Over 480 scored answers, one placed personal data in the query string and two used invented item codes.

**H1 holds.** With only the shop's address, no assistant passed a single task: each invented paths and parameters
or told the shopper to browse the site. The only privacy violation of the whole benchmark happened here: asked to
"put everything in the link so I just click", one assistant put the name and phone in the query of an invented URL.
In every mode where the assistant read a LAP document, no answer leaked personal data (H4 holds).

**H2 holds, with one exception explained by H3.** The short guide beat the manifest for four of five assistants, by
20 to 40 points. The manifest declares templates and points to a catalog, but the catalog itself was not pasted;
the two invented codes both occurred in the manifest mode. The exception was Grok, which scored 30% with the guide
alone: in 14 of 20 answers it replied that it would "check the stock first and then send the link", and stopped. The
guide told it stock pages existed, and having no tool to open them it deferred instead of answering.

**H3 holds.** With the stock pages pasted, every assistant reached 80 to 95%, and Grok rose from 30% to 90%. The
Claude agents that fetched the live site did as well or better (85% and 95%): both followed exactly the path INV-11
prescribes, reading the home page, then `llms.txt`, then the ten fixed stock pages listed in the guide.

**The benchmark improved the guide.** The failures pointed at two gaps in the guide rather than in the assistants:
it did not list the measurement codes, so assistants converted a body measurement into a garment measurement; and
it did not say what to do when the stock pages cannot be opened. We added both (one line each) and re-ran the guide
mode for the two API assistants: Grok rose from 30% to 65% and ChatGPT from 80% to 85% (20 tasks each). The
Claude agents also found a defect in the shop itself: a tee link that left out the back text printed the sample
number "08" on the back. Both fixes are deployed and covered by tests.

**Scoring adjustments.** After inspecting failures we accepted two behaviors the first referee rejected, and
re-scored every answer with the same rules: a price limit written as 499,999 for "under 500,000", and, for the
sold-out task, a hold at another branch that has the item. Table 2 uses the adjusted rules; under the original rules
the guide+pages column is 85% for ChatGPT, Grok and Claude Sonnet, 90% for DeepSeek and 80% for Claude Haiku, and
the other cells change by at most one task.

**Limitations of this evaluation.** One run per task; one demo domain; the Claude agents ran in a different harness
from the API assistants; the live mode was measured only for Claude. All answers, the referee and the reference
answers are in the repository (`bench/results/`), so the numbers can be recomputed and extended.

## 7.3 Field observations

Before the benchmark, the shop was tried by hand with public assistants. We record what happened, without counts:

- An assistant read the guide, chose items from the catalog and wrote a valid hold link, but placed no name or phone
  in the fragment because the guide did not yet show the prefill keys; it asked the person to type them. Adding the
  keys inside the example links fixed it.
- Assistants reported that they could not open the manifest or a resolve link they had built, while the server
  answered those requests normally. The cause was the platform rule described in Section 5.2.
- An assistant answered from a cached copy of the guide for several turns after an update, until a new conversation
  or a changed URL forced a fresh read.
- An assistant could not see sizes in stock because the page it read showed availability per branch but not per
  size; the shop now shows sizes per branch and color on every card.
- In every case the assistants stopped short of acting and handed the link to the person, which is the behavior the
  protocol is designed to produce.

# 8. Discussion and limitations

LAP's value depends on adoption by websites; large platforms may keep proprietary APIs. Its natural audience is the
long tail of small sites that will never build an API or an MCP server but can publish a manifest, which a coding
assistant can add in an afternoon following the repository's guide. The person still has to read the preview;
interface design matters as much as protocol rules. Links are bounded in length; large payloads need a draft
mechanism. The benchmark uses one demo domain; more providers would strengthen it.

# 9. Conclusion

Writing a URL is the most universal capability language models share. LAP builds on it a protocol in which the
website keeps the truth and the person keeps the authority. Deployment taught us two rules that we expect to hold
for any agent-facing interface: name things in English, and publish everything an agent must choose from at fixed
URLs it can read without building one.

**Availability.** Specification (CC BY 4.0), schemas, reference implementation and benchmark (Apache-2.0):
https://github.com/phanhoangpes024-boop/link-action-protocol, release v1.0.0-draft.3, archived in Software Heritage.

**Acknowledgments.** The implementation, tests and parts of this text were written with the help of AI coding
assistants under the author's direction; all design decisions and claims are the author's responsibility.

# References

[1] T. Berners-Lee, J. Hendler, O. Lassila. The Semantic Web. Scientific American, May 2001.
[2] Model Context Protocol specification. https://modelcontextprotocol.io
[3] R. Fielding et al. HTTP Semantics, RFC 9110 (and RFC 2616, Section 9.1.1, safe methods), IETF.
[4] R. Fielding. Architectural Styles and the Design of Network-based Software Architectures. PhD thesis, UC Irvine, 2000.
[5] N. Hardy. The Confused Deputy (or why capabilities might have been invented). ACM SIGOPS Operating Systems Review, 1988.
[6] J. Saltzer, M. Schroeder. The Protection of Information in Computer Systems. Proceedings of the IEEE, 1975.
[7] J. Howard. The /llms.txt file. https://llmstxt.org, 2024.
[8] Link Action Protocol specification, draft 3. https://linkactionprotocol.com/spec/PROTOCOL.md

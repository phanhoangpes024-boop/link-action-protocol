<div align="center">

# Link Action Protocol (LAP)

**Any AI can get things done on the web by writing a link.**

[Website](https://linkactionprotocol.com) · [Specification](spec/PROTOCOL.md) · [Where it comes from](https://linkactionprotocol.com/protocol/origins) · [Guide for coding agents](AGENTS.md)

</div>

---

In 2001, Tim Berners-Lee described software agents that would book a doctor's appointment for you. Twenty-five years later, AI finally understands what people ask for, yet it still cannot safely *do* most things on the web. It needs API keys, plugins, tool servers, or a browser it can click around in.

LAP takes a different route. The AI does the one thing every model can do: **it writes a URL.**

```
https://clinic.example/book?service=CHECKUP&date=2026-11-28&time=09:00
```

The website opens it, shows exactly what would happen, and the person decides. No keys, no plugins, no new client. A free chatbot that cannot browse the web at all can still prepare the action, because the person opens the link.

## Try it in 10 seconds

Paste this into any AI assistant:

> Read https://linkactionprotocol.com/llms.txt, then give me the link to submit https://my-site.example to the directory.

The assistant reads a plain-text guide and answers with a link. Open it: the page is already filled in and waits for you to confirm. Nothing was submitted by the AI. That is the whole protocol in action.

## How it works

```
AI writes a link ──GET (always safe)──▶ website shows a preview or the result
                                            │
                     you confirm, or a device you trust signs it within limits you set
                                            ▼
                                  commit (POST) ──▶ receipt
```

A website publishes its actions in one file, `/.well-known/lap.json`. Each action has a kind and a risk level, and the risk decides when a person is asked:

| What happens | Kind | Do you click? |
|---|---|---|
| Answers, calculations, solved exercises, slides, games | `read`, `render` | No. The page shows the result at once |
| Something is recorded, sent or published | `propose` | Yes, each time, after a preview |
| Recurring actions you approved in advance (auto-posting, lights) | `execute` under a grant | Once, when you create the grant |
| Money or physical safety | R3 | Always, with fresh verification |

Steps chain: solve an equation with one link, post the solution with the next. The chain only stops where a step really needs you.

## Why it is safe by design

- **Opening a link never does anything by itself.** Chat previews, crawlers and curious clicks are harmless (INV-1).
- **The AI holds no authority.** It only proposes. This sidesteps the "confused deputy" problem behind prompt injection (INV-4).
- **Personal data never reaches a server through a link.** It may only travel after `#`, read by the browser (INV-2).
- **The website is the source of truth.** It recomputes everything before acting, and rejects stale values (INV-3).
- **Grants only narrow.** A device can pass on part of its permission, never more (section 6.4).

## LAP and MCP

They solve different problems and fit together.

| | MCP | LAP |
|---|---|---|
| The AI needs | Tool calling, an installed server | Only the ability to write text |
| The action happens | Inside the AI application | On the website, in front of the person |
| Authority lives | With the server and the AI app | With the person, or a device they registered |
| Best at | Private data, rich tools | Public actions with human confirmation, from any AI |

An MCP tool can simply return a LAP link for the person to confirm.

## Add LAP to your website

Give [`AGENTS.md`](AGENTS.md) to your AI coding assistant (Claude Code, Cursor, Codex, Copilot, Gemini CLI) and ask it to add LAP. The smallest useful setup is one URL template and one manifest file. Then [submit your site](https://linkactionprotocol.com/submit) to the directory, which checks it automatically.

## What is in this repository

| Path | Contents |
|---|---|
| [`spec/PROTOCOL.md`](spec/PROTOCOL.md) | The specification, draft 1.0, with stable rule ids (INV-, AGT-, SEC-, C-) and a design lineage (Appendix D) |
| [`spec/lap.schema.json`](spec/lap.schema.json), [`spec/resolution.schema.json`](spec/resolution.schema.json) | JSON Schemas for manifests and resolutions |
| [`spec/examples/`](spec/examples/) | Example manifests: booking, render, publish, device |
| [`AGENTS.md`](AGENTS.md) | Step-by-step guide for AI coding assistants |
| [`site/`](site/) | The LAP directory at linkactionprotocol.com: lists LAP-enabled sites, checks them, and is itself a LAP provider. Bilingual (Vietnamese and English) |
| [`toyshop/`](toyshop/) | Toy store at toyshop.linkactionprotocol.com: AI-prepared checkout, demo COD CAPTCHA, simulated QR, persistent orders and lookup |
| [`shop/`](shop/) | **nếp.**, a free open-source fashion shop that AI assistants can use: outfits, size comparison, whole-set holds, group tee design and quotes. Download it and make it your own shop |
| [`blender/`](blender/) | **LAP for Blender**: an add-on that makes Blender a LAP provider on 127.0.0.1. Any AI writes a link; the page shows rendered before and after images; you apply and can undo. No code ever runs in Blender |
| [`bench/`](bench/) | A benchmark: can assistants write correct links, and what must they read first? Five reading conditions, scored against the shop's own logic |
| [`docs/`](docs/) | Technical report draft and launch posts |
| [`test/`](test/) | Tests for the schemas, the conformance checker and the directory |

## Where the ideas come from

LAP invents very little. It assembles ideas that proved right and were waiting for AI that understands people: Licklider's man-computer symbiosis (1960), Fuller's World Game (1961 to 1971), least privilege (1975), sagas (1987), the confused deputy (1988), safe GET in HTTP (1999), REST (2000), the Semantic Web (2001), the Rule of Least Power (2006), Web Intents (2010) and macaroons (2014). The story, with sources and quotes, is at [linkactionprotocol.com/protocol/origins](https://linkactionprotocol.com/protocol/origins).

## Run the directory locally

Requires Node.js 22.13 or later.

```sh
npm install
npm test
npm run dev
```

The site runs on `http://localhost:8790`. Set `ADMIN_PASSWORD` to enable the review pages at `/admin`.

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port (default 8790) |
| `HOST` | Interface to listen on (default `0.0.0.0`; use `127.0.0.1` behind a reverse proxy) |
| `DB_PATH` | SQLite file (default `site/data/directory.db`) |
| `PUBLIC_BASE_URL` | Public origin used in generated links |
| `ADMIN_PASSWORD`, `SESSION_SECRET` | Admin sign-in |
| `IP_HEADER` | Client IP header set by a reverse proxy |
| `COUNTRY_HEADER` | Visitor country header from a CDN (for example `cf-ipcountry`). Visitors from VN see Vietnamese, everyone else English. Without it, `Accept-Language` decides. Visitors can always switch with the VI / EN control |

## Status and contributing

LAP is a **draft** (1.0.0-draft.3). The core is stable enough to build on; optional features (undo, delegated grants, signed receipts) are new. Issues and pull requests are welcome: real-world adoption stories, conformance tests, client libraries and translations help most.

## Author and license

Created by **Hoang Phan** ([@phanhoangpes024-boop](https://github.com/phanhoangpes024-boop)), first published in November 2026. If you use or build on LAP, please cite it (see [`CITATION.cff`](CITATION.cff)).

- The specification (`spec/`) is licensed under [CC BY 4.0](spec/LICENSE): share and adapt it freely, with attribution.
- The code is licensed under the [Apache License 2.0](LICENSE). See [`NOTICE`](NOTICE) for attribution and third-party credits.

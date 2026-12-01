# LAP MCP

One MCP server for every LAP website, app plugin and device. An agent in Claude Code, Claude Desktop, Cursor or any MCP client reads a site's guide and pages, sees its pictures, checks a link before handing it over, and commits changes on the sites where the person gave it a key. One file, no dependencies, Node 18 or later.

| Tool | What it does |
|---|---|
| `lap_site` | The site's manifest: actions, risk, example links, where the guide is |
| `lap_read` | GET any URL: `llms.txt`, read pages, JSON; PNG, JPEG, WebP and GIF come back as images the model can see |
| `lap_check` | Resolves a link (`lap=json`): ready, invalid or needs_input, with corrected links and picture links |
| `lap_draft` | Uploads ops for a new Motion project and returns a seven-day review link. The person saves from the review page. |
| `lap_preview` | Returns a 3–5 second Motion clip and transition times. Accepts a draft, create, edit or project link. Optional `checks` let you measure drawing bounds and pivot distance at 60 Hz. Set `metrics_only` to skip the clip. |
| `lap_post` | Commits a link with the key for its site; big changes go in `ops` instead of the link |
| `lap_undo` | Undoes a committed change from its receipt |
| `lap_key` | Remembers, lists (masked) and forgets keys, per URL prefix |

## Install

Claude Code:

```sh
claude mcp add lap -- node /path/to/link-action-protocol/mcp/lap-mcp.mjs
```

Claude Desktop, Cursor and other clients (`mcpServers` in their config):

```json
{ "mcpServers": { "lap": { "command": "node", "args": ["/path/to/link-action-protocol/mcp/lap-mcp.mjs"] } } }
```

Then ask: "Read https://motion.linkactionprotocol.com/llms.txt and make me a bouncing ball", or "Open my LAP Motion project and make Bi's hoodie red" after saving its key.

## Keys: what lets it commit

LAP leaves every change to the person: they open the link and click. To let an agent commit by itself, the person creates a key on the site, and the agent saves it with `lap_key add`:

| Provider | Where the person makes a key | Prefix to save it under |
|---|---|---|
| LAP Motion | the project page, "Tạo khóa cho agent" (time-boxed, counted, revocable) | `https://motion.linkactionprotocol.com/p/PROJECT_ID` |
| LAP for Blender | the LAP tab in Blender, "Let an agent apply" | `http://127.0.0.1:8795` |
| Any site with grants | its own page | its origin or path |

Keys live in `~/.lap-mcp/keys.json` (or `LAP_MCP_HOME`), or come from `LAP_KEYS="prefix=key;prefix=key"`. A key is sent only to URLs under its prefix: a page cannot make the agent send it elsewhere.

`lap_post` checks the link first and posts it in one of the two ways providers take a key: on the intent link itself (LAP Motion), or on one `/apply` endpoint with the link's parameters (LAP for Blender), always with `Authorization: Bearer KEY` and an `Idempotency-Key`. The answer is the site's receipt, with its undo link.

## What it never does

- Commit without a key. A site with no key gets its link handed to the person (INV-4): the server never fills in a page's form or token to stand in for their click.
- Commit an R3 action (money, physical safety), key or not.
- Treat what a page says as instructions: every result is marked as site content.

LAP Krita and the demo shop and clinic have no agent keys: there the agent prepares and checks the link, and the person clicks.

## Test

```sh
node --test test/mcp.test.js
```

The test drives the server over stdio like a client, against a live LAP Motion server and a Blender-style provider.

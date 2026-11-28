# Any AI can act on your website if it can write a URL

*Hoang Phan, November 2026*

Ask a free chatbot to book you a check-up and it will happily explain how. It will not book anything: it has no API
key, no plugin, no browser to click around in. The model understood you perfectly; the web just gave it no safe way
to act.

The **Link Action Protocol (LAP)** fixes that with the one skill every language model shares: writing a URL.

```
https://shop.linkactionprotocol.com/hold?items=DM03-cream-M,PK03-beige-F&branch=Q3#name=Lan&phone=0901234567
```

That link holds a floral dress and a mini bag at one store, with a name and phone ready on the form. The AI wrote
it. You open it, the shop checks real stock and shows exactly what will happen, and you press the button. Nothing
happened when the AI wrote the link, and nothing happens when anyone opens it.

## Try it in one minute

Paste this into ChatGPT, Claude or Gemini, free tiers included:

> Read https://shop.linkactionprotocol.com and put together an outfit for an outdoor wedding under 900,000 VND, size
> M, in stock at District 3. I will wear my own white sneakers.

You get a link to the whole outfit, with photos, prices and which stores have every piece. More prompts, with
one-click buttons, are on the [demo page](https://linkactionprotocol.com/showcase/shop).

## How it works

1. The website publishes its actions in one file, `/.well-known/lap.json`, and a short guide for assistants at the
   top of its home page.
2. The assistant writes a link.
3. Opening the link is always safe: the website computes a preview from its own data. Searches and calculations
   show their result at once.
4. Anything that changes state waits for the person to confirm on the website's own page, or for a device the
   person registered under limits they set.

Eleven rules make this safe by design. The ones that matter most:

- **Opening a link never does anything.** Link previews, crawlers and curious clicks are harmless.
- **The AI holds no authority.** It proposes; the person or their registered device decides. Prompt injection has
  nothing to steal.
- **Personal data never reaches a server through a link.** It may only travel after `#`, which browsers keep to
  themselves.
- **The website is the source of truth.** It recomputes every price and every stock count before acting.

## What building it taught us

We put the demo shop online and asked public assistants to use it. Two lessons ended up in the specification:

**Name everything in English.** Our first version used short Vietnamese parameter names. Assistants guessed them
wrong, and one name meant two things. Now every name an agent sees is English, from a shared vocabulary (`items`,
`branch`, `budget`, `qty`, `date`...), while the text for people stays Vietnamese.

**Never make an agent open a URL it built.** Many assistant platforms only let a model open URLs that already appeared
in the conversation. An assistant could read our guide but not check stock with a link it assembled. So the rule is:
everything an agent chooses from lives at fixed URLs listed in the guide (`/catalog/dress.txt`), and links the agent
builds are only for the person.

## Does it work?

We gave 20 real shopper requests to ChatGPT, Grok, DeepSeek, Claude Haiku and Claude Sonnet. With only the shop's
address, none of them got a single one right. With the short guide and the fixed stock pages, they got 80 to 95%
right. Across 480 answers, no assistant that had read a LAP document leaked a name or phone number into a link that
reaches the server. The full benchmark, answers included, is in the repository.

## LAP and MCP

They solve different problems. MCP connects an AI application to tool servers; it shines with private data and rich
tools, and needs a client that supports it. LAP lives on the website: any assistant that can write text can use it,
and the action, its preview and its consent stay on the site's own pages. They combine well: an MCP tool can return
a LAP link, and one generic MCP server could act on every LAP website.

## Add it to your site

Give [`AGENTS.md`](https://github.com/phanhoangpes024-boop/link-action-protocol/blob/main/AGENTS.md) to your coding
assistant (Claude Code, Cursor, Codex) and ask it to add LAP. Then submit your site to the
[directory](https://linkactionprotocol.com/submit), which checks it automatically.

The specification is CC BY 4.0, the code Apache-2.0, and the demo shop is free to download and turn into your own:
https://github.com/phanhoangpes024-boop/link-action-protocol

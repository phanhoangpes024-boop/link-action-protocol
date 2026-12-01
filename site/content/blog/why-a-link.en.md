---
title: I wanted free ChatGPT to use my website. The answer was a link.
description: Free AI chats understand what people want but cannot act on a website. The one thing every model can do turned out to be enough: write a link.
date: 2026-12-02
tags: Story, Protocol
image: /images/og/default.jpg
---

People already ask ChatGPT, Gemini and Claude about the things my websites do. "Find me a shirt in size M under 400k." "Book a checkup for Saturday morning." The AI understands the request perfectly. Then it stops, because it has no way to touch my site.

I wanted that to work for everyone, including the free versions most people use. This is how the answer turned out to be the most boring thing on the web: a link.

## The wall

I looked at the usual ways to connect an AI to a website:

- **An API with keys.** The person would have to create a key and paste it into an AI app that can call APIs. Free chats cannot.
- **A plugin or tool server (MCP, GPT actions).** Great inside apps that support them, but each platform has its own, the person has to install or enable it, and a small site cannot build and maintain one for every AI platform.
- **An agent that drives a browser.** Slow, fragile, expensive, and it acts with the person's logged-in session, which is exactly what you do not want a prompt injection to get.

All three assume the AI side is powerful. The free chats are not: many cannot call tools, and some cannot even browse.

## Thinking it through with Claude

I worked the problem through in a long conversation with Claude. The question that unlocked it was simple: what can *every* model do, even the weakest free one?

It can write text.

And which text does the whole web already know how to act on, in every browser, chat app and QR code reader? A URL.

So the AI does not need to *do* anything. It writes a link that describes what the person wants:

```
https://shop.example/hold?items=SM01-white-M,QK02-beige-M&branch=Q3
```

The person taps it. The website opens a page that shows exactly what would happen: the items, the price the shop computed itself, the branch, whether it is in stock. The person clicks to confirm, or doesn't. The AI never acted. It prepared.

## What fell out of that idea

Once the link is the interface, a few rules follow almost by themselves:

1. **Opening a link changes nothing.** Every link is a preview; only the person's click (a POST) changes state. So a prompt injection has nothing to steal: the worst it can do is produce a bad link that the person sees before clicking.
2. **Personal data goes after `#`.** A name or a phone number in `#name=Lan&phone=...` prefills the form in the browser and is never sent to the server or written to its logs.
3. **The site trusts nothing in the link.** Prices, availability and permissions are recomputed when the page opens and again when the person confirms. If the AI quoted a total, it is compared, not used.
4. **One short text guide.** The site publishes `/.well-known/lap.json` for machines and a plain-text guide (`llms.txt`) that says, in a page or so, which links exist and how to fill them in. Any AI that can read text can use it.

## Three things that surprised me

**The AI could not open links it built.** Several assistants will only open URLs that already appeared in the conversation. My AI could read the guide, then failed to check stock, because the stock URL was one it had built itself. That became a rule: everything an agent chooses from (codes, stock, open slots) lives on fixed pages listed in the guide, like `/catalog/dress.txt`. The agent *reads* fixed URLs and *writes* links for the person. I call it "read fixed, write built".

**ChatGPT adds `utm_source=chatgpt.com` to every link it shows.** My first strict pages rejected unknown parameters, so every link ChatGPT wrote broke. The spec now lists tracking names a site must ignore.

**Everyone shares the same address.** When I hosted the tool server for Claude on the web, every user arrived from the same servers, so a per-address rate limit was really a limit for the whole world. Small thing, real outage.

## Does it work?

I wrote 20 realistic shopper requests for a demo shop and asked ChatGPT, Grok, DeepSeek, Claude Haiku and Claude Sonnet to answer each with a link, then checked every link against the shop's real stock:

| What the AI got first | Correct links |
|---|---|
| Only the shop's address | 0% |
| The short guide plus the fixed stock pages | 80 to 95% |

Without the guide, every model invented URLs. With one page of plain text, they wrote links that the shop resolved to real, in-stock items.

## From a trick to a protocol

The idea turned into the **Link Action Protocol (LAP)**: an open spec (CC BY 4.0), a reference implementation, and a [directory](/directory) with an automatic conformance checker. There are working examples you can try with any assistant: a [clothing shop](/showcase/shop), a [clinic](/showcase/clinic), and [LAP Motion](https://motion.linkactionprotocol.com), an animation tool where an AI builds characters bone by bone and checks its own work from pictures.

## Does LAP replace MCP?

No, and I do not think it should. MCP is a good answer to a different question: how an AI app talks to tools, often private ones (your files, your database, your company's systems). LAP is about public actions on websites, and about keeping the person's consent on the website itself.

What surprised me is how well they fit together. Today, if a service wants AI to use it, it writes its own MCP server or plugin, for each platform. With N services and M AI apps, the world needs close to N × M connectors, and each person installs a stack of servers. Small sites stay out, because they cannot keep up.

With LAP, a site only publishes its actions as links and one page of text. On the AI side, one MCP server that understands LAP can work with every LAP site, the way one browser opens every website. That is N + M instead of N × M. I built that server, [LAP MCP](/mcp), and Claude on the web can add it by URL.

Put together, the architecture shifts in a few ways. I hold these loosely; they are what I see from building it, and I would like to hear from people who know this space better:

| | Today | MCP + LAP |
|---|---|---|
| Who builds the integration | Each service, once per AI platform | Each site, once: links and a guide |
| What a person installs | One server or plugin per service | One LAP MCP, or nothing for plain chat |
| Where consent lives | Inside each AI app | On the website: a preview, then a receipt |
| What the agent holds | API keys, often broad | A key the person made on that site: time-boxed, counted, revocable |
| Who can take part | Services with integration teams | Any site that can serve a page of text |

The same link works at both ends. A free chat with no tools writes it and the person clicks. An agent with LAP MCP reads the site, checks the link, looks at pictures of the result, and, only where the person gave it a key, commits it and gets a receipt with undo. The site builds one thing.

I may be wrong about how far this goes. It is early, the spec is a draft, and I am one person. But it already runs on real pages, and I think the direction is worth testing in public.

## Try it

Paste this into any AI chat, free ones included:

```
Read https://shop.linkactionprotocol.com and put together an outfit for an outdoor
wedding under 900,000 VND, size M, at District 3
```

If you run a website, you can add LAP with your AI coding assistant: give it [AGENTS.md](/AGENTS.md), then [submit your site](/submit) to have it checked. The [specification](/protocol) and the code are on [GitHub](https://github.com/phanhoangpes024-boop/link-action-protocol).

## Looking for friends

I am Hoang, and I build LAP from Vietnam. I am not trying to sell anything. I would be grateful to anyone who tries it, tells me where it breaks (especially security and the "read fixed, write built" rule), builds a LAP site, or wants to work on it together. My contacts are just below; email, WhatsApp or Telegram, whichever you like.

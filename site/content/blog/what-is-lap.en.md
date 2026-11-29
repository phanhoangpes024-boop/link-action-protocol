---
title: What is LAP? Letting AI act on the web with a single link
description: The Link Action Protocol lets any AI prepare an action on a website just by writing a URL. The website shows a preview and the person decides. No API keys, no plugins.
date: 2026-11-29
tags: Protocol, Getting started
image: /images/og/default.jpg
---

**The Link Action Protocol (LAP) is an open protocol that lets any AI assistant act on a website by writing a link.** The AI needs no API keys, plugins or tool servers. The website opens the link, shows the person exactly what will happen, and the person decides.

## A 10-second example

You ask your AI: "book me a general checkup on Saturday morning". It answers with a link:

```
https://clinic.example/book?service=checkup&date=2026-12-05&time=09:00
```

You tap it. The clinic's page opens with the service, date and time filled in, checks that the slot is free, and waits for you to confirm. The AI booked nothing by itself.

## Why a link

Every AI model can write text, even a free one that cannot browse the web. A link is the kind of text every browser, messaging app and QR code already understands. So LAP needs nothing installed on the AI side.

| Approach | What the AI needs | Who holds authority |
|---|---|---|
| API keys, tool servers | Tool calling, an installed server | The AI application |
| AI clicks around a browser | A browser it can control | The AI |
| LAP | Only the ability to write text | The person, on the website itself |

## Is opening a link safe

Yes. Opening a LAP link is read-only: the page may show a result or a preview, but it never writes data, sends anything or switches on a device. Anything that really changes something needs the person to confirm, and anything involving money needs fresh verification every time.

## See it working

Four demo apps run entirely on links written by AI:

- [nếp. fashion shop](/showcase/shop): find clothes, build outfits, hold items to try on.
- [Lịch Mộc clinic](/showcase/clinic): check free slots and book a visit.
- [Mê Lộ](/showcase/maze): the AI builds a 3D maze level you can send to friends.
- [Nhà Mơ](/showcase/house): send a photo of a floor plan, get a 3D house.

To add LAP to your website, read the [protocol docs](/protocol) or give [AGENTS.md](/AGENTS.md) to your AI coding assistant.

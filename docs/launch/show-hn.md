# Hacker News

## Plan: the story post first

Submit the blog post as a regular link (not Show HN: Hacker News keeps Show HN for things people can try, not
posts about them). It tells the problem and the idea, and every section links to something to try.

- **Title:** I wanted free ChatGPT to use my website. The answer was a link
- **URL:** https://linkactionprotocol.com/blog/why-a-link?lang=en
- No text box (a link submission has none). Right after submitting, add one short comment: who you are, that the
  spec and code are open, and what feedback you want (security model, "read fixed, write built").

A few weeks later, if the story post did well or not, the Show HN below can follow as its own thing.

# Show HN post (later)

**Title** (80 characters max, 73 here):

Show HN: Link Action Protocol, any AI can act on a website by writing a link

**URL:** https://linkactionprotocol.com

**Text** (post it as the first comment, right after submitting):

I built LAP because chat assistants understand requests perfectly but still cannot do much on the web without API
keys, plugins or a browser they drive.

The idea: a website publishes its actions in /.well-known/lap.json plus a short plain-text guide. The assistant
writes a link. Opening any link is always safe (no effect, like HTTP safe methods); the site computes a preview from
its own data and the person clicks to confirm anything that changes state. Personal data only goes after #, so it
never reaches a server through the link. The assistant holds no authority, so a prompt injection has nothing to
steal: the worst it can do is write a bad link that the person sees before clicking.

Try it with any assistant, free tiers included. Paste this into ChatGPT, Claude or Gemini:

    Read https://shop.linkactionprotocol.com and put together an outfit for an outdoor wedding
    under 900,000 VND, size M, at District 3

I benchmarked 20 shopper requests on ChatGPT, Grok, DeepSeek, Claude Haiku and Claude Sonnet: 0% correct with only
the shop's address, 80 to 95% with the short guide plus fixed stock pages.

The demo I enjoy most is LAP Motion (https://motion.linkactionprotocol.com), an animation tool made for agents.
Characters are built the way animation tools build them: a skeleton first, then parts drawn on the bones, draw
layers apart from the bone tree, then coats (bare body, skin, clothes) and outfits you can switch. Walk cycles keep
the feet planted with two-bone IK. An agent cannot watch video, so it gets PNG strips and an animated preview with
the timing of every state transition, and fixes its own link before handing it over. An image model can draw a
body sheet and clothes sheets, and the import page rigs them in the browser.

For agents with tools there is one MCP server for every LAP site. Claude on the web can add it as a custom
connector with no install: https://linkactionprotocol.com/mcp/server. It reaches public sites only, follows the
same SSRF rules as the directory checker, and keeps no keys: an agent can commit only with a key the person created
on that site (time-boxed, counted, revocable), and every commit has a receipt with undo.

Two things surprised me while deploying it:

1. Many assistant platforms only let the model open URLs that already appeared in the conversation. So an
   assistant could read my guide but not check stock with a URL it built. That became a rule in the spec:
   everything an agent chooses from must be at fixed URLs listed in the guide (/catalog/dress.txt), and built URLs
   are for the person.
2. ChatGPT appends utm_source=chatgpt.com to every link it shows. Sites that reject unknown parameters broke on it,
   so the spec now lists tracking names a site must ignore.

It complements MCP rather than competing: MCP is great for private data and rich tools inside an AI app; LAP keeps
public actions and their consent on the website and works with assistants that have no tools at all.

Spec (CC BY 4.0), reference implementation, a directory with an automatic conformance checker, the demo apps and
the benchmark harness (Apache-2.0): https://github.com/phanhoangpes024-boop/link-action-protocol

I would love feedback on the security model and on the "read fixed, write built" rule.

## Before posting

- Post from your own account, Tuesday to Thursday, 8 to 10 am US Eastern (7 to 9 pm in Vietnam), and stay for the
  first two or three hours to answer comments.
- Do not ask friends to upvote or comment: Hacker News detects it and buries the post.
- Answer criticism calmly and concretely; a fix shipped during the thread is the best answer.
- Before posting, open every link in this text once more, and paste the shop prompt into a free assistant.

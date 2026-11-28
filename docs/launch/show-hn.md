# Show HN post

**Title** (80 characters max):

Show HN: Link Action Protocol, any AI can act on a website by writing a URL

**URL:** https://linkactionprotocol.com/showcase/shop

**Text** (first comment):

I built LAP because free chat assistants understand requests perfectly but cannot do anything on the web without
API keys, plugins or a driven browser.

The idea: a website publishes its actions in /.well-known/lap.json plus a short guide for assistants. The assistant
writes a link. Opening any link is always safe (no effect, like HTTP safe methods); the site computes a preview from
its own data and the person confirms anything that changes state. Personal data only goes after #, so it never
reaches a server through the link. The assistant holds no authority, so prompt injection has nothing to steal.

There is a demo shop you can try with any assistant, including free tiers: paste "Read
https://shop.linkactionprotocol.com and put together an outfit for an outdoor wedding under 900,000 VND, size M,
at District 3" into ChatGPT, Claude or Gemini.

I benchmarked 20 shopper requests on ChatGPT, Grok, DeepSeek, Claude Haiku and Claude Sonnet: 0% correct with only
the shop's address, 80 to 95% with the short guide plus fixed stock pages, and no personal data leaked into a query
string by any assistant that had read the guide.

Two things surprised me while deploying it:

1. Many assistant platforms only let the model open URLs that already appeared in the conversation. So an assistant
   could read my guide but not check stock with a URL it built. That became a rule in the spec: everything an agent
   chooses from must be at fixed URLs listed in the guide (/catalog/dress.txt), and built URLs are only for the
   person.
2. Parameter names in the site's language (Vietnamese abbreviations, in my case) led assistants to guess wrong names
   in my early tests (not measured in the benchmark). Draft 3 requires English names from a shared vocabulary, while
   UI text stays local.

It complements MCP rather than competing: MCP is great for private data and rich tools inside an AI app; LAP keeps
public actions and their consent on the website and works with assistants that have no tools. An MCP tool can
return a LAP link.

Spec (CC BY 4.0), reference implementation, a directory with an automatic conformance checker, the open-source shop
and a benchmark harness (Apache-2.0): https://github.com/phanhoangpes024-boop/link-action-protocol

I would love feedback on the security model and on the "read fixed, write built" rule.

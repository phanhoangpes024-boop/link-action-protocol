# nếp. A free, open-source fashion shop that AI assistants can use

A complete demo clothing shop (Vietnamese interface) built on the [Link Action Protocol](../README.md).
Customers can shop with the normal pages, or ask any AI assistant to do it for them: the assistant finds
clothes, puts together outfits, checks sizes, and prepares a link to hold items or request a quote. The
customer opens the link, checks it, and confirms.

**Free to download, change and run as your own shop** (Apache-2.0). Replace the catalog with your products,
add your photos, and you have an AI-ready store.

## What it does

| Customers can | How |
|---|---|
| Search by need, category, color, size, price, branch and occasion | When a size is sold out, alternatives explain what is different (color, branch, material, price) |
| Get two complete outfits for an occasion, within a budget, in stock at one branch | Items they already own (white sneakers) are pairing conditions only, never priced or held |
| Swap one piece ("make the trousers darker") | Only that piece changes; total and stock are recomputed |
| Compare sizes in cm with a garment that already fits | Flat chest, garment circumference and body measurement are kept apart |
| Hold a whole outfit free for 24 hours to try on | All items or none; expiry runs on the server clock; cancel returns stock exactly once |
| Design a class or team tee, front and back | The shared link reopens the same design; the price updates with the quantity |
| Send a quote request for group tees | Preview, confirm, receipt; nothing is paid |
| Exchange a size after purchase (signed in) | Ownership, the 30-day rule and stock are checked on the server |

Shop owners get a private area to ask "which items are sold out in size M at one branch but in stock
elsewhere?" and to draft a post about three items with a full size run (saved as an internal draft).

## LAP actions

| Action | Kind | Risk | Effect |
|---|---|---|---|
| `catalog.search` | read | R0 | Search with live stock and alternatives |
| `outfit.view` | read | R0 | One outfit: photos, reasons, prices, total, branches with the full set |
| `size.compare` | render | R0 | Size comparison computed in the browser; the measurement stays in the URL fragment |
| `hold.create` | propose | R1 | Free 24-hour hold of a whole set, with receipt; undo is `hold.cancel` |
| `hold.cancel` | propose | R1 | Cancel an active hold |
| `tee.design` | render | R0 | Group tee design drawn in the browser |
| `tee.quote` | read | R0 | Price from the shop's tiered table |
| `quote.request` | propose | R2 | Send the design and quantity to the shop |
| `exchange.request` | propose | R2 | Size exchange for the signed-in customer's own order |

Discovery: `/.well-known/lap.json`, `/llms.txt`, `/data/catalog.json` (variants with live stock),
`/data/branches.json`, `/data/tee-pricing.json`, and schema.org `potentialAction` on product pages. All of them
are generated from `src/catalog-data.js` and `src/lap.js`, so they never disagree (INV-9).

Every name an agent sees is English (spec 3.4): paths, parameters (`items`, `branch`, `budget`, `qty`, ...) and codes
(`white`, `wedding`). Text for people stays Vietnamese. Inside, the code keeps short internal names; `public/js/lib/wire.js`
is the one table that translates between them, for the server and the browser. The agent guide at the top of the home
page (also the start of `/llms.txt`) is enough on its own to write every link.

There is no payment, no R3 action and no `execute` action in this version.

## Run it

```sh
npm install
npm run shop          # http://localhost:8791
npm test              # includes the shop tests and a real Chrome test when Chrome is installed
```

| Variable | Purpose |
|---|---|
| `SHOP_PORT`, `SHOP_HOST` | Port (default 8791) and interface (use `127.0.0.1` behind a reverse proxy) |
| `SHOP_PUBLIC_BASE_URL` | Public origin, for example `https://shop.example.com` |
| `SHOP_SECRET` | Secret for session cookies (required in production) |
| `SHOP_DB_PATH` | SQLite file (default `shop/data/shop.db`, created and seeded on first start) |
| `SHOP_IP_HEADER` | Client IP header set by your reverse proxy, for rate limits |

Demo accounts are one-click sign-ins on `/account`: two customers and one shop owner. Remove them before
running a real shop.

## Make it your shop

1. Edit `src/catalog-data.js`: shop name, branches, products, colors, size charts, pairing notes, tee prices.
2. Put product photos in `public/img/products/` named `CODE-color.webp` (or `.jpg`, `.png`), for example
   `SM01-beige.webp`. Products without a photo get a generated drawing.
3. Replace the demo stock seed in `src/db.js` with your real stock, or connect it to your inventory system.
4. Replace the demo sign-in with your real customer accounts before taking real orders.
5. Submit your shop to the LAP directory at https://linkactionprotocol.com/submit.

## Layout

| Path | Contents |
|---|---|
| `src/catalog-data.js` | The single source: products, branches, colors, size charts, prices |
| `src/catalog.js` | Variants, search, alternatives |
| `src/holds.js` | Availability, holds (all or nothing), cancel, receipts |
| `src/outfit.js` | Outfit evaluation and the in-shop stylist |
| `src/lap.js` | Manifest, llms.txt and schema.org, generated from the actions list |
| `src/app.js` | Routes: pages, resolutions (`lap=json`), commits, receipts |
| `src/render.js` | Server-rendered pages |
| `public/js/lib/` | Code shared by the browser and the server (tee pricing, size comparison) |
| `../test/shop*.test.js` | Conformance tests, business rules, an agent client, a real-browser test |

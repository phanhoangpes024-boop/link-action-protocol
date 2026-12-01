# Toyshop: a toy store demo that any AI can prepare an order for

Public demo: https://toyshop.linkactionprotocol.com . Its introduction, screenshots and ready-made prompts live at https://linkactionprotocol.com/showcase/toyshop .

Vietnamese storefront inspired by Megatoys, with original AI-generated images for educational toys, remote-control cars, STEM robots and magnetic building sets. All products, prices, stock, ratings, COD, QR and shipping are illustrative. No real payment or delivery takes place.

## Run

Node >=22.13, with the repository dependencies installed: `npm ci`, then `npm run toyshop`. Open http://127.0.0.1:8797 . No frontend build or additional dependencies are needed. The existing Node/SQLite stack serves the same HTML/CSS/JS and protocol core as the earlier Cloudflare demo.

| Variable | Purpose |
|---|---|
| TOYSHOP_HOST / TOYSHOP_PORT | Bind address and port, default 127.0.0.1:8797 |
| TOYSHOP_DB_PATH | Persistent SQLite file, default toyshop/data/toyshop.db |
| TOYSHOP_PUBLIC_BASE_URL | Canonical public origin behind the proxy |
| TOYSHOP_IP_HEADER | Client-address header set and overwritten by the trusted local reverse proxy |

SQLite schema version 1 is installed at startup. WAL and busy timeout support safe persistent orders. Keep the database outside release source on the VPS; the provided PM2 config uses /root/lap-data/toyshop/toyshop.db . Never replace this directory when updating code.

## Order journey and LAP

`catalog.read` is read/R0. `order.create` is propose/R2. Example: https://toyshop.linkactionprotocol.com/checkout?item=robot&qty=1&payment=cod#name=&phone=&address= . Personal prefill is read only in the browser, flagged for review and removed from the address bar. COD asks for a demo arithmetic CAPTCHA; the server validates its answer, expiry and single use. QR shows an illustration and a simulation button, with no bank details or actual transaction. Each commit requires same-origin POST, explicit confirmation, a current server version and an idempotency key. It returns a random 128-bit receipt code that the homepage lookup can open. Receipts contain no customer contact information.

Manifest, short English guide, fixed catalog pages, product links, JSON resolutions and receipts are generated from one catalog config. Level: L2. There are no execute actions, grants or R3 payments. Each order contains one product with quantity 1..10. Images and prompts are in public/images and IMAGE_PROMPTS.md .

## Tests and VPS

`npm run test:toyshop` runs conformance and Node persistence tests. `npm run test:toyshop:browser` checks the actual storefront in Chrome (set TEST_ORIGIN and CHROME_PATH as needed). Browser QA artifacts go to toyshop/outputs, ignored by Git. The normal repository test command also includes the Toyshop tests.

Deploy the source, use toyshop/deploy/ecosystem.config.cjs with PM2, and add toyshop/deploy/Caddyfile to the existing Caddy configuration after backing it up. Validate with `caddy validate` before reloading. Only the new toyshop service and the main lap site need restarting for this change; the other demos remain running.

Before operating a real store, the owner supplies the actual catalog, inventory, legal text, a production CAPTCHA and a payment gateway with verified callbacks. None is enabled by this demo.

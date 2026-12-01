# Validation for the VPS edition

- Repository test suite: 228 passed, 0 failed, including 21 Toyshop protocol and Node/SQLite tests.
- Local Chrome journeys: 12 passed, covering COD, QR simulation, fragment prefill, hash removal, tracking, real POST idempotency, search, favorites, quantity changes and mobile layouts.
- Public HTTPS Chrome journeys on toyshop.linkactionprotocol.com: all 12 passed, including real server POSTs, order lookup and idempotent retries over HTTP/2.
- Persistent SQLite reopening: orders and idempotency receipts survive closing and restarting the application.
- Main-site showcase: existing bilingual discovery/prompt tests include the new Toyshop entry.
- Protocol level: L2, self-tested. Actions: catalog.read (R0) and order.create (R2). No execute, grants, R3 payments or real fulfillment.

The application is served on the public toyshop.linkactionprotocol.com origin by the existing VPS/Caddy deployment. It uses the same protocol core and storefront assets as the earlier demo, with a Node SQLite adapter and loopback-only listener. Legal text, real catalog/stock, a production CAPTCHA and real payment verification remain outside the demo scope.

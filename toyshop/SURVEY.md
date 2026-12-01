# VPS deployment survey

The main project is the existing LAP Node/Hono repository. The VPS runs Node 22.23, PM2 and Caddy, with LAP apps bound to loopback ports 3010 through 3015. The main site is served from /root/lap; its source is deployed as files rather than a Git checkout. The toyshop subdomain already resolves to that VPS. New Toyshop runs on loopback 3016 with a separate SQLite database under /root/lap-data/toyshop.

The existing main-site demo registry is site/src/demos.js, shared by bilingual showcase cards, detail pages, prompts and sitemap. Toyshop adds one registry entry and preview assets. No existing route names, authentication flows or action names change. The existing directory database and all other demo data remain untouched. Existing root package metadata on the VPS differs from the local Git repository, so deployment merges only the new script keys and test target.

Customer information stays inside private server storage. Requests are not logged by the application; public receipt pages and JSON carry only product/order status. Same-origin enforcement uses the configured public HTTPS origin behind Caddy. The reverse proxy overwrites the client IP header used for quotas. Anonymous agents can read the public manifest and fixed catalog pages without ChatGPT sign-in.

Before modifying live files, the deployment checks the existing demo registry hash and backs up Caddy, main-site registry, root package metadata and any previous Toyshop source. It validates the new local service and Caddy configuration before reloading, with rollback on failure. The original local worktree's uncommitted Motion changes are excluded from this release.

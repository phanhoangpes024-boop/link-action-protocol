import { Hono } from 'hono';
import { createClinicApp } from './app.js';
import { createD1Store } from './store.js';
import photo from './assets/consultation.webp';

let app;
let boundDatabase;
let boundOrigin;

export default {
  fetch(request, env, context) {
    const origin = new URL(request.url).origin;
    if (env.DB !== boundDatabase || origin !== boundOrigin) {
      const router = new Hono();
      router.get('/assets/consultation.webp', c => c.body(photo, 200, {
        'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=3600',
      }));
      router.route('/', createClinicApp({ store: createD1Store(env.DB), origin }));
      app = router;
      boundDatabase = env.DB;
      boundOrigin = origin;
    }
    return app.fetch(request, env, context);
  },
};

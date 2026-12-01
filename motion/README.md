# LAP Motion

An animation tool made for AI agents first. Characters, animations and Rive-style state machines are written as steps in a link; the person opens the link, watches it play, and clicks **Create** or **Apply**. Every change has a receipt and can be undone.

```
http://localhost:8797/new?ops=board:name=Ball,size=400/300,bg=sky;add:ellipse,name=Ball,at=200/230,size=60/60,fill=orange;preset:jump,node=Ball,anim=Bounce,amount=140;anim:Bounce,loop=loop
```

## Why agent-first

| People get | Agents get |
|---|---|
| A page that plays the result, before and after | A text language (`op:target,key=value;...`) they write and read back |
| One button to create or apply, one to undo | Problems with a corrected link (`elipse` → `ellipse`), checked against the corrected earlier steps |
| Buttons and sliders for the state machine inputs | `file.txt`: every part with its world box, keys, states, and the ops that rebuild the project |
| A key they can give an agent, time-boxed, counted, revocable | PNG strips of animation frames and of state machine runs, a text trace of every transition |

## What it does

- **Parts**: group, bone, rect, ellipse, polygon, star, path (points, smoothing, open or closed), text. Pivots, offsets, `behind` (draw behind the parent), fills, strokes, gradients, trim paths.
- **Animations**: keys on any number, colour or point list, with easing (`inout`, `back`, `elastic`, `bounce`, `bezier:...`), loop, once or ping-pong. Point lists morph (mouth shapes). Presets write ordinary keys: blink, breathe, bob, sway, talk, wave, spin, pulse, shake, jump, pop, fade, draw.
- **State machines**: bool, number and trigger inputs; layers that run together; transitions with conditions, exit time and fades; blend states; pointer listeners (click, down, up, enter, leave, move to follow); binds that tie a property to an input.
- **Rigging**: bones along +x; `skin=Upper/Lower` bends an outline with its bones; constraints run after the animations: two-bone `ik`, `aim`, `follow`, `limit`.
- **Path weights**: `set:Wing,skin=Upper/Lower,skin_weights=0:1/0|2:0.5/0.5|4:0/1` pins points 0 and 4 to different bones and blends point 2. Values follow bone order and are normalized per point. Omitted points use automatic weights. Keep the same point order and count in morph keys. In `lap_preview`, a distance check can measure a zero-based path point against a target pivot.
- **Looks**: `clip` (a shape masks a part and its children), drop `shadow`, `blur`, dashed outlines (`dash`, animatable `dash_offset`), multi-line text with `wrap`.
- **Events**: `event:ANIM,at=,name=` on timelines, `enter=` on states, `emit=` on pointer listeners. Traces list them; embedding pages get `lapmotion` DOM events.
- **Text inputs**: `input:Main,caption,type=text` and `bind:Caption.text,input=caption` (captions, names, scores).
- **Copy with mirror** builds the other eye or arm, children, keys and constraints included.

## Characters from a drawing

Image models draw well but cannot animate. `/draw?look=...` gives the person a prompt with strict rules: a sheet of 22 parts in black line art, four rows (head, back hair, bangs, torso; upper arms, forearms with hands, legs; open and closed eyes, eyebrows; six mouths). They drop the picture on `/import`, and their browser does the rest with the same core files the server uses:

- `core/trace.js` turns the line art into paths. Every ink blob and every paper region is traced by its outer edge and drawn in nesting order (outline, the paper inside it, the ink inside that), so no path needs holes. Ink is 8-connected, paper 4-connected.
- `core/rig.js` names the parts by their place on the sheet, puts the legs on hip bones and the arms on shoulder and elbow bones, sets default colours by region, and writes ten animations (Idle, Blink, Talk, Wave, Happy, Walk, Dance, Think, Point, Surprise) and the machine `Main` (talk, walk, dance, think, point, wave, happy, surprise, lookX, lookY).

Only the resulting ops are posted (`POST /import`, same origin, idempotency key), and only when the person clicks Create. A sheet that does not have the 22 parts is kept as drawn, numbered `p01`, `p02`..., for an agent to assemble. The sample Bi (`/p/samplebi2222`) is rigged from `public/img/sheet-sample.png` at start.

## LAP actions

| Action | Kind | Link |
|---|---|---|
| `project.create` | propose, R1 | `/new?ops=...` |
| `project.edit` | propose, R1 | `/p/ID/edit?ops=...` (samples make a copy) |
| `project.read` | read, R0 | `/p/ID/file.txt` |
| `machine.run` | render, R0 | `/p/ID/machine/NAME.png?do=0.3:talk=1|1.5:wave` (or `.txt`) |

Agents with a key from the project page can also POST the edit link itself (`/p/ID/edit?ops=...` with `Authorization: Bearer KEY`) or `/p/ID/apply`; a post may carry 3000 steps and 120000 characters, against 160 steps and 8000 characters in a link.

## Use it elsewhere

```html
<script type="module" src="https://HOST/js/lap-motion.js"></script>
<lap-motion src="https://HOST/p/ID/project.json"></lap-motion>
<script type="module">
  const el = document.querySelector('lap-motion');
  el.addEventListener('ready', () => { el.set('caption', 'Hello'); el.set('talk', true); el.fire('wave'); });
  el.addEventListener('lapmotion', (e) => console.log(e.detail.name));
</script>
```

`/p/ID/export.html` downloads one HTML file that plays offline; `/p/ID/embed?bg=0` is a transparent page for OBS.

Rules it follows: GET never changes anything (INV-1); Create and Apply recompute against the current version and refuse a stale preview (INV-3); commits need the preview page's token and a same-origin request, or a grant key the person created on the project page (INV-4); every problem comes with a corrected link (INV-5); the guide, manifest and samples come from `src/core/vocab.js` and `src/samples.js` (INV-9).

Grants are a local bearer key, not the Ed25519-signed grants of PROTOCOL 6.2.

## Files

| Part | File |
|---|---|
| Vocabulary: types, properties, eases, presets, ops, limits | `src/core/vocab.js` |
| Values: colours, gradients, points, easing, typo matching | `src/core/values.js` |
| Ops: parse, apply with issues and corrected links, rebuild ops from a project | `src/core/ops.js` |
| Runtime: animations, state machines, events, constraints (IK), skinning, drawing list | `src/core/runtime.js` |
| SVG for the browser and for PNG (clips, filters, dashes, text lines); frame strips | `src/core/svg.js` |
| `file.txt` | `src/core/text.js` |
| Projects, versions, receipts, idempotency, grants | `src/store.js` |
| PNG pictures and state machine runs | `src/images.js` |
| Manifest, `llms.txt`, `examples.txt` | `src/discovery.js` |
| Routes and pages | `src/app.js`, `src/pages.js`, `public/` |
| One-file runtime with `<lap-motion>`, offline export | `src/bundle.js` |
| Line art to paths | `src/core/trace.js` |
| The parts sheet prompt and the automatic rig | `src/core/rig.js` |
| The import page (tracing and rigging in the browser) | `public/js/import.js` |

The browser runs the same `src/core` files as the server, so a picture an agent sees is the frame a person sees.

## Run

```sh
npm run motion          # http://localhost:8797, projects in motion/data
npm run motion:dev      # restarts on changes
node --test motion/motion.test.js
```

Settings: `PORT`, `HOST`, `PUBLIC_BASE_URL`, `MOTION_DATA`.

# LAP for Blender

Any AI assistant changes the Blender scene on your computer with **one link**. Opening the link shows rendered *before* and *after* images; the scene only changes when you click **Apply**, and every change can be undone. Links carry declared steps; Python code runs only when you allow it.

```
http://127.0.0.1:8795/edit?ops=add:table,name=Desk,material=walnut;add:laptop,at=0/0/0.75;world:sky=sunset
```

Page and download: https://linkactionprotocol.com/blender · Guide for assistants: https://linkactionprotocol.com/blender/llms.txt

## What it can do

- **Declared steps** (preview, undo, no permission needed): shapes, 13 ready-made objects, outlines extruded into solids (`add:profile`, gable roofs, arches), any mesh (`add:mesh,verts=...,faces=...`), boolean cuts for real openings (`cut:Wall,with=Door`), **any Blender modifier with any setting** (`modifier:Vase,type=screw,steps=48`), **any property by its data path** (`set:scene,path=render.resolution_x,value=1920`), keyframes on any property, materials, lights, cameras, skies, free Poly Haven models and HDRIs (`import:polyhaven,id=...`, `world:hdri=...`).
- **Read pages** for agents: `/scene.txt`, `/object/NAME.txt`, `/props.txt?target=&path=` (every settable property with its value), `/view.png?from=iso|camera|top|front|...&target=` (a render from any side), `/assets.txt?q=` (Poly Haven search).
- **Python code** (`code=` on /edit): off by default. It never runs when a link is opened; the page shows it in full; it runs on Apply only while the person allows code in the LAP tab.
- **Agent grants**: in the LAP tab, *Let an agent apply* creates a key for an agent on this computer (Claude Code...). The person picks the minutes, the number of applies, and whether code or deleting is allowed. The agent then POSTs `/apply` with `Authorization: Bearer KEY` and gets a JSON receipt with an undo URL. One click revokes it. This is a local key on 127.0.0.1; the Ed25519-signed grants of PROTOCOL 6.2 are planned.

## Install

1. Download `lap_blender.zip` from the page above (or build it, below).
2. Blender 4.2 or later: **Edit › Preferences › Get Extensions**, arrow menu at the top right, **Install from Disk**.
3. In the 3D view press **N**, open the **LAP** tab. `Listening: http://127.0.0.1:8795` means it is ready.
4. Click **Copy scene for AI**, paste into ChatGPT, Claude or Gemini, and say what you want.

## How it works

| Part | File |
|---|---|
| The vocabulary: operations, ready-made objects, materials, skies, limits. One source for the add-on and the website (INV-9) | `addon/lap_blender/ops.json` |
| Read a link, check it against the scene, suggest fixes, describe each step, summarize the scene | `addon/lap_blender/engine.py` |
| Build shapes, ready-made objects and materials; apply steps; undo them | `addon/lap_blender/build.py` |
| Any modifier, any property by data path (checked against Blender's own types, file and script paths refused), Poly Haven downloads, the object and property read pages | `addon/lap_blender/extra.py` |
| The LAP provider on 127.0.0.1: guide, manifest, `/scene.txt`, `/edit`, previews, `/apply`, receipts, undo | `addon/lap_blender/server.py`, `pages.py`, `static/` |
| Preview images: a copy of the scene rendered by a background Blender | `addon/lap_blender/preview.py`, `runner.py` |
| Panel, preferences, start-up | `addon/lap_blender/__init__.py` |
| Agent guide, generated from `ops.json` | `guide.mjs` → `addon/lap_blender/guide.md` |

LAP rules it follows:

- **INV-1** Opening a link never changes the scene. Previews render a copy, written with `bpy.data.libraries.write` (no operators, no save handlers).
- **INV-3** Apply re-checks the scene; if it changed since the preview, the page asks for a fresh preview.
- **INV-4** Agents never commit. The JSON resolution (`&lap=json`) has no token; Apply needs the preview page's token and a same-origin request.
- **INV-5** Problems come with a corrected link (`unknown object "Cub"` → `Cube`).
- The server listens on 127.0.0.1 only and refuses other `Host` headers (DNS rebinding).

## Develop

```sh
node blender/build.mjs                       # guide.md + site/public/downloads/lap_blender.zip (needs Blender)
blender -b --factory-startup --python-exit-code 1 --python blender/tests/test_engine.py
blender -b --factory-startup --python-exit-code 1 --python blender/tests/test_more.py     # needs the internet unless LAP_OFFLINE=1
blender -b --factory-startup --python-exit-code 1 --python blender/tests/test_server.py
blender -b scene.blend --factory-startup --python blender/tests/serve.py   # the server without the Blender window
```

`npm run test:blender` runs them all (Blender on `PATH`). `LAP_TEST_CYCLES=1` makes the server test render with Cycles.

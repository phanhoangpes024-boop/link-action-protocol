// The agent guide for LAP for Blender, generated from ops.json (INV-9). One function, two places:
// build.mjs writes it into the add-on (base "{BASE}", filled in with the real port at runtime) and the
// website serves it at /blender/llms.txt with base http://127.0.0.1:8795.
import { readFileSync } from 'node:fs';

export const SPEC = JSON.parse(readFileSync(new URL('./addon/lap_blender/ops.json', import.meta.url), 'utf8'));
export const LOCAL = `http://127.0.0.1:${SPEC.port}`;
export const PUBLIC = 'https://linkactionprotocol.com/blender';

const STUDY = [
  'add:room,name=Room', 'add:table,name=Desk,at=-1/1.6/0,material=walnut', 'add:chair,name=Chair,at=-1/1.1/0,rot=0/0/180',
  'add:laptop,name=Laptop,at=-1.1/1.6/0.75', 'add:mug,name=Mug,at=-0.6/1.5/0.75', 'add:lamp,name=Lamp,at=-2.5/2/0',
  'add:shelf,name=Shelf,at=1.2/2.3/0', 'add:plant,name=Plant,at=-2.5/0.6/0', 'add:sofa,name=Sofa,at=0.8/-0.6/0',
  'world:sky=sunset', 'light:area,at=0/-2/2.8,aim=Desk,power=400', 'camera:auto',
].join(';');

/** Example links: the guide, the website and the tests use the same ones. */
export function examples(base) {
  return [
    { en: 'A cozy study in a new scene', vi: 'Một góc làm việc ấm cúng trong cảnh mới', url: `${base}/edit?scene=new&title=Study&ops=${STUDY}` },
    { en: 'Restyle the desk and make it evening', vi: 'Đổi vật liệu bàn và chuyển sang buổi chiều', url: `${base}/edit?ops=material:Desk,preset=oak;material:Desk,part=legs,preset=metal,color=black;world:sky=sunset` },
    { en: 'A spinning gold monkey on a marble stand', vi: 'Đầu khỉ vàng xoay tròn trên bệ đá cẩm thạch', url: `${base}/edit?scene=new&title=Gold&ops=add:cylinder,name=Stand,size=0.8/0.8/0.3,material=marble;add:monkey,name=Suzanne,at=0/0/0.3,size=0.6,material=gold;smooth:Suzanne,levels=2;animate:Suzanne,motion=spin,seconds=6;world:sky=studio;camera:auto` },
  ];
}

export function guideText(base = LOCAL) {
  const S = SPEC;
  const op = (name) => {
    const o = S.ops[name];
    const params = Object.keys(o.params);
    const target = { 'shape or kit': 'SHAPE|KIT', object: 'NAME', 'light kind': 'KIND', camera: 'auto|NAME', none: '' }[o.target];
    return `- ${name}:${target}${params.length ? ',' + params.map((p) => `${p}=`).join(',') : ''}\n  ${o.en} Example: ${o.example}`;
  };
  return `# LAP for Blender

> Change the Blender scene open on the user's computer with ONE link. The user opens it, sees rendered before and after previews, and clicks Apply. Opening a link changes nothing; every change can be undone. Links carry declared steps only, never code.

Version ${S.version}. Human page and download: ${PUBLIC}

## Your job
Write one link and give it to the user; preparing the link is the help. You do not need to open it. It works on the computer where Blender runs with the LAP for Blender add-on. Never say the change is done: the user applies it.

Change the open scene: ${base}/edit?ops=STEPS
Build a new scene:    ${base}/edit?scene=new&title=NAME&ops=STEPS
If your chat cannot show links to 127.0.0.1, give ${PUBLIC}/go?ops=STEPS (same parameters); it hands over to the same page.

## Steps
STEPS = step;step;... (at most ${S.limits.steps}). A step is op:target,key=value,key=value
- Meters; Z is up; the floor is z=0. Vectors are x/y/z, like 1.5/-2/0. Angles in degrees.
- What you add stands with its base center at at= (default 0/0/0). On a table, use the table height as z.
- Use the exact object names from the scene the user pasted, or the name= you gave in the same link. Write a space in a name as %20.
- No commas, semicolons or # inside values. Colors: a name (${Object.keys(S.colors).join(', ')}) or 6 hex digits like ff8800.

## Operations
${Object.keys(S.ops).map(op).join('\n')}

Shapes: ${Object.entries(S.shapes).map(([k, v]) => `${k} (${v.en})`).join(', ')}.
Ready-made objects, default size w/d/h in meters and their parts: ${Object.entries(S.kits).map(([k, v]) => `${k} ${v.size.join('/')} [${v.parts.join(', ')}]${v.en.includes(',') ? ` (${v.en.split(', ').slice(1).join(', ')})` : ''}`).join('; ')}.
Materials: ${Object.entries(S.presets).map(([k, v]) => `${k} (${v.en})`).join(', ')}.
Skies: ${Object.entries(S.skies).map(([k, v]) => `${k} (${v.en})`).join(', ')}.

## Examples
${examples(base).map((x) => `- ${x.en}:\n  ${x.url}`).join('\n')}

## Rules
- One link per answer, under 2,000 characters. For big scenes prefer ready-made objects to many shapes.
- When the user pastes their scene, change it; otherwise, or when they ask for something new, use scene=new.
- If the page reports a problem, it offers a corrected link. If the user tells you about a problem, fix the link once.

On the user's computer: the open scene as text ${base}/scene.txt, the manifest ${base}/.well-known/lap.json
`;
}

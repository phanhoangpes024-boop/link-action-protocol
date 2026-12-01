// INV-9: the manifest, the agent guide (home page and /llms.txt) and /examples.txt come from vocab.js and samples.js.
import { BRAND, COLORS, EASES, EVENTS, INPUT_TYPES, LIMITS, LOOPS, OPS, PRESETS, PROPS, SHORT, TYPES, TYPE_PROPS } from './core/vocab.js';
import { DRAWN, SAMPLES } from './samples.js';
import { BODY_ROWS, CLOTHES_ROWS, STYLES } from './core/rig.js';
import { GAITS, SKELETONS } from './core/skeleton.js';
import { parseOps } from './core/ops.js';
import { DRAFT_DAYS, DRAFT_PATH } from './drafts.js';

export const ACTIONS = { create: 'project.create', edit: 'project.edit', read: 'project.read', run: 'machine.run' };

/** A link with ops, keeping ; : , = / | readable so agents can copy the format. */
export function opsUrl(path, ops, { steps = parseOps(ops).length, ops_length = ops.length, version } = {}) {
  const query = new URLSearchParams();
  if (steps) query.set('steps', steps);
  if (ops_length) query.set('ops_length', ops_length);
  if (version !== undefined) query.set('version', version);
  return `${path}?${query.size ? query + '&' : ''}ops=` + encodeURIComponent(ops).replace(/%3B/g, ';').replace(/%3A/g, ':').replace(/%2C/g, ',').replace(/%3D/g, '=').replace(/%2F/g, '/').replace(/%7C/g, '|').replace(/%40/g, '@').replace(/%3E/g, '>').replace(/%21/g, '!').replace(/%7E/g, '~');
}

const checkParams = {
  steps: { type: 'integer', minimum: 1, maximum: LIMITS.ops, description: 'Expected number of ops. Put before ops to detect a truncated link.' },
  ops_length: { type: 'integer', minimum: 1, maximum: LIMITS.link, description: 'Optional exact JavaScript string length of decoded ops. Put before ops to detect truncation inside the final step.' },
};
const versionParam = { type: 'integer', minimum: 1, description: 'Project version the edit was prepared against. Read it from file.txt before writing the link.' };

// Examples on an existing project use the Ti sample: it opens for anyone (C-02), and editing it makes a copy.
const EXAMPLE_PROJECT = SAMPLES.find((s) => s.id === 'ti').pid;

export function discovery(origin, updated) {
  const createExamples = SAMPLES.map((s) => ({ utterance: `${s.title}: ${s.note}`, url: origin + opsUrl('/new', s.ops) }));
  const opsParam = { type: 'text', required: true, description: `Steps joined by ; (newlines also work). Each step is op:target,key=value,... Ops: ${Object.keys(OPS).join(', ')}. Max ${LIMITS.ops} steps, ${LIMITS.link} characters. Full reference: ${origin}/llms.txt` };
  const projectParam = { type: 'code', required: true, pattern: '^[a-z2-7]{12}$', description: 'The project id from the project link the user gives you (https://.../p/ID).' };
  const receipt = { url_template: origin + '/p/{project}/r/{id}', json: true };
  const actions = [
    {
      id: ACTIONS.create, kind: 'propose', risk: 'R1', profile: 'render',
      summary: 'Start a new animation project from steps: parts, animations, state machine. The page shows it playing; the person clicks Create and gets a private project link.',
      url_template: origin + '/new{?steps,ops_length,ops}', params: { ...checkParams, ops: opsParam }, resolve: { json: true },
      commit: { consent: 'interactive', idempotency: true }, receipt, examples: createExamples,
    },
    {
      id: ACTIONS.edit, kind: 'propose', risk: 'R1', profile: 'render',
      summary: 'Change a project: the page plays it before and after; Apply makes a new version, and the receipt can undo it. An agent with a grant from the owner can apply directly.',
      url_template: origin + '/p/{project}/edit{?steps,ops_length,version,ops}', params: { project: projectParam, ...checkParams, version: versionParam, ops: opsParam }, resolve: { json: true },
      commit: { consent: 'interactive', idempotency: true }, receipt,
      examples: [{ utterance: 'Make the character blink faster', url: origin + opsUrl(`/p/${EXAMPLE_PROJECT}/edit`, 'preset:blink,node=Eyes,anim=Blink,every=2') }],
      undo: { action: ACTIONS.edit },
    },
    {
      id: ACTIONS.read, kind: 'read', risk: 'R0',
      summary: 'Read a project as text: parts with positions and boxes, animations with keys, state machines, picture links, and the ops that rebuild it.',
      url_template: origin + '/p/{project}/file.txt', params: { project: projectParam },
      examples: [{ utterance: 'What is in my project?', url: origin + `/p/${EXAMPLE_PROJECT}/file.txt` }],
    },
    {
      id: ACTIONS.run, kind: 'render', risk: 'R0', profile: 'render',
      summary: 'Run a state machine with a script of inputs and see the frames (PNG) or the trace (.txt).',
      url_template: origin + '/p/{project}/machine/{machine}.png{?do,at}',
      params: {
        project: projectParam, machine: { type: 'string', required: true, description: 'State machine name.' },
        do: { type: 'text', description: 'TIME:WHAT joined by |. WHAT: input=value, a trigger name, click=Part (also down, up, enter, leave), move=x/y (-1..1).' },
        at: { type: 'string', description: 'Times in seconds for the frames, joined by commas (max 16).' },
      },
      examples: [{ utterance: 'Show the character talking then waving', url: origin + `/p/${EXAMPLE_PROJECT}/machine/Main.png?do=0.3:talk=1|1.5:talk=0|1.6:wave` }],
    },
  ];
  const manifest = {
    lap: '1.0', updated,
    provider: { name: BRAND, url: origin, locale: 'vi', description: 'An animation tool made for AI agents: characters, animations and state machines written as steps in a link, previewed before anything changes.' },
    docs: { llms_txt: origin + '/llms.txt', human: origin + '/' },
    rules: [
      'Projects are private links; never post a project link anywhere public unless the user asks.',
      'Open your link with &lap=json first and fix every issue before giving it to the user.',
    ],
    data: { examples: { url: origin + '/examples.txt', describes: 'Sample projects with ready links' } },
    profiles: ['render'],
    'x-motion-drafts': { url: origin + DRAFT_PATH, method: 'POST', body: 'JSON {ops}', resolves: ACTIONS.create, expires_days: DRAFT_DAYS },
    actions,
  };
  return { manifest, guide: guideText(origin, updated), examples: examplesText(origin, updated) };
}

function guideText(origin, updated) {
  const propLine = (k) => {
    const d = PROPS[k];
    const range = d.values ? d.values.join('|') : d.min !== undefined ? `${d.min}..${d.max}` : '';
    return `${k}${range ? ` (${range})` : ''}${d.about ? `: ${d.about}` : ''}`;
  };
  const ti = SAMPLES[0];
  return [
    `Updated ${updated} | ${BRAND}: animation for AI agents. Characters, animations and Rive-style state machines, written as steps in a link.`,
    'You write the link; the person opens it and watches the result play. Nothing changes until they click Create or Apply. Check your link first with &lap=json (problems come with a corrected link).',
    '',
    'LINKS',
    ...Object.entries({ ...checkParams, version: versionParam }).map(([name, p]) => `${name}: ${p.description}`),
    `New project: ${origin}/new?ops=STEP;STEP;...  -> the person clicks Create and gets a project link ${origin}/p/ID`,
    `Change a project: ${origin}/p/ID/edit?ops=STEP;STEP  -> plays before and after; Apply makes a new version, undo on the receipt.`,
    `Read a project: ${origin}/p/ID/file.txt (parts with positions and boxes, animations, machines, and the ops that rebuild it)`,
    `See it: ${origin}/p/ID/board.png (start pose), ${origin}/p/ID/anim/NAME.png (8 frames), ${origin}/p/ID/machine/NAME.png?do=0.3:talk=1|1.5:wave (frames of a run; .txt for the trace)`,
    `Pictures of a link before it exists: ${origin}/new/board.png?ops=... and ${origin}/new/anim/NAME.png?ops=... (same for /p/ID/edit/...).`,
    'LAP MCP lap_preview takes a link and timed inputs. It returns a clip, transition times and optional motion checks.',
    `With a key from the project owner, POST the edit link or ${origin}/p/ID/apply (JSON {"ops":"...","version":N}) with Authorization: Bearer KEY for a receipt with undo_url. POST limit: ${LIMITS.post.ops} steps, ${LIMITS.post.chars} characters. Otherwise give the person the link.`,
    '',
    'STEP FORMAT: op:target,key=value,...  Values with , ; or " go in double quotes. Names: letters, digits, _ (start with a letter), unique in the project.',
    'Coordinates: pixels, x right, y down. Every part has a pivot at x/y inside its parent (board: from the top-left). Rotation (degrees, clockwise) and scale turn around the pivot. offset=dx/dy moves the drawing away from the pivot.',
    '',
    'OPS',
    ...Object.entries(OPS).map(([k, o]) => `${k}: ${o.example}${Object.keys(o.params).length ? `  (${Object.entries(o.params).map(([p, d]) => `${p}: ${d}`).join('; ')})` : ''}`),
    '',
    `TYPES: ${Object.entries(TYPES).map(([k, t]) => `${k} = ${t.en}`).join('; ')}.`,
    `PROPERTIES by type: ${Object.entries(TYPE_PROPS).filter(([k]) => k !== 'group' && k !== 'bone').map(([k, ps]) => `${k}: ${ps.filter((p) => !['x', 'y', 'rotation', 'scale_x', 'scale_y', 'opacity', 'visible', 'behind', 'clip', 'layer', 'skin'].includes(p)).join(' ')}`).join(' | ')}. Every type: x y rotation scale_x scale_y opacity visible behind clip layer; shapes also skin. bone: length.`,
    `Shorthands: ${Object.entries(SHORT).map(([k, v]) => `${k}=${v.join('/')}`).join(', ')} (scale=1.2 sets both).`,
    `Details: ${['offset_x', 'clip', 'smooth', 'trim_start', 'shadow_x'].map(propLine).join('; ')}.`,
    `Colours: hex (ff8800), none, ${Object.keys(COLORS).join(' ')}. Gradients: linear:c1/c2[/c3]@angle (CSS angles: 90 left to right, 180 top to bottom), radial:c1/c2.`,
    '',
    'ANIMATION',
    `key:ANIM,Part.prop,TIME=VALUE,... sets keys (seconds). Shorthand props work: Part.at=x/y, Part.scale. Points animate too (same count): Mouth.pts. ~ease after a value eases the segment that starts there; ease=NAME sets all. Eases: ${Object.entries(EASES).map(([k, v]) => `${k} (${v})`).join(', ')}, bezier:x1/y1/x2/y2.`,
    `anim:NAME,dur=SECONDS,loop=${Object.keys(LOOPS).join('|')}. A key past the end makes the animation longer.`,
    `Presets write ordinary keys you can edit (params: amount, dur, every): ${Object.entries(PRESETS).map(([k, p]) => `${k} (${p.about})`).join(', ')}. wave also takes raise=DEGREES.`,
    '',
    'CHARACTERS: SKELETON FIRST, THEN PARTS, THEN LAYERS',
    `1. skeleton:TEMPLATE builds the bones in a root group Char whose pivot is at the feet. ${Object.entries(SKELETONS).map(([k, v]) => `${k}: ${v.about}`).join('. ')}. L is the left of the picture (front) or the near side (side views). Bones point along +x; bare bones show pink.`,
    '2. Draw each part on its bone: part:BONE,name=...,shape=capsule|ellipse|rect|path,thick=PX,fill=... runs the shape along the bone (x from the joint to the tip, y across); it turns with the bone. Drawings in a bone go under its child bones (forearm over upper arm). add:TYPE,parent=BONE works too. skin=Upper/Lower bends one outline with two bones: draw it next to them, not inside.',
    '3. Layers set what is in front, apart from the bones. Each skeleton makes its own (human front: Back < LegL < LegR < Body < Head < ArmL < ArmR) and every bone is on one. A part takes its layer= or its nearest parent\'s; parts on no layer draw under all. layer:ArmL,below=Body puts the left arm behind the body. Not the state machine layers.',
    '3b. Coats, like a doll you dress: coat=base (bare body), skin (its colours, face), clothes; in each layer base < skin < clothes. outfit=NAME groups clothes; wear:NAME shows one outfit, wear:none none. board.png?coats=base shows the bare body in grey, ?wear=NAME an outfit. skeleton:...,body=1 starts with a plain bare body.',
    `4. Motion: gait:ANIM,type=${Object.keys(GAITS).join('|')} writes a cycle, feet planted on the ground by IK, body dipping; spring:ANIM,node=Tail1 makes a chain lag and settle (tails, ears, hair). Both write keys you can edit. Constraints run after animations: ik (put it on the lower bone: its tip reaches the target; bend=1|-1), aim, follow, limit.`,
    '',
    'STATE MACHINES (like Rive)',
    `machine:Main; input:Main,NAME,type=${Object.keys(INPUT_TYPES).join('|')}; state:Main,NAME,anim=ANIM,layer=LAYER; go:Main,FROM>TO,when=COND,fade=SECONDS,exit=SHARE.`,
    'Each layer plays one state at a time, starting at its first state (or entry=1). Layers run together; a later layer wins where two write the same property, so use one layer per body part or job (body, blink, mouth...). A state without anim holds still.',
    'Conditions: talk (bool true), !talk, mood>0.5 (also >= < <= = !=), or a trigger name (fires once). Repeat when= for AND. FROM can be any. A go with no when leaves after the animation has played once (exit=1). blend=amount:Closed@0|Open@1 mixes animations by a number input.',
    `Pointer: on:PART,EVENT,fire=TRIGGER | set=INPUT:VALUE | follow=inX/inY (move only; -1..1 from the part). Events: ${Object.keys(EVENTS).join(', ')}. PART may be board. Listeners also catch events on the part's children.`,
    'bind:Part.prop,input=NAME,from=-1/1,to=-6/6,mode=add ties a property to a number or bool input after the animations (eyes that follow, a mouth driven by loudness). bind:Caption.text,input=caption shows a text input (captions, names, scores); \\n starts a new line.',
    'Events: event:ANIM,at=SECONDS,name=NAME fires while the animation plays; state:...,enter=NAME fires when a state starts; on:...,emit=NAME fires on a pointer event. Runs (.txt) list them; pages that embed the project get them as lapmotion DOM events.',
    '',
    'CHARACTERS FROM A DRAWING (image models draw, you animate)',
    `Give the person ${origin}/draw?style=STYLE&look=WHAT+IT+LOOKS+LIKE (any language; styles ${Object.keys(STYLES).join(', ')}): two prompts for an image model. Sheet 1, the bare body: ${BODY_ROWS.flat().length} parts (bald faceless head, torso, arms, legs, eyes, brows, mouths). Sheet 2, clothes, one per outfit: ${CLOTHES_ROWS.flat().length} parts (back hair, bangs, top, two sleeves, two trouser legs, two shoes). Plain prompts: ${origin}/draw.txt?sheet=body|clothes&style=...&look=.... The person drops the pictures on ${origin}/import: the browser builds skeleton:human, fits the bones to the body, puts it on as coat=base (face coat=skin), dresses each clothes sheet as outfit Outfit1, Outfit2... (coat=clothes) and they click Create.`,
    'Parts on bones: Torso (Spine); HeadRig group on Neck with Head, EyeL/R, ShutL/R, BrowL/R, mouths MouthRest A E O Smile M (swap by opacity); UpperArm (Shoulder), Forearm (Elbow); LegL/R skinned to Hip/Knee; Reference hidden (set:Reference,visible=1 to compare). Clothes: OUTFITHairBack (layer Back), OUTFITBangs, OUTFITTop, OUTFITSleeveL/R and OUTFITPantsL/R (skinned), OUTFITShoeL/R. Parts are groups of paths NAME_1... (outlines first): set:Torso_2,fill=ff6b6b recolours. Machine Main: talk walk dance think point (bool), wave happy surprise (trigger), lookX lookY.',
    `A drawn sample: ${origin}/p/${DRAWN[0].pid}/file.txt (sheets ${origin}${DRAWN[0].sheet} and ${origin}${DRAWN[0].clothes}).`,
    '',
    'USE IT ELSEWHERE',
    `Any web page: <script type="module" src="${origin}/js/lap-motion.js"></script> then <lap-motion src="${origin}/p/ID/project.json"></lap-motion>; el.set('talk', true), el.fire('wave'). Offline file: ${origin}/p/ID/export.html. Transparent page for OBS: ${origin}/p/ID/embed?bg=0.`,
    '',
    'WORKFLOW',
    '1. Characters: skeleton, then a part on each bone, then layer order, then motion. Props and scenes: groups and shapes. A group for the eyes lets one blink move both.',
    '2. copy:EyeL,name=EyeR,mirror=x mirrors a left/right pair with its children and keys.',
    '3. Open the link with &lap=json: read issues and notes (bare bones, parts on no layer), look at the PNG strips, fix, repeat. Then give the person the final link.',
    `4. Large new projects: lap_draft or POST JSON {ops} to ${origin}${DRAFT_PATH}. The preview link lasts ${DRAFT_DAYS} days.`,
    '',
    `Example: ${origin}${opsUrl('/new', SAMPLES.find((x) => x.id === 'ball').ops)}`,
    `Full samples with links (a talking character with ${ti.ops.split(';').length} steps, an IK arm, a button): ${origin}/examples.txt; their projects: ${SAMPLES.map((x) => `${origin}/p/${x.pid}/file.txt`).join(' ')}`,
    `More samples: ${origin}/examples.txt | Manifest: ${origin}/.well-known/lap.json`,
  ].join('\n');
}

function examplesText(origin, updated) {
  return [`${BRAND} samples | updated ${updated}`, ...SAMPLES.map((s) => `${s.title} | ${s.note} | ${origin}${opsUrl('/new', s.ops)}`)].join('\n');
}

// INV-9: the manifest, the agent guide (home page and /llms.txt) and /examples.txt come from vocab.js and samples.js.
import { BRAND, COLORS, CONSTRAINTS, EASES, EVENTS, INPUT_TYPES, LIMITS, LOOPS, OPS, PRESETS, PROPS, SHORT, TYPES, TYPE_PROPS } from './core/vocab.js';
import { DRAWN, SAMPLES } from './samples.js';
import { RIG_PARTS, STYLES, SHEET_PARTS } from './core/rig.js';

export const ACTIONS = { create: 'project.create', edit: 'project.edit', read: 'project.read', run: 'machine.run' };

/** A link with ops, keeping ; : , = / | readable so agents can copy the format. */
export function opsUrl(path, ops) {
  return `${path}?ops=` + encodeURIComponent(ops).replace(/%3B/g, ';').replace(/%3A/g, ':').replace(/%2C/g, ',').replace(/%3D/g, '=').replace(/%2F/g, '/').replace(/%7C/g, '|').replace(/%40/g, '@').replace(/%3E/g, '>').replace(/%21/g, '!').replace(/%7E/g, '~');
}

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
      url_template: origin + '/new{?ops}', params: { ops: opsParam }, resolve: { json: true },
      commit: { consent: 'interactive', idempotency: true }, receipt, examples: createExamples,
    },
    {
      id: ACTIONS.edit, kind: 'propose', risk: 'R1', profile: 'render',
      summary: 'Change a project: the page plays it before and after; Apply makes a new version, and the receipt can undo it. An agent with a grant from the owner can apply directly.',
      url_template: origin + '/p/{project}/edit{?ops}', params: { project: projectParam, ops: opsParam }, resolve: { json: true },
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
    `New project: ${origin}/new?ops=STEP;STEP;...  -> the person clicks Create and gets a project link ${origin}/p/ID`,
    `Change a project: ${origin}/p/ID/edit?ops=STEP;STEP  -> plays before and after; Apply makes a new version, undo on the receipt.`,
    `Read a project: ${origin}/p/ID/file.txt (parts with positions and boxes, animations, machines, and the ops that rebuild it)`,
    `See it: ${origin}/p/ID/board.png (start pose), ${origin}/p/ID/anim/NAME.png (8 frames), ${origin}/p/ID/machine/NAME.png?do=0.3:talk=1|1.5:wave (frames of a run; .txt for the trace)`,
    `Pictures of a link before it exists: ${origin}/new/board.png?ops=... and ${origin}/new/anim/NAME.png?ops=... (same for /p/ID/edit/...).`,
    `Agents with a key: the owner clicks "Tạo khóa cho agent" on the project page and gives you a key. POST the edit link itself (${origin}/p/ID/edit?ops=...) or ${origin}/p/ID/apply with Authorization: Bearer KEY (JSON {"ops": "...", "version": N} in the body works too) -> 201 receipt JSON with undo_url. A post may carry ${LIMITS.post.ops} steps and ${LIMITS.post.chars} characters. Without a key, hand the person the link.`,
    '',
    'STEP FORMAT: op:target,key=value,...  Values with , ; or " go in double quotes. Names: letters, digits, _ (start with a letter), unique in the project.',
    'Coordinates: pixels, x right, y down. Every part has a pivot at x/y inside its parent (board: from the top-left). Rotation (degrees, clockwise) and scale turn around the pivot. offset=dx/dy moves the drawing away from the pivot.',
    '',
    'OPS',
    ...Object.entries(OPS).map(([k, o]) => `${k}: ${o.example}${Object.keys(o.params).length ? `  (${Object.entries(o.params).map(([p, d]) => `${p}: ${d}`).join('; ')})` : ''}`),
    '',
    `TYPES: ${Object.entries(TYPES).map(([k, t]) => `${k} = ${t.en}`).join('; ')}.`,
    `PROPERTIES by type: ${Object.entries(TYPE_PROPS).filter(([k]) => k !== 'group' && k !== 'bone').map(([k, ps]) => `${k}: ${ps.filter((p) => !['x', 'y', 'rotation', 'scale_x', 'scale_y', 'opacity', 'visible', 'behind', 'clip'].includes(p)).join(' ')}`).join(' | ')}. Every type: x y rotation scale_x scale_y opacity visible behind clip. bone: length.`,
    `Shorthands: ${Object.entries(SHORT).map(([k, v]) => `${k}=${v.join('/')}`).join(', ')} (scale=1.2 sets both).`,
    `Details: ${['offset_x', 'behind', 'clip', 'smooth', 'inner', 'trim_start', 'dash_on', 'shadow_x', 'blur', 'wrap'].map(propLine).join('; ')}.`,
    `Colours: hex (ff8800), none, ${Object.keys(COLORS).join(' ')}. Gradients: linear:c1/c2[/c3]@angle (CSS angles: 90 left to right, 180 top to bottom), radial:c1/c2.`,
    '',
    'ANIMATION',
    `key:ANIM,Part.prop,TIME=VALUE,... sets keys (seconds). Shorthand props work: Part.at=x/y, Part.scale. Points animate too (same count): Mouth.pts. ~ease after a value eases the segment that starts there; ease=NAME sets all. Eases: ${Object.entries(EASES).map(([k, v]) => `${k} (${v})`).join(', ')}, bezier:x1/y1/x2/y2.`,
    `anim:NAME,dur=SECONDS,loop=${Object.keys(LOOPS).join('|')}. A key past the end makes the animation longer.`,
    `Presets write ordinary keys you can edit: ${Object.entries(PRESETS).map(([k, p]) => `${k} (${p.about}; ${Object.entries(p.params).map(([a, b]) => `${a}=${b}`).join(' ')})`).join(', ')}. wave also takes raise=DEGREES (negative lifts a right-side arm, positive a left-side arm).`,
    '',
    'RIGGING',
    `Bones point along their +x axis for length px (rot=90 points down). Rotate a bone and everything inside it turns. A shape with skin=Upper/Lower bends with those bones instead: draw it in its rest shape around the bones, next to them (not inside them).`,
    `Constraints run after the animations, in order: ${Object.entries(CONSTRAINTS).map(([k, v]) => `${k}: ${v}`).join('; ')}. IK goes on the lower bone; its parent is the upper bone; the target is any part, often a group you animate or bind to the pointer.`,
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
    `Give the person ${origin}/draw?style=STYLE&look=WHAT+IT+LOOKS+LIKE (any language). Styles that cut into parts well: ${Object.keys(STYLES).join(', ')} (default mascot; round shapes and short limbs look best, wide sleeves, skirts and long hair do not). The page holds a prompt for an image model (ChatGPT, Gemini...): a sheet of ${SHEET_PARTS.length} parts in 5 rows, black outlines with flat colours, the last part the whole character. The plain prompt is ${origin}/draw.txt?style=...&look=... if you can hand it over yourself.`,
    `The person drops the picture on ${origin}/import: their browser traces it into paths, rigs it and they click Create. You get a normal project; read /p/ID/file.txt.`,
    `Parts: ${RIG_PARTS.join(' ')}, and Reference (the whole character as drawn, hidden, in front at the same height: preview with set:Reference,visible=1 to compare and move parts to match). Colours come from the sheet. Each is a group of paths NAME_1, NAME_2... in drawing order (dark outlines, then the regions inside them): recolour a region with set:Torso_2,fill=ff6b6b. Bones: HipL HipR (legs), ShoulderL ElbowL ShoulderR ElbowR (arms), group HeadRig (head), root group Char at the feet. Machine Main: inputs ${'talk walk dance think point (bool), wave happy surprise (trigger), lookX lookY'}; animations Idle Blink Talk Wave Happy Walk Dance Think Point Surprise. Eyes and mouths swap by opacity.`,
    `A drawn sample: ${origin}/p/${DRAWN[0].pid}/file.txt (its sheet: ${origin}${DRAWN[0].sheet}).`,
    '',
    'USE IT ELSEWHERE',
    `Any web page: <script type="module" src="${origin}/js/lap-motion.js"></script> then <lap-motion src="${origin}/p/ID/project.json"></lap-motion>; el.set('talk', true), el.fire('wave'). Offline file: ${origin}/p/ID/export.html. Transparent page for OBS: ${origin}/p/ID/embed?bg=0.`,
    '',
    'WORKFLOW',
    '1. Plan the parts as a tree: a group for the whole character with its pivot at the feet, bones for limbs, a group for the eyes so one blink moves both. Put the face inside the body so a click on the face reaches the body\'s listener.',
    '2. Use copy:EyeL,name=EyeR,mirror=x for left/right pairs; children and keys are copied and mirrored.',
    '3. Open the link with &lap=json, read the issues and the picture links, look at the PNG strips, fix, repeat. Then give the person the final link.',
    `4. Big projects: several links in a row (create, then edits), ${LIMITS.ops} steps and ${LIMITS.link} characters per link; or one post with a key.`,
    '',
    `Example: ${origin}${opsUrl('/new', SAMPLES.find((x) => x.id === 'ball').ops)}`,
    `Full samples with links (a talking character with ${ti.ops.split(';').length} steps, an IK arm, a button): ${origin}/examples.txt; their projects: ${SAMPLES.map((x) => `${origin}/p/${x.pid}/file.txt`).join(' ')}`,
    `More samples: ${origin}/examples.txt | Manifest: ${origin}/.well-known/lap.json`,
  ].join('\n');
}

function examplesText(origin, updated) {
  return [`${BRAND} samples | updated ${updated}`, ...SAMPLES.map((s) => `${s.title} | ${s.note} | ${origin}${opsUrl('/new', s.ops)}`)].join('\n');
}

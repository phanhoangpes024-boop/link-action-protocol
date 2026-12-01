// The agent guide and example links for LAP Krita, from the plugin's own config.json (INV-9): the plugin serves the
// same facts at http://127.0.0.1:8796/llms.txt (core.py guide()), the website serves this text at /krita/llms.txt
// and on krita.linkactionprotocol.com.
import { readFileSync } from 'node:fs';

export const SPEC = JSON.parse(readFileSync(new URL('./plugin/lap_krita/config.json', import.meta.url), 'utf8'));
export const LOCAL = `http://127.0.0.1:${SPEC.port}`;
export const PUBLIC = 'https://krita.linkactionprotocol.com';

// Keep the characters agents and people read easily; encode the rest.
const enc = (v) => encodeURIComponent(v).replace(/%(3A|3B|2C|2F|7C|3D)/g, (m) => decodeURIComponent(m));
const link = (base, path, query) => base + path + (Object.keys(query).length ? '?' + Object.entries(query).map(([k, v]) => `${k}=${enc(v)}`).join('&') : '');

/** Example links: the manifest's examples plus a text example, with a short label in both languages. */
export function examples(base = LOCAL) {
  const label = { 'document.inspect': ['See the shared documents', 'Xem các tài liệu đã chia sẻ'], 'document.create': ['A sunset in a new layered document', 'Tranh hoàng hôn trong tài liệu mới có layer'], 'document.edit': ['Add a layer to a copy of a shared document', 'Thêm một layer vào bản sao của tài liệu đã chia sẻ'] };
  return [
    ...SPEC.actions.map((a) => ({ id: a.id, en: label[a.id]?.[0] ?? a.id, vi: label[a.id]?.[1] ?? a.examples[0].utterance, url: link(base, a.path, a.examples[0].query) })),
    { id: 'document.create', en: 'A poster with a title (the words stay after #)', vi: 'Tấm poster có tiêu đề (chữ nằm sau dấu #)', url: `${link(base, '/create', { ops: 'layer:sky;gradient:navy/teal;layer:sun;ellipse:440/100/180/180,color=coral;layer:title;text:0,at=50/100,size=48,color=cream' })}#text=Hello%20Krita` },
  ];
}

export function guideText(base = LOCAL) {
  const S = SPEC;
  return [
    `Updated: ${S.updated}`,
    `# ${S.name} ${S.version}`,
    `> Draw in Krita on the user's computer with ONE link. The page shows the picture before and after; when the person confirms, Krita opens the result as a NEW document with layers. The original is never overwritten and no file is saved.`,
    `Human page and download: ${PUBLIC}`,
    '',
    'Prepare an intent link for the person to open. The person reviews and confirms in the page; never commit for them. It works on the computer where Krita runs the LAP Krita plugin.',
    `Fixed read pages (follow these exact URLs): ${base}/documents.txt (shared documents and layer codes), ${base}/commands.txt (operations, colours, limits). Manifest: ${base}/.well-known/lap.json`,
    `Dimensions: 32..${S.limits.canvas} pixels; default ${S.defaults.width}x${S.defaults.height}, background ${S.defaults.background}. At most ${S.limits.layers} layers and ${S.limits.operations} operations.`,
    `Colours: ${Object.keys(S.colors).join(', ')}; 6-digit RGB or 8-digit RGBA hex without # also accepted.`,
    'ops is a semicolon-separated list of op:target,key=value. Coordinates are pixels. No Python, paths, URLs or scripts.',
    'Text content belongs ONLY in #text=..., never in the query. text:0 uses line 0, text:1 line 1. Put text operations last, on a new top layer.',
    '',
    'Operations:',
    ...Object.values(S.operations).map((o) => `- ${o.help}`),
    `Blend modes: ${Object.keys(S.blend_modes).join(', ')}`,
    '',
    'Links:',
    ...examples(base).map((x) => `- ${x.id}: ${x.url}`),
    'document.edit needs an id from documents.txt; if none is shared, ask the person to share a document in Krita (Tools > Scripts > LAP).',
    'GET links and &lap=json are read-only.',
  ].join('\n') + '\n';
}

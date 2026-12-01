// Rasterize short strips so frames share font discovery and large rigs have bounded working sets.
// APNG carries each frame losslessly, including transparent boards.
import { parentPort, workerData } from 'node:worker_threads';
import { crc32, deflateSync } from 'node:zlib';
import { Resvg } from '@resvg/resvg-js';
import { animFrame, simulate } from './core/runtime.js';
import { poseSvg } from './core/svg.js';
import { measure } from './measure.js';

function chunk(type, data) {
  const bytes = Buffer.alloc(12 + data.length);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4, 4, 'ascii');
  data.copy(bytes, 8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
  return bytes;
}

function scanlines(pixels, width, height) {
  const stride = width * 4;
  const data = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = (stride + 1) * y + 1;
    for (let x = 0; x < stride; x += 4) {
      const pos = y * stride + x;
      const alpha = pixels[pos + 3];
      // Resvg returns premultiplied RGBA; PNG stores straight alpha.
      for (let c = 0; c < 3; c++) data[row + x + c] = alpha ? Math.round(pixels[pos + c] * 255 / alpha) : 0;
      data[row + x + 3] = alpha;
    }
    data[row - 1] = 1; // PNG Sub filter, working backwards to retain the original left pixel.
    for (let x = stride - 1; x >= 4; x--) data[row + x] -= data[row + x - 4];
  }
  return deflateSync(data, { level: 3 });
}

function animatedPng(doc, poses, fps) {
  const scale = Math.min(320 / doc.board.w, 200 / doc.board.h);
  const width = Math.max(1, Math.round(doc.board.w * scale));
  const height = Math.max(1, Math.round(doc.board.h * scale));
  const font = { loadSystemFonts: doc.nodes.some(n => n.type === 'text'), defaultFontFamily: 'Arial' };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8-bit RGBA
  header[9] = 6;
  const play = Buffer.alloc(8);
  play.writeUInt32BE(poses.length);
  const parts = [Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('acTL', play)];
  let sequence = 0, bytes = 0;
  const frameBytes = width * height * 4;
  const batchSize = 8;
  let pixels;
  for (let index = 0; index < poses.length; index++) {
    const tile = index % batchSize;
    if (tile === 0) {
      const frames = poses.slice(index, index + batchSize).map((pose, i) =>
        `<g transform="translate(0 ${i * height})">${poseSvg(doc, pose, { width, height, prefix: 'f' + i + '_' })}</g>`);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height * frames.length}">${frames.join('')}</svg>`;
      pixels = new Resvg(svg, { font }).render().pixels;
    }
    const compressed = scanlines(pixels.subarray(tile * frameBytes, (tile + 1) * frameBytes), width, height);
    bytes += compressed.length;
    if (bytes > 3_500_000) throw new Error('Clip too large. Try a shorter duration.');
    const control = Buffer.alloc(26);
    control.writeUInt32BE(sequence++);
    control.writeUInt32BE(width, 4);
    control.writeUInt32BE(height, 8);
    control.writeUInt16BE(1, 20);
    control.writeUInt16BE(fps, 22);
    parts.push(chunk('fcTL', control));
    if (index === 0) parts.push(chunk('IDAT', compressed));
    else {
      const serial = Buffer.alloc(4);
      serial.writeUInt32BE(sequence++);
      parts.push(chunk('fdAT', Buffer.concat([serial, compressed])));
    }
  }
  parts.push(chunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(parts).toString('base64');
}

const { doc, machine, animation, duration, events, checks, metricsOnly } = workerData;
const fps = 10;
const hz = checks.length ? 60 : fps;
const times = Array.from({ length: duration * hz + 1 }, (_, i) => i / hz);
try {
  const run = machine && simulate(doc, machine, events, times);
  const samples = run ? run.frames : times.map(t => ({ t, pose: animFrame(doc, animation, t) }));
  const poses = samples.slice(0, -1).filter((_, i) => i % (hz / fps) === 0).map(f => f.pose);
  parentPort.postMessage({ duration, fps, frames: poses.length, machine, animation,
    transitions: run?.trace ?? [], events: run?.events ?? [], inputs: run?.log ?? [],
    ...(checks.length ? { measurement_hz: hz, checks: measure(doc, checks, samples) } : {}),
    ...(metricsOnly ? {} : { mime_type: 'image/png', image: animatedPng(doc, poses, fps) }) });
} catch (err) {
  parentPort.postMessage({ error: err.message });
}

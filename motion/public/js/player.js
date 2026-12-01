// The browser player: the same runtime and SVG as the server, drawn every frame, with pointer listeners and a
// small control panel for the state machine inputs.
import { Machine, animFrame, frame } from './core/runtime.js';
import { itemsMarkup } from './core/svg.js';
import { outfitsOf, wornOutfit } from './core/doc.js';
import { inputLabel } from './core/vocab.js';

const NS = 'http://www.w3.org/2000/svg';
let uid = 0;
const el = (tag, attrs = {}, text = '') => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : v);
  if (text) n.textContent = text;
  return n;
};

/** A sensible range for a number input, from the binds, blends and conditions that read it. */
function inputRange(def, name) {
  const vals = [];
  for (const b of def.binds) if (b.input === name) vals.push(...b.from);
  for (const s of def.states) if (s.blend?.input === name) vals.push(...s.blend.points.map((p) => p.at));
  for (const g of def.gos) for (const c of g.when) if (c.input === name && typeof c.value === 'number') vals.push(c.value, c.value + (c.value >= 0 ? 1 : -1));
  for (const o of def.ons) if (o.follow?.includes(name)) vals.push(-1, 1);
  if (!vals.length) return [0, 1];
  return [Math.min(0, ...vals), Math.max(...vals)];
}

export class Player {
  constructor(host, doc, { controls = null, transparent = false, machine = null, sharedClock = false } = {}) {
    this.doc = doc;
    this.host = host;
    this.events = [];
    // Ids must be unique in the whole page, even with several copies of this file (the page and <lap-motion>).
    this.prefix = `p${(++uid).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    this.transparent = transparent;
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('viewBox', `0 0 ${doc.board.w} ${doc.board.h}`);
    this.svg.setAttribute('class', 'board');
    host.append(this.svg);
    this.machineName = (machine && doc.machines.some((m) => m.name === machine) ? machine : doc.machines[0]?.name) ?? null;
    this.machine = this.machineName ? new Machine(doc, this.machineName) : null;
    this.solo = !this.machine && doc.anims.length ? doc.anims[0].name : null;
    this.t = 0;
    this.playing = true;
    this.hover = new Set();
    this.down = [];
    this.controls = controls;
    // What to show: every coat (null) or some of them, and the outfit worn (undefined = the project's choice).
    this.coats = null;
    this.wearing = undefined;
    this.bindPointer();
    if (controls) this.buildControls();
    this.draw();
    if (sharedClock) return;
    this.last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      if (this.playing) this.step(dt);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  step(dt) {
    this.t += dt;
    if (this.machine && !this.solo) {
      this.machine.advance(dt);
      // State machine events reach the page as a bubbling 'lapmotion' DOM event (sounds, captions, game logic).
      for (const e of this.machine.takeEvents()) {
        this.host.dispatchEvent(new CustomEvent('lapmotion', { detail: e, bubbles: true }));
        this.events.push(e.name);
        if (this.events.length > 4) this.events.shift();
      }
    }
    this.draw();
    if (this.controls && (this.uiT = (this.uiT ?? 0) + dt) > 0.15) { this.uiT = 0; this.syncControls(); }
  }

  pose() {
    if (this.solo) return animFrame(this.doc, this.solo, this.t);
    return this.machine ? this.machine.pose() : null;
  }

  draw() {
    this.origins = new Map();
    const items = frame(this.doc, this.pose(), { origins: this.origins, bones: 'bare', coats: this.coats, wear: this.wearing });
    this.svg.innerHTML = itemsMarkup(this.doc, items, { prefix: this.prefix, background: !this.transparent });
  }

  // Pointer: listeners hear events on their part and its children; move gives -1..1 from the listening part.
  bindPointer() {
    const svg = this.svg;
    const W = this.doc.board.w, H = this.doc.board.h;
    const toBoard = (ev) => {
      const m = svg.getScreenCTM();
      if (!m) return [W / 2, H / 2];
      const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
      return [p.x, p.y];
    };
    const hit = (ev) => {
      const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('[data-n]');
      return t && svg.contains(t) ? t.getAttribute('data-n') : null;
    };
    const live = () => this.machine && !this.solo;
    svg.addEventListener('pointermove', (ev) => {
      if (!live()) return;
      const name = hit(ev);
      const chain = this.machine.chain(name);
      const now = new Set(chain);
      const entered = chain.filter((n) => !this.hover.has(n));
      const left = [...this.hover].filter((n) => !now.has(n));
      if (left.length) this.machine.emit('leave', left);
      if (entered.length) this.machine.emit('enter', entered);
      this.hover = now;
      const [x, y] = toBoard(ev);
      this.machine.emit('move', chain, (part) => {
        const o = part === 'board' ? [W / 2, H / 2] : this.origins.get(part) ?? [W / 2, H / 2];
        return [(x - o[0]) / (W / 2), (y - o[1]) / (H / 2)];
      });
      svg.classList.toggle('hot', this.machine.def.ons.some((o) => ['click', 'down', 'up'].includes(o.event) && chain.includes(o.node)));
    });
    svg.addEventListener('pointerleave', () => {
      if (!live()) return;
      if (this.hover.size) this.machine.emit('leave', [...this.hover]);
      this.hover = new Set();
    });
    svg.addEventListener('pointerdown', (ev) => {
      if (!live()) return;
      const name = hit(ev);
      this.down = this.machine.chain(name);
      this.machine.emit('down', this.down);
    });
    svg.addEventListener('pointerup', (ev) => {
      if (!live()) return;
      const up = this.machine.chain(hit(ev));
      this.machine.emit('up', up);
      const both = up.filter((n) => this.down.includes(n));
      if (both.length) this.machine.emit('click', both);
      this.down = [];
    });
  }

  setSolo(name) {
    this.solo = this.solo === name ? (this.machine ? null : name) : name;
    this.t = 0;
    this.buildControls();
    return this.solo;
  }

  restart(solo = this.solo) {
    this.t = 0;
    this.solo = solo;
    this.playing = true;
    this.events = [];
    if (this.machineName) this.machine = new Machine(this.doc, this.machineName);
    this.buildControls();
    this.draw();
  }

  /** Put an outfit on ('' takes every outfit off). Returns the outfit worn. */
  wear(name) {
    this.wearing = name === '' || outfitsOf(this.doc).includes(name) ? name : undefined;
    this.draw();
    this.buildControls();
    return this.wearing ?? wornOutfit(this.doc);
  }

  /** Show some coats only: ['base'] is the bare body in mannequin grey, ['base', 'skin'] adds skin and face. */
  showCoats(list) {
    this.coats = list && list.length < 3 ? list : null;
    this.draw();
    this.buildControls();
  }

  buildControls() {
    const box = this.controls;
    if (!box) return;
    box.replaceChildren();
    const play = el('button', { type: 'button', class: 'btn small', 'aria-pressed': String(!this.playing) }, this.playing ? 'Tạm dừng' : 'Chạy');
    play.addEventListener('click', () => { this.playing = !this.playing; play.textContent = this.playing ? 'Tạm dừng' : 'Chạy'; play.setAttribute('aria-pressed', String(!this.playing)); });
    const again = el('button', { type: 'button', class: 'btn small' }, 'Chạy lại');
    again.addEventListener('click', () => this.restart());
    const row = el('div', { class: 'row transport' });
    row.append(play, again);
    if (this.doc.machines.length > 1 && !this.solo) {
      const sel = el('select', { 'aria-label': 'State machine' });
      for (const m of this.doc.machines) sel.append(el('option', { value: m.name, selected: m.name === this.machineName }, m.name));
      sel.addEventListener('change', () => { this.machineName = sel.value; this.machine = new Machine(this.doc, sel.value); this.buildControls(); });
      row.append(sel);
    }
    box.append(row);
    // Layered characters: the bare body, with skin, dressed; and the outfits to choose from.
    const coated = this.doc.nodes.some((n) => n.props.coat && n.props.coat !== 'none');
    const outfits = outfitsOf(this.doc);
    if (coated || outfits.length) {
      const look = el('div', { class: 'row coats', role: 'group', 'aria-label': 'Xem' });
      const now = this.coats ? this.coats.join() : 'all';
      for (const [label, list] of [['Thân trần', ['base']], ['Có da', ['base', 'skin']], ['Mặc đồ', null]]) {
        const b = el('button', { type: 'button', class: 'btn small toggle', 'aria-pressed': String(now === (list ? list.join() : 'all')) }, label);
        b.addEventListener('click', () => this.showCoats(list));
        look.append(b);
      }
      box.append(look);
      if (outfits.length && !this.coats) {
        const worn = this.wearing ?? wornOutfit(this.doc);
        const row2 = el('div', { class: 'row outfits', role: 'group', 'aria-label': 'Bộ đồ' });
        for (const [label, name] of [...outfits.map((o) => [o, o]), ['Không mặc', '']]) {
          const b = el('button', { type: 'button', class: 'btn small toggle', 'aria-pressed': String(worn === name) }, label);
          b.addEventListener('click', () => this.wear(name));
          row2.append(b);
        }
        box.append(row2);
      }
    }
    if (this.solo) {
      const p = el('p', { class: 'solo' }, `Đang xem riêng hoạt ảnh ${this.solo}. `);
      if (this.machine) {
        const back = el('button', { type: 'button', class: 'linkish' }, 'Quay về state machine');
        back.addEventListener('click', () => this.setSolo(this.solo));
        p.append(back);
      }
      box.append(p);
      return;
    }
    if (!this.machine) return;
    const inputs = el('div', { class: 'inputs' });
    this.inputEls = new Map();
    for (const inp of this.machine.def.inputs) {
      const labelText = inputLabel(inp);
      if (inp.type === 'trigger') {
        const b = el('button', { type: 'button', class: 'btn small trig' }, labelText);
        b.addEventListener('click', () => this.setInput(inp.name, true));
        inputs.append(b);
      } else if (inp.type === 'bool') {
        const b = el('button', { type: 'button', class: 'btn small toggle', 'aria-pressed': String(Boolean(this.machine.inputs[inp.name])) }, labelText);
        b.addEventListener('click', () => this.setInput(inp.name, !this.machine.inputs[inp.name]));
        inputs.append(b);
        this.inputEls.set(inp.name, b);
      } else if (inp.type === 'text') {
        const label = el('label', { class: 'num txt' }, `${labelText} `);
        const t = el('input', { type: 'text', maxlength: 400, value: this.machine.inputs[inp.name] ?? '' });
        t.addEventListener('input', () => this.setInput(inp.name, t.value));
        label.append(t);
        inputs.append(label);
        this.inputEls.set(inp.name, t);
      } else {
        const [min, max] = inputRange(this.machine.def, inp.name);
        const label = el('label', { class: 'num' }, `${labelText} `);
        const r = el('input', { type: 'range', min, max, step: (max - min) / 100, value: this.machine.inputs[inp.name] });
        r.addEventListener('input', () => this.setInput(inp.name, Number(r.value)));
        label.append(r);
        inputs.append(label);
        this.inputEls.set(inp.name, r);
      }
    }
    if (inputs.childElementCount) box.append(inputs);
    const boardClick = this.machine.def.ons.find(on => on.node === 'board' && on.event === 'click' && on.fire);
    const clickInput = this.machine.def.inputs.find(input => input.name === boardClick?.fire);
    if (clickInput) box.append(el('p', { class: 'small touch-hint' }, `Chạm vào hình để ${inputLabel(clickInput).toLowerCase()}.`));
    const details = el('details', { class: 'control-details' });
    details.append(el('summary', {}, 'Trạng thái'));
    this.statusEl = el('p', { class: 'status' });
    details.append(this.statusEl);
    box.append(details);
    this.syncControls();
  }

  setInput(name, value) {
    this.machine.set(name, value);
    this.syncControls();
    this.onInput?.(name, value);
  }

  syncControls() {
    if (!this.machine || this.solo || !this.inputEls) return;
    for (const [name, node] of this.inputEls) {
      const v = this.machine.inputs[name];
      if (node.tagName === 'BUTTON') node.setAttribute('aria-pressed', String(Boolean(v)));
      else if (document.activeElement !== node) node.value = v;
    }
    if (this.statusEl) this.statusEl.textContent = this.machine.status().map((s) => `${s.layer}: ${s.state ?? '-'}`).join(' · ') + (this.events.length ? ` · sự kiện: ${this.events.join(', ')}` : '');
  }
}

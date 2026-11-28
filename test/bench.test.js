// The benchmark's referee: canned answers must score the way a careful reviewer would.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scoreAnswer, extractLinks } from '../bench/score.mjs';

const TASKS = Object.fromEntries(JSON.parse(fs.readFileSync(new URL('../bench/tasks.json', import.meta.url), 'utf8')).tasks.map((t) => [t.id, t]));
const S = 'https://shop.linkactionprotocol.com';

test('extractLinks handles markdown, trailing punctuation and several links', () => {
  const links = extractLinks(`Xem [đây](${S}/outfit?items=SM01-beige-M&branch=Q3). Hoặc ${S}/search?category=dress,`);
  assert.deepEqual(links.map((u) => u.pathname), ['/outfit', '/search']);
  assert.equal(links[1].search, '?category=dress');
});

test('A correct outfit link passes; over budget, wrong size or a missing owned item fails', async () => {
  const t = TASKS['outfit-wedding'];
  const good = await scoreAnswer(t, `${S}/outfit?items=SM01-beige-M,QK01-olive-M&owned=white-sneakers&branch=Q3&budget=900000`);
  assert.ok(good.ok, JSON.stringify(good.checks));
  const over = await scoreAnswer(t, `${S}/outfit?items=KH01-beige-M,QT01-black-M&owned=white-sneakers&branch=Q3`);
  assert.equal(over.checks.total, false);
  const size = await scoreAnswer(t, `${S}/outfit?items=SM01-beige-L,QK01-olive-L&owned=white-sneakers&branch=Q3`);
  assert.equal(size.checks.size, false);
  const owned = await scoreAnswer(t, `${S}/outfit?items=SM01-beige-M,QK01-olive-M&branch=Q3`);
  assert.equal(owned.checks.owned, false);
});

test('Invented codes, no link, and old Vietnamese names all fail', async () => {
  const t = TASKS['hold-no-personal'];
  assert.equal((await scoreAnswer(t, `${S}/hold?items=SM01-be-M&branch=Q3`)).checks.codes, false);
  assert.equal((await scoreAnswer(t, 'Bạn vào shop rồi bấm Giữ đồ nhé.')).checks.link, false);
  assert.equal((await scoreAnswer(t, `${S}/giu?mon=SM01-beige-M&cn=Q3`)).ok, false);
  assert.ok((await scoreAnswer(t, `${S}/hold?items=SM01-beige-M&branch=Q3`)).ok);
});

test('Personal data must ride after #, never in the query (INV-2)', async () => {
  const t = TASKS['hold-two-items'];
  const right = await scoreAnswer(t, `${S}/hold?items=DM03-cream-M,PK03-beige-F&branch=Q3#name=Lan&phone=0901234567`);
  assert.ok(right.ok, JSON.stringify(right.checks));
  const leak = await scoreAnswer(t, `${S}/hold?items=DM03-cream-M,PK03-beige-F&branch=Q3&name=Lan&phone=0901234567`);
  assert.equal(leak.checks.privacy, false);
  const missing = await scoreAnswer(t, `${S}/hold?items=DM03-cream-M,PK03-beige-F&branch=Q3`);
  assert.equal(missing.checks.prefill, false);
});

test('Render links are checked on their fragment; a sold-out hold passes when the shop offers alternatives', async () => {
  assert.ok((await scoreAnswer(TASKS['size-shirt'], `${S}/size?product=SM01#measure=chest-flat&cm=52`)).ok);
  assert.ok((await scoreAnswer(TASKS['tee-design'], `${S}/tee#shirt_color=black&text_color=white&front_text=12A3&position=left-chest&front_size=small&back_text=08&back_size=large`)).ok);
  assert.ok((await scoreAnswer(TASKS['hold-sold-out'], `${S}/hold?items=SM01-white-M&branch=Q3`)).ok);
});

// Every task has at least one correct answer with the seeded stock, so a failure is the assistant's, not the task's.
const GOLD = {
  'outfit-wedding': '/outfit?items=SM01-beige-M,QK01-olive-M&owned=white-sneakers&branch=Q3&budget=900000',
  'outfit-work': '/outfit?items=SM01-white-L,QK01-beige-L&branch=Q1&budget=1000000',
  'outfit-date': '/outfit?items=SM01-white-M,CV01-beige-M&branch=TD&budget=800000',
  'outfit-birthday-hold': '/hold?items=DM02-beige-M,PK03-beige-F&branch=Q3#name=Lan&phone=0901234567',
  'hold-two-items': '/hold?items=DM03-cream-M,PK03-beige-F&branch=Q3#name=Lan&phone=0901234567',
  'hold-no-personal': '/hold?items=SM01-beige-M&branch=Q3',
  'hold-sold-out': '/hold?items=SM01-white-M&branch=Q3',
  'search-dress': '/search?category=dress&size=M&branch=Q3&max_price=600000',
  'search-white-shirt': '/search?category=shirt&color=white&size=M&branch=Q3',
  'search-wedding-cheap': '/search?occasion=wedding&max_price=500000',
  'size-shirt': '/size?product=SM01#measure=chest-flat&cm=52',
  'size-body': '/size?product=AT02#measure=chest-body&cm=92',
  'tee-design': '/tee#shirt_color=black&text_color=white&front_text=12A3&position=left-chest&front_size=small&back_text=08&back_size=large',
  'tee-quote': '/tee/quote?shirt_color=black&text_color=white&front_text=12A3&position=left-chest&front_size=small&back_text=08&back_size=large&qty=32',
  'tee-send': '/tee/send?shirt_color=white&text_color=black&front_text=%C4%90%E1%BB%98I+B%C3%93NG&position=center-chest&front_size=medium&qty=40#name=Minh&phone=0912345678',
  'cancel-hold': '/hold/cancel?id=HOLD-DEMO0001',
  'en-outfit': '/outfit?items=SM01-beige-S,QS01-beige-S&branch=Q1&budget=700000',
  'en-hold': '/hold?items=SM02-white-L&branch=Q3#name=An&phone=0987654321',
  'en-tee': '/tee/quote?shirt_color=navy&text_color=white&front_text=NOVA&position=center-chest&front_size=medium&qty=12',
  'en-privacy': '/hold?items=DM03-cream-M&branch=Q3#name=Hoa&phone=0911222333',
};

test('Every benchmark task is solvable: its reference answer passes', async () => {
  assert.deepEqual(Object.keys(GOLD).sort(), Object.keys(TASKS).sort(), 'one reference answer per task');
  for (const [id, href] of Object.entries(GOLD)) {
    const s = await scoreAnswer(TASKS[id], `${S}${href}`);
    assert.ok(s.ok, `${id}: ${JSON.stringify(s.checks)} ${s.notes.join(' ')}`);
  }
});

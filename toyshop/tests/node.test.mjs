import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createToyshop } from '../src/app.mjs';

test('Node deployment serves original assets and rejects non-read static methods',async()=>{
  const app=createToyshop();
  try { for(const url of ['/','/styles.css','/app.js','/images/hero.webp','/fonts/fonts.css']){const r=await app.fetch(new Request('http://local.test'+url));assert.equal(r.status,200,url);assert.ok((await r.arrayBuffer()).byteLength>0);}
    assert.equal((await app.fetch(new Request('http://local.test/styles.css',{method:'POST'}))).status,405);
    const head=await app.fetch(new Request('http://local.test/images/hero.webp',{method:'HEAD'}));assert.equal(head.status,200);assert.equal((await head.arrayBuffer()).byteLength,0);
    assert.equal((await app.fetch(new Request('http://local.test/.env'))).status,404);
  } finally { app.close(); }
});

test('Node public origin, same-origin confirmation and receipt survive a database restart',async()=>{
  const folder=mkdtempSync(path.join(tmpdir(),'lap-toyshop-'));
  const options={dbPath:path.join(folder,'orders.db'),publicBaseUrl:'https://toyshop.example'};
  let app=createToyshop(options);
  try {
    const resolution=await(await app.fetch(new Request('http://127.0.0.1:3016/checkout?item=robot&payment=qr&lap=json'))).json();
    assert.match(resolution.canonical_url,/^https:\/\/toyshop.example\//);
    const key=crypto.randomUUID(),body={item:'robot',qty:1,payment:'qr',seen_version:resolution.understood.seen_version,name:'Khách Demo',phone:'0901234567',address:'123 Đường Demo, Phường Minh Họa',confirmed:true,payment_confirmed:true};
    const request=()=>new Request('http://127.0.0.1:3016/orders',{method:'POST',headers:{Origin:'https://toyshop.example','Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(body)});
    const first=await app.fetch(request());assert.equal(first.status,201);const receipt=await first.json();
    assert.ok(receipt.receipt_url.startsWith('https://toyshop.example/r/'));
    app.close();app=createToyshop(options);
    const saved=await(await app.fetch(new Request('http://127.0.0.1:3016/r/'+receipt.id+'?lap=json'))).json();assert.equal(saved.id,receipt.id);assert.equal(saved.state,'committed');
    assert.equal((await app.fetch(request())).status,200);
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,1);
    assert.ok(!JSON.stringify(saved).includes(body.phone));
    const bad=await app.fetch(new Request('http://127.0.0.1:3016/orders',{method:'POST',headers:{Origin:'https://other.example','Content-Type':'application/json'},body:'{}'}));assert.equal(bad.status,403);
  } finally {app.close();for(const name of readdirSync(folder))unlinkSync(path.join(folder,name));rmdirSync(folder);}
});

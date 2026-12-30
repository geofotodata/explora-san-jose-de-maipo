import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyAccess} from './auth.mjs';
import worker,{sanitize} from './index.mjs';
const env={ACCESS_TEAM_DOMAIN:'testops.cloudflareaccess.com',ACCESS_AUD:'aud-test',ADMIN_EMAILS:'admin@example.test',EDITOR_EMAILS:'editor@example.test',PUBLIC_ORIGIN:'https://geofotodata.github.io'};
const epoch=1800000000;
const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk=await crypto.subtle.exportKey('jwk',keys.publicKey);jwk.kid='test';
const fetcher=async()=>Response.json({keys:[jwk]});
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
async function token(overrides={}){
 const a=enc({alg:'RS256',kid:'test'}), b=enc({iss:'https://'+env.ACCESS_TEAM_DOMAIN,aud:[env.ACCESS_AUD],iat:epoch-1,exp:epoch+300,email:'admin@example.test',...overrides});
 const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(a+'.'+b));
 return a+'.'+b+'.'+Buffer.from(sig).toString('base64url');
}
const req=t=>new Request('https://admin.example.test/admin',{headers:t?{'Cf-Access-Jwt-Assertion':t}:{}});
test('Access requires verified signed JWT with audience and authorized role',async()=>{
 const opts={now:epoch,fetcher};
 assert.equal(await verifyAccess(req(null),env,opts),null);
 assert.equal((await verifyAccess(req(await token()),env,opts)).role,'admin');
 assert.equal((await verifyAccess(req(await token({email:'editor@example.test'})),env,opts)).role,'editor');
 assert.equal(await verifyAccess(req(await token({email:'unlisted@example.test'})),env,opts),null);
 assert.equal(await verifyAccess(req(await token({aud:['other']})),env,opts),null);
 assert.equal(await verifyAccess(req(await token({exp:epoch-1})),env,opts),null);
 const t=await token();assert.equal(await verifyAccess(req(t.slice(0,-5)+'xxxxx'),env,opts),null);
 const headerOnly=new Request('https://admin.example.test/admin',{headers:{'Cf-Access-Authenticated-User-Email':'admin@example.test'}});assert.equal(await verifyAccess(headerOnly,env,opts),null);
});
test('admin refuses unauthorized before database access',async()=>assert.equal((await worker.fetch(req(null),env)).status,401));
test('public feed does not return private draft or metadata',async()=>{
 const db={prepare:sql=>({first:async()=>{assert.equal(sql,'SELECT public_json FROM operational_state WHERE id=1');return {public_json:JSON.stringify({version:1,access:[]})};}})};
 const r=await worker.fetch(new Request('https://worker.example.test/api/public',{headers:{Origin:env.PUBLIC_ORIGIN}}),{...env,DB:db});
 assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.deepEqual(await r.json(),{version:1,access:[]});
});
test('sanitize removes unknown fields including private contacts',()=>{
 const result=sanitize({published_at:'2026-12-30T18:00:00-03:00',access:[{title:'t',private_email:'secret',source:{name:'x',url:'https://www.conaf.cl/',secret:'y'}}],alerts:[],services:[],notes:'private'});
 assert(!('notes' in result));assert(!('private_email' in result.access[0]));assert.deepEqual(result.access[0].source,{name:'x',url:'https://www.conaf.cl/'});
});

import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
test('D1 contract: editor draft, conflict, admin publication and audit',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 const D1={prepare(sql){
  const stm=db.prepare(sql);
  const api=args=>({run:async()=>({meta:{changes:Number(stm.run(...args).changes)}}),first:async()=>stm.get(...args)||null,all:async()=>({results:stm.all(...args)})});
  return {...api([]),bind:(...args)=>api(args)};
 }};
 const savedFetch=globalThis.fetch;globalThis.fetch=fetcher;
 try {
  const liveEpoch=Math.floor(Date.now()/1000);
  const admin=await token({iat:liveEpoch-10,exp:liveEpoch+180,email:'admin@example.test'});
  const editor=await token({iat:liveEpoch-10,exp:liveEpoch+180,email:'editor@example.test'});
  const base='https://ops.example.test';
  const get=async(path,t)=>worker.fetch(new Request(base+path,{headers:t?{'Cf-Access-Jwt-Assertion':t}:{}}),{...env,DB:D1});
  const post=async(path,t,data,origin=base)=>worker.fetch(new Request(base+path,{method:'POST',headers:{'Cf-Access-Jwt-Assertion':t,'Content-Type':'application/json',Origin:origin},body:JSON.stringify(data)}),{...env,DB:D1});
  assert.equal((await get('/api/public')).status,503);
  const state=await (await get('/api/admin/state',editor)).json();
  assert.equal(state.role,'editor');assert.equal(state.draft_rev,0);
  const draft=state.draft;draft.private_contact='not to publish';
  assert.equal((await post('/api/admin/draft',editor,{base_revision:0,snapshot:draft},'https://other.example')).status,403);
  assert.equal((await post('/api/admin/draft',editor,{base_revision:0,snapshot:draft})).status,200);
  assert.equal((await post('/api/admin/draft',editor,{base_revision:0,snapshot:draft})).status,409);
  assert.equal((await get('/api/public')).status,503);
  assert.equal((await post('/api/admin/publish',editor,{base_revision:1})).status,403);
  const published=await post('/api/admin/publish',admin,{base_revision:1});assert.equal(published.status,200);
  const f=await (await get('/api/public')).json();assert.equal(f.access.length,2);assert(!('private_contact' in f));
  assert.equal((await post('/api/admin/publish',admin,{base_revision:1})).status,409);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM operational_audit').get().n,2);
 }finally{globalThis.fetch=savedFetch;db.close();}
});

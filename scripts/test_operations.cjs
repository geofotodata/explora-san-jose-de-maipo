const {test}=require('node:test'), assert=require('node:assert/strict'), core=require('../operations-core.js');
const snapshot=require('../data/operations.json'), places=require('../data/places.json');
const now=Date.parse('2026-12-30T21:15:00Z');
test('snapshot satisfies the source and time contract',()=>assert.deepEqual(core.validateSnapshot(snapshot,now),[]));
test('closures apply only to exact locations and never to whole valleys',()=>{
  assert.equal(core.accessFor(snapshot,'embalse-el-yeso',now).status,'closed');
  assert.equal(core.accessFor(snapshot,'monumento-natural-el-morado',now).status,'closed');
  for(const name of ['banos-morales','san-alfonso','valle-del-yeso'])assert.equal(core.accessFor(snapshot,name,now).status,'unknown');
});
test('expired or disconnected data cannot confirm any status',()=>{
  const stale=core.accessFor(snapshot,'embalse-el-yeso',Date.parse('2026-12-31T12:01:00Z'));
  assert.equal(stale.status,'unknown');assert.equal(stale.record.status,'closed');assert.equal(stale.stale,true);
  assert.equal(core.accessFor(snapshot,'embalse-el-yeso',now,false).status,'unknown');
  assert.equal(core.activeAlerts(snapshot,now,false).length,0);
});
test('official alert does not imply an access restriction',()=>{
  assert.equal(core.activeAlerts(snapshot,now).length,1);
  assert.equal(core.accessFor(snapshot,'san-jose-de-maipo',now).status,'unknown');
});
test('planner excludes restricted, closed, unknown and stale results',()=>{
  assert.deepEqual(core.eligiblePlaces(places,snapshot,{now,online:true,interest:'naturaleza',group:'familia',duration:'dia'}),[]);
  const s=structuredClone(snapshot);s.access[0].status='open';
  assert.equal(core.eligiblePlaces(places,s,{now,online:true,interest:'naturaleza',group:'pareja',duration:'dia'})[0].id,'embalse-el-yeso');
  assert.equal(core.eligiblePlaces(places,s,{now,online:false,interest:'naturaleza',group:'pareja',duration:'dia'}).length,0);
  assert.equal(core.eligiblePlaces(places,s,{now,online:true,interest:'naturaleza',group:'familia',duration:'medio-dia'}).length,0);
});
test('duplicate targets, unapproved domains, future review and unsafe protocols are rejected',()=>{
  const s=structuredClone(snapshot);s.access.push({...s.access[0],id:'dup'});assert(core.validateSnapshot(s,now).length);
  s.access.pop();s.access[0].source.url='https://example.com';assert(core.validateSnapshot(s,now).length);
  s.access[0].source.url='javascript:alert(1)';assert(core.validateSnapshot(s,now).length);
  s.access[0].source.url='https://www.conaf.cl/';s.access[0].review_by='2027-01-05T09:00:00-03:00';assert(core.validateSnapshot(s,now).length);
});

/* Shared operational contract for the static guide and the Worker. */
(function (root) {
  'use strict';
  const labels = Object.freeze({open:'Habilitado confirmado', restricted:'Con restricciones', closed:'Cerrado', unknown:'Sin información verificada'});
  const accessKinds = new Set(['open','restricted','closed','unknown']);
  const alertLevels = new Set(['preventiva','amarilla','roja','informativa']);
  const officialHosts = ['senapred.cl','mop.gob.cl','sernageomin.cl','dppcordillera.dpp.gob.cl','dprmetropolitana.dpr.gob.cl','sanjosedemaipo.cl','conaf.cl','pasesparques.cl','asociacionparquecordillera.cl','meteochile.gob.cl','gob.cl','minsal.cl','dga.mop.gob.cl','sernatur.cl'];
  const iso = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;
  const time = v => typeof v === 'string' && iso.test(v) && Number.isFinite(Date.parse(v)) ? Date.parse(v) : NaN;
  const text = (v,n=500) => typeof v === 'string' && v.trim().length>0 && v.length<=n;
  const validId = v => typeof v==='string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
  function url(v, official=false) {
    try { const u=new URL(v); return u.protocol==='https:' && !u.username && !u.password && !u.hash && (!official || officialHosts.some(h=>u.hostname===h || u.hostname.endsWith('.'+h))); }
    catch { return false; }
  }
  function source(v, official=false) { return v && text(v.name,100) && url(v.url,official); }
  function checkDates(r, now) {
    const c=time(r.checked_at), review=time(r.review_by);
    if(!Number.isFinite(c)||!Number.isFinite(review)||c>now+300000||review<=c||review-c>48*3600000) return false;
    if(r.effective_from!=null && (!Number.isFinite(time(r.effective_from))||time(r.effective_from)>c)) return false;
    if(r.effective_until!=null && (!Number.isFinite(time(r.effective_until))|| (r.effective_from!=null&&time(r.effective_until)<=time(r.effective_from)))) return false;
    return true;
  }
  function validateSnapshot(s,now=Date.now()) {
    const errors=[];
    if(!s||s.version!==1||!Number.isFinite(time(s.published_at))||time(s.published_at)>now+300000) return ['Versión o fecha de publicación inválida'];
    for(const [key,limit] of [['access',300],['alerts',100],['services',1000]]) {
      if(!Array.isArray(s[key])||s[key].length>limit){errors.push(key+': colección inválida');continue;}
      const ids=new Set(),targets=new Set();
      for(const r of s[key]){
        if(!r||!validId(r.id)||ids.has(r.id)||!text(r.title,180)||!text(r.scope,280)||!text(r.summary,900)||!checkDates(r,now)){
          errors.push(key+': registro o fechas inválidas');continue;
        } ids.add(r.id);
        if(key==='access'){
          if(!validId(r.target)||targets.has(r.target)||!accessKinds.has(r.status)||!source(r.source,true)||!text(r.impact,500))errors.push('Acceso inválido: '+r.id);
          targets.add(r.target);
        } else if(key==='alerts'){
          if(!alertLevels.has(r.level)||!['active','cancelled'].includes(r.lifecycle)||!source(r.source,true)||!text(r.impact,500))errors.push('Alerta inválida: '+r.id);
        } else {
          if(!['alojamiento','gastronomia','aventura','patrimonio','bienestar','transporte','otros'].includes(r.category)||!source(r.source)||!['published','confirmed','unavailable'].includes(r.availability)||!['listed','unchecked','not-applicable'].includes(r.registration)|| (r.registry_url!=null&&!url(r.registry_url,true)) || (r.registration==='listed'&&!r.registry_url))errors.push('Servicio inválido: '+r.id);
        }
      }
    } return errors;
  }
  function isFresh(record, now=Date.now()) {
    return !!record&&Number.isFinite(time(record.review_by))&&time(record.checked_at)<=now+300000&&time(record.review_by)>now&&(!record.effective_from||time(record.effective_from)<=now)&&(!record.effective_until||time(record.effective_until)>now);
  }
  function accessFor(snapshot,target,now=Date.now(),online=true) {
    const record=snapshot?.access?.find(r=>r.target===target)??null;
    const verified=online&&isFresh(record,now)&&record.status!=='unknown';
    return {status:verified?record.status:'unknown',label:verified?labels[record.status]:labels.unknown,record,verified,stale:!!record&&!verified};
  }
  function activeAlerts(snapshot,now=Date.now(),online=true) {
    return (snapshot?.alerts??[]).filter(r=>r.lifecycle==='active'&&online&&isFresh(r,now));
  }
  function eligiblePlaces(places,snapshot,{now=Date.now(),online=true,interest,group,duration}={}) {
    return places.filter(p=>p.categories.includes(interest)&&accessFor(snapshot,p.id,now,online).status==='open'&&
      (group!=='familia'||p.difficulty==='Baja')&&(duration!=='medio-dia'||p.duration.includes('hora')||p.duration==='Medio día'));
  }
  const api=Object.freeze({labels,accessKinds,alertLevels,validateSnapshot,isFresh,accessFor,activeAlerts,eligiblePlaces,time});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.ExploraCore=api;
})(globalThis);

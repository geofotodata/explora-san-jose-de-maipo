/* One operational snapshot for every public view. No cached state is promoted to live data. */
(function () {
  'use strict';
  const Core=window.ExploraCore;
  const script=document.currentScript;
  const root=new URL('.',script.src);
  let snapshot=null, mode='loading', online=navigator.onLine;
  const listeners=new Set();
  const el=(name,text,cls)=>{const n=document.createElement(name);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  function link(src) {const a=el('a',src.name+' ↗'); a.href=src.url;a.target='_blank';a.rel='noopener noreferrer';return a;}
  const date=v=>v?new Intl.DateTimeFormat('es-CL',{timeZone:'America/Santiago',dateStyle:'medium',timeStyle:'short'}).format(new Date(v)):'No informada';
  function access(target){return Core.accessFor(snapshot,target,Date.now(),online&&mode!=='cached');}
  function renderAccess(node,target,fallbackName) {
    const a=access(target); node.replaceChildren(el('p','Estado del acceso','eyebrow'),el('h3',a.label,'op-status op-'+a.status));
    if(a.record){
      const r=a.record; node.append(el('p',r.title+' · '+r.scope),el('p',r.summary),el('p',r.impact));
      if(!a.verified)node.append(el('p','Último estado registrado: '+Core.labels[r.status]+'. No está revalidado; consulta la fuente antes de viajar.','op-warn'));
      node.append(el('small','Comprobado: '+date(r.checked_at)+' · Revisión prevista: '+date(r.review_by)+(r.effective_until?' · Vigencia informada hasta '+date(r.effective_until):' · Fecha de término no informada.')),link(r.source));
    } else {
      node.append(el('p','No contamos con un reporte fechado para '+(fallbackName||'este lugar')+'. Esto no demuestra apertura ni cierre.'));
      const a=el('a','Consultar fuentes y medidas →');a.href=new URL('condiciones.html',root);node.append(a);
    }
  }
  function renderAll() {
    const active=Core.activeAlerts(snapshot,Date.now(),online&&mode!=='cached');
    document.querySelectorAll('[data-op-overview]').forEach(node=>{
      node.replaceChildren();
      const usable=mode!=='loading'&&online&&mode!=='cached';
      const confirmed=(snapshot?.access??[]).filter(r=>usable&&Core.isFresh(r)&&r.status!=='unknown');
      const affected=confirmed.filter(r=>['closed','restricted'].includes(r.status));
      node.append(el('p',snapshot?'Última publicación: '+date(snapshot.published_at)+(usable?' · Revisión periódica, no en vivo.':' · Sin fuente o conexión disponible.'):'Sin información disponible. Consulta las fuentes responsables.','op-meta'));
      if(active.length)for(const r of active) {
        const a=el('a',r.title,'op-status op-level-'+r.level);a.href=new URL('condiciones.html#avisos',root);node.append(a);
      }else node.append(el('p','Sin alertas vigentes verificadas en este conjunto.','op-meta'));
      for(const r of affected){
        const a=el('a',r.title+' · '+Core.labels[r.status],'op-status op-'+r.status);a.href=new URL('condiciones.html#condiciones',root);node.append(a);
      }
      if(!affected.length)node.append(el('p','Sin cierres o restricciones vigentes verificados en este conjunto; no confirma apertura.','op-warn'));
      if(!confirmed.some(r=>r.status==='open'))node.append(el('p','Aún no hay lugares con apertura confirmada en esta revisión.','op-warn'));
    });
    document.querySelectorAll('[data-op-alerts]').forEach(node=>{
      node.replaceChildren(el('p',mode==='loading'?'Buscando la última revisión…':mode==='cached'?'Sin conexión o sin fuente disponible: datos guardados, no vigentes.':snapshot?'Última publicación del conjunto: '+date(snapshot.published_at)+' · No es un canal oficial de emergencias.':'No se pudo recuperar información operativa. Consulta fuentes responsables.','op-meta'));
      if(!active.length)node.append(el('p','No hay alertas vigentes verificadas en este conjunto. Esto no significa que no existan alertas.','op-warn'));
      for(const r of active){
        const card=el('article',null,'op-alert op-level-'+r.level);
        card.append(el('strong',r.title),el('p',r.scope),el('p',r.summary),el('p',r.impact),el('small','Comprobado: '+date(r.checked_at)+' · '+(r.effective_until?'Vigencia hasta '+date(r.effective_until):'Fin no informado')),link(r.source));node.append(card);
      }
      if(snapshot&&(snapshot.alerts.length-active.length)){
        const more=el('details');more.append(el('summary','Avisos anteriores o pendientes de revalidación'));
        snapshot.alerts.filter(x=>!active.includes(x)).forEach(r=>{const div=el('div',null,'op-previous');div.append(el('strong',r.title),el('p',r.lifecycle==='cancelled'?'Cancelada según registro':'Sin revalidación vigente; consulta la fuente'),el('small',date(r.checked_at)),link(r.source));more.append(div);});node.append(more);
      }
    });
    document.querySelectorAll('[data-op-access]').forEach(node=>renderAccess(node,node.dataset.opAccess,node.dataset.opName));
    listeners.forEach(fn=>fn());
  }
  async function load(){
    const remote=window.EXPLORA_CONFIG?.feedUrl;
    const local=new URL('data/operations.json',root);
    try {
      const resp=await fetch(remote||local,{cache:'no-store',signal:AbortSignal.timeout(10000),credentials:'omit'});
      if(!resp.ok)throw Error('fuente no disponible');
      const value=await resp.json();if(Core.validateSnapshot(value).length)throw Error('conjunto inválido');
      snapshot=value;mode=remote?'remote':'dated';
    } catch(err){
      if(remote){try{const resp=await fetch(local,{cache:'no-store'});if(!resp.ok)throw Error();const value=await resp.json();if(Core.validateSnapshot(value).length)throw Error();snapshot=value;}catch{snapshot=null;}}
      mode='cached';
    }finally{online=navigator.onLine;renderAll();}
  }
  function onChange(fn){listeners.add(fn);return ()=>listeners.delete(fn);}
  window.ExploraOps=Object.freeze({access,renderAccess,onChange,date,element:el,link,get snapshot(){return snapshot;},get mode(){return mode;},get online(){return online&&mode!=='cached';}});
  window.addEventListener('offline',()=>{online=false;renderAll();});
  window.addEventListener('online',load);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)load();});
  setInterval(renderAll,60000);
  load();
})();

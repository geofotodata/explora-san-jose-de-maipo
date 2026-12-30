/* Public directory contains only published business information, not personal details. */
(function(){
  'use strict';
  const Ops=window.ExploraOps,Core=window.ExploraCore;
  const categories={alojamiento:'Alojamiento',gastronomia:'Gastronomía',aventura:'Turismo aventura',patrimonio:'Patrimonio y cultura',bienestar:'Bienestar',transporte:'Transporte',otros:'Otros'};
  const grid=document.querySelector('#service-list');if(!grid)return;
  const sector=document.querySelector('#service-sector'),cat=document.querySelector('#service-category'),query=document.querySelector('#service-search');
  const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function render(){
    const records=Ops.snapshot?.services??[];
    const chosen=sector.value;const options=[...new Set(records.map(r=>r.scope))].sort((a,b)=>a.localeCompare(b,'es'));
    sector.replaceChildren(new Option('Todos los sectores',''),...options.map(s=>new Option(s,s)));
    if(options.includes(chosen))sector.value=chosen;
    const visible=records.filter(r=>(!sector.value||r.scope===sector.value)&&(!cat.value||r.category===cat.value)&&norm(r.title+' '+r.scope+' '+r.summary).includes(norm(query.value)));
    grid.replaceChildren();
    document.querySelector('#service-count').textContent=visible.length+' resultados · directorio inicial, no exhaustivo';
    if(!visible.length)grid.append(Ops.element('p','No hay coincidencias en este directorio inicial. Consulta el registro oficial y la oficina de turismo.'));
    for(const r of visible){
      const c=Ops.element('article',null,'op-service-card');
      const fresh=Ops.online&&Core.isFresh(r);
      const status=!fresh?'Sin verificación vigente':r.availability==='confirmed'?'Disponibilidad informada':r.availability==='unavailable'?'No disponible':'Oferta publicada · confirmar disponibilidad';
      c.append(Ops.element('p',categories[r.category]+' · '+r.scope,'eyebrow'),Ops.element('h3',r.title),Ops.element('p',status,'op-status '+(fresh&&r.availability==='confirmed'?'op-open':fresh&&r.availability==='unavailable'?'op-closed':'op-unknown')),Ops.element('p',r.summary),Ops.element('p',r.registration==='listed'?'Ficha localizada en el buscador SERNATUR; reconfirmar vigencia.':r.registration==='not-applicable'?'Referencia cultural; confirmar directamente con el administrador.':'Situación de registro no comprobada. Consulta el buscador SERNATUR.'),Ops.element('small','Fuente consultada: '+Ops.date(r.checked_at)),Ops.link(r.source));
      if(r.registry_url)c.append(Ops.link({name:'Consultar ficha SERNATUR',url:r.registry_url}));
      grid.append(c);
    }
  }
  [sector,cat,query].forEach(e=>e.addEventListener(e===query?'input':'change',render));Ops.onChange(render);render();
})();

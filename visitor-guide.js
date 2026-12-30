/* Single dated operational source; no wholesale locality-level inference. */
(function(){
  'use strict';
  const Ops=window.ExploraOps;
  const fallback=[
    ['san-jose-de-maipo','San José de Maipo (localidad)'],
    ['el-melocoton','El Melocotón (localidad)'],
    ['san-alfonso','San Alfonso (localidad)'],
    ['mirador-de-condores','Mirador de Cóndores'],
    ['embalse-el-yeso','Parque El Yeso – Laguna Negra'],
    ['banos-morales','Baños Morales (localidad)'],
    ['monumento-natural-el-morado','Monumento Natural El Morado'],
    ['termas-valle-de-colina','Termas Valle de Colina'],
    ['el-volcan','El Volcán (localidad)'],
    ['valle-del-colorado','Valle del Colorado (sector territorial)']
  ];
  let filter='all';
  function render(){
    const list=document.querySelector('#conditions-list');if(!list)return;
    const checked=document.querySelector('#condition-verification');
    if(checked)checked.textContent=Ops.snapshot?'Última publicación: '+Ops.date(Ops.snapshot.published_at)+(Ops.online?'':' · Sin fuente disponible / sin conexión'):'Sin información operativa disponible';
    const entries=new Map(fallback.map(([id,title])=>[id,title]));
    (Ops.snapshot?.access??[]).forEach(r=>entries.set(r.target,r.title));
    list.replaceChildren();
    [...entries].sort((a,b)=>{
      const order={closed:0,restricted:1,open:2,unknown:3};return order[Ops.access(a[0]).status]-order[Ops.access(b[0]).status];
    }).forEach(([target,title])=>{
      const result=Ops.access(target);
      if(filter!=='all'&&result.status!==filter)return;
      const card=Ops.element('article',null,'condition-card');
      card.append(Ops.element('h3',title));
      const body=Ops.element('div');Ops.renderAccess(body,target,title);card.append(body);list.append(card);
    });
    if(!list.children.length)list.append(Ops.element('p','No hay registros con ese estado confirmado en la última revisión.','conditions-empty'));
  }
  document.querySelectorAll('[data-condition]').forEach(button=>button.addEventListener('click',()=>{
    filter=button.dataset.condition;
    document.querySelectorAll('[data-condition]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));render();
  }));
  Ops.onChange(render);render();
})();

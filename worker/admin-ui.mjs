export const adminJs=`
let model=null,rev=0,publishedRev=null,dirty=false;
const $=id=>document.getElementById(id), msg=t=>{$('notice').textContent=t;};
const element=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
const common=[['id','Identificador (ASCII)'],['title','Título'],['scope','Sector / alcance'],['summary','Descripción'],['checked_at','Fecha/hora cotejo (ISO con zona)'],['review_by','Revalidar antes de (ISO con zona)'],['effective_from','Vigente desde (opcional)'],['effective_until','Vigente hasta (opcional)']];
const fields={access:[['target','Identificador del lugar exacto'],['status','Estado',['unknown','open','restricted','closed']],['impact','Impacto en visitantes']],alerts:[['level','Nivel',['preventiva','amarilla','roja','informativa']],['lifecycle','Estado de la alerta',['active','cancelled']],['impact','Impacto en visitantes']],services:[['category','Tipo',['alojamiento','gastronomia','aventura','patrimonio','bienestar','transporte','otros']],['availability','Disponibilidad',['published','confirmed','unavailable']],['registration','Referencia de registro',['listed','unchecked','not-applicable']],['registry_url','Enlace ficha de registro (opcional)']]};
function field(r,key,label,choices){
 const l=element('label',label);let input;
 if(choices){input=element('select');for(const val of choices)input.append(new Option(val,val));}
 else{input=element(['summary','impact'].includes(key)?'textarea':'input');if(key==='source.url'||key==='registry_url')input.type='url';}
 const v=key.startsWith('source.')?r.source[key.slice(7)]:r[key];input.value=v??'';
 input.addEventListener('input',()=>{const val=input.value;if(key.startsWith('source.'))r.source[key.slice(7)]=val;else r[key]=val||(['effective_from','effective_until','registry_url'].includes(key)?null:'');dirty=true;});
 l.append(input);return l;
}
function render(){
 if(!model)return;
 const kind=$('kind').value; $('records').replaceChildren();
 $('counts').textContent='Borrador '+rev+' · publicado '+(publishedRev??'ninguno')+' · '+model[kind].length+' registros';
 for(const [i,r] of model[kind].entries()){
  const d=element('details'),summary=element('summary',r.title||'Nuevo registro '+(i+1));d.append(summary);
  const fs=element('div');fs.className='fields';
  for(const [key,label,choices] of [...common,...fields[kind],['source.name','Organismo o fuente'],['source.url','Enlace a fuente original']])fs.append(field(r,key,label,choices));
  const del=element('button','Eliminar del borrador');del.type='button';del.addEventListener('click',()=>{if(confirm('¿Eliminar este registro del borrador? No afecta la publicación hasta aprobarlo.')){model[kind].splice(i,1);dirty=true;render();}});
  d.append(fs,del);$('records').append(d);
 }
}
async function call(path,body){
 const response=await fetch('/api/admin/'+path,body?{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{credentials:'same-origin',cache:'no-store'});
 const data=await response.json();if(!response.ok)throw Error(data.error+(data.details?'\\n'+data.details.join('\\n'):''));return data;
}
async function refresh(){const s=await call('state');model=s.draft;rev=s.draft_rev;publishedRev=s.public_rev;dirty=false;render();msg('Borrador cargado. Revisa cada fecha antes de guardar.');}
$('kind').addEventListener('change',render);
$('add').addEventListener('click',()=>{if(!model)return;const kind=$('kind').value,at=new Date(),review=new Date(at.getTime()+6*3600000);const r={id:'nuevo-'+crypto.randomUUID().slice(0,8),title:'',scope:'',summary:'',source:{name:'',url:''},checked_at:at.toISOString(),review_by:review.toISOString(),effective_from:null,effective_until:null};Object.assign(r,kind==='access'?{target:'',status:'unknown',impact:''}:kind==='alerts'?{level:'informativa',lifecycle:'active',impact:''}:{category:'otros',availability:'published',registration:'unchecked',registry_url:null});model[kind].push(r);dirty=true;render();$('records').lastElementChild.open=true;});
$('save').addEventListener('click',async()=>{if(!model)return;$('save').disabled=true;try{model.published_at=new Date().toISOString();const s=await call('draft',{base_revision:rev,snapshot:model});rev=s.draft_rev;dirty=false;render();msg('Borrador guardado; todavía no publicado.');}catch(e){msg(e.message);}finally{$('save').disabled=false;}});
$('publish')?.addEventListener('click',async()=>{if(dirty){msg('Guarda antes de publicar.');return;}if(!confirm('¿Publicar el borrador '+rev+' revisado? Confirma que los estados cuentan con fuentes y fechas.'))return;$('publish').disabled=true;try{const r=await call('publish',{base_revision:rev});publishedRev=r.public_rev;render();msg('Versión publicada: '+publishedRev);}catch(e){msg(e.message);}finally{$('publish').disabled=false;}});
window.addEventListener('beforeunload',e=>{if(dirty)e.preventDefault();});
async function showSources(){
 const list=$('source-list');try{
  const data=await call('sources');list.replaceChildren();
  for(const s of data.sources){const card=element('details');const title=element('summary',s.name+' · '+(s.check?s.check.outcome==='unavailable'?'Fuente no disponible':s.check.review_required?'Revisar cambio':'Sin cambio pendiente':'Sin primera revisión'));card.append(title,element('p',s.role));const a=element('a','Abrir fuente oficial ↗');a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';card.append(a);if(s.check){card.append(element('p','Comprobado: '+s.check.checked_at));if(s.check.review_required&&s.check.outcome!=='unavailable'){const button=element('button','Marcar fuente revisada');button.type='button';button.addEventListener('click',async()=>{try{await call('ack-source',{source_id:s.id,checked_at:s.check.checked_at});await showSources();}catch(e){msg(e.message);}});card.append(button);}}list.append(card);}
 }catch(e){list.textContent='No se pudo consultar el monitor: '+e.message;}
}
refresh().catch(e=>msg('No se pudo cargar el borrador: '+e.message));showSources();
`;

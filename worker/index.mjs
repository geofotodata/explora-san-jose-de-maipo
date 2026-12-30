import '../operations-core.js';
import {verifyAccess} from './auth.mjs';
import {adminHtml,adminCss} from './admin.mjs';
import {adminJs} from './admin-ui.mjs';
import {sources,checkSources} from './check-sources.mjs';
import initial from '../data/operations.json' with {type:'json'};
const Core=globalThis.ExploraCore;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
function json(data,status=200,extra={}){return new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8',...extra}});}
const err=(error,status=400,details)=>json({error,...(details?{details}:{})},status);
function asset(body,contentType){return new Response(body,{headers:{...headers,'Content-Type':contentType}});}
function publicCors(req,env){const origin=req.headers.get('Origin');return origin&&origin===env.PUBLIC_ORIGIN?{'Access-Control-Allow-Origin':origin,'Vary':'Origin'}:{};}
const baseFields=['id','title','scope','summary','checked_at','review_by','effective_from','effective_until'];
function sanitize(input){
  const result={version:1,published_at:input.published_at};
  for(const kind of ['access','alerts','services']){
    const allowed=[...baseFields,...(kind==='access'?['target','status','impact']:kind==='alerts'?['level','lifecycle','impact']:['category','availability','registration','registry_url'])];
    if(!Array.isArray(input[kind]))throw new Error('Colección inválida');
    result[kind]=input[kind].map(r=>{
      if(!r||typeof r!=='object')throw new Error('Registro inválido');
      const record=Object.fromEntries(allowed.map(k=>[k,r[k]]));
      record.source=r.source?{name:r.source.name,url:r.source.url}:null;
      return record;
    });
  }return result;
}
async function body(req){
  if(req.headers.get('Content-Type')?.split(';')[0]!=='application/json')throw new Error('Formato JSON requerido');
  const raw=await req.text();if(new TextEncoder().encode(raw).length>512000)throw new Error('Borrador supera 512 KB');
  return JSON.parse(raw);
}
async function state(env){
  await env.DB.prepare('INSERT OR IGNORE INTO operational_state(id,draft_json) VALUES(1,?)').bind(JSON.stringify(initial)).run();
  return env.DB.prepare('SELECT * FROM operational_state WHERE id=1').first();
}
export default {
 async scheduled(_event,env,ctx){ctx.waitUntil(checkSources(env));},
 async fetch(req,env){
  const u=new URL(req.url),path=u.pathname;
  try {
    if(path==='/api/public'){
      if(req.method!=='GET')return err('Método no permitido',405);
      const row=await env.DB.prepare('SELECT public_json FROM operational_state WHERE id=1').first();
      return row?.public_json?json(JSON.parse(row.public_json),200,publicCors(req,env)):json({error:'No existe publicación aprobada'},503,publicCors(req,env));
    }
    if(path==='/'||path==='/admin'||path.startsWith('/admin/')||path.startsWith('/api/admin/')){
      const actor=await verifyAccess(req,env);if(!actor)return err('Acceso no autorizado',401);
      if(req.method==='GET'){
        if(path==='/'||path==='/admin')return asset(adminHtml(actor.role),'text/html; charset=utf-8');
        if(path==='/admin/style.css')return asset(adminCss,'text/css; charset=utf-8');
        if(path==='/admin/ui.js')return asset(adminJs,'application/javascript; charset=utf-8');
        if(path==='/api/admin/sources'){
          const rows=(await env.DB.prepare('SELECT source_id,checked_at,outcome,review_required,changed_at FROM source_checks').all()).results;
          return json({sources:sources.map(s=>({...s,check:rows.find(r=>r.source_id===s.id)||null}))});
        }
        if(path==='/api/admin/state'){
          const row=await state(env);return json({draft:JSON.parse(row.draft_json),draft_rev:row.draft_rev,public_rev:row.public_rev,role:actor.role});
        }
        return err('Página no encontrada',404);
      }
      if(req.method!=='POST')return err('Método no permitido',405);
      if(req.headers.get('Origin')!==u.origin)return err('Origen no autorizado',403);
      let input;try{input=await body(req);}catch(e){return err(e.message,400);}
      if(path==='/api/admin/ack-source'){
        if(!sources.some(s=>s.id===input.source_id)||typeof input.checked_at!=='string')return err('Fuente inválida');
        const result=await env.DB.prepare('UPDATE source_checks SET review_required=0 WHERE source_id=? AND checked_at=? AND outcome!=?').bind(input.source_id,input.checked_at,'unavailable').run();
        return result.meta.changes===1?json({ok:true}):err('La fuente no está disponible o cambió; vuelve a revisar',409);
      }
      if(!Number.isInteger(input.base_revision)||input.base_revision<0)return err('Revisión base inválida');
      const now=new Date().toISOString(), row=await state(env);
      if(path==='/api/admin/draft'){
        let draft;try{draft=sanitize(input.snapshot);}catch{return err('Borrador inválido');}
        draft.published_at=now;
        const errors=Core.validateSnapshot(draft);if(errors.length)return err('Hay registros por corregir',422,errors);
        const result=await env.DB.prepare('UPDATE operational_state SET draft_json=?,draft_rev=draft_rev+1,updated_by=?,updated_at=? WHERE id=1 AND draft_rev=?').bind(JSON.stringify(draft),actor.email,now,input.base_revision).run();
        return result.meta.changes===1?json({draft_rev:input.base_revision+1}):err('El borrador cambió; recarga y revisa antes de guardar',409);
      }
      if(path==='/api/admin/publish'){
        if(actor.role!=='admin')return err('Solo un administrador puede publicar',403);
        if(row.draft_rev!==input.base_revision)return err('La revisión cambió; recarga antes de publicar',409);
        const data=sanitize(JSON.parse(row.draft_json));data.published_at=now;
        const errors=Core.validateSnapshot(data);if(errors.length)return err('No se puede publicar el borrador',422,errors);
        const result=await env.DB.prepare('UPDATE operational_state SET public_json=?, public_rev=draft_rev,published_by=?,published_at=? WHERE id=1 AND draft_rev=? AND (public_rev IS NULL OR public_rev!=draft_rev)').bind(JSON.stringify(data),actor.email,now,input.base_revision).run();
        return result.meta.changes===1?json({public_rev:input.base_revision}):err('Revisión ya publicada o modificada',409);
      }
      return err('Página no encontrada',404);
    }
    return err('Página no encontrada',404);
  } catch(e){console.error('operational worker',e?.name||'Error');return err('No se pudo completar la operación',503);}
 }
};
export {sanitize};

import sources from '../data/sources.json' with {type:'json'};
export {sources};
/* Bounded, low-frequency read-only monitoring of fixed official URLs.
 * A changed page is merely a candidate for human review, never a measure.
 */
export async function checkSources(env,fetcher=fetch){
  const results=[];
  for(const source of sources){
    const checked=new Date().toISOString();
    try{
      const response=await fetcher(source.url,{redirect:'error',headers:{'User-Agent':'ExploraMaipo-SourceMonitor/1.0 (public source check)'},signal:AbortSignal.timeout(10000)});
      const final=new URL(response.url||source.url);
      const initial=new URL(source.url);
      if(!response.ok||final.protocol!=='https:'||final.hostname.replace(/^www\./,'')!==initial.hostname.replace(/^www\./,''))throw Error('Fuente no disponible');
      const reader=response.body.getReader();const decoder=new TextDecoder();let buffer='',bytes=0;
      for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1500000){await reader.cancel();throw Error('Exceso de tamaño');}buffer+=decoder.decode(value,{stream:true});}
      buffer+=decoder.decode();
      // Avoid changing timestamps/scripts, hash normalized text from main when provided.
      const main=buffer.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||buffer;
      const visible=main.replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<!--[^]*?-->/g,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
      if(visible.length<80)throw Error('Contenido insuficiente');
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(visible)))).map(x=>x.toString(16).padStart(2,'0')).join('');
      const prior=await env.DB.prepare('SELECT digest,review_required,changed_at FROM source_checks WHERE source_id=?').bind(source.id).first();
      const changed=!prior||prior.digest!==digest;
      await env.DB.prepare('INSERT INTO source_checks(source_id,checked_at,outcome,digest,review_required,changed_at) VALUES(?,?,?,?,?,?) ON CONFLICT(source_id) DO UPDATE SET checked_at=excluded.checked_at,outcome=excluded.outcome,digest=excluded.digest,review_required=excluded.review_required,changed_at=excluded.changed_at').bind(source.id,checked,changed?'changed':'unchanged',digest,changed||prior.review_required?1:0,changed?checked:prior.changed_at).run();
      results.push({id:source.id,changed});
    } catch {
      await env.DB.prepare("INSERT INTO source_checks(source_id,checked_at,outcome,review_required) VALUES(?,?,'unavailable',1) ON CONFLICT(source_id) DO UPDATE SET checked_at=excluded.checked_at,outcome=excluded.outcome,review_required=1").bind(source.id,checked).run();
      results.push({id:source.id,unavailable:true});
    }
  }
  console.log(JSON.stringify({kind:'source_review_check',at:new Date().toISOString(),results}));
  return results;
}

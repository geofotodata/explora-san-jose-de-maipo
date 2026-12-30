/* Verify the signed Access JWT, not a client-supplied email header. */
let keyCache=new Map();
const decode=s=>{
  const value=s.replace(/-/g,'+').replace(/_/g,'/');
  return Uint8Array.from(atob(value+'='.repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));
};
const parse=s=>JSON.parse(new TextDecoder().decode(decode(s)));
const listed=(csv,email)=>String(csv||'').split(',').map(x=>x.trim().toLowerCase()).includes(email);
export async function verifyAccess(request,env,{now=Math.floor(Date.now()/1000),fetcher=fetch}={}) {
  const domain=String(env.ACCESS_TEAM_DOMAIN||'').toLowerCase(),aud=env.ACCESS_AUD;
  if(!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(domain)||!aud||aud==='REEMPLAZAR')return null;
  const token=request.headers.get('Cf-Access-Jwt-Assertion');
  if(!token||token.length>16000)return null;
  try{
    const parts=token.split('.');if(parts.length!==3)return null;
    const [header,payload,signature]=parts;const h=parse(header),p=parse(payload);
    const issuer='https://'+domain;
    if(h.alg!=='RS256'||typeof h.kid!=='string'||!h.kid||p.iss!==issuer||!Array.isArray(p.aud)||!p.aud.includes(aud)
      ||!Number.isFinite(p.exp)||p.exp<=now||!Number.isFinite(p.iat)||p.iat>now+60||(p.nbf!=null&&(!Number.isFinite(p.nbf)||p.nbf>now+30)))return null;
    if(typeof p.email!=='string'||!p.email.includes('@'))return null;
    let cached=keyCache.get(issuer);
    if(!cached||cached.expires<now||!cached.keys.some(k=>k.kid===h.kid)){
      const res=await fetcher(issuer+'/cdn-cgi/access/certs',{redirect:'error',signal:AbortSignal.timeout(5000)});
      if(!res.ok)return null;const obj=await res.json();if(!Array.isArray(obj.keys))return null;
      cached={keys:obj.keys,expires:now+300};keyCache.set(issuer,cached);
    }
    const jwk=cached.keys.find(k=>k.kid===h.kid&&k.kty==='RSA');if(!jwk)return null;
    const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
    if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(signature),new TextEncoder().encode(header+'.'+payload)))return null;
    const email=p.email.toLowerCase();
    return listed(env.ADMIN_EMAILS,email)?{email,role:'admin'}:listed(env.EDITOR_EMAILS,email)?{email,role:'editor'}:null;
  } catch {return null;}
}

/* Cloudflare Worker: прячет ключ Anthropic от пользователей и ограничивает расходы.
   Секрет ANTHROPIC_API_KEY задаётся в настройках воркера. По желанию привяжи KV с именем LIMITS (дневной лимит на IP). */
const MODEL='claude-haiku-5-5';          // дешёвая модель; можно заменить на 'claude-sonnet-5-5' для Pro
const MAX_TOKENS=1800;
const DAILY_LIMIT=40;                    // запросов с одного IP в сутки
const ALLOWED_ORIGINS=['https://YOUR-NAME.github.io']; // замени на адрес своего сайта

function cors(origin){
  return {'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type','vary':'origin'};
}
export default {
  async fetch(req,env){
    const origin=req.headers.get('origin')||'';
    const okOrigin=ALLOWED_ORIGINS.includes(origin);
    const h=cors(okOrigin?origin:ALLOWED_ORIGINS[0]);
    if(req.method==='OPTIONS')return new Response(null,{headers:h});
    if(req.method!=='POST'||!okOrigin)return new Response('forbidden',{status:403,headers:h});
    if(env.LIMITS){
      const ip=req.headers.get('cf-connecting-ip')||'x',key='d:'+new Date().toISOString().slice(0,10)+':'+ip;
      const n=parseInt(await env.LIMITS.get(key)||'0',10);
      if(n>=DAILY_LIMIT)return new Response('limit',{status:429,headers:h});
      await env.LIMITS.put(key,String(n+1),{expirationTtl:90000});
    }
    let body;try{body=await req.json()}catch(e){return new Response('bad',{status:400,headers:h})}
    const content=[];
    (body.images||[]).slice(0,1).forEach(i=>{if(i&&i.data&&i.data.length<4e6)content.push({type:'image',source:{type:'base64',media_type:i.type||'image/jpeg',data:i.data}})});
    content.push({type:'text',text:String(body.prompt||'').slice(0,6000)});
    const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'x-api-key':env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01','content-type':'application/json'},body:JSON.stringify({model:MODEL,max_tokens:MAX_TOKENS,messages:[{role:'user',content}]})});
    if(!r.ok)return new Response('upstream',{status:502,headers:h});
    const j=await r.json();
    const text=(j.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');
    return new Response(JSON.stringify({text}),{headers:{...h,'content-type':'application/json'}});
  }
};

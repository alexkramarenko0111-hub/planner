/* Подставляет то, что в прототипе давал claude.ai: ИИ, голос и скачивание файла. */
(function(){
  if(window.claude&&window.claude.use)return;
  var CFG=window.APP_CONFIG||{};
  function toB64(f){return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){ok(String(r.result).split(',')[1])};r.onerror=no;r.readAsDataURL(f)})}
  function sample(prompt,o){
    o=o||{};
    return (async function(){
      if(!CFG.aiUrl)throw new Error('na');
      var imgs=[];
      if(o.images&&o.images.length){for(var i=0;i<o.images.length;i++)imgs.push({type:o.images[i].type||'image/jpeg',data:await toB64(o.images[i])})}
      var res;
      try{res=await fetch(CFG.aiUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:String(prompt).slice(0,6000),images:imgs})})}
      catch(e){throw new Error('na')}
      if(!res.ok)throw new Error(res.status===429?'rate':'na');
      var j=await res.json();
      return {text:String(j.text||''),truncated:false};
    })();
  }
  sample.json=async function(prompt){
    var r=await sample(prompt+' Return only valid JSON, no markdown fences.');
    var t=r.text.replace(/^```(?:json)?/i,'').replace(/```$/,'').trim();
    var a=t.indexOf('{'),b=t.lastIndexOf('}');
    if(a<0||b<0)throw new Error('badjson');
    return JSON.parse(t.slice(a,b+1));
  };
  sample.limits=async function(){return {images:!!CFG.aiUrl}};
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  var dictation=SR?(function(){
    var rec=null,fin=function(){},st=function(){};
    return {
      start:function(){
        return new Promise(function(ok){
          rec=new SR();rec.lang=document.documentElement.lang||'en';rec.interimResults=false;rec.continuous=false;
          rec.onresult=function(e){var t='';for(var i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)t+=e.results[i][0].transcript;if(t)fin({text:t})};
          rec.onstart=function(){st({state:'listening'})};
          rec.onend=function(){st({state:'idle',reason:'stopped'})};
          rec.onerror=function(){st({state:'idle',reason:'error'})};
          try{rec.start()}catch(e){}ok();
        });
      },
      stop:function(){try{rec&&rec.stop()}catch(e){}return Promise.resolve()},
      onFinal:function(f){fin=f},onState:function(f){st=f},onPartial:function(){}
    };
  })():null;
  var downloads={save:function(r){
    return new Promise(function(ok){
      var b=new Blob([r.data],{type:'text/calendar'}),a=document.createElement('a');
      a.href=URL.createObjectURL(b);a.download=r.filename;document.body.appendChild(a);a.click();
      setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();ok()},500);
    });
  }};
  window.claude={use:async function(n){return n==='sample'?sample:n==='dictation'?dictation:n==='downloads'?downloads:null}};
})();

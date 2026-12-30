'use strict';
const KiB=1024, MiB=1024*KiB;
const DEFAULT_LIMIT=512*KiB;
const LARGE_LIMITS=new Map([
  ['/api/create-payment',48*MiB], // Existing personalized checkout assets.
  ['/api/reviews',42*MiB], // 30 MiB decoded media plus base64/JSON overhead.
  ['/api/admin/marketing/media',28*MiB],
  ['/api/admin/catalog/images',42*MiB], // 30 MiB image plus base64/JSON overhead.
  ['/api/admin/finance/expenses',9*MiB], // 6 MiB invoice plus base64 and JSON.
  ['/api/webhooks/17track',2*MiB],
  ['/api/webhooks/provider-message',512*KiB]
]);
function routeLimit(method,pathname){
  if(method==='PATCH'&&/^\/api\/admin\/finance\/expenses\/\d+$/.test(pathname))return 9*MiB;
  if(method==='POST'){
    if(LARGE_LIMITS.has(pathname))return LARGE_LIMITS.get(pathname);
    if(/^\/api\/admin\/(?:internal-tasks\/\d+\/files|creators\/profiles\/\d+\/documents)$/.test(pathname))return 3*MiB;
  }
  if(pathname.startsWith('/api/auth/')||pathname.startsWith('/api/prizes/')||pathname==='/api/tracking'||pathname==='/api/cancel-order'||pathname==='/api/privacy-request')return 16*KiB;
  if(pathname==='/api/versans-bot')return 128*KiB;
  return DEFAULT_LIMIT;
}
function problem(status,message){return Object.assign(new Error(message),{status,requestBodyError:true});}
function framing(req){
  const h=req.headers||{},raw=h['content-length'],transfer=h['transfer-encoding'];
  if(raw!==undefined&&(!/^\d+$/.test(String(raw))||!Number.isSafeInteger(Number(raw))))throw problem(400,'invalid_content_length');
  if(transfer!==undefined&&(raw!==undefined||String(transfer).toLowerCase().trim()!=='chunked'))throw problem(400,'invalid_body_framing');
  const length=raw===undefined?null:Number(raw);
  return {length,hasBody:!!transfer||length>0};
}
// Each admitted body holds its worst-case byte allocation until the route returns,
// including JSON decoding, database writes and payment handling.
function createBodyGate({maxBytes=64*MiB,maxRequests=32,smallTimeout=30000,largeTimeout=120000}={}){
  let bytes=0,count=0;
  function admit(req,res,pathname){
    const frame=framing(req),limit=routeLimit(req.method,pathname);
    req.bodyLimit=limit;
    if(!frame.hasBody)return ()=>{};
    // Do not reuse a connection with a body that may have been refused before reading.
    res.setHeader('Connection','close');
    if(!['POST','PUT','PATCH','DELETE'].includes(req.method))throw problem(400,'unexpected_request_body');
    if(req.headers['content-encoding']&&String(req.headers['content-encoding']).toLowerCase().trim()!=='identity')throw problem(415,'unsupported_content_encoding');
    if(frame.length!==null&&frame.length>limit)throw problem(413,'request_body_too_large');
    const reservation=frame.length===null?limit:frame.length;
    if(count>=maxRequests||bytes+reservation>maxBytes)throw problem(503,'request_body_capacity_exceeded');
    count++;bytes+=reservation;
    const timer=setTimeout(()=>{
      if(req.readableEnded)return;
      req.bodyFailure=problem(408,'request_body_timeout');
      req.pause();
      if(!res.headersSent&&!res.destroyed){
        res.writeHead(408,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Connection':'close'});
        res.end(JSON.stringify({ok:false,error:req.bodyFailure.message}),()=>req.destroy());
      }else req.destroy();
    },limit>DEFAULT_LIMIT?largeTimeout:smallTimeout);
    timer.unref?.();
    let released=false;
    return ()=>{if(released)return;released=true;clearTimeout(timer);count--;bytes-=reservation;};
  }
  return {admit,usage:()=>({bytes,count})};
}
function readRawBody(req,limit=DEFAULT_LIMIT){
  return new Promise((resolve,reject)=>{
    const max=Math.min(limit,req.bodyLimit??limit);
    let size=0,chunks=[],settled=false;
    function cleanup(){req.removeListener('data',onData);req.removeListener('end',onEnd);req.removeListener('error',onError);req.removeListener('aborted',onAbort);req.removeListener('close',onAbort);}
    function done(err,value){if(settled)return;settled=true;cleanup();chunks=[];if(err){req.pause();reject(err);}else resolve(value);}
    function onData(chunk){size+=chunk.length;if(size>max){done(problem(413,'request_body_too_large'));return;}chunks.push(chunk);}
    function onEnd(){try{done(null,Buffer.concat(chunks,size).toString('utf8'));}catch(e){done(e);}}
    function onError(){done(req.bodyFailure||problem(400,'request_body_interrupted'));}
    function onAbort(){if(!req.readableEnded)onError();}
    try{
      if(req.bodyFailure)throw req.bodyFailure;
      const {length}=framing(req);
      if(length!==null&&length>max)throw problem(413,'request_body_too_large');
      if(req.aborted||req.destroyed&&!req.readableEnded)throw problem(400,'request_body_interrupted');
      if(req.readableEnded){done(null,'');return;}
      req.on('data',onData);req.once('end',onEnd);req.once('error',onError);req.once('aborted',onAbort);req.once('close',onAbort);
    }catch(e){done(e);}
  });
}
function parseBoundedJson(raw){
  // Bound nesting and structural work before JSON.parse. String contents,
  // including base64 media and escaped quotes, do not count as JSON structure.
  let depth=0,structure=0,quoted=false,escaped=false;
  for(let i=0;i<raw.length;i++){
    const c=raw.charCodeAt(i);
    if(quoted){if(escaped)escaped=false;else if(c===92)escaped=true;else if(c===34)quoted=false;continue;}
    if(c===34){quoted=true;continue;}
    if(c===123||c===91){depth++;structure++;if(depth>40)throw problem(400,'json_too_complex');}
    else if(c===125||c===93)depth--;
    else if(c===44||c===58)structure++;
    if(structure>100000)throw problem(400,'json_too_complex');
  }
  try{return raw?JSON.parse(raw):{};}catch{throw problem(400,'Invalid JSON');}
}
async function readJsonBody(req,limit=req.bodyLimit??DEFAULT_LIMIT){return parseBoundedJson(await readRawBody(req,limit));}
module.exports={routeLimit,createBodyGate,readRawBody,readJsonBody,parseBoundedJson};

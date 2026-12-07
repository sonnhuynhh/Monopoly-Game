// Dependency-free LAN/Internet room relay. The host runs the game simulation.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const rooms = new Map(), sessions = new Map();
const root = __dirname, port = Number(process.env.PORT || 8787);
function emit(s, msg) {
  if (s.stream && !s.stream.destroyed) s.stream.write(`data: ${JSON.stringify(msg)}\n\n`);
  else { s.queue.push(msg); if (s.queue.length > 150) s.queue.shift(); }
}
function drop(s) {
  if (!sessions.delete(s.token)) return;
  clearTimeout(s.grace);
  const r = rooms.get(s.code);
  if (r) {
    r.members.delete(s.id);
    if (s.role === 'host') {
      rooms.delete(s.code);
      for (const m of r.members.values()) { emit(m, {type:'host_disconnected'}); sessions.delete(m.token); if(m.stream)m.stream.end(); }
    } else emit(r.host, {type:'client_disconnected', peerId:s.id});
  }
  if(s.stream)s.stream.end();
}
function json(res, status, data) { res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(data)); }
const server = http.createServer(async (req,res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname.startsWith('/api/')) {
    // Disallow cross-origin writes; session tokens are never part of room codes.
    if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}` && req.headers.origin !== `https://${req.headers.host}`) return json(res,403,{error:'Nguồn kết nối không hợp lệ.'});
    if(u.pathname === '/api/health') return json(res,200,{relay:true,version:2});
    let body = {};
    if(req.method === 'POST') {
      try { let raw=''; for await(const chunk of req) {raw+=chunk; if(raw.length>180000)throw Error();} body=JSON.parse(raw||'{}'); }
      catch {return json(res,400,{error:'Dữ liệu không hợp lệ.'});}
    }
    if(u.pathname === '/api/connect' && req.method === 'POST') {
      const code = String(body.code||'').toUpperCase();
      if(!/^ZP-[A-Z0-9]{4,12}$/.test(code) || !['host','client'].includes(body.role))return json(res,400,{error:'Mã phòng không hợp lệ.'});
      let r = rooms.get(code);
      if(body.role==='host' && r)return json(res,409,{error:'Mã phòng đã được dùng. Hãy tạo phòng mới.'});
      if(body.role==='client' && !r)return json(res,404,{error:'Không tìm thấy phòng. Chủ phòng cần mở phòng chờ trên cùng máy chủ.'});
      if(body.role==='client' && r.started)return json(res,409,{error:'Ván đấu đã bắt đầu.'});
      if(body.role==='client' && r.members.size>=4)return json(res,409,{error:'Phòng đã đầy.'});
      const s={token:crypto.randomBytes(24).toString('hex'),id:crypto.randomUUID(),code,role:body.role,queue:[],stream:null,last:Date.now(),count:0};
      sessions.set(s.token,s);
      if(body.role==='host'){r={host:s,members:new Map(),started:false};rooms.set(code,r);}
      r.members.set(s.id,s);
      return json(res,200,{token:s.token,id:s.id});
    }
    const s = sessions.get(u.searchParams.get('token') || body.token);
    if(!s)return json(res,401,{error:'Phiên phòng đã đóng.'});
    s.last=Date.now();
    if(u.pathname==='/api/events' && req.method==='GET') {
      if(s.stream)s.stream.end(); clearTimeout(s.grace);
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
      res.write(': connected\n\n'); s.stream=res;
      for(const msg of s.queue)emit(s,msg); s.queue=[];
      req.on('close',()=>{if(s.stream===res){s.stream=null;s.grace=setTimeout(()=>drop(s),12000);}});
      return;
    }
    if(u.pathname==='/api/leave' && req.method==='POST'){drop(s);return json(res,200,{ok:true});}
    if(u.pathname==='/api/send' && req.method==='POST') {
      const r=rooms.get(s.code), msg=body.msg;
      if(!r || !msg || typeof msg.type!=='string')return json(res,400,{error:'Thông điệp không hợp lệ.'});
      if(Date.now()-s.window>1000){s.count=0;s.window=Date.now();} if(!s.window)s.window=Date.now();
      if(++s.count>90)return json(res,429,{error:'Quá nhiều thao tác.'});
      if(s.role==='host') {
        if(msg.type==='START_GAME')r.started=true;
        for(const m of r.members.values())if(m!==s && (!body.target || body.target===m.id))emit(m,msg);
      } else {
        const allowed=['JOIN_REQ','CLIENT_READY_TOGGLE','CLIENT_CHAR_CHANGE','CLIENT_COLOR_CHANGE','CLIENT_RANDOMIZE','CLIENT_ROLL','CLIENT_DECISION','CLIENT_SELECT'];
        if(!allowed.includes(msg.type))return json(res,403,{error:'Thao tác không được phép.'});
        emit(r.host,{...msg,_from:s.id});
      }
      return json(res,200,{ok:true});
    }
    return json(res,404,{error:'Không tìm thấy.'});
  }
  let name;
  try{name=decodeURIComponent(u.pathname);}catch{return res.writeHead(400).end();}
  const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(root+path.sep) || !['.html','.js','.css','.png','.ico'].includes(path.extname(file)))return res.writeHead(404).end();
  fs.readFile(file,(err,data)=>{if(err)return res.writeHead(404).end(); res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(data);});
});
setInterval(()=>{for(const s of sessions.values()){if(s.stream){s.stream.write(': ping\n\n');s.last=Date.now();}else if(Date.now()-s.last>60000)drop(s);}},15000).unref();
server.listen(port,'0.0.0.0',()=>{
  console.log(`Co Ty Phu: http://localhost:${port}`);
  for(const list of Object.values(os.networkInterfaces()))for(const n of list||[])if(n.family==='IPv4'&&!n.internal)console.log(`Cung Wi-Fi: http://${n.address}:${port}`);
});

// Chạy thử MIAO ASSESSMENT trên máy: node tools/assess-dev-server.js 3112  (PIN thử: test-pin; danh sách học viên giả)
const http=require('http'),fs=require('fs'),path=require('path'),port=+process.argv[2]||3112,root=path.join(__dirname,'..');
process.env.ASSESS_SCRIPT_URL='http://127.0.0.1:'+port+'/mock-script';
const api=require('../api/assess.js'),lab=require('../api/textlab.js'),types={'.json':'application/json','.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
http.createServer((q,s)=>{const u=new URL(q.url,'http://x');
  if(u.pathname==='/mock-script'&&q.method==='POST'){let b='';q.on('data',d=>b+=d);q.on('end',()=>{const d=JSON.parse(b);(global.__mails=global.__mails||[]).push(d);s.setHeader('Content-Type','application/json');s.end(JSON.stringify((d.pin!=='test-pin')?{ok:false,error:'PIN sai'}:/loi@/.test(d.to)?{ok:false,error:'Địa chỉ không nhận thư'}:{ok:true,left:99}))});return}
  if(u.pathname==='/mock-script'){s.setHeader('Content-Type','application/json');if(u.searchParams.get('action')==='login')return s.end(JSON.stringify(/^Học Viên/.test(u.searchParams.get('student'))?{ok:true,student:u.searchParams.get('student'),cls:'TEST.01',allowed:22}:{ok:false,error:'Không thấy tên'}));return s.end(JSON.stringify(u.searchParams.get('pin')==='test-pin'?{ok:true,students:['An','Bình','Chi','Dũng'].map(n=>({student:'Học Viên '+n,cls:'TEST.01',status:'',inRoster:true})).concat({student:'Đã Nghỉ',cls:'TEST.01',status:'Nghỉ'})}:{ok:false}))}
  if(u.pathname==='/api/auth'){let b='';q.on('data',d=>b+=d);q.on('end',()=>{q.body=b;require('../api/auth.js')(q,s)});return}
  if(u.pathname==='/api/reflect'){if(q.method==='GET')return require('../api/reflect.js')(q,s);let b='';q.on('data',d=>b+=d);q.on('end',()=>{q.body=b;require('../api/reflect.js')(q,s)});return}
  if(u.pathname==='/api/float')return require('../api/float.js')(q,s);
  if(u.pathname==='/api/audio-run')return require('../api/audio-run.js')(q,s);
  if(u.pathname==='/api/assess'||u.pathname==='/api/textlab'){let b='';q.on('data',d=>b+=d);q.on('end',()=>{q.body=b;(u.pathname==='/api/textlab'?lab:api)(q,s)});return}
  let p=path.join(root,decodeURIComponent(u.pathname));if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');
  if(!p.startsWith(root)||!fs.existsSync(p)){s.statusCode=404;return s.end('404')}
  s.setHeader('Content-Type',types[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(s)}).listen(port,()=>console.log('assess dev '+port));

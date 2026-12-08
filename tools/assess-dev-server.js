// Chạy thử MIAO ASSESSMENT trên máy: node tools/assess-dev-server.js 3112  (PIN thử: test-pin; danh sách học viên giả)
const http=require('http'),fs=require('fs'),path=require('path'),port=+process.argv[2]||3112,root=path.join(__dirname,'..');
process.env.ASSESS_SCRIPT_URL='http://127.0.0.1:'+port+'/mock-script';
const api=require('../api/assess.js'),types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
http.createServer((q,s)=>{const u=new URL(q.url,'http://x');
  if(u.pathname==='/mock-script'){s.setHeader('Content-Type','application/json');return s.end(JSON.stringify(u.searchParams.get('pin')==='test-pin'?{ok:true,students:['An','Bình','Chi','Dũng'].map(n=>({student:'Học Viên '+n,cls:'TEST.01',status:'',inRoster:true})).concat({student:'Đã Nghỉ',cls:'TEST.01',status:'Nghỉ'})}:{ok:false}))}
  if(u.pathname==='/api/assess'){let b='';q.on('data',d=>b+=d);q.on('end',()=>{q.body=b;api(q,s)});return}
  let p=path.join(root,decodeURIComponent(u.pathname));if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');
  if(!p.startsWith(root)||!fs.existsSync(p)){s.statusCode=404;return s.end('404')}
  s.setHeader('Content-Type',types[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(s)}).listen(port,()=>console.log('assess dev '+port));

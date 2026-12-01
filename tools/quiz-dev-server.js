// Chạy thử trên máy: node tools/quiz-dev-server.js [port]  (API dùng bộ nhớ tạm hoặc Redis nếu có biến môi trường)
const http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),api=require('../api/quiz.js');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2','.json':'application/json'};
http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x');
  if(u.pathname==='/api/quiz'){let b='';req.on('data',d=>b+=d);req.on('end',()=>{req.body=b;api(req,res)});return}
  let p=path.join(root,decodeURIComponent(u.pathname));if(p.endsWith('/')||(fs.existsSync(p)&&fs.statSync(p).isDirectory()))p=path.join(p,'index.html');
  if(!p.startsWith(root)||!fs.existsSync(p)){res.statusCode=404;return res.end('404')}
  res.setHeader('Content-Type',types[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(res);
}).listen(+process.argv[2]||3111,()=>console.log('quiz dev server up'));

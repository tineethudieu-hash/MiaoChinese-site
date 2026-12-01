// Giả lập Upstash Redis REST (/pipeline) để thử đường Redis của api/quiz.js khi không có Redis thật.
const http=require('http');const api=require('../api/quiz.js');
http.createServer((q,s)=>{let b='';q.on('data',d=>b+=d);q.on('end',()=>{
  if(q.headers.authorization!=='Bearer test-token'){s.statusCode=401;return s.end('{"error":"auth"}')}
  const out=JSON.parse(b).map(c=>{try{return{result:api._memCmd(c)}}catch(e){return{error:e.message}}});
  s.setHeader('Content-Type','application/json');s.end(JSON.stringify(out))})}).listen(+process.argv[2]||3222,()=>console.log('mock upstash up'));

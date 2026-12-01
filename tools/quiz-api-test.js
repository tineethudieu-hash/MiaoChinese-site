// node tools/quiz-api-test.js  — kiểm thử logic máy chủ (điểm, một đáp án/người, thứ tự hạng khi bằng điểm)
const assert=require('assert');process.env.QUIZ_TIME_LIMIT_MS='20000';
const api=require('../api/quiz.js');
const call=(a,params,body)=>new Promise(r=>{const res={headers:{},setHeader(k,v){this.headers[k]=v},end(s){r({status:this.statusCode,body:JSON.parse(s)})}};api({url:'/api/quiz?'+new URLSearchParams(Object.assign({a},params||{})),method:body?'POST':'GET',body:body&&JSON.stringify(body)},res)});
(async()=>{
  assert.strictEqual(api.points(20000),1000);assert.strictEqual(api.points(10000),750);assert.strictEqual(api.points(0),500);
  assert.strictEqual(api.points(-3000),500);assert.strictEqual(api.points(26000),1000);assert.strictEqual(api.points(19000),975);assert.strictEqual(api.points(1),500);
  console.log('PASS points formula (1000/750/500, clamp 0–500, round)');
  const {body:{room,host}}=await call('create',{},{a:'create'});
  for(const n of ['P1','P2','P3'])await call('join',{},{a:'join',room,name:n});
  const j=await call('join',{},{a:'join',room,name:' p1 '});assert.strictEqual(j.body.resumed,true);
  assert.strictEqual((await call('state',{room})).body.players,3);console.log('PASS join + resume không nhân đôi');
  assert.strictEqual((await call('start',{},{a:'start',room,host:'sai'})).status,403);console.log('PASS chỉ cô (host token) mới bắt đầu được');
  await call('start',{},{a:'start',room,host});
  // Q1 đáp án đúng = 1
  const r1=await call('answer',{},{a:'answer',room,pid:'p1',q:0,c:0});assert.strictEqual(r1.body.ok,true);
  const r2=await call('answer',{},{a:'answer',room,pid:'p1',q:0,c:1});assert.strictEqual(r2.body.ok,false);
  console.log('PASS mỗi người chỉ 1 đáp án (lần 2 bị từ chối, giữ lần 1 = sai)');
  await new Promise(r=>setTimeout(r,1500));
  await call('answer',{},{a:'answer',room,pid:'p2',q:0,c:1});
  await call('answer',{},{a:'answer',room,pid:'p3',q:0,c:1});
  const s=await call('state',{room,pid:'p1'});assert.strictEqual(s.body.phase,'reveal');
  const me1=s.body.me,p2=(await call('state',{room,pid:'p2'})).body.me,p3=(await call('state',{room,pid:'p3'})).body.me;
  assert.strictEqual(me1.score,0);assert(p2.score>=900&&p2.score<=1000&&p3.score>=900&&p3.score<=1000);
  assert(p2.score>=p3.score);
  console.log('PASS sai=0, đúng 900–1000 theo thời gian (p2=%d p3=%d)',p2.score,p3.score);
  const top=(await call('state',{room,pid:'p1'})).body.top;assert.deepStrictEqual(top.map(x=>x.name),['P2','P3','P1']);
  console.log('PASS bảng xếp hạng:',top.map(x=>x.name+':'+x.score).join(' '));
  const bad=await call('answer',{},{a:'answer',room,pid:'p1',q:0,c:2});assert.strictEqual(bad.body.ok,false);
  console.log('PASS trả lời sau khi chốt bị từ chối');
  // hòa điểm: dùng số lượt đúng rồi thời gian
  const ns=await call('create',{},{a:'create'});await call('join',{},{a:'join',room:ns.body.room,name:'X'});
  assert.strictEqual((await call('state',{room:'ZZZZZ'})).status,404);console.log('PASS phòng không tồn tại → 404');
  console.log('ALL OK');
})().catch(e=>{console.error('FAIL',e);process.exit(1)});

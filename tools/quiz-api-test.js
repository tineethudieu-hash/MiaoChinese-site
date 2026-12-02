// node tools/quiz-api-test.js — kiểm thử logic máy chủ: điểm, một đáp án/người, xếp hạng, rút 15 câu theo bài + Level
const assert=require('assert');process.env.QUIZ_TIME_LIMIT_MS='20000';
const api=require('../api/quiz.js'),BANK=require('../api/_quizbank.js');
const call=(a,params,body)=>new Promise(r=>{const res={headers:{},setHeader(k,v){this.headers[k]=v},end(s){r({status:this.statusCode,body:JSON.parse(s)})}};api({url:'/api/quiz?'+new URLSearchParams(Object.assign({a},params||{})),method:body?'POST':'GET',body:body&&JSON.stringify(body)},res)});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  assert.strictEqual(api.points(20000),1000);assert.strictEqual(api.points(10000),750);assert.strictEqual(api.points(0),500);
  assert.strictEqual(api.points(-3000),500);assert.strictEqual(api.points(26000),1000);assert.strictEqual(api.points(19000),975);
  console.log('PASS công thức điểm 500 + làm tròn(500×giây còn lại/20), kẹp 0–500');
  // ngân hàng: mỗi câu 4 đáp án khác nhau, 1 đáp án đúng
  let nq=0;for(const b in BANK)for(const q of BANK[b].qs){nq++;assert.strictEqual(q.o.length,4,b+q.p);assert.strictEqual(new Set(q.o).size,4,b+q.p);assert(q.a>=0&&q.a<4)}
  console.log('PASS ngân hàng',Object.keys(BANK).length,'bài,',nq,'câu, mỗi câu 4 đáp án khác nhau, 1 đáp án đúng');
  const ls=(await call('lessons')).body.lessons;assert(ls.find(l=>l.b===23&&l.level===2&&l.n>=15));
  // Level sai → không mở phòng; bài không có → 404
  assert.strictEqual((await call('create',{},{a:'create',b:23,lv:1})).status,409);
  assert.strictEqual((await call('create',{},{a:'create',b:8,lv:1})).status,404);
  console.log('PASS Level không có câu → báo rõ, không mở phòng; bài không tồn tại → 404');
  // rút đúng 15 câu, không trùng, đúng bài
  const r1=await call('create',{},{a:'create',b:23,lv:2}),r2=await call('create',{},{a:'create',b:23,lv:2});
  assert.strictEqual(r1.body.total,15);
  const seq=async(rm)=>{const out=[];const {body:{host}}={body:rm};return out};
  // bộ câu cố định cho cả phòng: đọc qua state ở từng câu
  const room=r1.body.room,host=r1.body.host;
  for(const n of ['An','Bình'])await call('join',{},{a:'join',room,name:n});
  await call('start',{},{a:'start',room,host});
  const seen=new Set(),firstOpts=[];
  for(let i=0;i<15;i++){
    const s=(await call('state',{room,pid:'an'})).body;assert.strictEqual(s.q,i);assert.strictEqual(s.total,15);assert.strictEqual(s.phase,'question');
    const key=s.question.p+'|'+s.question.o.join('/');assert(!seen.has(key),'trùng câu');seen.add(key);
    const s2=(await call('state',{room,pid:'bình'})).body;assert.deepStrictEqual(s2.question,s.question);   // mọi HS cùng bộ câu, cùng thứ tự đáp án
    // tìm đáp án đúng bằng cách thử: An chọn A..D? (chỉ test điểm) → An chọn câu đúng nhờ ngân hàng
    const Q=Object.values(BANK['23'].qs).find(x=>x.p===s.question.p&&[...x.o].sort().join()===[...s.question.o].sort().join());
    assert(Q,'câu không thuộc Bài 23');
    const ci=s.question.o.indexOf(Q.o[Q.a]);
    await call('answer',{},{a:'answer',room,pid:'an',q:i,c:ci});
    await call('answer',{},{a:'answer',room,pid:'bình',q:i,c:(ci+1)%4});
    const rv=(await call('state',{room,pid:'an'})).body;assert.strictEqual(rv.phase,'reveal');assert.strictEqual(rv.reveal.correct,ci);
    await call('next',{},{a:'next',room,host});
  }
  const fin=(await call('state',{room,pid:'an'})).body;assert.strictEqual(fin.phase,'final');
  assert.strictEqual(fin.me.correct,15);assert(fin.me.score>=15*900&&fin.me.score<=15*1000,fin.me.score);
  const fb=(await call('state',{room,pid:'bình'})).body;assert.strictEqual(fb.me.score,0);
  console.log('PASS 1 lượt Bài 23 Level 2: đúng 15 câu không trùng, cùng bộ câu cho mọi HS, đáp án đúng khớp, tổng điểm An=%d, Bình=0',fin.me.score);
  const k=async(rm)=>{await call('join',{},{a:'join',room:rm.room,name:'x'});await call('start',{},{a:'start',room:rm.room,host:rm.host});return (await call('state',{room:rm.room})).body.question.p};
  // phòng mới → rút lại
  const a=[];for(let i=0;i<6;i++){const rm=(await call('create',{},{a:'create',b:23,lv:2})).body;a.push(await k(rm))}
  assert(new Set(a).size>1);console.log('PASS tạo phòng mới → rút lại câu (câu đầu các phòng khác nhau:',new Set(a).size,'/6)');
  // ít hơn 15 câu → dùng hết, không lặp
  BANK['99']={level:1,title:'thử',qs:BANK['23'].qs.slice(0,4)};
  const sm=(await call('create',{},{a:'create',b:99,lv:1})).body;assert.strictEqual(sm.total,4);assert.strictEqual(sm.avail,4);
  console.log('PASS ngân hàng 4 câu → lượt chơi 4 câu, không lặp để đủ 15');delete BANK['99'];
  // một đáp án / người, điểm nhanh > chậm, sai = 0
  const rm=(await call('create',{},{a:'create',b:23,lv:2})).body;
  for(const n of ['P1','P2','P3'])await call('join',{},{a:'join',room:rm.room,name:n});
  await call('start',{},{a:'start',room:rm.room,host:rm.host});
  const q0=(await call('state',{room:rm.room})).body.question;const Q0=BANK['23'].qs.find(x=>x.p===q0.p&&[...x.o].sort().join()===[...q0.o].sort().join());const good=q0.o.indexOf(Q0.o[Q0.a]);
  assert.strictEqual((await call('answer',{},{a:'answer',room:rm.room,pid:'p1',q:0,c:(good+1)%4})).body.ok,true);
  assert.strictEqual((await call('answer',{},{a:'answer',room:rm.room,pid:'p1',q:0,c:good})).body.ok,false);
  await sleep(1500);await call('answer',{},{a:'answer',room:rm.room,pid:'p2',q:0,c:good});await sleep(1500);await call('answer',{},{a:'answer',room:rm.room,pid:'p3',q:0,c:good});
  const st=(id)=>call('state',{room:rm.room,pid:id}).then(r=>r.body.me);
  const [m1,m2,m3]=[await st('p1'),await st('p2'),await st('p3')];
  assert.strictEqual(m1.score,0);assert(m2.score>m3.score&&m3.score>=900);
  console.log('PASS mỗi người 1 đáp án (lần 2 bị từ chối), sai = 0, nhanh hơn điểm cao hơn (%d > %d)',m2.score,m3.score);
  assert.strictEqual((await call('state',{room:'ZZZZZ'})).status,404);
  console.log('ALL OK');
})().catch(e=>{console.error('FAIL',e);process.exit(1)});

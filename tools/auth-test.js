// node tools/auth-test.js — MIAO TEACHER HUB: kích hoạt Super Admin, đăng nhập một lần cho mọi module, phân quyền ở máy chủ, đổi / khôi phục mật khẩu
const assert=require('assert');let mails=[];
global.fetch=async(u,o)=>{u=String(u);if(o&&o.method==='POST'&&u.includes('script.google')){const d=JSON.parse(o.body);mails.push(d);return{text:async()=>JSON.stringify(d.pin==='1234'?{ok:true}:{ok:false,error:'PIN sai'})}}
  if(u.includes('action=login')){const s=new URL(u).searchParams.get('student');return{json:async()=>s==='An'?{ok:true,student:'An',cls:'T1',allowed:22}:{ok:false}}}
  if(u.includes('generativelanguage'))return{ok:false,status:500,json:async()=>({})};
  return{json:async()=>u.includes('pin=1234')?{ok:true,students:[{student:'An',cls:'T1',group:'Người lớn',inRoster:true,lessons:[]}]}:{ok:false,error:'PIN sai'}}};
const as=require('../api/assess.js'),au=require('../api/auth.js'),rf=require('../api/reflect.js'),tl=require('../api/textlab.js'),fl=require('../api/float.js'),R=as.lib.R;let n=0;
const run=(h,b)=>new Promise(r=>{const res={h:{},setHeader(k,v){this.h[k]=v},end(x){r({s:this.statusCode,...JSON.parse(x)})}};h({method:'POST',body:b,headers:{'x-real-ip':'1.1.1.'+(n%250)}},res)});
const A=(a,b)=>run(au,{a,...b}),is=async(m,f)=>{await f();n++;console.log('✓',m)};
const mods=async tk=>[(await run(as,{a:'t.home',tk})).s,(await run(rf,{a:'t.list',tk})).s,(await run(rf,{a:'t.reviews',tk})).s,(await run(tl,{a:'t.dash',tk})).s,(await run(fl,{a:'list',tk})).s];
(async()=>{let tk;
await is('Trước khi kích hoạt: trang cũ vẫn dùng PIN; kích hoạt cần đúng PIN báo cáo và mật khẩu mạnh; sao lưu trước khi chuyển',async()=>{assert.equal((await A('state')).activated,false);const old=(await run(as,{a:'tlogin',pin:'1234'})).token;assert(old);
  await R(['HSET','as:sessions','s1',JSON.stringify({id:'s1',title:'Thi'})],['HSET','rf:camps','c1',JSON.stringify({id:'c1',title:'Đợt',secs:[],pids:[]})]);
  assert.equal((await A('activate',{pin:'x',u:'tinee',p:'MatKhau2026'})).s,403);assert.equal((await A('activate',{pin:'1234',u:'tinee',p:'ngan1'})).s,400);assert.equal((await A('activate',{pin:'1234',u:'Tí',p:'MatKhau2026x'})).s,400);
  const r=await A('activate',{pin:'1234',u:'Tinee',p:'MatKhau2026x',name:'Tinee Nguyễn / Cô Diệu',email:'tinee@x.vn'});assert(r.tk&&r.user.role==='owner'&&r.user.u==='tinee'&&r.backup['as:sessions']===1&&r.backup['rf:camps']===1);tk=r.tk;
  const raw=JSON.stringify([...global.__asMem.entries()].filter(([k])=>k.startsWith('ac:')).map(([k,v])=>[k,v instanceof Map?[...v.values()]:v]));assert(!raw.includes('MatKhau2026x')&&!raw.includes('"1234"'),'không lưu mật khẩu / PIN văn bản thuần');
  assert.equal((await A('activate',{pin:'1234',u:'khac',p:'MatKhau2026x'})).s,409,'chỉ kích hoạt một lần');assert.equal((await run(as,{a:'tlogin',pin:'1234'})).s,410,'PIN riêng không còn dùng để vào');assert.deepEqual(await mods(old),[200,200,200,200,200],'phiên PIN cũ còn hạn vẫn chạy');
  assert.equal((await A('state')).activated,true)});
await is('Đăng nhập một lần: cùng một phiên vào được Assessment, Reflection, Stories, Audio Manager / Text Lab, game; không cần PIN',async()=>{assert.deepEqual(await mods(tk),[200,200,200,200,200]);const me=await A('me',{tk});assert(me.user.name==='Tinee Nguyễn / Cô Diệu'&&me.user.perms.length===7&&me.mail);
  const rep=await A('report',{tk});assert(rep.ok&&rep.students.length===1);const l=await A('lessons',{tk});assert(l.lessons.length>10);
  const r=await A('login',{u:'TINEE',p:'MatKhau2026x',long:1});assert(r.tk&&r.exp-Date.now()>29*86400e3)});
await is('Sai mật khẩu bị chặn và giới hạn số lần; học viên và người lạ không vào được dữ liệu quản trị',async()=>{assert.equal((await A('login',{u:'tinee',p:'sai'})).s,403);let s;for(let i=0;i<9;i++)s=(await A('login',{u:'tinee',p:'sai'+i})).s;assert.equal(s,429);await R(['DEL','ac:fail:u:tinee']);
  const st=(await run(rf,{a:'login',s:'An',c:'T1'})).k;for(const x of [st,'0'.repeat(48),'',undefined])assert.deepEqual(await mods(x),[401,401,401,401,401]);assert.equal((await A('users',{tk:st})).s,401)});
await is('Phân quyền: giáo viên chỉ dùng module được cấp; khoá tài khoản thì phiên mất hiệu lực; chỉ Super Admin quản lý tài khoản',async()=>{assert.equal((await A('userSave',{tk,u:'co.lan',p:'yeu',perms:['reflect']})).s,400);await A('userSave',{tk,u:'co.lan',name:'Cô Lan',p:'TamThoi12345',perms:['reflect','bogus']});
  const t2=(await A('login',{u:'co.lan',p:'TamThoi12345'})).tk;assert.deepEqual(await mods(t2),[403,200,403,403,403]);assert.deepEqual((await A('me',{tk:t2})).user.perms,['reflect']);assert.equal((await A('users',{tk:t2})).s,403);assert.equal((await A('report',{tk:t2})).s,403);assert.equal((await A('pin',{tk:t2,pin:'1234'})).s,403);
  await A('userSave',{tk,u:'co.lan',name:'Cô Lan',perms:['reflect','stories']});assert.deepEqual(await mods(t2),[403,200,200,403,403]);assert.equal((await A('userSave',{tk,u:'tinee',perms:[]})).s,409);
  await A('userSave',{tk,u:'co.lan',name:'Cô Lan',perms:['reflect'],off:true});assert.deepEqual(await mods(t2),[401,401,401,401,401]);assert.equal((await A('login',{u:'co.lan',p:'TamThoi12345'})).s,403);assert.equal((await A('users',{tk})).users.length,2)});
await is('Đổi mật khẩu; đăng xuất thu hồi phiên ở máy chủ',async()=>{assert.equal((await A('password',{tk,old:'sai',p:'MatKhauMoi2027'})).s,403);await A('password',{tk,old:'MatKhau2026x',p:'MatKhauMoi2027'});assert.equal((await A('login',{u:'tinee',p:'MatKhau2026x'})).s,403);
  const t3=(await A('login',{u:'tinee',p:'MatKhauMoi2027'})).tk;await A('logout',{tk:t3});assert.deepEqual(await mods(t3),[401,401,401,401,401])});
await is('Quên mật khẩu: link qua email dùng một lần, 30 phút, không lộ tài khoản có tồn tại; hoặc xác minh bằng PIN báo cáo',async()=>{mails=[];assert((await A('forgot',{u:'khongco'})).ok);assert.equal(mails.length,0);await A('forgot',{u:'tinee'});assert(mails.length===1&&mails[0].to==='tinee@x.vn');const t=mails[0].html.match(/reset=([0-9a-f]+)/)[1];
  assert.equal((await A('reset',{t,p:'ngan'})).s,400);const r=await A('reset',{t,p:'DatLai2028abc'});assert(r.tk);assert.equal((await A('reset',{t,p:'DatLai2028abc'})).s,410);assert((await A('login',{u:'tinee',p:'DatLai2028abc'})).tk);
  assert.equal((await A('resetPin',{pin:'sai',p:'BangPin2029x'})).s,403);const q=await A('resetPin',{pin:'1234',p:'BangPin2029x'});assert(q.tk&&q.u==='tinee');assert((await A('login',{u:'tinee',p:'BangPin2029x'})).tk)});
await is('Dữ liệu cũ không đổi sau khi chuyển; email kết quả vẫn dùng PIN đã mã hoá',async()=>{assert.equal(JSON.parse(global.__asMem.get('as:sessions').get('s1')).title,'Thi');const k=[...global.__asMem.keys()].find(x=>x.startsWith('ac:backup:'));assert(k&&JSON.parse(global.__asMem.get(k))['as:sessions'].s1);
  const t=(await A('login',{u:'tinee',p:'BangPin2029x'})).tk;assert.equal(as.lib.unsealPin(global.__asMem.get('as:tk:'+t)),'1234')});
console.log(n+' nhóm kiểm thử đạt');
})().catch(e=>{console.error(e);process.exit(1)});

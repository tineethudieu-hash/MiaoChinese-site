/* MIAO FLOAT – 连词成句. Ngân hàng câu: /api/float (tự lấy từ bài học). Danh sách lớp, chia đội: team-mode.js. Âm thanh: quiz/sfx.js. Giọng đọc: assets/miao-audio.js (qua speechSynthesis).
   Trình chiếu dùng lớp phủ CSS, không gọi chế độ toàn màn hình của trình duyệt, để TV không bị đen khi Screen Mirroring. */
(function(){
'use strict';
var SCRIPT_URL='https://script.google.com/macros/s/AKfycbxBd1PLGjQsQLbFWhf8cOatvqfm14HnUqXMX8qf0cckuWYq6h8EcBaIo2Yt0CU-kXI6rg/exec';
var CFG_KEY='miaochinese_float_v1',TEAM=[['Rồng','🐲','#C62828'],['Hổ','🐯','#C25E00'],['Gấu trúc','🐼','#1F57C3'],['Cáo','🦊','#1B7A33']];
var COLORS=['#FFD9D2','#FFE3B8','#FFF3A8','#D8F2C4','#C6F0E4','#CBE6FF','#DAD9FF','#F3D3F5','#FFD3E4','#E6E0CF','#D3EEF5','#EBF0B4'];
var DIFF={all:['Tất cả',3,12],easy:['Dễ 简单 (3–5 thẻ)',3,5],normal:['Vừa 普通 (5–7 thẻ)',5,7],hard:['Thử thách 挑战 (7–12 thẻ)',7,12]},SPEED={0:'Đứng yên',1:'Chậm',2:'Vừa',3:'Nhanh'},VEL=[0,.035,.065,.11];
var $=function(id){return document.getElementById(id)},app=$('app'),arena=$('arena');
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=a[i];a[i]=a[j];a[j]=t}return a}
function ls(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}}
function han(s){return String(s||'').replace(/[^一-鿿0-9A-Za-z]/g,'')}
function vn(n){return Number(n).toLocaleString('vi-VN')}

/* ---------- dữ liệu, quyền ---------- */
var BANK={q:[],lessons:[]},auth={st:'load',teacher:false,pin:'',student:null,allowed:0},tk='',ADM=null,err='';
var C=Object.assign({mode:'team',count:15,time:30,score:'std',diff:'all',speed:2,py:'auto',hint:false,extra:0,freezeClock:false,order:'rand',per:1,names:['','','','']},ls(CFG_KEY)||{}),sel={},topic='',only=null;
var url=/[?&]lesson=(\d+)/.exec(location.search),urlL=url?+url[1]:0;
function api(p){return fetch(SCRIPT_URL+'?'+new URLSearchParams(p)).then(function(r){return r.json()})}
function can(b){return auth.teacher||(auth.student&&b<=auth.allowed)}
function lessons(){return BANK.lessons.filter(function(l){return can(l.b)&&BANK.q.some(function(q){return q.b===l.b})})}
var TM=TeamMode.create({api:api,lite:function(){return C.mode},getAuth:function(){return auth},getPin:function(){return auth.pin},myClass:function(){return auth.student&&auth.student.c},
  onTeacher:function(pin){if(!auth.teacher){auth.teacher=true;auth.pin=pin;pick0();setup()}},
  onClass:function(c,a){if(!urlL&&a&&!only){var L=lessons().filter(function(l){return l.b<=a});if(L.length){sel={};sel[L[L.length-1].b]=1;drawPick()}}},refresh:function(){startBtn()}});
function pick0(){var L=lessons();if(Object.keys(sel).some(function(b){return can(+b)}))return;sel={};if(!L.length)return;var l=L.find(function(x){return x.b===urlL});sel[(l||L[L.length-1]).b]=1}
function boot(){
  var s=ls('miaochinese_hub_student_v1');if(!s||!s.s||!s.c)s=null;
  var a=s?api({action:'login',student:s.s,cls:s.c}).then(function(r){if(r&&r.ok){auth.student=s;auth.allowed=+r.allowed||0}},function(){}):Promise.resolve();
  Promise.all([fetch('/api/float').then(function(r){return r.json()}).then(function(j){BANK=j},function(){err='Chưa tải được ngân hàng câu. Kiểm tra mạng rồi tải lại trang.'}),a]).then(function(){auth.st='ok';if(auth.student&&!auth.teacher&&!ls(CFG_KEY))C.mode='practice';pick0();setup()});
}
function login(){var pin=$('pin').value.trim();$('pe').textContent='Đang kiểm tra…';api({action:'report',pin:pin}).then(function(r){if(r&&r.ok){auth.teacher=true;auth.pin=pin;pick0();setup()}else $('pe').textContent=(r&&r.error)||'PIN chưa đúng.'},function(){$('pe').textContent='Không kết nối được máy chủ.'})}

/* ---------- cài đặt ---------- */
function base(){return only||BANK.q.filter(function(q){return sel[q.b]&&can(q.b)})}
function pool(){var d=DIFF[C.diff],p=base();return only?p:p.filter(function(q){return q.w.length>=d[1]&&q.w.length<=d[2]&&(!topic||q.g.indexOf(topic)>=0)})}
function chips(k,o,num){return '<div class="chips">'+Object.keys(o).map(function(v){return '<button class="chip'+(String(C[k])===v?' on':'')+'" data-k="'+k+'" data-v="'+v+'">'+(Array.isArray(o[v])?o[v][0]:o[v])+'</button>'}).join('')+(num?'<input class="in" type="number" inputmode="numeric" data-n="'+k+'" min="'+num[0]+'" max="'+num[1]+'" value="'+C[k]+'" style="width:90px" aria-label="Tùy chỉnh">':'')+'</div>'}
function setup(){
  ls(CFG_KEY,C);$('play').classList.add('hide');app.classList.remove('hide');document.body.style.overflow='';
  if(auth.st==='load'){app.innerHTML='<div class="card">Đang tải…</div>';return}
  if(err){app.innerHTML='<div class="card warn">'+err+'</div>';return}
  var gate=auth.teacher?'':'<div class="card"><h2>'+(auth.student?esc(auth.student.s)+' · Lớp '+esc(auth.student.c)+' · đã mở tới Bài '+auth.allowed:'Cô nhập PIN để mở game cho lớp')+'</h2><div class="chips"><input class="in" id="pin" type="password" inputmode="numeric" placeholder="PIN giáo viên" autocomplete="off"><button class="btn y" data-a="pin">Giáo viên vào</button>'+(auth.student?'':'<a class="btn" href="../index.html">Học viên đăng nhập</a>')+'<span id="pe" class="warn"></span></div></div>';
  if(!auth.teacher&&!auth.student){app.innerHTML=gate;return}
  if(!auth.teacher&&C.mode!=='practice')C.mode='practice';
  var L=lessons(),lv=[1,2,3].filter(function(v){return L.some(function(l){return l.level===v})});
  app.innerHTML=gate+(auth.teacher?'<div class="card"><h2>Chế độ chơi</h2>'+chips('mode',{team:'Thi đấu theo đội (cả lớp nhìn TV)',solo:'Thi đấu cá nhân',practice:'Tự luyện'})+'</div>':'')+
  '<div class="card" id="pick"></div>'+
  (C.mode!=='practice'?'<div class="card"><h2>Học sinh có mặt</h2>'+TM.panelHtml()+(C.mode==='team'?'<div class="row"><label>Tên đội (có thể để trống)</label><div class="chips">'+TEAM.map(function(t,i){return '<input class="in" data-tn="'+i+'" maxlength="14" placeholder="'+t[1]+' '+t[0]+'" value="'+esc(C.names[i])+'" style="width:150px">'}).join('')+'</div></div>':'<div class="opts"><div class="row"><label>Chọn học sinh</label>'+chips('order',{rand:'Ngẫu nhiên',seq:'Theo thứ tự'})+'</div><div class="row"><label>Số bạn thi mỗi câu</label>'+chips('per',{1:'1 bạn',2:'2 bạn'})+'</div></div>')+'</div>':'')+
  '<div class="card"><h2>Cách chơi</h2><div class="opts"><div class="row"><label>Số câu</label>'+chips('count',{10:'10',15:'15',20:'20'},[1,60])+'</div><div class="row"><label>Độ khó</label>'+chips('diff',DIFF)+'</div>'+
  (C.mode!=='practice'?'<div class="row"><label>Thời gian mỗi câu (giây)</label>'+chips('time',{15:'15',20:'20',30:'30',45:'45',60:'60'},[5,300])+'</div><div class="row"><label>Tính điểm</label>'+chips('score',{std:'Đúng +100',speed:'+100 và thưởng nhanh tới 50'})+'</div>':'')+
  '<div class="row"><label>Tốc độ thẻ</label>'+chips('speed',SPEED)+'</div><div class="row"><label>Pinyin</label>'+chips('py',{auto:'Tự động',on:'Hiện',off:'Ẩn'})+'<div class="note">Tự động: luôn hiện, riêng mức Thử thách thì ẩn.</div></div><div class="row"><label>Từ gây nhiễu (chỉ ở mức Thử thách)</label>'+chips('extra',{0:'Không',1:'1 từ',2:'2 từ'})+'</div>'+
  (C.mode!=='practice'?'<div class="row"><label>Khi bấm Đóng băng</label>'+chips('freezeClock',{false:'Chỉ dừng thẻ',true:'Dừng cả đồng hồ'})+'</div>':'')+'</div></div>'+
  '<div class="chips" style="justify-content:center;margin-bottom:14px"><button class="btn y big" data-a="start" id="go">Bắt đầu</button>'+(auth.teacher?'<button class="btn" data-a="bank">Ngân hàng câu</button>':'')+'</div><p class="note" id="why" style="text-align:center"></p>';
  drawPick();if(C.mode!=='practice')TM.mount($('tmPanel'));startBtn();
}
function drawPick(){
  var el=$('pick');if(!el)return;var L=lessons(),lv=[1,2,3].filter(function(v){return L.some(function(l){return l.level===v})}),T={};base().forEach(function(q){q.g.forEach(function(g){T[g]=(T[g]||0)+1})});if(topic&&!T[topic])topic='';
  if(only){el.innerHTML='<h2>Chơi lại '+only.length+' câu cần ôn</h2><button class="btn" data-a="clearonly">Chọn bài khác</button>';return}
  var op=function(d){return L.map(function(l){return '<option value="'+l.b+'"'+(l.b===d?' selected':'')+'>Bài '+l.b+'</option>'}).join('')},S=Object.keys(sel).map(Number);
  el.innerHTML='<h2>Chọn bài</h2><div class="les">'+L.map(function(l){return '<button class="chip'+(sel[l.b]?' on':'')+'" data-les="'+l.b+'">Bài '+l.b+' <small>· '+BANK.q.filter(function(q){return q.b===l.b}).length+' câu</small></button>'}).join('')+'</div><br><div class="chips"><span>Từ</span><select class="in" id="rf">'+op(Math.min.apply(0,S))+'</select><span>đến</span><select class="in" id="rt">'+op(Math.max.apply(0,S))+'</select><button class="chip" data-a="range">Chọn khoảng bài</button>'+lv.map(function(v){return '<button class="chip" data-lv="'+v+'">Toàn bộ Level '+v+'</button>'}).join('')+'</div><br><label class="lab">Chủ điểm ngữ pháp</label><select class="in" id="tp"><option value="">Tất cả chủ điểm</option>'+Object.keys(T).sort().map(function(g){return '<option'+(g===topic?' selected':'')+' value="'+esc(g)+'">'+esc(g)+' ('+T[g]+')</option>'}).join('')+'</select>';
}
function startBtn(){
  var b=$('go'),w=$('why');if(!b)return;var n=pool().length,s=TM.state(),c=C.mode==='team'?TM.canStart():C.mode==='solo'?(s.sel.length>=2?{ok:1}:{ok:0,why:'Chọn ít nhất 2 học sinh.'}):{ok:1};
  b.disabled=!n||!c.ok;w.className='note'+(b.disabled?' warn':'');w.textContent=!n?'Chưa có câu phù hợp. Cô chọn thêm bài hoặc đổi độ khó.':!c.ok?c.why:n<C.count?'Có '+n+' câu phù hợp, lượt này sẽ chơi '+n+' câu.':'Lấy ngẫu nhiên '+C.count+' trong '+n+' câu, không lặp lại.';
}

/* ---------- trận đấu ---------- G.s = phần hoàn tác được */
var G=null,hist=[],P=[],raf=0,last=0;
function start(){
  var qs=shuffle(pool()).slice(0,only?999:C.count);if(!qs.length)return;MiaoSfx.unlock();
  var T=[];if(C.mode==='team'){var M=TM.state(),nm=TeamMode.logic.displayNames([].concat.apply([],M.teams).map(function(id){return M.byId[id]}));T=M.teams.map(function(t,i){return {name:C.names[i]||TEAM[i][0],e:TEAM[i][1],c:TEAM[i][2],m:t.map(function(id){return {id:id,n:nm[id]}})}})}
  else if(C.mode==='solo'){var S=TM.state(),n2=TeamMode.logic.displayNames(S.sel.map(function(id){return S.byId[id]}));T=S.sel.map(function(id,i){return {name:n2[id],e:'🐱',c:TEAM[i%4][2],m:[{id:id,n:n2[id]}]}})}
  G={mode:C.mode,qs:qs,T:T,cls:TM.state().lessonCls||'',s:{i:-1,score:T.map(function(){return 0}),play:{},good:{},res:[],slots:[],out:[],buzz:-1,phase:'',left:0},pyOn:true};hist=[];
  app.classList.add('hide');$('play').classList.remove('hide');document.body.style.overflow='hidden';$('play').classList.remove('clean');$('show').classList.add('hide');scrollTo(0,0);wake();next();
}
function q(){return G.qs[G.s.i]}
function snap(){hist.push(JSON.stringify(G.s));if(hist.length>60)hist.shift()}
/* người ít lượt nhất được gọi trước, nên không ai bị lặp khi bạn khác chưa chơi; mỗi đội luôn có đúng một đại diện mỗi câu */
function least(list,seq,not){var l=list.filter(function(m){return m.id!==not});if(!l.length)l=list;var mn=Math.min.apply(0,l.map(function(m){return G.s.play[m.id]||0})),c=l.filter(function(m){return (G.s.play[m.id]||0)===mn});return seq?c[0]:shuffle(c)[0]}
function reps(){
  if(G.mode==='team')return G.T.map(function(t,i){return {t:i,p:least(t.m)}});if(G.mode==='solo'){var all=G.T.map(function(t,i){return Object.assign({t:i},t.m[0])}),o=[],k=Math.min(+C.per,all.length);while(o.length<k){var p=least(all.filter(function(m){return !o.some(function(x){return x.p.id===m.id})}),C.order==='seq');o.push({t:p.t,p:p})}return o}return [];
}
function next(){
  if(G.s.i>=0&&G.mode!=='practice')snap();if(G.s.i+1>=G.qs.length)return end();hush();
  var s=G.s;s.i++;s.out=[];s.buzz=-1;s.left=+C.time;s.slots=reps();s.bonus=0;s.tries=0;s.slots.forEach(function(x){s.play[x.p.id]=(s.play[x.p.id]||0)+1});s.phase=G.mode==='practice'?'play':'call';
  G.freeze=false;G.pause=false;build();draw();if(s.phase==='play')MiaoSfx.mode('soft');
}
function go(){G.s.phase='play';MiaoSfx.unlock();MiaoSfx.mode('play');draw()}
function swapRep(k){var x=G.s.slots[k],o=x.p.id,l=G.mode==='team'?G.T[x.t].m:G.T.map(function(t,i){return Object.assign({t:i},t.m[0])}).filter(function(m){return !G.s.slots.some(function(y){return y!==x&&y.p.id===m.id})});if(l.length<2)return;G.s.play[o]--;var p=least(l,false,o);G.s.play[p.id]=(G.s.play[p.id]||0)+1;G.s.slots[k]={t:G.mode==='team'?x.t:p.t,p:p};draw()}
function buzz(k){var s=G.s;if(s.phase!=='play'&&s.phase!=='time')return;if(!s.slots[k]||s.out.indexOf(k)>=0)return;snap();s.buzz=k;s.phase='buzz';MiaoSfx.whoosh&&MiaoSfx.whoosh();draw()}
function right(){var s=G.s;if(s.phase!=='buzz')return;snap();var x=s.slots[s.buzz],d=100+(C.score==='speed'?Math.round(50*Math.max(0,s.left)/C.time):0);s.score[x.t]+=d;s.good[x.p.id]=(s.good[x.p.id]||0)+1;s.gain=[x.t,d];log(true);reveal(true)}
function wrong(){var s=G.s;if(s.phase!=='buzz')return;snap();s.out.push(s.buzz);s.bad=(s.bad||0)+1;s.buzz=-1;MiaoSfx.oops();if(s.out.length>=s.slots.length){s.phase='none'}else s.phase=s.left>0?'play':'time';draw()}
function log(ok,skip){var s=G.s;s.res=s.res.filter(function(r){return r.i!==s.i});s.res.push({i:s.i,ok:ok,skip:!!skip})}
function show(){var s=G.s;if(s.phase==='done'||s.phase==='call')return;if(G.mode!=='practice')snap();s.gain=null;log(false);reveal(false)}
function skip(){if(G.s.phase==='done')return next();var h=JSON.stringify(G.s);log(false,true);next();if(G&&G.mode!=='practice')hist[hist.length-1]=h}
function undo(){
  if(G.mode==='practice'){if(G.pickd.length&&G.s.phase==='play')unpick(G.pickd[G.pickd.length-1]);return}
  if(!hist.length)return;var i=G.s.i,ph=G.s.phase;G.s=JSON.parse(hist.pop());hush();G.pause=false;if(G.s.i!==i||ph==='done'||G.s.phase==='done'){build();if(G.s.phase==='done')settle(false)}draw();
}
function addPts(t,d){snap();G.s.score[t]=Math.max(0,G.s.score[t]+d);draw(t);points()}
function move(a,b,d){if(a===b)return;snap();d=Math.min(d,G.s.score[a]);G.s.score[a]-=d;G.s.score[b]+=d;draw(b);points()}
function points(){
  var o=function(){return G.T.map(function(t,i){return '<option value="'+i+'">'+t.e+' '+esc(t.name)+'</option>'}).join('')};$('pts').classList.remove('hide');
  $('pts').innerHTML='<div class="card"><h2>Điều chỉnh điểm</h2><table>'+G.T.map(function(t,i){return '<tr><td><b>'+t.e+' '+esc(t.name)+'</b></td><td><b>'+G.s.score[i]+'</b></td><td><div class="chips">'+[-50,-10,10,50,100].map(function(d){return '<button class="chip" data-pt="'+i+'" data-d="'+d+'">'+(d>0?'+':'−')+Math.abs(d)+'</button>'}).join('')+'</div></td></tr>'}).join('')+'</table><br><div class="chips">Chuyển <input class="in" id="mvn" type="number" value="50" min="1" style="width:84px"> điểm từ <select class="in" id="mva">'+o()+'</select> sang <select class="in" id="mvb">'+o()+'</select><button class="btn" data-c="mv">Chuyển</button></div><br><div class="chips"><button class="btn" data-c="undo">Hoàn tác</button><button class="btn y" data-c="ptx">Xong</button></div></div>';
  if(G.T.length>1)$('mvb').selectedIndex=1;
}

function sound(){var A=MiaoSfx.get();$('pts').classList.remove('hide');$('pts').innerHTML='<div class="card"><h2>Âm thanh</h2><div class="chips"><button class="chip'+(A.music?' on':'')+'" data-c="mus">Nhạc nền: '+(A.music?'bật':'tắt')+'</button><button class="chip'+(A.sfx?' on':'')+'" data-c="sfx">Hiệu ứng: '+(A.sfx?'bật':'tắt')+'</button></div><br><label>Âm lượng nhạc và hiệu ứng <input type="range" id="vol" min="0" max="1" step="0.05" value="'+A.vol+'"></label><br><br><button class="btn y" data-c="ptx">Xong</button></div>'}

/* ---------- thẻ từ: dựng, chuyển động, va chạm ---------- */
function area(){return {w:arena.clientWidth,h:arena.clientHeight*(G&&G.mode==='practice'?.62:1),y:G&&(G.mode==='practice'||C.hint)?Math.min(54,arena.clientHeight*.12):6}}
function noise(x){var n=C.diff==='hard'?+C.extra:0;if(!n)return [];var l=BANK.lessons.find(function(y){return y.b===x.b}),k=han(x.s);return shuffle((l&&l.words||[]).filter(function(w){return k.indexOf(w[0])<0&&w[0].length<4})).slice(0,n)}
function build(){
  var x=q(),cols=shuffle(COLORS),tag=G.mode==='practice'?'button':'div';G.pickd=[];G.pyOn=C.py==='on'||(C.py==='auto'&&C.diff!=='hard');
  var L=x.w.map(function(w,i){return {t:w,p:x.p[i],i:i}}).concat(noise(x).map(function(w){return {t:w[0],p:w[1],i:-1}}));L=shuffle(L);
  $('cards').innerHTML=(G.mode==='practice'?'<div id="tray"></div>':'')+L.map(function(c,k){return '<'+tag+' class="w" data-w="'+k+'" style="--bg:'+cols[k%cols.length]+'">'+esc(c.t)+'<small>'+esc(c.p||'')+'</small></'+tag+'>'}).join('');
  var els=$('cards').querySelectorAll('.w');P=L.map(function(c,k){var a=Math.random()*6.28;return Object.assign(c,{el:els[k],x:0,y:0,a:a,r:(Math.random()-.5)*.5,v:.8+Math.random()*.4})});fit();scatter();
}
/* chữ 48–60 px trở lên khi đủ chỗ, tự nhỏ lại để các thẻ chiếm tối đa ~38% sân (tối đa 30% bề ngang mỗi thẻ) */
function fit(){
  var A=area(),f=Math.max(30,Math.min(96,A.w*.062));for(;f>18;f-=2){var s=0,wide=0;P.forEach(function(c){c.el.style.fontSize=f+'px'});P.forEach(function(c){c.w=c.el.offsetWidth;c.h=c.el.offsetHeight;s+=(c.w+14)*(c.h+14);wide=Math.max(wide,c.w)});if(s<A.w*(A.h-A.y)*.38&&wide<A.w*.46)break}G.f=f;
}
function scatter(n0){
  var A=area(),n=P.length,cols=Math.max(1,Math.round(Math.sqrt(n*A.w/Math.max(1,A.h-A.y)/1.7))),rows=Math.ceil(n/cols),cw=A.w/cols,ch=(A.h-A.y)/rows,cell=shuffle(Array.apply(0,Array(cols*rows)).map(function(_,i){return i}));
  P.forEach(function(c,k){if(c.sel)return;var g=cell[k];c.x=(g%cols)*cw+Math.random()*Math.max(0,cw-c.w);c.y=A.y+Math.floor(g/cols)*ch+Math.random()*Math.max(0,ch-c.h)});for(var i=0,h;i<200&&(h=step(0));i++);if(h&&(n0||0)<12){if(n0>7&&G.f>20){G.f-=3;P.forEach(function(c){if(c.sel)return;c.el.style.fontSize=G.f+'px';c.w=c.el.offsetWidth;c.h=c.el.offsetHeight})}return scatter((n0||0)+1)}lw=A.w;lh=A.h;paint();
}
/* trả true nếu còn chồng nhau */
function step(dt){
  var A=area(),S=VEL[C.speed]*A.w,hit=false,M=P.filter(function(c){return !c.sel});
  M.forEach(function(c){c.a+=c.r*dt;if(Math.random()<dt*.25)c.r=(Math.random()-.5)*.9;c.x+=Math.cos(c.a)*S*c.v*dt;c.y+=Math.sin(c.a)*S*c.v*dt});
  for(var k=0;k<(dt?3:1);k++){
    for(var i=0;i<M.length;i++)for(var j=i+1;j<M.length;j++){var a=M[i],b=M[j],g=8,ox=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)+g,oy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)+g;if(ox<=0||oy<=0)continue;if(ox>g&&oy>g)hit=true;
      if(ox<oy){var d=a.x+a.w/2<b.x+b.w/2?-1:1;a.x+=d*ox/2;b.x-=d*ox/2;turn(a,d,0);turn(b,-d,0)}else{var e=a.y+a.h/2<b.y+b.h/2?-1:1;a.y+=e*oy/2;b.y-=e*oy/2;turn(a,0,e);turn(b,0,-e)}}
    M.forEach(function(c){if(c.x<4){c.x=4;turn(c,1,0)}if(c.x+c.w>A.w-4){c.x=A.w-4-c.w;turn(c,-1,0)}if(c.y<A.y){c.y=A.y;turn(c,0,1)}if(c.y+c.h>A.h-8){c.y=A.h-8-c.h;turn(c,0,-1)}});
  } return hit;
}
function turn(c,dx,dy){var x=Math.cos(c.a),y=Math.sin(c.a);if(dx&&x*dx<0)x=-x;if(dy&&y*dy<0)y=-y;c.a=Math.atan2(y,x)}
function paint(){P.forEach(function(c){if(!c.sel)c.el.style.transform='translate3d('+c.x.toFixed(1)+'px,'+c.y.toFixed(1)+'px,0)'})}
function loop(t){
  raf=requestAnimationFrame(loop);if(!G)return;var dt=Math.min(.05,(t-last)/1000||0),real=Math.min(1,(t-last)/1000||0);last=t;var s=G.s;if(s.phase!=='play'||G.pause)return;
  if(!G.freeze){step(dt);paint()}
  if(G.mode!=='practice'&&!(G.freeze&&String(C.freezeClock)==='true')){var o=Math.ceil(s.left);s.left=Math.max(0,s.left-real);var n=Math.ceil(s.left);if(n!==o){if(n<=5&&n>0)MiaoSfx.tick(n);clock()}if(s.left<=0){s.phase='time';MiaoSfx.mode(null);draw()}}
}
/* xếp một dãy thẻ thành hàng giữa vùng [y0,y1]; trả vị trí, kèm chỗ cho dấu câu */
function layout(L,y0,y1,pn){
  var W=arena.clientWidth*.95,f=G.f,g=10;for(;f>14;f-=2){L.forEach(function(c){c.el.style.fontSize=f+'px';c.w=c.el.offsetWidth;c.h=c.el.offsetHeight});var R=[[]],x=0;L.forEach(function(c,i){var w=c.w+(pn&&pn[i]?f*.9:0);if(x&&x+w>W){R.push([]);x=0}R[R.length-1].push([c,x,i]);x+=w+g});var h=R.length*(L[0]?L[0].h+14:0);if(h<=y1-y0)break}
  var y=y0+Math.max(0,(y1-y0-h)/2);R.forEach(function(r){var l=r[r.length-1];if(!l)return;var w=l[1]+l[0].w+(pn&&pn[l[2]]?f*.9:0),o=(arena.clientWidth-w)/2;r.forEach(function(z){z[0].tx=o+z[1];z[0].ty=y});y+=r[0][0].h+14});return f;
}
function fly(c,d){c.el.classList.add('fly');c.el.style.transitionDelay=(d||0)+'ms';c.el.style.transform='translate3d('+c.tx.toFixed(1)+'px,'+c.ty.toFixed(1)+'px,0)'}

/* ---------- công bố đáp án ---------- */
/* 不 và 一 đứng riêng: trong thẻ trôi ghi thanh gốc, trong câu hoàn chỉnh ghi theo biến điệu */
function tone(p){var m=/[āēīōūǖ]|([áéíóúǘ])|([ǎěǐǒǔǚ])|([àèìòùǜ])/.exec(p||'');return !m?0:m[1]?2:m[2]?3:m[3]?4:1}
function sentPy(x){return x.w.map(function(w,i){var n=x.p[i+1],p=x.p[i];if(w==='不'){if(i&&x.w[i-1]===x.w[i+1])p='bu';else if(tone(n)===4)p='bú'}if(w==='一'&&x.w[i+1])p=tone(n)===4||x.w[i+1]==='个'?'yí':'yì';return i?p:p.charAt(0).toUpperCase()+p.slice(1)})}
function marks(x){var o=[],k=0,s=x.s;x.w.forEach(function(w,i){var n=han(w).length,c=0;while(k<s.length&&c<n){if(han(s[k]))c++;k++}var m='';while(k<s.length&&!han(s[k])&&s[k]!=='《'){if(s[k]!=='》')m+=s[k];k++}o[i]=m});return o}
function settle(anim){
  var x=q(),L=[],pn=marks(x),py=sentPy(x);P.forEach(function(c){if(c.i>=0)L[c.i]=c;else{c.el.classList.add('fly','gone')}c.sel=true});L.forEach(function(c,i){c.el.lastChild.textContent=py[i]});
  var H=arena.clientHeight,f=layout(L,C.hint||G.mode==='practice'?58:10,H*.94,pn);$('cards').querySelectorAll('.pn').forEach(function(e){e.remove()});
  var t=$('tray');if(t)t.classList.add('hide');L.forEach(function(c,i){fly(c,anim?i*80:0);if(pn[i]){var e=document.createElement('div');e.className='pn';e.textContent=pn[i];e.style.cssText='font-size:'+f+'px;transform:translate('+(c.tx+c.w+2)+'px,'+(c.ty+c.h*.12)+'px)';$('cards').appendChild(e);setTimeout(function(){e.classList.add('on')},anim?L.length*80+450:0)}});return (anim?L.length*80:0)+650;
}
var tmr=0;
function reveal(ok){var s=G.s,i=s.i,g=G;s.phase='done';MiaoSfx.mode(null);var ms=settle(true);draw(ok&&s.gain?s.gain[0]:-1);tmr=setTimeout(function(){if(G!==g||G.s.i!==i||G.s.phase!=='done')return;if(ok)MiaoSfx.applause();tmr=setTimeout(function(){if(G===g&&G.s.i===i&&G.s.phase==='done')say()},ok?1100:200)},ms)}
function say(){var t=q().s;if(!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance==='undefined')return;try{speechSynthesis.cancel();var u=new SpeechSynthesisUtterance(t);u.lang='zh-CN';u.rate=.85;MiaoSfx.duck(true);u.onend=u.onerror=function(){MiaoSfx.duck(false)};setTimeout(function(){MiaoSfx.duck(false)},12000);speechSynthesis.speak(u)}catch(e){MiaoSfx.duck(false)}}
function hush(){clearTimeout(tmr);try{speechSynthesis.cancel()}catch(e){}MiaoSfx.duck(false)}

/* ---------- tự luyện ---------- */
function tray(){var A=arena.clientHeight,L=G.pickd;if(L.length)layout(L,A*.65,A*.97);L.forEach(function(c){fly(c)})}
function tap(k){if(G.s.phase!=='play')return;var c=P[k];c.sel?unpick(c):(c.sel=true,G.pickd.push(c),tray());G.s.say='';draw()}
function unpick(c){G.pickd=G.pickd.filter(function(x){return x!==c});c.sel=false;c.el.style.fontSize=G.f+'px';c.w=c.el.offsetWidth;c.h=c.el.offsetHeight;var A=area();c.x=Math.random()*(A.w-c.w);c.y=A.y+Math.random()*Math.max(1,A.h-A.y-c.h);c.tx=c.x;c.ty=c.y;fly(c);setTimeout(function(){c.el.classList.remove('fly')},600);tray();draw()}
function check(){var s=G.s,x=q(),a=han(G.pickd.map(function(c){return c.t}).join(''));if(s.phase!=='play'||!a)return;if(a===han(x.s)||x.alt.indexOf(a)>=0){if(!s.tries)log(true);if(a!==han(x.s))s.also=true;s.gain=null;s.say='good';reveal(true)}else{s.tries++;log(false);s.say='bad';MiaoSfx.oops();draw()}}

/* ---------- vẽ ---------- */
function clock(){var e=$('clock'),s=G.s;e.classList.toggle('hide',G.mode==='practice');e.textContent=Math.ceil(s.left);e.className=(G.mode==='practice'?'hide ':'')+(s.phase==='play'&&!G.pause?(s.left<=5?'red':''):s.left<=0?'red':'stop')}
function draw(pop){
  var s=G.s,x=q(),n=G.qs.length,ph=s.phase,$p=$('play');$('qn').innerHTML='<span>Câu '+(s.i+1)+'/'+n+'</span><span>Bài '+x.b+'</span>';
  $('board').innerHTML=G.mode==='practice'?'<div class="qn">Đúng ngay lần đầu: '+s.res.filter(function(r){return r.ok}).length+'</div>':s.slots.map(function(z,k){var t=G.T[z.t];return '<button class="tc'+(s.buzz===k?' act':'')+(s.out.indexOf(k)>=0?' out':'')+(pop===z.t?' pop':'')+'" style="--c:'+t.c+'" data-bz="'+k+'"><span class="e" style="flex:none">'+t.e+'</span><span><b>'+(k+1)+'. '+(G.mode==='team'?esc(t.name):'Học sinh')+'</b><em>'+esc(z.p.n)+'</em></span><strong>'+s.score[z.t]+'</strong></button>'}).join('');
  clock();arena.classList.toggle('nopy',!G.pyOn);$('hint').innerHTML=(C.hint||G.mode==='practice')&&x.vi&&ph!=='call'?'<span>'+esc(x.vi)+'</span>':'';
  var cl=$('call');cl.classList.toggle('hide',ph!=='call');if(ph==='call')cl.innerHTML='<h2>'+(G.mode==='team'?'Mời đại diện các đội lên trước màn hình':'Mời lên trước màn hình')+'</h2><div class="vs">'+s.slots.map(function(z,k){var t=G.T[z.t];return '<div style="--c:'+t.c+'"><span>'+t.e+' '+(G.mode==='team'?esc(t.name):'Học sinh')+'</span><b>'+esc(z.p.n)+'</b><button class="btn" data-sw="'+k+'">Đổi bạn</button></div>'}).join('')+'</div><button class="btn y big" data-c="go">Bắt đầu câu '+(s.i+1)+'</button>';
  var m='',z=s.buzz>=0&&s.slots[s.buzz];
  if(G.pause)m='<div class="b">Tạm dừng</div>';else if(ph==='buzz')m='<div class="b">'+esc(z.p.n)+' trả lời</div><div class="chips"><button class="btn big" style="background:#DDF3DF" data-c="ok">Đúng</button><button class="btn big" style="background:#FFE3DE" data-c="no">Chưa đúng</button></div>';
  else if(ph==='time')m='<div class="b">Hết giờ</div><div class="chips"><button class="btn big" data-c="more">Thêm 10 giây</button><button class="btn y big" data-c="rev">Công bố đáp án</button></div>';
  else if(ph==='none')m='<div class="b bad">Chưa có đáp án đúng</div><div class="chips"><button class="btn big" data-c="again">Cho trả lời lại</button><button class="btn y big" data-c="rev">Công bố đáp án</button></div>';
  else if(ph==='done'){m=(s.gain?'<div class="b good">'+G.T[s.gain[0]].e+' '+esc(G.T[s.gain[0]].name)+' +'+s.gain[1]+'</div>':G.mode==='practice'&&s.say==='good'?'<div class="b good">Chính xác!'+(s.also?' Cách xếp của em cũng đúng.':'')+'</div>':'')+(x.vi&&!C.hint&&G.mode!=='practice'?'<div>'+esc(x.vi)+'</div>':'')}
  else if(G.mode==='practice'&&s.say==='bad')m='<div class="b bad">Chưa đúng, em sắp xếp lại nhé.</div>';
  $('msg').innerHTML=m;
  var b=function(c,t,o,d){return '<button class="btn'+(o?' '+o:'')+'" data-c="'+c+'"'+(d?' disabled':'')+'>'+t+'</button>'};
  $('ctl').innerHTML=(G.mode==='practice'?(ph==='done'?b('next',s.i+1<n?'Câu tiếp':'Xem kết quả','y'):b('check','Nộp câu','y',!G.pickd.length)+b('undo','Hoàn tác','',!G.pickd.length)+b('rev','Xem đáp án')):
   (ph==='done'?b('next',s.i+1<n?'Câu tiếp':'Xem kết quả','y'):ph==='call'?b('go','Bắt đầu','y'):b('pause',G.pause?'Tiếp tục':'Tạm dừng',G.pause?'on':'',ph!=='play')+b('rev','Công bố đáp án'))+b('skip','Bỏ qua','',ph==='done')+b('undo','Hoàn tác','',!hist.length)+b('pt','Điểm'))+
   b('freeze',G.freeze?'Cho thẻ chạy':'Đóng băng thẻ',G.freeze?'on':'',ph!=='play')+b('shuf','Xáo thẻ','',ph!=='play'&&ph!=='time'&&ph!=='none')+b('py','Pinyin',G.pyOn?'on':'')+(G.mode!=='practice'?b('hint','Nghĩa',String(C.hint)==='true'?'on':''):'')+(ph==='done'?b('say','Nghe lại'):'')+
   '<select class="in" id="spd" aria-label="Tốc độ">'+Object.keys(SPEED).map(function(k){return '<option value="'+k+'"'+(+k===+C.speed?' selected':'')+'>Tốc độ: '+SPEED[k]+'</option>'}).join('')+'</select>'+b('snd','Âm thanh')+b('clean','Ẩn nút')+b('end','Kết thúc');
}
var ACT={go:go,ok:right,no:wrong,rev:show,next:next,skip:skip,undo:function(){undo();if($('mvn'))points()},pt:points,ptx:function(){$('pts').classList.add('hide');$('pts').innerHTML=''},mv:function(){move(+$('mva').value,+$('mvb').value,Math.max(0,Math.round(+$('mvn').value)||0))},check:check,say:say,
  pause:function(){if(G.s.phase!=='play')return;G.pause=!G.pause;MiaoSfx.mode(G.pause?null:'play');draw()},freeze:function(){if(G.s.phase!=='play')return;G.freeze=!G.freeze;draw()},shuf:function(){if(['play','time','none'].indexOf(G.s.phase)>=0)scatter()},
  py:function(){G.pyOn=!G.pyOn;C.py=G.pyOn?'on':'off';ls(CFG_KEY,C);draw();resize()},hint:function(){C.hint=!C.hint;draw();resize()},more:function(){G.s.left+=10;G.s.phase='play';MiaoSfx.mode('play');draw()},again:function(){snap();G.s.out=[];G.s.phase=G.s.left>0?'play':'time';draw()},
  snd:sound,mus:function(){MiaoSfx.set({music:!MiaoSfx.get().music});sound()},sfx:function(){MiaoSfx.set({sfx:!MiaoSfx.get().sfx});sound()},clean:function(){var c=$('play').classList.toggle('clean');$('show').classList.toggle('hide',!c);resize()},end:function(){if(confirm('Kết thúc trận và xem kết quả?'))end()}};
/* đổi kích thước, bật tắt pinyin: giữ nguyên vị trí tương đối, không xáo thứ tự */
var lw=0,lh=0,st=0;
function resize(){if(!G||!P.length||$('play').classList.contains('hide'))return;if(G.s.phase==='done'){clearTimeout(st);st=setTimeout(function(){if(G&&G.s.phase==='done'){fit();settle(false)}},700);return}var A=area(),old=P.map(function(c){return [(c.x+c.w/2)/(lw||A.w),(c.y+c.h/2)/(lh||A.h)]});fit();P.forEach(function(c,k){if(!c.sel){c.x=old[k][0]*A.w-c.w/2;c.y=old[k][1]*A.h-c.h/2}});for(var i=0;i<60&&step(0);i++);paint();if(G.pickd.length)tray();lw=A.w;lh=A.h}
function wake(){try{if(navigator.wakeLock)navigator.wakeLock.request('screen').catch(function(){})}catch(e){}}

/* ---------- kết quả ---------- */
function end(){
  hush();MiaoSfx.mode(null);$('pts').classList.add('hide');var g=G,s=g.s,done=s.res,ok=done.filter(function(r){return r.ok}).length,bad=done.filter(function(r){return !r.ok}).map(function(r){return g.qs[r.i]}),T={};bad.forEach(function(x){x.g.forEach(function(t){T[t]=(T[t]||0)+1})});
  var R=g.T.map(function(t,i){return {t:t,s:s.score[i],i:i}}).sort(function(a,b){return b.s-a.s}),top=R.length?R[0].s:0,win=R.filter(function(r){return r.s===top&&top>0});
  if(g.mode!=='practice'&&done.length)try{TM.save({cls:g.cls,mode:'float-'+g.mode,teams:g.T.map(function(t,i){return {name:t.name,members:t.m,score:s.score[i]}})})}catch(e){}
  if(g.mode==='practice'){var h=ls('miaochinese_float_hist')||[];h.unshift({t:new Date().toISOString(),n:done.length,ok:ok,b:Object.keys(sel)});ls('miaochinese_float_hist',h.slice(0,30))}
  G=null;$('play').classList.add('hide');app.classList.remove('hide');document.body.style.overflow='';last_bad=bad;
  app.innerHTML='<div class="card"><h2 style="font-size:1.8rem">'+(g.mode==='practice'?'Kết quả luyện tập':win.length?'Chiến thắng: '+win.map(function(r){return r.t.e+' '+esc(r.t.name)}).join(' và '):'Kết quả')+'</h2>'+R.map(function(r){return '<div class="rk'+(r.s===top&&top?' win':'')+'" style="--c:'+r.t.c+'"><span>'+r.t.e+' '+esc(r.t.name)+'</span><b>'+vn(r.s)+' điểm</b></div>'}).join('')+'<p style="font-size:1.2rem">Câu đúng: <b>'+ok+'</b> · Chưa đúng: <b>'+bad.length+'</b>'+(g.mode!=='practice'?' · Lượt trả lời sai: <b>'+(s.bad||0)+'</b>':'')+'</p><div class="chips">'+(bad.length?'<button class="btn y" data-a="redo">Chơi lại '+bad.length+' câu cần ôn</button>':'')+'<button class="btn" data-a="new">Lượt mới</button></div></div>'+
   (bad.length?'<div class="card"><h2>Câu cần ôn lại</h2><table>'+bad.map(function(x){return '<tr><td class="zh">'+esc(x.s)+'</td><td>'+esc(x.vi)+'</td><td>Bài '+x.b+'</td></tr>'}).join('')+'</table></div><div class="card"><h2>Cấu trúc cần luyện thêm</h2><table>'+Object.keys(T).sort(function(a,b){return T[b]-T[a]}).slice(0,6).map(function(t){return '<tr><td>'+esc(t)+'</td><td>'+T[t]+' câu</td></tr>'}).join('')+'</table></div>':'')+
   (g.mode==='team'?'<div class="card"><h2>Từng học sinh</h2><table>'+g.T.map(function(t){return t.m.map(function(m){return '<tr><td>'+t.e+' '+esc(m.n)+'</td><td>'+(s.good[m.id]||0)+' câu đúng / '+(s.play[m.id]||0)+' lượt</td></tr>'}).join('')}).join('')+'</table></div>':'');
  if(win.length){MiaoSfx.fanfare();var c=document.createElement('canvas');c.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60';document.body.appendChild(c);MiaoFx.confetti(c,4000);setTimeout(function(){c.remove()},4300)}scrollTo(0,0);
}
var last_bad=[];

/* ---------- ngân hàng câu (giáo viên) ---------- */
function adm(b){return fetch('/api/float',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({tk:tk},b))}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error);ADM=j;return j})})}
function bankOpen(){app.innerHTML='<div class="card">Đang tải…</div>';fetch('/api/assess',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a:'tlogin',pin:auth.pin})}).then(function(r){return r.json()}).then(function(j){if(!j.token)throw new Error(j.error||'Chưa đăng nhập được.');tk=j.token;return adm({a:'list'})}).then(function(){bl=+Object.keys(sel)[0]||1;bankDraw()}).catch(function(e){app.innerHTML='<div class="card warn">'+esc(e.message)+'</div><button class="btn" data-a="new">Quay lại</button>'})}
var bl=1,ed=null;
function bankDraw(m){
  var Q=ADM.q.filter(function(x){return x.b===bl}),pd={};ADM.q.forEach(function(x){if(x.st==='pending')pd[x.b]=(pd[x.b]||0)+1});var np=pd[bl]||0;
  var form=function(x){return '<div class="bq"><div class="row"><label>Câu hoàn chỉnh, đủ dấu câu</label><input class="in zh" id="es" style="width:100%;font-size:1.3rem" value="'+esc(x.s||'')+'"></div><div class="row"><label>Tách thẻ bằng dấu /</label><input class="in zh" id="ew" style="width:100%;font-size:1.3rem" value="'+esc((x.w||[]).join('/'))+'"></div><div class="row"><label>Cách xếp khác cũng đúng, mỗi dòng một câu</label><textarea class="in zh" id="ea" rows="3" style="width:100%;font-size:1.2rem">'+esc((x.alt||[]).join('\n'))+'</textarea></div><div class="row"><label>Nghĩa tiếng Việt</label><input class="in" id="ev" style="width:100%" value="'+esc(x.vi||'')+'"></div><div class="chips"><button class="btn y" data-a="esave">Lưu và duyệt</button><button class="btn" data-a="ex">Đóng</button></div></div>'};
  app.innerHTML='<div class="card"><h2>Ngân hàng câu MIAO FLOAT</h2><div class="chips"><select class="in" id="bl">'+ADM.lessons.map(function(l){return '<option value="'+l.b+'"'+(l.b===bl?' selected':'')+'>Bài '+l.b+(pd[l.b]?' ('+pd[l.b]+' chờ duyệt)':'')+'</option>'}).join('')+'</select>'+(np?'<button class="btn y" data-a="apr">Duyệt '+np+' câu chờ duyệt của Bài '+bl+'</button>':'')+'<button class="btn" data-a="enew">Thêm câu</button><button class="btn" data-a="bx">Quay lại game</button></div><p class="warn">'+esc(m||'')+'</p></div>'+(ed==='new'?form({}):'')+Q.map(function(x){return ed===x.id?form(x):'<div class="bq '+x.st+'"><div class="zh">'+esc(x.w.join(' / '))+' → '+esc(x.s)+'</div><div>'+esc(x.p.join(' '))+' · '+esc(x.vi)+'</div>'+(x.alt.length?'<div>Cũng đúng: <span style="font-size:1.1rem;font-weight:400" class="zh">'+esc(x.alt.join('；'))+'</span></div>':'')+(x.note?'<div class="warn">'+esc(x.note)+'</div>':'')+'<div class="chips" style="margin-top:6px"><button class="chip" data-ed="'+x.id+'">Sửa</button>'+(x.st==='ok'?'<button class="chip" data-st="off" data-id="'+x.id+'">Ẩn</button>':x.w.length>2?'<button class="chip on" data-st="ok" data-id="'+x.id+'">'+(x.st==='pending'?'Duyệt':'Hiện lại')+'</button>':'')+(x.st==='pending'?'<button class="chip" data-st="off" data-id="'+x.id+'">Bỏ</button>':'')+'</div></div>'}).join('');
}
function bk(p){p.then(function(){ed=null;bankDraw()},function(e){var w=app.querySelector('.warn');if(w)w.textContent=e.message;scrollTo(0,0)})}

/* ---------- sự kiện ---------- */
app.addEventListener('click',function(e){
  var b=e.target.closest('button');if(!b)return;var d=b.dataset;
  if(d.k){C[d.k]=d.v==='true'?true:d.v==='false'?false:isNaN(d.v)?d.v:+d.v;if(d.k==='diff'){C.speed=d.v==='easy'?1:d.v==='hard'?3:2}setup()}
  else if(d.les){if(sel[d.les])delete sel[d.les];else sel[d.les]=1;if(!Object.keys(sel).length)sel[d.les]=1;drawPick();startBtn()}
  else if(d.lv){sel={};lessons().forEach(function(l){if(l.level===+d.lv)sel[l.b]=1});drawPick();startBtn()}
  else if(d.ed){ed=d.ed;bankDraw()}else if(d.st)bk(adm({a:'save',id:d.id,st:d.st}));
  else if(d.a==='pin')login();else if(d.a==='start')start();else if(d.a==='new'){only=null;setup()}else if(d.a==='redo'){only=last_bad;setup()}else if(d.a==='clearonly'){only=null;setup()}
  else if(d.a==='range'){var f=+$('rf').value,t=+$('rt').value;sel={};lessons().forEach(function(l){if(l.b>=Math.min(f,t)&&l.b<=Math.max(f,t))sel[l.b]=1});drawPick();startBtn()}
  else if(d.a==='bank')bankOpen();else if(d.a==='enew'){ed='new';bankDraw()}else if(d.a==='ex'){ed=null;bankDraw()}else if(d.a==='apr')bk(adm({a:'approve',b:bl}));
  else if(d.a==='esave')bk(adm({a:'save',id:ed==='new'?'':ed,b:bl,s:$('es').value,cards:$('ew').value,alt:$('ea').value.split('\n'),vi:$('ev').value}));
  else if(d.a==='bx')fetch('/api/float?t='+Date.now()).then(function(r){return r.json()}).then(function(j){BANK=j;setup()},setup);
});
app.addEventListener('change',function(e){var t=e.target,d=t.dataset;if(t.id==='tp'){topic=t.value;startBtn()}else if(t.id==='bl'){bl=+t.value;ed=null;bankDraw()}else if(d.n){C[d.n]=Math.max(+t.min,Math.min(+t.max,Math.round(+t.value)||+t.min));setup()}else if(d.tn){C.names[d.tn]=t.value.trim();ls(CFG_KEY,C)}});
app.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.id==='pin')login()});
$('play').addEventListener('click',function(e){var b=e.target.closest('button');if(!b||!G)return;b.blur();var d=b.dataset;if(d.w)tap(+d.w);else if(d.bz)buzz(+d.bz);else if(d.sw)swapRep(+d.sw);else if(d.pt)addPts(+d.pt,+d.d);else if(d.c&&!b.disabled)ACT[d.c]()});
$('play').addEventListener('change',function(e){if(e.target.id==='spd'){C.speed=+e.target.value;ls(CFG_KEY,C);e.target.blur()}});
$('play').addEventListener('input',function(e){if(e.target.id==='vol')MiaoSfx.set({vol:+e.target.value})});
document.addEventListener('keydown',function(e){
  if(!G||e.metaKey||e.ctrlKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test((e.target||{}).tagName)||!$('pts').classList.contains('hide'))return;var s=G.s,k=e.key,f=k===' '?(s.phase==='call'?go:ACT.pause):k==='Enter'?(G.mode==='practice'&&s.phase==='play'?check:s.phase==='buzz'?right:s.phase==='done'||s.phase==='call'?null:show):k==='ArrowRight'?(s.phase==='done'?next:skip):/^p$/i.test(k)?ACT.py:/^f$/i.test(k)?ACT.freeze:/^[1-4]$/.test(k)?function(){buzz(+k-1)}:null;
  if(k===' '||k==='Enter'||k==='ArrowRight')e.preventDefault();if(f&&!e.repeat)f();
});
var rt=0,aw=0,ah=0;function watch(){if(arena.clientWidth===aw&&arena.clientHeight===ah)return;aw=arena.clientWidth;ah=arena.clientHeight;clearTimeout(rt);rt=setTimeout(resize,60)}if(window.ResizeObserver)new ResizeObserver(watch).observe(arena);else window.addEventListener('resize',watch);document.addEventListener('visibilitychange',function(){last=performance.now();if(!document.hidden&&G)wake()});
window.__float={get G(){return G},get P(){return P},C:C,area:area};
raf=requestAnimationFrame(loop);setup();boot();
})();

/* MIAOQUIZ – âm thanh & hiệu ứng tự tạo bằng WebAudio (không dùng file nhạc bên ngoài, không bản quyền).
   Chỉ dùng ở máy giáo viên; máy học sinh im lặng để tránh nhiều thiết bị phát chồng nhau.
   API: MiaoSfx.unlock(), .mode('lobby'|'play'|'soft'|null), .tick(n), .applause(), .oops(), .fanfare(), .whoosh(),
        .set({music,sfx,vol}), .get(), .state()  |  MiaoFx.confetti(canvas, ms) */
(function(g){
var KEY='miaoquiz_audio', S={music:true,sfx:true,vol:0.7};
try{var sv=JSON.parse(localStorage.getItem(KEY)||'null');if(sv)S=Object.assign(S,sv)}catch(e){}
var ctx=null,master=null,mg=null,sg=null,noiseBuf=null,want=null,cur=null,timer=null,step=0,nextT=0;
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function ensure(){
  if(ctx)return ctx;
  var AC=g.AudioContext||g.webkitAudioContext;if(!AC)return null;
  ctx=new AC();master=ctx.createGain();mg=ctx.createGain();sg=ctx.createGain();
  var comp=ctx.createDynamicsCompressor();
  mg.connect(master);sg.connect(master);master.connect(comp);comp.connect(ctx.destination);
  apply();
  var n=ctx.sampleRate*1.5,b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);
  for(var i=0;i<n;i++)d[i]=Math.random()*2-1;noiseBuf=b;
  return ctx;
}
function apply(){if(!ctx)return;var t=ctx.currentTime;
  master.gain.setTargetAtTime(S.vol,t,0.03);mg.gain.setTargetAtTime(S.music?0.5:0,t,0.05);sg.gain.setTargetAtTime(S.sfx?1:0,t,0.03)}
function mtof(m){return 440*Math.pow(2,(m-69)/12)}
/* ---- nốt đơn ---- */
function note(dest,t,m,dur,type,vol,opt){
  opt=opt||{};var o=ctx.createOscillator(),gn=ctx.createGain();
  o.type=type;o.frequency.setValueAtTime(mtof(m),t);
  if(opt.slide)o.frequency.exponentialRampToValueAtTime(mtof(m+opt.slide),t+dur);
  var a=opt.a||0.008;gn.gain.setValueAtTime(0.0001,t);gn.gain.linearRampToValueAtTime(vol,t+a);
  gn.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  var out=gn;if(opt.lp){var f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=opt.lp;o.connect(f);f.connect(gn)}else o.connect(gn);
  gn.connect(dest);o.start(t);o.stop(t+dur+0.05)}
function kick(dest,t,vol){var o=ctx.createOscillator(),gn=ctx.createGain();o.frequency.setValueAtTime(150,t);o.frequency.exponentialRampToValueAtTime(42,t+0.12);
  gn.gain.setValueAtTime(vol,t);gn.gain.exponentialRampToValueAtTime(0.0001,t+0.18);o.connect(gn);gn.connect(dest);o.start(t);o.stop(t+0.2)}
function noise(dest,t,dur,vol,freq,q,type){var s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),gn=ctx.createGain();
  s.buffer=noiseBuf;f.type=type||'highpass';f.frequency.value=freq;f.Q.value=q||0.7;
  gn.gain.setValueAtTime(vol,t);gn.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  s.connect(f);f.connect(gn);gn.connect(dest);s.start(t,Math.random()*0.5);s.stop(t+dur+0.02)}
/* ---- nhạc nền: C – Am – F – G, 8 nốt/ô nhịp ---- */
var ROOT=[48,45,41,43],CH=[[0,4,7,12],[0,3,7,12],[0,4,7,12],[0,4,7,11]];
var MEL=[[0,4,7,4,9,7,4,2],[9,12,9,7,4,7,9,null],[5,9,12,9,7,5,4,2],[7,11,14,11,12,null,7,null],
         [0,4,7,12,9,7,4,7],[12,9,12,14,12,9,7,4],[9,12,14,12,9,7,5,4],[7,7,11,14,12,null,null,null]];
function bar(m,b,t,sd){ // phát 8 bước của ô nhịp b
  var play=m==='play',root=ROOT[b%4],ch=CH[b%4],mel=MEL[(Math.floor(b/4)%2)*4+(b%4)];
  for(var i=0;i<8;i++){var tt=t+i*sd;
    if(play){
      if(i%2===0)kick(mg,tt,0.9);
      if(i===2||i===6)noise(mg,tt,0.12,0.55,1800,0.8,'bandpass');
      if(i%2===1)noise(mg,tt,0.04,0.25,7000);
      if(i===0||i===3||i===4||i===7)note(mg,tt,root-12+(i===4?7:0),sd*1.6,'square',0.20,{lp:700});
      note(mg,tt,60+ch[i%4],sd*0.9,'triangle',0.13,{lp:2400});
      if(mel[i]!=null)note(mg,tt,72+mel[i],sd*1.5,'square',0.12,{lp:2800,a:0.006});
    }else{ // nhẹ: chờ / xem đáp án
      if(i%4===0)kick(mg,tt,0.35);
      if(i%2===1)noise(mg,tt,0.03,0.12,8000);
      if(i===0||i===4)note(mg,tt,root-12,sd*3,'sine',0.28);
      note(mg,tt,60+ch[i%4],sd*1.4,'sine',0.13);
      if(mel[i]!=null&&(b%2===1))note(mg,tt,72+mel[i],sd*2,'triangle',0.10,{lp:2000});
    }}}
var bars=0;
function sched(){
  if(!ctx||ctx.state!=='running'||!cur)return;
  var sd=(cur==='play'?60/136:60/92)/2;
  while(nextT<ctx.currentTime+0.25){
    if(step%8===0){bar(cur,Math.floor(step/8),nextT,sd);}
    step++;nextT+=sd;
  }
}
function begin(m){
  if(!ensure())return;cur=m;step=0;nextT=ctx.currentTime+0.08;
  clearInterval(timer);timer=setInterval(sched,60);sched();
}
function stop(){cur=null;clearInterval(timer);timer=null}
/* ---- hiệu ứng ---- */
var api={
  unlock:function(){var c=ensure();if(!c)return Promise.resolve(false);
    return (c.state==='running'?Promise.resolve():c.resume()).then(function(){if(want&&cur!==want)begin(want);return c.state==='running'},function(){return false})},
  state:function(){return ctx?ctx.state:'none'},
  mode:function(m){want=m;if(!ctx||ctx.state!=='running'){return}if(!m){stop();return}if(cur!==m)begin(m)},
  tick:function(n){ // n: số giây còn lại (5..1)
    if(!ctx||ctx.state!=='running')return;var t=ctx.currentTime+0.01;
    note(sg,t,n<=2?88:81,0.09,'square',0.25,{lp:3500});
    if(n===1)note(sg,t+0.1,93,0.12,'square',0.2,{lp:3500})},
  whoosh:function(){if(!ctx||ctx.state!=='running')return;var t=ctx.currentTime;noise(sg,t,0.35,0.35,900,1.2,'bandpass');note(sg,t,72,0.25,'triangle',0.18,{slide:12})},
  applause:function(){if(!ctx||ctx.state!=='running')return;var t=ctx.currentTime+0.02;
    for(var i=0;i<46;i++){var tt=t+Math.random()*1.5*(0.4+i/60);noise(sg,tt,0.05+Math.random()*0.05,0.5*(1-i/70),1200+Math.random()*2200,0.9,'bandpass')}
    [72,76,79,84].forEach(function(m,i){note(sg,t+i*0.07,m,0.28,'triangle',0.2)})},
  oops:function(){if(!ctx||ctx.state!=='running')return;var t=ctx.currentTime+0.02;
    note(sg,t,64,0.28,'sawtooth',0.17,{lp:1400,slide:-3});note(sg,t+0.26,59,0.42,'sawtooth',0.17,{lp:1100,slide:-4})},
  fanfare:function(){if(!ctx||ctx.state!=='running')return;var t=ctx.currentTime+0.05;
    var seq=[[0,60],[0.16,64],[0.32,67],[0.48,72],[0.72,67],[0.88,72],[1.08,76]];
    seq.forEach(function(s){note(sg,t+s[0],s[1],0.32,'square',0.2,{lp:3200});note(sg,t+s[0],s[1]-12,0.32,'triangle',0.2)});
    [60,64,67,72,76].forEach(function(m){note(sg,t+1.3,m,1.6,'triangle',0.15,{a:0.02});note(sg,t+1.3,m+12,1.6,'square',0.07,{lp:2500,a:0.02})});
    noise(sg,t+1.3,0.5,0.25,6000);
    this.applauseAt(t+1.5)},
  applauseAt:function(t){for(var i=0;i<60;i++){noise(sg,t+Math.random()*2.2,0.06,0.4,1200+Math.random()*2200,0.9,'bandpass')}},
  set:function(o){S=Object.assign(S,o);save();apply();return S},
  duck:function(on){if(ctx)mg.gain.setTargetAtTime(S.music?(on?0.08:0.5):0,ctx.currentTime,0.12)},   /* nhỏ nhạc nền khi đọc tiếng Trung */
  get:function(){return Object.assign({},S)}
};
g.MiaoSfx=api;
/* ---- confetti (canvas) ---- */
g.MiaoFx={confetti:function(cv,ms){
  var c=cv.getContext('2d'),W=cv.width=cv.clientWidth*(g.devicePixelRatio||1),H=cv.height=cv.clientHeight*(g.devicePixelRatio||1),R=g.devicePixelRatio||1;
  var cols=['#F4C542','#D32F2F','#1565C0','#2E7D32','#FF8A65','#fff','#111'],P=[];
  for(var i=0;i<170;i++)P.push({x:Math.random()*W,y:-Math.random()*H*0.6,vx:(Math.random()-.5)*3*R,vy:(2+Math.random()*4)*R,s:(6+Math.random()*9)*R,r:Math.random()*6,vr:(Math.random()-.5)*.3,c:cols[i%cols.length]});
  var t0=performance.now();(function f(now){
    var el=now-t0;c.clearRect(0,0,W,H);
    P.forEach(function(p){p.x+=p.vx+Math.sin(p.r)*R;p.y+=p.vy;p.r+=p.vr;
      if(p.y>H&&el<(ms||5000)-1500){p.y=-10;p.x=Math.random()*W}
      c.save();c.translate(p.x,p.y);c.rotate(p.r);c.fillStyle=p.c;c.fillRect(-p.s/2,-p.s/3,p.s,p.s*0.6);c.restore()});
    if(el<(ms||5000))requestAnimationFrame(f);else c.clearRect(0,0,W,H)})(t0)}};
})(window);

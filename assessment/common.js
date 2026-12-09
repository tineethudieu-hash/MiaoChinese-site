/* MIAO ASSESSMENT — hàm dùng chung và mẫu báo cáo */
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ls={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
async function post(b){let r;try{r=await fetch('/api/assess',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})}catch(e){throw Object.assign(new Error('Mất kết nối mạng.'),{net:1})}
  const j=await r.json().catch(()=>({error:'Máy chủ chưa phản hồi.'}));if(!r.ok)throw Object.assign(new Error(j.error||'Lỗi'),j,{s:r.status,net:r.status>=500?1:0});return j}
const mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const when=t=>t?new Date(t).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}):'';
const zh=s=>esc(s).replace(/[\u2026\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]+/g,m=>'<span class="zh">'+m+'</span>');
const LET='ABCDEFGH';
/* 今天{Jīntiān} → chữ Hán trên, pinyin ngay dưới từng từ; （　）{=chá} là pinyin dữ liệu đề */
const ruby=s=>String(s||'').split('\n').map(l=>l.split(/((?:[\u4e00-\u9fff]+|（[\s　]*）)\{[^{}]+\}[，。？！：、；…）”]*)/).map(x=>{const m=/^([\u4e00-\u9fff]+|（[\s　]*）)\{=?([^{}]+)\}(.*)$/.exec(x);return m?`<span class="nb"><span class="rb"><span class="zh">${esc(m[1])}</span><span class="rp">${esc(m[2])}</span></span><span class="zh">${esc(m[3])}</span></span>`:zh(x)}).join('')).join('<br>');
const askHTML=q=>q.r?`<div class="p rl">${ruby(q.r)}</div>`:q.p?`<div class="p">${zh(q.p)}${q.pp?`<span class="py">${esc(q.pp)}</span>`:''}</div>`:'';
const textHTML=g=>g.textr?`<p class="txt rl">${ruby(g.textr)}</p>`:g.text?`<p class="txt zh">${esc(g.text)}</p>`:'';
const optHTML=(o,im)=>o.r?`<span class="rl">${ruby(o.r)}</span>`:o.i?`<img src="${esc(im[o.i]||'')}" alt="">`:`<span><span class="zh">${esc(o.t)}</span>${o.p?`<span class="py">${esc(o.p)}</span>`:''}</span>`;
const rank=m=>m>=90?'优秀 – Xuất sắc':m>=80?'良好 – Giỏi':m>=70?'中等 – Khá':m>=60?'合格 – Đạt yêu cầu':'需要加强 – Cần củng cố';
function reportHTML(r){
  const pc=o=>o&&o.max?Math.round(o.got/o.max*100):null,sk=r.sk||{},sp=r.sp||{};
  const bar=(n,v,x)=>`<div class="hb"><span>${zh(n)}</span><i><u style="width:${v||0}%"></u></i><span>${v==null?'Chưa đánh giá':v+'% '+(x||'')}</span></div>`;
  const s=(n,k)=>bar(n,pc(sk[k]),sk[k]?'('+sk[k].n+' câu)':'');
  const weak=Object.entries(r.gram||{}).filter(([,o])=>o.got<o.max).map(([k])=>k),t=(h,v)=>v?`<p><b>${h}:</b> ${zh(v)}</p>`:'';
  return `<div class="card"><h1><span class="zh">中文学习评估报告</span><br>Chinese Language Assessment Report</h1>
  ${r.pub==='full'?'':'<p class="tag r">Kết quả chưa hoàn chỉnh</p>'}${r.upd?'<p class="tag g">Kết quả đã được cập nhật '+when(r.upd)+'</p>':''}
  <p><b>${esc(r.name)}</b> · Lớp ${esc(r.cls)} · Mã ${esc(r.code)}<br>${zh(r.title)} · ${when(r.date)}<br>Phạm vi: ${esc(r.range)} · Hình thức: ${r.mode==='live'?'Thi trên lớp':'Thi tại nhà'} · Cấp tham chiếu: HSK ${esc((r.hsk||{}).level)} (3.0)</p></div>
  <div class="sco"><div>HSK Benchmark<b>${r.bench?r.bench.total+'/'+r.bench.max:'—'}</b><span class="mut">${r.bench?`Nghe ${r.bench.nghe} · Đọc ${r.bench.doc}. Điểm mô phỏng nội bộ; mốc đạt HSK 1 công bố: 120`:'Chưa đánh giá'}</span></div>
  <div>MIAO Mastery<b>${r.mastery==null?'—':r.mastery+'/100'}</b><span class="mut">${r.mastery==null?'Chưa đánh giá':r.pending?'Tạm tính, còn '+r.pending+' câu chờ chấm':zh(rank(r.mastery))}</span></div>
  <div>Speaking<b>${r.speak==null?'—':r.speak+'/100'}</b><span class="mut">${r.speak==null?'Pending Speaking Assessment – Chờ thi nói':'Cô chấm trực tiếp'}</span></div></div><br>${r.cnt?`<div class="card"><h2>Số câu đúng, sai</h2><p>Đúng <b>${r.cnt.ok}</b> · Sai <b>${r.cnt.wrong}</b> · Bỏ trống <b>${r.cnt.blank}</b>${r.cnt.wait?' · Chờ chấm <b>'+r.cnt.wait+'</b>':''} · Tổng ${r.cnt.total} câu · Tỉ lệ đúng <b>${r.cnt.acc}%</b></p></div>`:''}
  <div class="card"><h2>Năng lực theo kỹ năng</h2>${s('听力 – Nghe hiểu','nghe')}${s('阅读 – Đọc hiểu','doc')}${s('词汇 – Từ vựng','tu')}${s('语法 – Ngữ pháp','np')}${s('汉字 – Chữ Hán','han')}${s('书写 – Viết','viet')}${bar('发音 – Phát âm',sp.phatam)}${bar('口语 – Giao tiếp',sp.khaungu)}</div>
  <div class="card"><h2>Mức độ nắm vững từng bài</h2>${Object.keys(r.les||{}).map(b=>bar('Bài '+b,pc(r.les[b]),'('+r.les[b].n+' câu)')).join('')}<p class="mut">Mỗi bài chỉ có ít câu hỏi, kết quả dùng để định hướng ôn tập.</p>${weak.length?`<p><b>Cấu trúc cần củng cố:</b> ${weak.map(zh).join('; ')}</p>`:''}</div>
  <div class="card"><h2>Nhận xét của giáo viên</h2>${t('Trình độ tham chiếu',r.level||'Chưa đủ dữ liệu để kết luận')}${t('Nhận xét',r.comment)}${t('Điểm mạnh',r.strong)}${t('Cần cải thiện',r.weak)}${(r.err||[]).map((e,i)=>t(['Lỗi phát âm','Lỗi thanh điệu','Lỗi từ vựng','Lỗi ngữ pháp'][i],e)).join('')}${t('Lộ trình tiếp theo',r.next)}${t('Xếp lớp',r.place)}
  <p class="mut">Chưa có bài kiểm tra đầu vào tương đương nên báo cáo chỉ đánh giá năng lực hiện tại.</p></div>
  ${r.wrong&&r.wrong.length?`<div class="card"><h2>Câu sai và giải thích</h2>${r.wrong.map(w=>`<div class="q"><b>${zh(w.sec.split(' – ')[0])} · Câu ${w.no}</b>${w.q?'<br>'+zh(w.q):''}${w.tr?'<br><span class="mut">Lời nghe:</span> '+zh(w.tr):''}<br>Em chọn: ${w.ans?zh(w.ans):'<i>Bỏ trống</i>'}<br><span class="ok">Đáp án: ${zh(w.key)}</span>${w.ex?'<br>'+zh(w.ex):''}</div>`).join('')}</div>`:''}
  <p><b>Kết quả đánh giá nội bộ của MIAOCHINESE, tham chiếu khung HSK 3.0, không thay thế chứng chỉ HSK chính thức.</b></p>`}

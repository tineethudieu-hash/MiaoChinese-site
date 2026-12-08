// Tự rà mọi bài trong lessons/bai*.html để biết trang cần đọc gì (từ vựng, câu ví dụ, câu bài tập, luyện âm). Thêm bài mới là tự vào hàng đợi audio.
const fs = require('fs'), path = require('path'), vm = require('vm');
const FIX = { '打的': '打滴', '教我们': '交我们', '老师教': '老师交', '数钱': '属钱' };      // trùng bảng sửa đọc trong hàm speak() của bài học
const key = s => { s = String(s || '').replace(/[（(].*?[）)]/g, '').replace(/[^一-鿿0-9A-Za-z]/g, ''); for (const k in FIX) s = s.split(k).join(FIX[k]); return s; };
function lit(src, name) {                                                       // lấy giá trị của "name = [...]" hoặc "{...}"
  const m = new RegExp('(?:const|let|var) ' + name + ' ?= ?(?=[\\[{])').exec(src); if (!m) return null; let i = m.index + m[0].length, d = 0, q = ''; const a = i;
  for (; i < src.length; i++) { const c = src[i]; if (q) { if (c === '\\') i++; else if (c === q) q = ''; } else if (c === '"' || c === "'" || c === '`') q = c; else if ('[{('.includes(c)) d++; else if (']})'.includes(c) && !--d) break; }
  try { return vm.runInNewContext('(' + src.slice(a, i + 1) + ')', {}, { timeout: 500 }); } catch (e) { return null; }
}
const tidy = s => String(s || '').replace(/<[^>]+>/g, '').replace(/[（(].*?[）)]/g, '').replace(/\s*\/\s*/g, '，').replace(/,/g, '，').replace(/\?/g, '？').replace(/!/g, '！').replace(/[….]{2,}/g, '').replace(/\s+/g, '').trim();
let CACHE; function site(dir) {
  if (CACHE && !dir) return CACHE; const D = dir || path.join(__dirname, '..', 'lessons'), out = {}; let L = []; try { L = fs.readdirSync(D).map(f => +(/^bai(\d+)\.html$/.exec(f) || [])[1]).filter(Boolean); } catch (e) {}
  for (const n of L) {
    const s = fs.readFileSync(path.join(D, 'bai' + n + '.html'), 'utf8'), o = [], seen = new Set(), add = (type, t) => { t = tidy(t); const k = key(t); if (type === 'e' && k.length < 5 && !/[。？！]$/.test(t)) type = 'w'; if (!k || /[A-Za-z0-9]/.test(k) || t.length > 60 || seen.has(k)) return; seen.add(k); o.push({ type, t: type === 'e' && !/[。？！]$/.test(t) ? t + (/[吗呢]$|什么$|哪儿$|多少$|怎么样$/.test(k) ? '？' : '。') : t }); };
    const W = lit(s, 'WORDS') || [], C = lit(s.slice(Math.max(0, s.indexOf('id="mc-speak"'))), 'CFG') || {}; for (const w of [...W, ...(C.word || [])]) add('w', w.cn);
    for (const x of lit(s, 'SENTENCE_BUILDER') || []) add('e', x.answer || (x.words || []).join('')); for (const x of lit(s, 'FILL_BLANK') || []) add('e', x.say || (x.before || '') + ((x.options || [])[x.a || 0] || x.answer || '') + (x.after || ''));
    for (const x of lit(s, 'TRANSLATE_SELFCHECK') || []) add('e', x.cn); for (const x of [...(C.sent || []), ...(C.free || [])]) add('e', x.cn);
    if (n <= 3) { const P = k => lit(s, k) || []; [...P('INITIALS'), ...P('FINALS')].forEach(x => add('w', x.ex)); P('TONES').forEach(x => x.set.forEach(h => add('w', h[0]))); P('INIT_PAIRS').forEach(x => { add('w', x[0]); add('w', x[2]); }); [...P('TONE_SETS'), ...P('FINAL_SETS')].forEach(x => x.forEach(h => add('w', h[0]))); P('FINAL_ID').forEach(x => add('w', x[0])); P('SANDHI').forEach(x => add('w', x[3])); P('AUDIO_EXTRA').forEach(x => add('w', x)); }
    out[n] = { title: ((/<title>([^<]*)/.exec(s) || [])[1] || 'Bài ' + n).split(/[·|–-]/).map(x => x.trim()).find(x => /[一-鿿]/.test(x)) || 'Bài ' + n, items: o };
  }
  return dir ? out : CACHE = out;
}
module.exports = { site, key, lit };

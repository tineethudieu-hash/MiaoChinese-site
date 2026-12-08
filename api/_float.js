// Ngân hàng câu MIAO FLOAT. Tự lấy SENTENCE_BUILDER của mọi bài lessons/bai*.html; games/float-data.json bổ sung pinyin, nghĩa, dấu câu, đáp án khác, câu soạn thêm (chờ duyệt).
// Chỉnh sửa của cô nằm ở Redis fl:o (mã câu → {w, alt, vi, st, b}).
const fs = require('fs'), path = require('path'), { lit } = require('./_site.js'), X = require('../games/float-data.json'), LEX = require('../textlab/lex.json'), TL = require('../textlab/lessons.json');
const han = s => String(s || '').replace(/[^一-鿿0-9A-Za-z]/g, ''), sha = s => require('crypto').createHash('sha256').update(s).digest('hex').slice(0, 10);
/* chủ điểm ngữ pháp nhận biết từ câu, theo thứ tự ưu tiên */
const TOPIC = [['还是 (câu lựa chọn)', /还是/], ['又…又…', /又.+又/], ['太…了', /太.+了/], ['一点儿 / 有点儿', /一点|有点儿/], ['离 (khoảng cách)', /离/], ['从…到… / 从…去…', /从.+(到|去|往)/], ['往 + hướng', /往/], ['Vị trí: 有 / 在 / 是 + phương hướng', /[东西南北左右里前后上下]边|屋子里|桌子上|箱子里|瓶子里/], ['对…感兴趣', /对.+感兴趣/], ['Đang làm: 在 / 正在…呢', /正在|正想|在(听|给.+打电话|准备|做什么)|在家呢/], ['跟…一起', /跟.+|一起/], ['Giờ giấc', /点|一刻/], ['能 / 会 / 可以 / 想 / 要', /能|会[^儿]|可以|想|要/], ['Câu chính phản', /([一-鿿])不\1|有没有/], ['Câu hỏi với từ để hỏi', /什么|哪|谁|几|多少|怎么|多大|多远/], ['Câu hỏi 吗', /吗/], ['在 + nơi chốn + động từ', /在.+(学|吃|工作|复习|见|集合|做|休息|聊天)/], ['Liên động: 去 / 来 / 坐 / 用 + động từ', /(去|来|坐|骑|用).+(寄|取|买|看|吃|参观|旅行|学|换|聊|上班|接|喝|借|还)/], ['Lượng từ', /[一两三四五六七八九十几这那][个件把瓶本张支碗斤份座台种辆位]/], ['的 (sở hữu, định ngữ)', /的/], ['Phủ định 不 / 没有', /不|没有/], ['Câu tính từ 很', /很/], ['是', /是/], ['给 + người', /给/], ['请 / 让', /请|让/], ['了 (đã xảy ra)', /了/], ['Từ chỉ thời gian, tần suất', /每天|常|以前|以后|今天|明天|昨天|星期|今年|后年|马上|刚/]];
const DAY = /^(今天|明天|昨天|每天|早上|上午|中午|下午|晚上|最近|今年|后年|现在|星期[一二三四五六天日])$/, CLK = /^(差|十分|一刻|半|点|[一二两三四五六七八九十]+|[一二两三四五六七八九十]+点)$/, WHO1 = /^(我|你|您|他|她|我们|你们|他们|她们|我们俩|代表团|林老师|王老师|麦克|玛丽|爸爸妈妈)$/, WHO2 = /^(我|你|他|她|我们|王)(爸爸|妈妈|哥哥|朋友|老师|学校)$/;
const who = (w, i) => WHO2.test((w[i] || '') + (w[i + 1] || '')) && (w[i] + w[i + 1]).length > 2 ? 2 : WHO1.test(w[i] || '') ? 1 : 0;
/* Thời gian đứng trước hay sau chủ ngữ đều đúng: 我明天去 / 明天我去 */
function swaps(w) {
  let i = 0, s = who(w, 0), S, T = []; const take = k => { const a = k; while (DAY.test(w[k] || '')) k++; if (k === a) return k; let c = k, dot = 0; while (CLK.test(w[c] || '')) { if (/点/.test(w[c])) dot = 1; c++; } return dot ? c : k; };
  if (s) { i = take(s); if (i === s) return []; S = w.slice(0, s); T = w.slice(s, i); } else { const a = take(0); s = who(w, a); if (!a || !s) return []; S = w.slice(a, a + s); T = w.slice(0, a); i = a + s; } const R = w.slice(i); if (!R.length) return [];
  const o = [[...S, ...T, ...R]]; T.forEach((t, k) => { if (DAY.test(t) || k === T.length - 1) o.push([...T.slice(0, k + 1), ...S, ...T.slice(k + 1), ...R]); }); return o.map(x => x.join(''));
}
function pinyin(D) { const memo = {}; return w => { if (w in memo) return memo[w]; if (D[w]) return memo[w] = D[w]; const n = w.length, best = [[]]; for (let i = 1; i <= n; i++) for (let j = 0; j < i; j++) { const p = D[w.slice(j, i)]; if (best[j] && p && (!best[i] || best[j].length + 1 < best[i].length)) best[i] = [...best[j], p]; } return memo[w] = n && best[n] ? best[n].join(' ') : ''; }; }
let BASE; function base() {
  if (BASE) return BASE; const dir = path.join(__dirname, '..', 'lessons'), D = {}, L = {}, Q = []; let N = []; try { N = fs.readdirSync(dir).map(f => +(/^bai(\d+)\.html$/.exec(f) || [])[1]).filter(Boolean).sort((a, b) => a - b); } catch (e) {}
  for (const b of N) {
    const s = fs.readFileSync(path.join(dir, 'bai' + b + '.html'), 'utf8'), T = {}, W = lit(s, 'WORDS') || []; for (const w of W) if (/^[一-鿿]+$/.test(w.cn) && w.py && !D[w.cn]) D[w.cn] = w.py.trim(); for (const t of lit(s, 'TRANSLATE_SELFCHECK') || []) { T[han(t.cn)] = t.vi; if (/^[一-鿿]{1,5}$/.test(t.cn) && t.py && !D[t.cn]) D[t.cn] = t.py.trim(); }
    L[b] = { words: W.map(w => w.cn).filter(c => /^[一-鿿]{1,4}$/.test(c)), title: ((/<title>([^<]*)/.exec(s) || [])[1] || '').split(/[·|–-]/).map(x => x.trim()).find(x => /[一-鿿]/.test(x)) || '' };
    for (const x of lit(s, 'SENTENCE_BUILDER') || []) { const k = han(x.answer), w = (x.words || []).map(c => /[一-鿿]/.test(c) ? c : '').filter(Boolean); Q.push({ b, w, s: X.say[k] || x.answer, vi: x.vi || T[k] || X.vi[b + ':' + k] || '', alt: (x.alt || []).concat(X.alt[k] || []), st: X.hide[b + ':' + k] ? 'off' : 'ok', note: X.hide[b + ':' + k], src: 'lesson' }); }
  }
  for (const x of X.add) { const w = x.w.replace(/[，。？！]/g, '').split('/'); if (Q.some(q => q.b === x.b && han(q.s) === han(x.w))) continue; Q.push({ b: x.b, w, s: x.w.replace(/\//g, ''), vi: x.vi, alt: X.alt[han(x.w)] || [], st: 'pending', src: 'ai' }); }
  for (const q of Q) q.id = 'f' + q.b + '-' + sha(han(q.s)); return BASE = { Q, L, D: { ...LEX, ...D, ...X.py } };
}
/* O: chỉnh sửa của cô. Trả mọi câu (kể cả chờ duyệt, ẩn); câu dưới 3 thẻ hoặc trên 12 thẻ không vào game */
function bank(O) {
  const { Q, L, D } = base(), py = pinyin(D), out = [], seen = new Set(), all = Q.map(q => ({ ...q, ...(O[q.id] || {}), id: q.id })); for (const id in O) if (O[id].src === 'co') all.push({ alt: [], vi: '', st: 'ok', ...O[id], id });
  for (const q of all) { const w = q.w.filter(Boolean), s = q.s, k = han(s), ok = w.length >= 3 && w.length <= 12 && /[。？！]$/.test(s) && han(w.join('')) === k; if (seen.has(q.b + k)) continue; seen.add(q.b + k); const c1 = s.split(/[，。？！]/)[0], head = []; for (const x of w) { if (han(head.join('') + x).length > han(c1).length) break; head.push(x); }
    const rest = k.slice(han(head.join('')).length), v = new Set([...swaps(head).map(x => han(x) + rest), ...(q.alt || []).map(han)]); v.delete(k); out.push({ id: q.id, b: q.b, w, p: w.map(x => py(x.replace(/[《》]/g, '')) || py(x)), s, vi: q.vi, alt: [...v], g: (x => x.length ? x : ['Trật tự câu cơ bản'])(TOPIC.filter(t => t[1].test(k)).slice(0, 3).map(t => t[0])), st: ok ? q.st : 'off', src: q.src, ...(q.note || !ok ? { note: q.note || 'Cụm từ, hoặc số thẻ ngoài khoảng 3–12' } : {}) }); }
  return { q: out, lessons: [...new Set([...Object.keys(L).map(Number), ...out.map(q => q.b)])].sort((a, b) => a - b).map(b => ({ b, level: b <= 15 ? 1 : b <= 30 ? 2 : 3, title: (TL[b] || L[b] || {}).title || '', words: ((L[b] || {}).words || []).map(w => [w, py(w)]).filter(x => x[1]) })) };
}
/* Câu đã duyệt → hàng đợi audio (textlab.js tự bỏ câu đã có) */
const extra = O => bank(O).q.filter(q => q.st === 'ok');
module.exports = { bank, extra, han };

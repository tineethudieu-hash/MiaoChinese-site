// MIAO TEACHER HUB 教师中心: tài khoản giáo viên, đăng nhập một lần cho mọi module quản trị, phân quyền ở máy chủ.
// Khoá Redis "ac:". Mật khẩu băm scrypt (muối riêng), không lưu văn bản thuần. PIN Apps Script chỉ lưu đã mã hoá (ac:cfg.pin) để lấy sổ học viên và gửi email.
const crypto = require('crypto');
const { R, E, J, HJ, rnd, norm, SCRIPT_URL, sealPin, unsealPin } = require('./assess.js').lib, { gate, MODS } = require('./_auth.js');
const TTL = 43200, LONG = 30 * 86400, SITE = 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'miaochinese-site.vercel.app');
const hash = (p, salt) => crypto.scryptSync(String(p), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
const strong = p => typeof p === 'string' && p.length >= 10 && /[a-zA-Zà-ỹÀ-Ỹ]/.test(p) && /\d/.test(p);
const uname = u => String(u || '').trim().toLowerCase();
const okName = u => /^[a-z0-9._-]{3,30}$/.test(u);
const okMail = e => !e || /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(e);
const cfg = async () => J((await R(['GET', 'ac:cfg']))[0]) || {};
const user = async u => J((await R(['HGET', 'ac:users', uname(u)]))[0]);
const putU = u => R(['HSET', 'ac:users', u.u, JSON.stringify(u)]);
const pub = u => ({ u: u.u, name: u.name, role: u.role, perms: u.role === 'owner' ? Object.keys(MODS) : (u.perms || []), email: u.email || '', off: !!u.off, created: u.created });
async function report(pin) { const j = await (await fetch(SCRIPT_URL + '?' + new URLSearchParams({ action: 'report', pin }))).json().catch(() => null); if (!j) throw new E(502, 'Chưa kết nối được Google Sheet học viên, thử lại sau.'); return j; }
const rosterOf = j => (j.students || []).filter(s => s.inRoster !== false && !/^(nghỉ|nghi)$/i.test(norm(s.status))).map(s => ({ name: s.student, cls: s.cls, group: s.group || '' }));
async function session(u, long) {                                                 // phiên chung cho mọi module (as:tk dùng lại cách kiểm tra cũ)
  const c = await cfg(), tk = rnd(24), ex = long ? LONG : TTL;
  await R(['SET', 'as:tk:' + tk, c.pin || 'acct', 'EX', ex], ['SET', 'ac:s:' + tk, JSON.stringify({ u: u.u, at: Date.now() }), 'EX', ex]);
  if (c.pin) { const pin = unsealPin(c.pin); if (pin) try { const j = await report(pin); if (j.ok) await R(['SET', 'as:roster', JSON.stringify(rosterOf(j))]); } catch (e) {} }
  return { tk, exp: Date.now() + ex * 1000, user: pub(u) };
}
async function limit(k) { const [n] = await R(['GET', 'ac:fail:' + k]); if (+n >= 8) throw new E(429, 'Nhập sai nhiều lần. Thử lại sau 15 phút.'); }
const fail = k => R(['INCR', 'ac:fail:' + k], ['EXPIRE', 'ac:fail:' + k, 900]);
async function mail(to, subject, html) {
  const c = await cfg(), pin = unsealPin(c.pin); if (!pin) throw new E(409, 'Chưa có PIN Apps Script để gửi email.');
  const r = await fetch(SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'mail', pin, to, subject, html }), redirect: 'follow', signal: AbortSignal.timeout(20000) }), j = J(await r.text());
  if (!j || !j.ok) throw new E(502, 'Chưa gửi được email' + (j && j.error ? ': ' + j.error : ' (Apps Script chưa bật gửi email)') + '.');
}
// sao lưu danh mục dữ liệu trước khi chuyển sang tài khoản (chỉ đọc, không đổi dữ liệu nào)
async function backup() {
  const keys = ['as:sessions', 'as:exams', 'rf:camps', 'tl:live', 'tl:text', 'as:mail'], vals = await R(...keys.map(k => ['HGETALL', k])), [ro, au] = await R(['GET', 'as:roster'], ['GET', 'au:set']);
  const snap = { at: Date.now(), roster: J(ro), auSet: J(au), ...Object.fromEntries(keys.map((k, i) => [k, HJ(vals[i])])) }; await R(['SET', 'ac:backup:' + new Date().toISOString().slice(0, 10), JSON.stringify(snap)]); return Object.fromEntries(keys.map((k, i) => [k, Object.keys(HJ(vals[i])).length]));
}
const ipOf = req => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'x').split(',')[0].trim();

const P = {                                                                       // không cần đăng nhập
  async state() { const c = await cfg(); return { activated: !!c.owner, mail: !!c.pin }; },
  // Lần đầu: nâng cấp tài khoản giáo viên đang dùng (PIN báo cáo) thành Super Admin. Chỉ làm được một lần.
  async activate(b, ip) {
    const c = await cfg(); if (c.owner) throw new E(409, 'Tài khoản Super Admin đã được kích hoạt. Cô đăng nhập hoặc dùng Quên mật khẩu.');
    await limit(ip); const j = await report(String(b.pin || '')); if (!j.ok) { await fail(ip); throw new E(403, 'Mã PIN báo cáo chưa đúng.'); }
    const u = uname(b.u); if (!okName(u)) throw new E(400, 'Tên đăng nhập 3–30 ký tự: chữ không dấu, số, dấu chấm, gạch.'); if (!strong(b.p)) throw new E(400, 'Mật khẩu cần ít nhất 10 ký tự, có cả chữ và số.'); if (!okMail(b.email)) throw new E(400, 'Email chưa đúng.');
    const [ok] = await R(['SET', 'ac:lock:activate', '1', 'NX', 'EX', 30]); if (!ok) throw new E(409, 'Đang kích hoạt, thử lại sau ít giây.');
    const counts = await backup(), salt = rnd(16), acc = { u, name: String(b.name || 'Tinee Nguyễn / Cô Diệu').trim().slice(0, 60), role: 'owner', salt, hash: hash(b.p, salt), email: String(b.email || '').trim().toLowerCase(), created: Date.now() };
    await putU(acc); await R(['SET', 'ac:cfg', JSON.stringify({ ...c, owner: u, pin: sealPin(String(b.pin)), at: Date.now() })], ['SET', 'as:roster', JSON.stringify(rosterOf(j))]);
    return { ...(await session(acc, !!b.long)), backup: counts };
  },
  async login(b, ip) {
    const u = uname(b.u); await limit(ip); await limit('u:' + u); const acc = await user(u);
    if (!acc || acc.off || hash(b.p || '', acc.salt) !== acc.hash) { await fail(ip); await fail('u:' + u); throw new E(403, 'Tên đăng nhập hoặc mật khẩu chưa đúng.'); }
    await R(['DEL', 'ac:fail:u:' + u]); return session(acc, !!b.long);
  },
  // Quên mật khẩu, cách 1: gửi link đặt lại tới email khôi phục (qua Apps Script). Không cho biết tài khoản có tồn tại hay không.
  async forgot(b, ip) {
    await limit(ip); const acc = await user(b.u); await fail(ip);
    if (acc && acc.email && !acc.off) { const t = rnd(24); await R(['SET', 'ac:rs:' + t, acc.u, 'EX', 1800]); await mail(acc.email, 'MIAOCHINESE · Đặt lại mật khẩu Teacher Hub', `<div style="font-family:'Times New Roman',serif;font-size:16px"><p>Có yêu cầu đặt lại mật khẩu MIAO TEACHER HUB cho tài khoản <b>${acc.u}</b>.</p><p><a href="${SITE}/teacher/?reset=${t}">Đặt mật khẩu mới</a> (hiệu lực 30 phút, dùng một lần).</p><p>Nếu không phải cô yêu cầu, cô bỏ qua email này; mật khẩu cũ vẫn giữ nguyên.</p></div>`).catch(() => {}); }
    return { ok: true };
  },
  async reset(b) {
    const [u] = await R(['GET', 'ac:rs:' + String(b.t || '')]); if (!u) throw new E(410, 'Link đặt lại đã hết hạn hoặc đã dùng.'); if (!strong(b.p)) throw new E(400, 'Mật khẩu cần ít nhất 10 ký tự, có cả chữ và số.');
    const acc = await user(u); acc.salt = rnd(16); acc.hash = hash(b.p, acc.salt); acc.upd = Date.now(); await putU(acc); await R(['DEL', 'ac:rs:' + b.t]); return session(acc, false);
  },
  // Quên mật khẩu, cách 2 (chỉ Super Admin): xác minh bằng PIN báo cáo trong Google Sheet của cô
  async resetPin(b, ip) {
    await limit(ip); const c = await cfg(), acc = c.owner && await user(c.owner); if (!acc) throw new E(409, 'Chưa kích hoạt tài khoản.');
    const j = await report(String(b.pin || '')); if (!j.ok) { await fail(ip); throw new E(403, 'Mã PIN báo cáo chưa đúng.'); } if (!strong(b.p)) throw new E(400, 'Mật khẩu cần ít nhất 10 ký tự, có cả chữ và số.');
    acc.salt = rnd(16); acc.hash = hash(b.p, acc.salt); acc.upd = Date.now(); await putU(acc); await R(['SET', 'ac:cfg', JSON.stringify({ ...c, pin: sealPin(String(b.pin)) })]); return { ...(await session(acc, false)), u: acc.u };
  }
};
const T = {                                                                       // cần phiên Teacher Hub
  async me(b, s) { const c = await cfg(); return { user: s.legacy ? { u: '', name: 'Cô Diệu (phiên PIN cũ)', role: 'owner', perms: Object.keys(MODS) } : pub(await user(s.u)), mods: MODS, activated: !!c.owner, mail: !!c.pin }; },
  async logout(b) { await R(['DEL', 'as:tk:' + b.tk], ['DEL', 'ac:s:' + b.tk]); return { ok: true }; },
  async password(b, s) { const acc = await user(s.u); if (!acc || hash(b.old || '', acc.salt) !== acc.hash) throw new E(403, 'Mật khẩu hiện tại chưa đúng.'); if (!strong(b.p)) throw new E(400, 'Mật khẩu mới cần ít nhất 10 ký tự, có cả chữ và số.'); acc.salt = rnd(16); acc.hash = hash(b.p, acc.salt); acc.upd = Date.now(); await putU(acc); return { ok: true }; },
  async profile(b, s) { const acc = await user(s.u); if (b.name != null) acc.name = String(b.name).trim().slice(0, 60) || acc.name; if (b.email != null) { const e = String(b.email).trim().toLowerCase(); if (!okMail(e)) throw new E(400, 'Email chưa đúng.'); acc.email = e; } await putU(acc); return { user: pub(acc) }; },
  async report(b, s) { await own(s, 'students'); const c = await cfg(), pin = unsealPin(c.pin); if (!pin) throw new E(409, 'Chưa có PIN Apps Script. Cô cập nhật ở Cài đặt.'); const j = await report(pin); if (!j.ok) throw new E(409, 'PIN Apps Script đã đổi. Cô cập nhật ở Cài đặt.'); await R(['SET', 'as:roster', JSON.stringify(rosterOf(j))]); return j; },
  async lessons(b, s) { await own(s, ['students', 'textlab', 'games']); const { site } = require('./_site.js'), S = site(), L = require('../textlab/lessons.json'); const out = {}; for (const n in S) out[n] = { b: +n, title: S[n].title }; for (const n in L) out[n] = { ...(out[n] || { b: +n }), title: (out[n] || {}).title || L[n].title, lab: true }; return { lessons: Object.values(out).sort((a, z) => a.b - z.b) }; },
  // chỉ Super Admin
  async pin(b, s) { await own(s); const j = await report(String(b.pin || '')); if (!j.ok) throw new E(403, 'Mã PIN báo cáo chưa đúng.'); const c = await cfg(); await R(['SET', 'ac:cfg', JSON.stringify({ ...c, pin: sealPin(String(b.pin)) })]); return { ok: true }; },
  async users(b, s) { await own(s); const [v] = await R(['HGETALL', 'ac:users']); return { users: Object.values(HJ(v)).map(pub), mods: MODS }; },
  async userSave(b, s) {
    await own(s); const u = uname(b.u); let acc = await user(u); if (acc && acc.role === 'owner') throw new E(409, 'Không sửa tài khoản Super Admin ở đây.');
    if (!acc) { if (!okName(u)) throw new E(400, 'Tên đăng nhập 3–30 ký tự: chữ không dấu, số, dấu chấm, gạch.'); if (!strong(b.p)) throw new E(400, 'Mật khẩu tạm cần ít nhất 10 ký tự, có cả chữ và số.'); acc = { u, role: 'teacher', created: Date.now(), salt: rnd(16) }; acc.hash = hash(b.p, acc.salt); }
    else if (b.p) { if (!strong(b.p)) throw new E(400, 'Mật khẩu tạm cần ít nhất 10 ký tự, có cả chữ và số.'); acc.salt = rnd(16); acc.hash = hash(b.p, acc.salt); }
    acc.name = String(b.name || acc.name || u).trim().slice(0, 60); acc.perms = (b.perms || []).filter(m => MODS[m]); acc.off = !!b.off; if (b.email != null) { if (!okMail(b.email)) throw new E(400, 'Email chưa đúng.'); acc.email = String(b.email).trim().toLowerCase(); }
    await putU(acc); return { user: pub(acc) };
  }
};
async function own(s, mods) { if (s.role === 'owner') return; if (!mods) throw new E(403, 'Chỉ Super Admin dùng được chức năng này.'); if (![].concat(mods).some(m => (s.perms || []).includes(m))) throw new E(403, 'Tài khoản chưa được cấp quyền dùng chức năng này.'); }

module.exports = async (req, res) => {
  const send = (c, o) => { res.statusCode = c; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(o)); };
  try {
    if (req.method !== 'POST') return send(405, { error: 'POST' });
    let b = req.body; if (typeof b === 'string') b = J(b); b = b || {}; const a = String(b.a || ''), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    if (has(P, a)) return send(200, await P[a](b, ipOf(req)));
    if (has(T, a)) { let s; try { s = await gate(R, b.tk, []); } catch (x) { return send(x.s || 401, { error: x.message }); } return send(200, await T[a](b, s)); }
    send(400, { error: 'Lệnh không hợp lệ.' });
  } catch (e) { if (e instanceof E) return send(e.s, { error: e.message, ...(e.x || {}) }); console.error(e); send(500, { error: 'Máy chủ gặp lỗi, thử lại sau ít giây.' }); }
};

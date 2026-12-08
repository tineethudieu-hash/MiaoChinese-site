// Chỉnh audio đề thi không gọi API: tăng tốc lời đọc giữ cao độ (WSOLA), giữ đúng khoảng nghỉ trước câu hỏi, cân âm lượng từng lượt nói.
const V = require('./_voice.js'), rms = (x, a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
async function decode(buf) {
  if (buf.slice(0, 4).toString() === 'RIFF') return V.readWav(buf);
  const { MPEGDecoder } = await import('mpg123-decoder'), d = new MPEGDecoder(); await d.ready; try { const r = d.decode(new Uint8Array(buf)); if (!r.samplesDecoded) throw new Error('Không giải mã được MP3'); return { x: Float32Array.from(r.channelData[0].subarray(0, r.samplesDecoded)), sr: r.sampleRate }; } finally { d.free(); }
}
// Các đoạn có tiếng [đầu, cuối] (mẫu); chỉ tách khi lặng từ min giây trở lên
function spans(x, sr, min) {
  const N = Math.round(sr * 0.01), n = Math.floor(x.length / N), e = []; let pk = 0; for (let i = 0; i < n; i++) { e.push(rms(x, i * N, i * N + N)); pk = Math.max(pk, e[i]); }
  const th = Math.max(0.0015, pk * 0.02), o = []; for (let i = 0; i < n; i++) if (e[i] > th) { const l = o[o.length - 1]; if (l && (i - l[1]) * 0.01 < min) l[1] = i + 1; else o.push([i, i + 1]); } return o.filter(s => s[1] - s[0] > 4).map(s => [s[0] * N, s[1] * N]);
}
function wsola(x, sr, rate) {                                                     // giữ cao độ
  const W = Math.round(sr * 0.03) & ~1, H = W / 2, S = Math.round(sr * 0.01), n = Math.ceil(x.length / rate), y = new Float32Array(n + W), at = i => i >= 0 && i < x.length ? x[i] : 0, win = Float32Array.from({ length: W }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / W)); let p = 0;
  for (let i = 0; i < H; i++) y[i] = at(i) * (1 - win[i]);                        // nửa khung đầu
  for (let k = 0; k * H < n; k++) {
    let q = Math.round(k * H * rate); if (k) { const t = p + H; let best = -Infinity, b = q; for (let d = -S; d <= S; d++) { let c = 0, g = 1e-9; for (let i = 0; i < W; i += 2) { const v = at(q + d + i); c += v * at(t + i); g += v * v; } c /= Math.sqrt(g); if (c > best) { best = c; b = q + d; } } q = b; }
    for (let i = 0; i < W; i++) if (k * H + i < y.length) y[k * H + i] += at(q + i) * win[i]; p = q;
  } return y.subarray(0, n);
}
// Đưa về -16 LUFS, đỉnh -1 dBFS bằng bộ giới hạn mềm (nhìn trước 5 ms), không cắt ngọn sóng
function loud(x, sr) {
  const C = 0.88, L = Math.round(sr * 0.005), rel = Math.exp(-1 / (sr * 0.06)); let g = Math.pow(10, (-16 - V.lufs(x, sr)) / 20), y = x;
  for (let t = 0; t < 4; t++) {
    const need = new Float32Array(x.length), m = new Float32Array(x.length); for (let i = 0; i < x.length; i++) need[i] = Math.min(1, C / Math.max(1e-9, Math.abs(x[i] * g)));
    const dq = []; for (let i = 0, j = 0; i < x.length; i++) { for (; j < x.length && j <= i + L; j++) { while (dq.length && need[dq[dq.length - 1]] >= need[j]) dq.pop(); dq.push(j); } while (dq[0] < i) dq.shift(); m[i] = need[dq[0]]; }
    let r = 1; for (let i = 0; i < m.length; i++) { r = m[i] < r ? m[i] : 1 - (1 - r) * rel; r = Math.min(r, m[i]); m[i] = r; }
    y = new Float32Array(x.length); let s = 0; for (let i = -L; i < x.length; i++) { s += i + L < m.length ? m[i + L] : 1; if (i - 1 >= 0) s -= m[i - 1]; if (i >= 0) y[i] = x[i] * g * Math.min(need[i], s / (L + 1)); }
    const d = -16 - V.lufs(y, sr); if (Math.abs(d) < 0.1) break; g *= Math.pow(10, Math.max(-6, Math.min(6, d)) / 20);
  } return y;
}
// ask: lời nghe có câu “问：” ở cuối → tìm khoảng nghỉ lúc ghép (1,2 giây + phần chừa đầu cuối = 1,48), đặt lại đúng 1,2 giây
function tune(x, sr, rate, ask) {
  const all = spans(x, sr, 0.3); if (!all.length) throw new Error('Âm thanh trống'); let cut = -1, big = 0.9 * sr; if (ask) { const G = all.map((s, i) => i ? s[0] - all[i - 1][1] : 0); cut = G.findLastIndex(g => Math.abs(g / sr - 1.48) < 0.15); if (cut < 0) G.forEach((g, i) => { if (g > big) { big = g; cut = i; } }); if (cut < 0) throw new Error('Không thấy khoảng nghỉ trước câu hỏi'); }
  const ref = V.lufs(x, sr), out = [new Float32Array(Math.round(sr * 0.1))], pad = Math.round(sr * 0.03), F = Math.round(sr * 0.008);
  all.forEach((s, i) => {
    const a = Math.max(0, s[0] - pad), b = Math.min(x.length, s[1] + pad), y = Float32Array.from(rate === 1 ? x.subarray(a, b) : wsola(x.subarray(a, b), sr, rate)), l = (b - a) / sr > 0.45 ? V.lufs(y, sr) : ref, g = Math.pow(10, Math.max(-5, Math.min(5, l < -60 ? 0 : ref - l)) / 20);
    for (let k = 0; k < y.length; k++) y[k] *= g * Math.min(1, k / F, (y.length - 1 - k) / F);
    if (i) out.push(new Float32Array(Math.max(0, Math.round((i === cut ? 1.2 : Math.min(0.6, (s[0] - all[i - 1][1]) / sr / rate)) * sr) - Math.round(2 * pad / rate)))); out.push(y);
  }); out.push(new Float32Array(Math.round(sr * 0.15)));
  const z = new Float32Array(out.reduce((n, o) => n + o.length, 0)); let p = 0; for (const o of out) { z.set(o, p); p += o.length; }
  const y = loud(z, sr), s = new Int16Array(y.length); let clip = 0; for (let i = 0; i < y.length; i++) { if (Math.abs(y[i]) > 0.999) clip++; s[i] = Math.round(Math.max(-1, Math.min(1, y[i])) * 32767); }
  const S = spans(y, sr, 0.3); return { s, sr, dur: s.length / sr, lufs: Math.round(V.lufs(y, sr) * 10) / 10, clip, gap: S.length > 1 ? Math.round(Math.max(...S.slice(1).map((q, i) => q[0] - S[i][1])) / sr * 100) / 100 : 0 };
}
module.exports = { decode, spans, wsola, loud, tune };

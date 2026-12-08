// MIAO AUDIO STANDARD — giọng, Style, gọi Gemini TTS và xử lý âm thanh. Dùng chung cho Text Lab và MIAO ASSESSMENT. Khoá chỉ ở biến môi trường GEMINI_API_KEY.
const MODEL = process.env.ASSESS_TTS_MODEL || 'gemini-3.8-flash-tts', VOICE = { f: 'Sulafat', m: 'Charon' };
// w, e, d, p: nhịp chỉnh lại ngày 08/12/2026 theo góp ý của cô (không kéo dài âm tiết, không ngắt máy móc)
const STYLE = {
  w: 'Clear, careful Mandarin teaching pace, slightly slow but never dragged. Standard Putonghua pronunciation, crisp initials and finals, accurate full tones, natural tone sandhi and neutral tones. Say each word as one natural unit, without prolonging vowels or separating syllables. Read only the given text, once, with nothing added.',
  e: 'Moderately slow, natural teaching pace, a little slower than everyday conversation. Standard spoken Mandarin with accurate tones, natural tone sandhi and neutral tones, meaningful phrasing and sentence stress. Keep each sentence connected and fluent, never word by word, without prolonged syllables or mechanical pauses. Read only the given text, once, with nothing added.',
  d: 'Natural, fluent conversational Mandarin, slightly slower than everyday speech for learners, never dragging. Standard Putonghua with accurate tones, natural tone sandhi and neutral tones. Friendly and expressive, with real question and response intonation. Connected phrasing without mechanical pauses. Read only the assigned spoken line.',
  p: 'Natural, fluent storytelling Mandarin, slightly slower than everyday speech for learners, never dragging. Standard Putonghua with accurate tones, natural tone sandhi and neutral tones. Warm and expressive, with natural sentence stress and connected phrasing. Read the whole text in one continuous take, with nothing added.',
  x: 'Natural and fluent Standard Mandarin Chinese at a moderately paced HSK 1–2 listening assessment speed. Slightly slower than everyday conversation, but never overly slow or syllable-by-syllable. Maintain accurate tones, natural tone sandhi, neutral tones, sentence stress and conversational rhythm. Avoid exaggerated articulation, prolonged syllables and unnecessary pauses.', // đề thi HSK 1–2, cô duyệt 08/12/2026
  l: 'Natural spoken Mandarin at an authentic conversational pace. Clear articulation, accurate tones and natural sentence rhythm. Use realistic sentence stress, tone sandhi and neutral tones. Avoid exaggerated teaching pronunciation. Maintain natural pauses and conversational intonation.'
};
function quota(e) { const D = (e || {}).details || [], v = D.flatMap(d => d.violations || []), x = v.find(q => /PerDay/i.test(q.quotaId)) || v[0] || {}; return { quota: x.quotaId, limit: x.quotaValue, wait: 1000 * parseFloat((D.find(d => d.retryDelay) || {}).retryDelay || 0) }; }
// lines: [['f'|'m', câu]] → WAV (Buffer). Không gọi thẳng: đi qua pay() trong _budget.js
async function tts(lines, style, ms, key) {
  const who = [...new Set(lines.map(t => t[0]))], two = who.length > 1;
  const parts = lines.map(t => ({ text: t[1], speech_metadata: { ...(two ? { speaker: t[0] } : {}), style } }));
  const speechConfig = two ? { multiSpeakerVoiceConfig: { speakerVoiceConfigs: who.map(w => ({ speaker: w, voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE[w] } } })) } } : { voiceConfig: { voice: VOICE[who[0]] } };
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', { method: 'POST', signal: AbortSignal.timeout(ms || 45000), headers: { 'x-goog-api-key': (key || process.env.GEMINI_API_KEY).trim(), 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature: 1, responseModalities: ['AUDIO'], speechConfig } }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error('Google TTS ' + r.status + ' ' + String((j.error || {}).status || '').slice(0, 60) + ' ' + ((((j.error || {}).details || []).flatMap(d => d.violations || []).map(v => (v.quotaId || v.quotaMetric || '') + '=' + (v.quotaValue || 0)).join(', ')) || String((j.error || {}).message || '').replace(/AIza[\w-]+/g, '***')).slice(0, 220)), { code: r.status, ...quota(j.error) });
  const d = (((((j.candidates || [])[0] || {}).content || {}).parts || []).find(p => p.inlineData) || {}).inlineData; if (!d || !d.data) throw new Error('Google TTS không trả âm thanh');
  const b = Buffer.from(d.data, 'base64'), w = b.slice(0, 4).toString() === 'RIFF' ? b : toWav(b, +((/rate=(\d+)/.exec(d.mimeType || '') || [])[1] || 24000));
  if (w.length < 8000 || w.length > 3000000) throw new Error('Google TTS trả âm thanh bất thường'); w.usage = j.usageMetadata; return w;
}
function toWav(pcm, sr) {
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]);
}
function readWav(b) {                                                             // PCM 16-bit; nhiều kênh thì trộn về mono
  if (b.slice(0, 4).toString() !== 'RIFF') throw new Error('Không phải tệp WAV'); let p = 12, sr = 24000, ch = 1, bits = 16, f = 1, data;
  while (p + 8 <= b.length) { const id = b.toString('latin1', p, p + 4); let n = b.readUInt32LE(p + 4); if (id === 'fmt ') { f = b.readUInt16LE(p + 8); ch = b.readUInt16LE(p + 10); sr = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22); } if (id === 'data') { data = b.slice(p + 8, Math.min(b.length, p + 8 + n)); break; } p += 8 + n + (n & 1); }
  if (!data || bits !== 16 || (f !== 1 && f !== 65534)) throw new Error('WAV phải là PCM 16-bit');
  const n = Math.floor(data.length / 2 / ch), x = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < ch; c++) s += data.readInt16LE((i * ch + c) * 2); x[i] = s / ch / 32768; } return { x, sr };
}
// Độ lớn theo ITU-R BS.1770 (lọc K, hai cổng), mono
function lufs(x, sr) {
  const bq = (b, a) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return v => { const y = b[0] * v + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; return y; }; };
  let K = Math.tan(Math.PI * 1681.974450955533 / sr), Q = 0.7071752369554196, Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416), a0 = 1 + K / Q + K * K;
  const f1 = bq([(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]);
  K = Math.tan(Math.PI * 38.13547087602444 / sr); Q = 0.5003270373238773; a0 = 1 + K / Q + K * K; const f2 = bq([1, -2, 1], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]);
  const y = new Float64Array(x.length + 1); for (let i = 0; i < x.length; i++) { const v = f2(f1(x[i])); y[i + 1] = y[i] + v * v; }
  const W = Math.min(x.length, Math.round(0.4 * sr)), H = Math.max(1, Math.round(0.1 * sr)), z = []; for (let i = 0; i + W <= x.length; i += H) z.push((y[i + W] - y[i]) / W);
  const L = e => -0.691 + 10 * Math.log10(e || 1e-12), avg = a => a.reduce((p, q) => p + q, 0) / a.length, g = z.filter(e => L(e) > -70); if (!g.length) return -99; const t = L(avg(g)) - 10; return L(avg(g.filter(e => L(e) > t)));
}
// Cắt lặng đầu/cuối (chừa 100 / 180 ms để không mất phụ âm đầu, âm cuối), đưa về -16 LUFS, đỉnh tối đa -1 dBFS. Không đổi cao độ, tốc độ.
function master(wav) {
  const { x, sr } = readWav(wav), N = Math.round(sr * 0.01); let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v)); if (pk < 0.005) throw new Error('Âm thanh trống');
  const th = Math.max(0.0025, pk * 0.012), loud = i => { let s = 0; for (let k = i; k < i + N && k < x.length; k++) s += x[k] * x[k]; return Math.sqrt(s / N) > th; };
  let a = 0, b = x.length; while (a < b - N && !loud(a)) a += N; while (b > a + N && !loud(b - N)) b -= N; a = Math.max(0, a - Math.round(sr * 0.1)); b = Math.min(x.length, b + Math.round(sr * 0.18));
  const y = x.slice(a, b); let clip = 0; for (const v of y) if (Math.abs(v) > 0.999) clip++; const l = lufs(y, sr); let mx = 0; for (const v of y) mx = Math.max(mx, Math.abs(v));
  const g = Math.min(Math.pow(10, (-16 - l) / 20), 0.891 / mx), F = Math.round(sr * 0.008), s = new Int16Array(y.length);
  for (let i = 0; i < y.length; i++) s[i] = Math.round(Math.max(-1, Math.min(1, y[i] * g * Math.min(1, i / F, (y.length - 1 - i) / F))) * 32767);
  return { s, sr, dur: s.length / sr, lufs: Math.round((l + 20 * Math.log10(g)) * 10) / 10, clip };
}
let LAME; async function lame() { if (LAME === undefined) { try { const m = await import('@breezystack/lamejs'); LAME = m.Mp3Encoder ? m : m.default; } catch (e) { LAME = null; } } return LAME; }
async function encode(m) {                                                        // MP3 128 kbps mono; thiếu bộ mã hoá thì giữ WAV
  const L = await lame(); if (!L) return { type: 'audio/wav', buf: toWav(Buffer.from(m.s.buffer, m.s.byteOffset, m.s.byteLength), m.sr) };
  const e = new L.Mp3Encoder(1, m.sr, 128), o = []; for (let i = 0; i < m.s.length; i += 1152) o.push(Buffer.from(e.encodeBuffer(m.s.subarray(i, i + 1152)))); o.push(Buffer.from(e.flush())); return { type: 'audio/mpeg', buf: Buffer.concat(o) };
}
module.exports = { MODEL, VOICE, STYLE, tts, toWav, readWav, lufs, master, encode, lame };

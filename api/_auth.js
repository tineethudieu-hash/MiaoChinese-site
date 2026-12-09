// MIAO TEACHER HUB: kiểm tra phiên và quyền ở máy chủ cho mọi module quản trị (đăng nhập một lần).
// Phiên: as:tk:{tk} (giá trị = PIN Apps Script đã mã hoá, để gửi email / lấy sổ học viên) + ac:s:{tk} (tài khoản, vai trò).
// Phiên cũ tạo bằng PIN (trước khi có tài khoản) không có ac:s: chỉ còn hiệu lực tới khi hết hạn, coi như chủ tài khoản.
const MODS = { assess: 'MIAO ASSESSMENT', reflect: 'MIAO REFLECTION', stories: 'MIAO STORIES', audio: 'Audio Manager', textlab: 'Text Lab', games: 'Classroom Games', students: 'Lớp học, học viên, báo cáo' };
class Deny extends Error { constructor(s, m) { super(m); this.s = s; } }
async function gate(R, tk, mods) {
  tk = String(tk || ''); if (!/^[0-9a-f]{48}$/.test(tk)) throw new Deny(401, 'Cô đăng nhập lại nhé.');
  const [v, s] = await R(['GET', 'as:tk:' + tk], ['GET', 'ac:s:' + tk]); if (!v) throw new Deny(401, 'Cô đăng nhập lại nhé.');
  if (!s) return { u: '', role: 'owner', legacy: true };
  const x = JSON.parse(s), [uv] = await R(['HGET', 'ac:users', x.u]), u = uv && JSON.parse(uv);
  if (!u || u.off) { await R(['DEL', 'as:tk:' + tk], ['DEL', 'ac:s:' + tk]); throw new Deny(401, 'Tài khoản đã bị khoá hoặc không còn.'); }
  if (u.role === 'owner') return { u: u.u, role: 'owner', name: u.name };
  const need = [].concat(mods || []); if (need.length && !need.some(m => (u.perms || []).includes(m))) throw new Deny(403, 'Tài khoản của cô / thầy chưa được cấp quyền dùng chức năng này.');
  return { u: u.u, role: u.role, name: u.name, perms: u.perms || [] };
}
module.exports = { gate, Deny, MODS };

/* Hiển thị câu hỏi + đáp án (có pinyin) dùng chung cho trang giáo viên và học sinh */
(function(g){
var L='ABCD';
function esc(x){return String(x).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function hasHan(t){return /[一-鿿]/.test(t)}
function split(p){
  var m=p.search(/[A-Za-zÀ-ỹ(（—]/);
  if(m>0&&hasHan(p.slice(0,m)))return {han:p.slice(0,m).trim(),vi:p.slice(m).replace(/^[\s—(（-]+/,'').replace(/[)）]\s*$/,'')};
  if(m===-1&&hasHan(p))return {han:p,vi:''};
  return {han:'',vi:p};
}
function qHtml(q){
  var s=split(q.p),h='';
  if(q.img)h+='<img class="qimg" src="'+esc(q.img)+'" alt="">';
  if(s.han)h+='<div class="hp">'+esc(s.han).replace(/_{2,}/g,'<span class="blank"></span>')+'</div>'+(q.pp?'<div class="py">'+esc(q.pp)+'</div>':'');
  if(s.vi)h+=s.han?'<div class="vi2">'+esc(s.vi)+'</div>':'<div class="vq">'+esc(s.vi)+'</div>';
  return h;
}
function longOpts(q){return q.o.some(function(o){return hasHan(o)&&o.replace(/[^一-鿿]/g,'').length>6})}
function optBody(q,i){
  var t=q.o[i],han=hasHan(t);
  return '<b>'+L[i]+'</b><span class="ot"><span class="oh">'+esc(t)+'</span>'+(han&&q.op&&q.op[i]?'<small class="py">'+esc(q.op[i])+'</small>':'')+'</span>';
}
function optClass(q,i){return 'opt'+(hasHan(q.o[i])?'':' vi')+(longOpts(q)?' long':'')}
g.QR={qHtml:qHtml,optBody:optBody,optClass:optClass,oneCol:longOpts,esc:esc,L:L};
})(window);

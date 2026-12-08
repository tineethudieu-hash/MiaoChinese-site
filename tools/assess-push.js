// Nạp đề tự động vào MIAO ASSESSMENT (đề không bao giờ nằm dạng đọc được trong repo).
// 1) Đọc https://miaochinese-site.vercel.app/api/assess?a=key  → pub, kid
// 2) node tools/assess-push.js <pub> <kid> de.json[:rev[:ghi chú]] [--archive de-cu.json:rev[:ghi chú]] [--level "MIAO Level 2"]
//    Sửa vài câu: node tools/assess-push.js <pub> <kid> --patch sua.json   với sua.json = {"id":"final-16-22-A","note":"…","patch":[{"id":"m10",…chỉ các trường đổi…}]}
// 3) commit + push api/_examdrop.js, chờ deploy, đọc /api/assess?a=sync để nạp và kiểm tra
// 4) sau khi nạp xong: node tools/assess-push.js --clear, commit + push
const fs=require('fs'),path=require('path'),api=require('../api/assess.js'),out=path.join(__dirname,'../api/_examdrop.js');
const HEAD='// Hộp thư nạp đề (đã mã hoá). Tạo bởi tools/assess-push.js. Khoá giải mã chỉ nằm ở máy chủ và bị huỷ ngay sau khi nạp.\nmodule.exports = ';
const a=process.argv.slice(2);if(a[0]==='--clear'){fs.writeFileSync(out,HEAD+'[];\n');return console.log('Đã dọn hộp thư')}
const [pub,kid]=a;if(!/^[\w-]{43}$/.test(pub||'')||api.kidOf(pub)!==kid){console.error('Khoá công khai không khớp mã kiểm tra');process.exit(1)}
const items=[];let level,arch=false;
for(let i=2;i<a.length;i++){if(a[i]==='--level'){level=a[++i];continue}if(a[i]==='--archive'){arch=true;continue}if(a[i]==='--patch'){items.push(JSON.parse(fs.readFileSync(a[++i],'utf8')));continue}
  const [f,rev,...n]=a[i].split(':'),exam=JSON.parse(fs.readFileSync(f,'utf8'));if(rev)exam.rev=+rev;items.push({exam,archive:arch,note:n.join(':')||undefined});arch=false}
items.filter(x=>x.exam).forEach(x=>{if(level)x.exam.level=level;api.check(JSON.parse(JSON.stringify(x.exam)))});
items.sort((x,y)=>(y.archive?1:0)-(x.archive?1:0));
fs.writeFileSync(out,HEAD+JSON.stringify([api.seal(pub,JSON.stringify(items))])+';\n');console.log('Đã mã hoá '+items.length+' đề,',Math.round(fs.statSync(out).size/1024)+' KB');

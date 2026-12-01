/* Bộ tạo mã QR nhỏ (byte mode, mức sửa lỗi M, phiên bản 1–10) — viết riêng, không phụ thuộc thư viện ngoài.
   Dùng: MiaoQR.svg(text, {px:320}) -> chuỗi SVG; MiaoQR.matrix(text) -> mảng 2 chiều true/false. */
(function (g) {
  var ECC = [-1,10,16,26,18,24,16,18,22,22,26], BLK = [-1,1,1,1,2,2,4,4,4,5,5];
  function rawModules(v){var r=(16*v+128)*v+64;if(v>=2){var n=Math.floor(v/7)+2;r-=(25*n-10)*n-55;if(v>=7)r-=36;}return r;}
  function dataCw(v){return Math.floor(rawModules(v)/8)-ECC[v]*BLK[v];}
  var EXP=[],LOG=[];(function(){var x=1;for(var i=0;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=0x11d;}for(i=255;i<512;i++)EXP[i]=EXP[i-255];})();
  function gmul(a,b){return a&&b?EXP[LOG[a]+LOG[b]]:0;}
  function rsDiv(deg){var r=[];for(var i=0;i<deg-1;i++)r.push(0);r.push(1);var root=1;
    for(i=0;i<deg;i++){for(var j=0;j<deg;j++){r[j]=gmul(r[j],root);if(j+1<deg)r[j]^=r[j+1];}root=gmul(root,2);}return r;}
  function rsRem(data,div){var r=div.map(function(){return 0;});data.forEach(function(b){var f=b^r.shift();r.push(0);div.forEach(function(c,i){r[i]^=gmul(c,f);});});return r;}
  function align(v,size){if(v===1)return[];var n=Math.floor(v/7)+2,step=Math.ceil((v*4+4)/(n*2-2))*2,res=[6];for(var p=size-7;res.length<n;p-=step)res.splice(1,0,p);return res;}
  function encode(text){
    var bytes=unescape(encodeURIComponent(text)).split('').map(function(c){return c.charCodeAt(0);});
    var v=1;for(;v<=10;v++){if(4+8+bytes.length*8<=dataCw(v)*8)break;} if(v>10)throw new Error('quá dài');
    var bits=[];function put(val,len){for(var i=len-1;i>=0;i--)bits.push((val>>>i)&1);}
    put(4,4);put(bytes.length,8);bytes.forEach(function(b){put(b,8);});
    var cap=dataCw(v)*8;put(0,Math.min(4,cap-bits.length));while(bits.length%8)bits.push(0);
    for(var pad=0xEC;bits.length<cap;pad^=0xEC^0x11)put(pad,8);
    var data=[];for(var i=0;i<bits.length;i+=8){var b=0;for(var k=0;k<8;k++)b=b<<1|bits[i+k];data.push(b);}
    var nb=BLK[v],ecl=ECC[v],raw=Math.floor(rawModules(v)/8),short=nb-raw%nb,sl=Math.floor(raw/nb)-ecl,div=rsDiv(ecl),blocks=[],ecs=[],pos=0;
    for(i=0;i<nb;i++){var len=sl+(i<short?0:1),d=data.slice(pos,pos+len);pos+=len;blocks.push(d);ecs.push(rsRem(d,div));}
    var out=[];for(i=0;i<sl+1;i++)blocks.forEach(function(bl){if(i<bl.length)out.push(bl[i]);});
    for(i=0;i<ecl;i++)ecs.forEach(function(e){out.push(e[i]);});
    return {v:v,cw:out};
  }
  function build(text){
    var e=encode(text),v=e.v,size=v*4+17,M=[],F=[];
    for(var y=0;y<size;y++){M.push(new Array(size).fill(false));F.push(new Array(size).fill(false));}
    function set(x,y,d){M[y][x]=d;F[y][x]=true;}
    function finder(cx,cy){for(var dy=-4;dy<=4;dy++)for(var dx=-4;dx<=4;dx++){var xx=cx+dx,yy=cy+dy;if(xx<0||yy<0||xx>=size||yy>=size)continue;var d=Math.max(Math.abs(dx),Math.abs(dy));set(xx,yy,d!==2&&d!==4);}}
    finder(3,3);finder(size-4,3);finder(3,size-4);
    for(var i=0;i<size;i++){if(!F[6][i])set(i,6,i%2===0);if(!F[i][6])set(6,i,i%2===0);}
    var ap=align(v,size);ap.forEach(function(cy,a){ap.forEach(function(cx,b){
      if((a===0&&b===0)||(a===0&&b===ap.length-1)||(a===ap.length-1&&b===0))return;
      for(var dy=-2;dy<=2;dy++)for(var dx=-2;dx<=2;dx++)set(cx+dx,cy+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);});});
    function fmt(mask){var d=(0<<3)|mask,r=d;for(var i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);var bitsF=((d<<10)|r)^0x5412;
      function bit(i){return((bitsF>>>i)&1)!==0;}
      for(i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));for(i=9;i<15;i++)set(14-i,8,bit(i));
      for(i=0;i<8;i++)set(size-1-i,8,bit(i));for(i=8;i<15;i++)set(8,size-15+i,bit(i));set(8,size-8,true);}
    fmt(0);
    if(v>=7){var r=v;for(i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1F25);var vb=(v<<12)|r;
      for(i=0;i<18;i++){var bt=((vb>>>i)&1)!==0,a=size-11+i%3,b=Math.floor(i/3);set(a,b,bt);set(b,a,bt);}}
    var all=[];e.cw.forEach(function(c){for(var k=7;k>=0;k--)all.push((c>>>k)&1);});
    var idx=0;for(var right=size-1;right>=1;right-=2){if(right===6)right=5;
      for(var vert=0;vert<size;vert++)for(var j=0;j<2;j++){var x=right-j,up=((right+1)&2)===0,y=up?size-1-vert:vert;
        if(!F[y][x]&&idx<all.length){M[y][x]=all[idx++]===1;}}}
    var best=-1,bestP=1e9,bestM=null;
    for(var mask=0;mask<8;mask++){
      var T=M.map(function(row,y){return row.map(function(c,x){if(F[y][x])return c;var inv;
        switch(mask){case 0:inv=(x+y)%2===0;break;case 1:inv=y%2===0;break;case 2:inv=x%3===0;break;case 3:inv=(x+y)%3===0;break;
        case 4:inv=(Math.floor(x/3)+Math.floor(y/2))%2===0;break;case 5:inv=x*y%2+x*y%3===0;break;case 6:inv=(x*y%2+x*y%3)%2===0;break;default:inv=((x+y)%2+x*y%3)%2===0;}
        return c!==inv;});});
      var save=M;M=T;fmt(mask);var pen=penalty(M,size);T=M;M=save;
      if(pen<bestP){bestP=pen;best=mask;bestM=T.map(function(r){return r.slice();});}
    }
    M=bestM;fmt(best);return M;
  }
  function penalty(M,size){var p=0,y,x,run,c;
    for(y=0;y<size;y++){run=1;for(x=1;x<size;x++){if(M[y][x]===M[y][x-1]){run++;if(run===5)p+=3;else if(run>5)p++;}else run=1;}}
    for(x=0;x<size;x++){run=1;for(y=1;y<size;y++){if(M[y][x]===M[y-1][x]){run++;if(run===5)p+=3;else if(run>5)p++;}else run=1;}}
    for(y=0;y<size-1;y++)for(x=0;x<size-1;x++){c=M[y][x];if(c===M[y][x+1]&&c===M[y+1][x]&&c===M[y+1][x+1])p+=3;}
    var dark=0;M.forEach(function(r){r.forEach(function(c){if(c)dark++;});});
    p+=Math.floor(Math.abs(dark*20-size*size*10)/(size*size))*10;return p;}
  g.MiaoQR={
    matrix:build,
    svg:function(text,o){o=o||{};var m=build(text),n=m.length,q=4,px=o.px||320,d='';
      m.forEach(function(r,y){r.forEach(function(c,x){if(c)d+='M'+(x+q)+','+(y+q)+'h1v1h-1z';});});
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(n+2*q)+' '+(n+2*q)+'" width="'+px+'" height="'+px+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="'+d+'" fill="#111"/></svg>';}
  };
  if(typeof module!=='undefined')module.exports=g.MiaoQR;
})(typeof window!=='undefined'?window:globalThis);

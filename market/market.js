"use strict";
const $=id=>document.getElementById(id);
const groups=[['X RECRUITMENT','X募集投稿数','取得した募集投稿数'],['RECRUITMENT TIMELINE','募集投稿時期の推移','取得した募集投稿数'],['SYNCHRO LEVEL','シンクロレベル分布','平均シンクロLV'],['MEMBERSHIP TYPE','加入希望タイプ','募集指揮官数'],['UNION PREFERENCES','希望するユニオン条件','条件記載あり'],['BATTLE RECORDS','戦闘・レイド実績','戦闘情報あり'],['INTERESTING POSTS','面白募集投稿','該当指揮官数']];
const labels=groups.map(g=>g.slice(0,2));
const icons=[['M11 50V45Q11 34 24 34T37 45V50','M40 36Q53 36 53 47V50','M24 28A8 8 0 1 0 24 12A8 8 0 1 0 24 28','M43 28A7 7 0 1 0 43 14'],['M10 52V43M23 52V35M36 52V27M49 52V17M9 33Q31 29 51 9M39 9H51V21'],['M11 22L32 11L53 22L32 33Z','M11 32L32 43L53 32','M11 42L32 53L53 42'],['M11 31A21 21 0 0 1 48 17L53 22','M53 10V22H41','M53 33A21 21 0 0 1 16 47L11 42','M11 54V42H23'],['M10 15H54M10 32H54M10 49H54','M22 10V20M43 27V37M27 44V54'],['M8 32H20L26 15L36 48L43 32H56'],['M32 8L39 24L56 26L43 38L46 55L32 47L18 55L21 38L8 26L25 24Z']];

let snapshot=null,mode=null,index=-1,raf=0,drag=null,suppressClick=false;
// Preserve initial automatic detail mode; closing a card switches to compact browsing.
let detailMode=true;
const N=groups.length,TAU=Math.PI*2,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,ring=$('ring'),stage=$('stage');
// Single cylinder with staggered vertical levels. Empty front at zero angle.
const slots=[{tier:0,a:40,y:8},{tier:2,a:91,y:-4},{tier:0,a:143,y:0},{tier:1,a:194,y:20},{tier:2,a:246,y:6},{tier:1,a:297,y:-23},{tier:2,a:320,y:-3}];
const rad=d=>d*Math.PI/180;let angle=0,target=0;
const cards=groups.map((g,i)=>{const b=document.createElement('button');b.className='card-hit';b.type='button';b.setAttribute('aria-label',g[1]);b.onclick=()=>{if(!suppressClick)choose(i)};ring.append(b);return b});
const dots=groups.map((g,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',g[1]);b.onclick=()=>selectCard(i,detailMode);$('dots').append(b);return b});
function data(){if(!snapshot)return null;if(mode!=='TOTAL')return snapshot.months.find(d=>d.id===mode)||null;const [a,b]=fullPeriod();return !a||!b?null:a.id===b.id?a:snapshot.ranges[a.id+':'+b.id]||null}
function value(i){const d=data();return fmt(d?[d.sum,d.sum,d.avg,d.n,d.conditionN,d.battleN,d.watchN][i]:null)}
const TW=768,TH=324,margin=14,CW=740,CH=296;
function rr(c,x,y,w,h,r){c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else{c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}}
function texture(i,selected=false){const c=document.createElement('canvas');c.width=TW;c.height=TH;const x=c.getContext('2d'),unused=false;x.translate(margin,margin);
 // Simple Card 05: clear tile, restrained white edge and a subdued gray brand.
 const ink='#193c53',muted='#435965',edge='rgba(255,255,255,.96)';
 x.save();rr(x,1,2,CW-2,CH-2,28);x.shadowColor='rgba(65,85,100,.16)';x.shadowBlur=14;x.shadowOffsetY=5;x.fillStyle='rgba(210,220,226,.36)';x.fill();x.restore();
 rr(x,1,1,CW-2,CH-2,28);const glass=x.createLinearGradient(0,0,CW,CH);glass.addColorStop(0,'rgba(240,245,248,.28)');glass.addColorStop(.5,'rgba(255,255,255,.12)');glass.addColorStop(1,'rgba(218,229,235,.27)');x.fillStyle=glass;x.fill();x.lineWidth=2.6;x.strokeStyle=edge;x.shadowColor='rgba(255,255,255,.36)';x.shadowBlur=7;x.stroke();x.shadowBlur=0;
 rr(x,3.5,3.5,CW-7,CH-7,25);x.strokeStyle='rgba(112,137,151,.17)';x.lineWidth=1;x.stroke();
 if(selected){rr(x,1,1,CW-2,CH-2,28);x.strokeStyle='rgba(210,244,255,.88)';x.lineWidth=2;x.stroke()}
 // Icon window retains its clear, contrasting material; no diffuse blur on the symbol.
 const tx=42,ty=118,ts=131;rr(x,tx,ty,ts,ts,23.5);const tile=x.createLinearGradient(tx,ty,tx+ts,ty+ts);tile.addColorStop(0,'rgba(255,255,255,.68)');tile.addColorStop(1,'rgba(255,255,255,.31)');x.fillStyle=tile;x.fill();x.strokeStyle='rgba(255,255,255,.96)';x.lineWidth=1.4;x.stroke();
 x.save();x.translate(tx+ts*.12,ty+ts*.12);x.scale(ts*.76/64,ts*.76/64);x.strokeStyle='#344955';x.lineWidth=4.5;x.lineCap='round';x.lineJoin='round';x.shadowColor='rgba(255,255,255,.32)';x.shadowBlur=1;for(const path of icons[i])x.stroke(new Path2D(path));x.restore();
 x.fillStyle=muted;x.font='italic 900 29px Arial, sans-serif';x.shadowColor='rgba(255,255,255,.12)';x.shadowBlur=2;x.fillText('UNION MATCH',42,78);x.shadowBlur=0;
 const v=value(i);x.font='600 80px Teko, sans-serif';let numW=x.measureText(v).width;const ns=Math.min(80,230/Math.max(numW,1)*80);x.font=`600 ${ns}px Teko, sans-serif`;numW=x.measureText(v).width;const left=206,right=698,labelW=Math.max(105,right-numW-left-24);
 function label(s,sz,weight,color,yy,family){x.fillStyle=color;let size=sz;x.font=`${weight} ${size}px ${family}`;size*=Math.min(1,labelW/Math.max(1,x.measureText(s).width));x.font=`${weight} ${size}px ${family}`;x.fillText(s,left,yy)}
 label(labels[i][0],24,500,muted,170,'Teko,sans-serif');label(labels[i][1],33,700,ink,212,'"Zen Maru Gothic","Noto Sans JP",sans-serif');x.textAlign='right';x.fillStyle=ink;x.font=`600 ${ns}px Teko, sans-serif`;x.fillText(v,right,210);return c}
// Short, restrained highlights on the existing glass edge; mirrored for opposite angles.
function makeEdgeReflection(){
  const c=document.createElement('canvas');c.width=TW;c.height=TH;const x=c.getContext('2d');
  x.translate(margin,margin);const g=x.createLinearGradient(0,0,66,66);
  g.addColorStop(0,'rgba(113,204,223,.48)');g.addColorStop(.45,'rgba(113,204,223,.42)');g.addColorStop(1,'rgba(113,204,223,0)');
  x.strokeStyle=g;x.lineWidth=3;x.lineCap='round';x.beginPath();x.moveTo(1.5,72);x.lineTo(1.5,29.5);x.arcTo(1.5,1.5,29.5,1.5,28);x.lineTo(86,1.5);x.stroke();
  return c;
}
const edgeReflection=makeEdgeReflection(),rightReflection=document.createElement('canvas');
rightReflection.width=TW;rightReflection.height=TH;const rx=rightReflection.getContext('2d');rx.translate(TW,0);rx.scale(-1,1);rx.drawImage(edgeReflection,0,0);
let textures=[];
function cardData(){textures=groups.map((_,i)=>texture(i));cards.forEach((b,i)=>{b.setAttribute('aria-label',`${groups[i][1]} ${value(i)}`)});renderers.forEach(r=>r.textures(textures))}
// WebGL perspective-correct interpolation: all typography is mapped onto the curved glass mesh.
function renderer(canvas){let gl=null;try{gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:true,preserveDrawingBuffer:false})}catch{};if(!gl)return fallback(canvas);
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 const pr=gl.createProgram();gl.attachShader(pr,shader(gl.VERTEX_SHADER,'attribute vec3 a_pos;attribute vec2 a_uv;varying vec2 v_uv;void main(){gl_Position=vec4(a_pos.xy,0.,a_pos.z);v_uv=a_uv;}'));gl.attachShader(pr,shader(gl.FRAGMENT_SHADER,'precision mediump float;uniform sampler2D u_tex;uniform sampler2D u_edge;uniform float u_op;uniform vec2 u_light;varying vec2 v_uv;void main(){vec4 base=texture2D(u_tex,v_uv);vec4 l=texture2D(u_edge,v_uv)*u_light.x;vec4 r=texture2D(u_edge,vec2(1.-v_uv.x,v_uv.y))*u_light.y;base=l+base*(1.-l.a);base=r+base*(1.-r.a);gl_FragColor=base*u_op;}'));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);const ap=gl.getAttribLocation(pr,'a_pos'),au=gl.getAttribLocation(pr,'a_uv'),op=gl.getUniformLocation(pr,'u_op'),light=gl.getUniformLocation(pr,'u_light');gl.enableVertexAttribArray(ap);gl.vertexAttribPointer(ap,3,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(au);gl.vertexAttribPointer(au,2,gl.FLOAT,false,20,12);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);const tex=[];const edge=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,edge);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,edgeReflection);gl.uniform1i(gl.getUniformLocation(pr,'u_edge'),1);gl.activeTexture(gl.TEXTURE0);
 return {textures(cs){cs.forEach((c,i)=>{if(!tex[i])tex[i]=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex[i]);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c)})},draw(items,w,h){const d=Math.min(devicePixelRatio||1,stage.clientWidth<600?1:1.5);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);for(const o of items){gl.bindTexture(gl.TEXTURE_2D,tex[o.i]);gl.uniform1f(op,o.opacity);gl.uniform2f(light,o.lightLeft,o.lightRight);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(o.vertices),gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLE_STRIP,0,o.vertices.length/5)}}};
}
// Canvas fallback uses the same projected strip geometry on browsers without WebGL.
function fallback(canvas){const c=canvas.getContext('2d');let ts=[];return {textures(v){ts=v},draw(items,w,h){const d=Math.min(devicePixelRatio||1,stage.clientWidth<600?1:1.5),W=Math.round(w*d),H=Math.round(h*d);if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,W,H);c.imageSmoothingEnabled=true;for(const o of items){const im=ts[o.i];if(!im)continue;const samples=new Array(W);for(let j=0;j<o.cols.length-1;j++){const a=o.cols[j],b=o.cols[j+1];const ax=a.top.x*d,bx=b.top.x*d,dx=bx-ax;if(Math.abs(dx)<.00001)continue;const lo=Math.max(0,Math.ceil(Math.min(ax,bx)-.5)),hi=Math.min(W-1,Math.floor(Math.max(ax,bx)-.5));for(let px=lo;px<=hi;px++){const t=(px+.5-ax)/dx,k=a.top.k+(b.top.k-a.top.k)*t;const prev=samples[px];if(prev&&prev.k<=k)continue;const u=a.u+(b.u-a.u)*t,sw=Math.min(TW,Math.max(.5,Math.abs((b.u-a.u)*TW/dx)));samples[px]={k,u,sw,top:(a.top.y+(b.top.y-a.top.y)*t)*d,bottom:(a.bottom.y+(b.bottom.y-a.bottom.y)*t)*d}}}c.globalAlpha=o.opacity;for(let px=0;px<W;px++){const v=samples[px];if(!v)continue;const sx=Math.max(0,Math.min(TW-v.sw,v.u*TW-v.sw/2));c.globalAlpha=o.opacity;c.drawImage(im,sx,0,v.sw,TH,px,v.top,1,v.bottom-v.top);if(sx<margin+90&&o.lightLeft>0){c.globalAlpha=o.opacity*o.lightLeft;c.drawImage(edgeReflection,sx,0,v.sw,TH,px,v.top,1,v.bottom-v.top)}if(sx+v.sw>TW-margin-90&&o.lightRight>0){c.globalAlpha=o.opacity*o.lightRight;c.drawImage(rightReflection,sx,0,v.sw,TH,px,v.top,1,v.bottom-v.top)}}}c.globalAlpha=1}}}

const renderers=[renderer($('backCanvas')),renderer($('frontCanvas'))];
// Smartphone only: narrower radius, a slightly elevated camera, and real front/back
// strip separation. Desktop/tablet retain the previously approved cylinder geometry.
function isPhoneLayout(w,h){
  return w<600 || (!document.documentElement.classList.contains('tablet-device') && matchMedia('(pointer: coarse)').matches && Math.min(w,h)<480);
}
function layout(){
  const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
  const mobile=isPhoneLayout(w,h),r=mobile?Math.min(w*.45,h*.48):Math.min(Math.max(w*.39,h*.38),h*.62,580);
  const cam=r*(mobile?4.1:3.65),cy=h*(mobile?.49:.52),levels=mobile?[h*.205,h*.015,-h*.19]:[h*.245,h*.015,-h*.245];
  const half=mobile?.50:.445,hh=r*half/2.5,pitch=mobile?.21:0,cp=Math.cos(pitch),sp=Math.sin(pitch),items=[];
  for(let i=0;i<N;i++){
    const s=slots[i],a=rad(s.a)-angle,z=Math.cos(a),front=z>=0,y=levels[s.tier]+s.y*(mobile?.42:1),flip=!front;
    const project=(theta,v)=>{
      const xx=r*Math.sin(theta),zz=r*Math.cos(theta),yy=y+(1-2*v)*hh*(TH/CH);
      // View transform only; all card vertices remain on the same vertical cylinder.
      const depth=zz*cp+yy*sp,vertical=yy*cp-zz*sp,p=cam/(cam-depth);
      return{x:w/2+xx*p,y:cy-vertical*p,k:(cam-depth)/cam};
    };
    const span=half*TW/CW,left=a-span,right=a+span,ts=Array.from({length:65},(_,j)=>j/64);
    if(mobile){ // Add exact intersections of the cylinder with the character's depth plane.
      for(let k=Math.ceil((left-Math.PI/2)/Math.PI);k<=Math.floor((right-Math.PI/2)/Math.PI);k++){
        const t=(Math.PI/2+k*Math.PI-left)/(right-left);if(t>1e-7&&t<1-1e-7)ts.push(t);
      }
      ts.sort((a,b)=>a-b);
    }
    const cols=ts.map(t=>{const theta=left+(right-left)*t;return{top:project(theta,0),bottom:project(theta,1),u:flip?1-t:t,theta}});
    const pts=[...cols.map(c=>c.top),...cols.slice().reverse().map(c=>c.bottom)];
    const hit=cards[i],expanded=detailMode&&i===index;
    hit.style.clipPath=`polygon(${pts.map(p=>`${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`).join(',')})`;
    hit.style.zIndex=front?65+Math.round(z*30):22+Math.round((z+1)*20);
    hit.style.visibility=Math.abs(z)<.10||expanded?'hidden':'visible';
    hit.setAttribute('aria-pressed',String(expanded));
    if(expanded)continue;
    const add=(part,isFront)=>{
      if(part.length<2)return;
      const vertices=[];for(const c of part)for(const [q,v] of [[c.top,0],[c.bottom,1]])vertices.push((q.x/w*2-1)*q.k,(1-q.y/h*2)*q.k,q.k,c.u,v);
      const depth=Math.cos((part[0].theta+part.at(-1).theta)/2);
      const side=Math.sin(a)*(flip?-1:1),strength=(isFront?.18:.055)+(isFront?.42:.10)*Math.abs(side);
       items.push({i,z:depth,front:isFront,lightLeft:strength*(1-side)*.5,lightRight:strength*(1+side)*.5,opacity:isFront?1:(mobile?.78+.10*(1+depth):.48+.14*(1+z)),vertices,cols:part});
    };
    if(!mobile){add(cols,front);continue;}
    let start=0,side=Math.cos((cols[0].theta+cols[1].theta)/2)>=0;
    for(let j=1;j<cols.length-1;j++){
      const nextSide=Math.cos((cols[j].theta+cols[j+1].theta)/2)>=0;
      if(nextSide!==side){add(cols.slice(start,j+1),side);start=j;side=nextSide;}
    }
    add(cols.slice(start),side);
  }
  for(let f=0;f<2;f++)renderers[f].draw(items.filter(o=>o.front===!!f).sort((a,b)=>a.z-b.z),w,h);
}
function nearest(a,old){return a+Math.round((old-a)/TAU)*TAU}
function animate(onSettled){
  cancelAnimationFrame(raf);
  const from=angle,start=performance.now(),duration=reduce?0:420;
  const tick=()=>{
    const t=duration?Math.min(1,(performance.now()-start)/duration):1;
    angle=from+(target-from)*(1-Math.pow(1-t,3));
    if(t===1)angle=target;
    layout();
    if(t<1)raf=requestAnimationFrame(tick);else{raf=0;onSettled?.()}
  };
  tick();
}
function closeCard(){
  // Keep the current angle and compact selection; do not re-open on the next swipe.
  detailMode=false;
  $('details').hidden=true;
  layout();updateDots();
}
function selectCard(i,expand){
  beginRotation();
  detailMode=expand;
  index=(i%N+N)%N;
  $('details').hidden=true;
  target=nearest(rad(slots[index].a),angle);
  updateDots();
  animate(()=>{if(detailMode){render();$('details').hidden=false}endRotation()});
}
function choose(i){selectCard(i,true)}
function browse(delta){selectCard(index<0?(delta>0?0:N-1):index+delta,detailMode)}
function updateDots(){dots.forEach((b,i)=>{b.classList.toggle('active',i===index);b.setAttribute('aria-pressed',String(i===index))})}
const names=['レイド準備期間','ハード攻略・終了期間','報酬配布・移籍可能','レイド後'];
const guide=['公式Xでの開催発表から、レイド初日（ノーマル攻略日）まで','レイド2日目（ハード攻略）から、報酬配布前日まで','報酬配布日（月曜日）から7日間','報酬配布週の翌日から、次回レイドの開催発表まで'];
const empty='<p class="empty">集計データなし</p>';
const monthLabel=id=>id.replace(/^(\d{4})-(\d{2})$/,(_,y,m)=>`${y}年${Number(m)}月`);
function periodLabel(){if(!mode)return '—';if(mode==='TOTAL')return `TOTAL / ${rangeMonthLabel(...fullPeriod())}`;const m=snapshot?.months.find(d=>d.id===mode);return monthLabel(mode)+(m?` ／ 第${m.raid}回ユニオンレイド`:'')}
function detail(d){if(!d)return empty;const n=d.n,known=d.known,meta=`保存済み募集 ${fmt(d.saved)}件を対象に集計。Xアカウント名ベースの重複除外。取得実績とは集計対象が異なります。`;
switch(index){case 0:return section('X募集投稿の内訳',metrics([['募集指揮官数',fmt(n),'名'],['前月からの再募集',fmt(d.previous),d.previous==null?'':'名'],['新規観測',fmt(d.fresh),d.fresh==null?'':'名'],['平均シンクロLV',fmt(d.avg),''],['傭兵希望',fmt(d.mercenaryN),''],['前月比',fmt(d.changePercent),d.changePercent==null?'':'%']]))+`<p class="hint">${meta} 新規観測は新規プレイヤーを意味しません。募集数は移籍成立数ではありません。</p>`;
case 1:return chart([['レイド準備期間'],['ハード攻略・','終了期間'],['報酬配布・','移籍可能'],['レイド後']],d.counts,d.dates||[])+`<section class="guide"><h2>PHASE GUIDE <span>フェーズ説明</span></h2><dl>${names.map((n,i)=>`<div class="guide-row"><dt>${n}</dt><dd>${guide[i]}</dd></div>`).join('')}</dl></section><p class="hint">ADMIN取得実績。${d.partial?'集計途中。— は未取得。':''}</p>`;
case 2:return section('SYNCHRO LEVEL DISTRIBUTION',(d.distribution?.length?chart(d.distribution.map(r=>[r[0]]),d.distribution.map(r=>r[1])):empty)+metrics([['最低LV',fmt(d.min)],['中央値',fmt(d.median)],['最高LV',fmt(d.max)],['有効集計人数',fmt(known),'名',`保存済み指揮官 ${fmt(n)}名中`]]))+`<p class="hint">確認できたSLVのみ集計。少数の区分は統合または非表示。</p>`;
case 3:return section('指揮官の募集状況',metrics([['新規観測',fmt(d.fresh),d.fresh==null?'':'名'],['前月からの再募集',fmt(d.previous),d.previous==null?'':'名'],['初心者（自己申告）',fmt(d.begin),''],['復帰勢（自己申告）',fmt(d.returning),'']]))+section('加入希望形態',d.membership?.length?hbars(d.membership.map(r=>r[0]),d.membership.map(r=>r[1])):empty);
case 4:return section('観測された希望条件',d.conditions?.length?hbars(d.conditions.map(r=>r[0]),d.conditions.map(r=>r[1])):empty);
case 5:return section('戦闘情報の記載状況',metrics([['ユニオンレイド総ダメージ',fmt(d.raidDamageN)],['1凸ダメージ',fmt(d.singleDamageN)],['戦闘力',fmt(d.powerN)],['ソロレイド戦績',fmt(d.soloN)]]))+empty;
case 6:return section('面白募集投稿',empty);}}
function render(){if(index<0||!detailMode)return;const d=data(),g=groups[index];$('card').innerHTML=`<button type="button" id="closeCard" class="close" aria-label="閉じる"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button><div class="card-top"><div class="brand">${periodLabel()}${d?.partial?'（集計途中）':''}</div><div class="count">${String(index+1).padStart(2,'0')} / 07</div></div><div class="data"><div class="symbol" aria-hidden="true"><svg viewBox="0 0 64 64">${icons[index].map(p=>`<path d="${p}"/>`).join('')}</svg></div><div class="labels"><div class="en">${g[0]}</div><div class="ja">${g[1]}</div></div><div class="total"><div class="number">${value(index)}${d&&value(index)!=='—'?(index<2?'<small>件</small>':index===3?'<small>名</small>':''):''}</div><div class="total-label">${g[2]}</div></div></div>${detail(d)}<div class="foot"><span>UNION MARKET</span><span>${snapshot?.asOf||''}</span></div>`;$('closeCard').onclick=closeCard;$('card').scrollTop=0}
// Use the recorded ADMIN phase labels; for an open period end at the snapshot date.
function periodDates(m){
  if(!m)return {start:'',end:'',partial:false};
  const spans=(m.dates||[]).map(v=>String(v).match(/(\d{1,2}\/\d{1,2})\s*[～〜~–-]\s*(\d{1,2}\/\d{1,2})/)).filter(Boolean);
  const asOf=String(snapshot?.asOf||'').match(/^\d{4}-(\d{2})-(\d{2})/);
  return {start:m.periodStart||spans[0]?.[1]||'',end:m.partial?(asOf?`${Number(asOf[1])}/${Number(asOf[2])}`:''):(m.periodEnd||spans.at(-1)?.[2]||''),partial:!!m.partial};
}
function dateLabel(a,b=a){
  const start=periodDates(a),end=periodDates(b);
  return start.start&&end.end?`${start.start} ～ ${end.end}${end.partial?'（集計中）':''}`:'期間データなし';
}
function fullPeriod(){const ms=[...(snapshot?.months||[])].sort((a,b)=>a.id.localeCompare(b.id));return [ms[0],ms.at(-1)]}
function rangeMonthLabel(a,b){return !a||!b?'—':a.id===b.id?monthLabel(a.id):`${monthLabel(a.id)} ～ ${a.id.slice(0,4)===b.id.slice(0,4)?Number(b.id.slice(5))+'月':monthLabel(b.id)}`}
function refresh(){
  cardData();layout();render();
  const m=snapshot?.months.find(d=>d.id===mode),[a,b]=fullPeriod(),total=mode==='TOTAL';
  $('periods').querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.period===mode)));
  $('periodTitle').textContent=total?'TOTAL':m?monthLabel(m.id):'—';
  $('periodRaid').textContent=total?rangeMonthLabel(a,b):m?.raid?`第${m.raid}回ユニオンレイド`:'';
  $('periodDates').textContent=total?dateLabel(a,b):m?dateLabel(m):'';
  $('periodToggle').setAttribute('aria-label',`集計期間を選択：${$('periodTitle').textContent} ${$('periodRaid').textContent} ${$('periodDates').textContent}`);
  const totalOption=$('periods').querySelector('[data-period="TOTAL"]');
  if(totalOption){totalOption.querySelector('.option-sub').textContent=rangeMonthLabel(a,b);totalOption.querySelector('.option-dates').textContent=dateLabel(a,b)}
}
function setupPeriods(){
  const ms=[...snapshot.months].sort((a,b)=>b.id.localeCompare(a.id));
  const latest=ms[0].id;
  if(mode!=='TOTAL'&&!ms.some(m=>m.id===mode))mode=latest;
  $('periods').replaceChildren(...[{id:'TOTAL'},...ms].map(m=>{
    const b=document.createElement('button');b.type='button';b.className='period-option';b.dataset.period=m.id;
    const title=document.createElement('span'),sub=document.createElement('small'),dates=document.createElement('small');
    title.textContent=m.id==='TOTAL'?'TOTAL':monthLabel(m.id);sub.className='option-sub';dates.className='option-dates';
    sub.textContent=m.raid?`第${m.raid}回ユニオンレイド`:'';dates.textContent=m.id==='TOTAL'?'':dateLabel(m);b.append(title,sub,dates);
    b.onclick=()=>{mode=m.id;refresh();togglePeriod(false)};return b;
  }));
  refresh();
}
function togglePeriod(open){$('periodPanel').hidden=!open;$('periodToggle').setAttribute('aria-expanded',String(open))}
$('periodToggle').onclick=()=>togglePeriod($('periodPanel').hidden);
$('periodClose').onclick=()=>togglePeriod(false);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.period-menu'))togglePeriod(false)});
async function loadData(){if(rotating)return;try{const r=await fetch('data.json',{cache:'no-cache'});if(!r.ok)throw Error('data');const next=await r.json();if(next.version!==1||!Array.isArray(next.months)||!next.months.length)throw Error('schema');const changed=JSON.stringify(next)!==JSON.stringify(snapshot);snapshot=next;if(changed)setupPeriods();$('snapshot').textContent=`集計 ${snapshot.asOf} 時点`;$('status').textContent='' }catch(e){$('status').textContent=snapshot?'集計更新に失敗（前回値を表示）':'集計データを読み込めません'}}
let character=null,playing=false,paused=reduce,rotating=false,watchdog=0,token=0,playAttempt=0;const idle=$('idle'),action=$('action');
const characterBox=document.querySelector('.character'),characterCanvas=$('characterCanvas');
const appleMobile=/iPad|iPhone|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let packed=false,packedDraw=null,packedFrame=0,packedLast=null,packedTime=-1;
function transform(v,t){t=t||{scale:1,x:0,y:0};v.style.transform=`translate(${t.x*100}%,${t.y*100}%) scale(${t.scale})`}
function fitCharacter(){
  if(!character)return;
  const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
  const bounds=kind=>{const b=character[kind+'Bounds']||[0,0,1,1],t=character[kind+'Transform']||{scale:1,x:0,y:0};return [.5+(b[0]-.5)*t.scale+t.x,1+(b[1]-1)*t.scale+t.y,.5+(b[2]-.5)*t.scale+t.x,1+(b[3]-1)*t.scale+t.y]};
  const a=bounds('idle'),b=character.action?bounds('action'):a,top=Math.min(a[1],b[1]),bottom=Math.max(a[3],b[3]);
  const marginTop=Math.max(14,h*.035),marginBottom=Math.max(56,h*.085),usable=Math.max(1,h-marginTop-marginBottom);
  const size=Math.min(usable/Math.max(.1,bottom-top),w*(w<600?2.0:1.1),character.action?Infinity:w*.98/Math.max(.1,a[2]-a[0]));
  characterBox.style.width=size+'px';characterBox.style.height=size+'px';characterBox.style.top=(marginTop+(usable-(bottom-top)*size)/2-top*size)+'px';
  characterBox.style.left=(w/2-(a[0]+a[2]-1)*size/2)+'px';
}
// iOS does not reliably composite VP9 alpha. Reconstruct alpha from one hardware-decodable H.264 frame.
function initPacked(size=1024){
  const c=characterCanvas;c.width=c.height=size;
  let gl;try{gl=c.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:true})}catch{}
  if(gl){
    const compile=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh};
    const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,'attribute vec2 pos;varying vec2 uv;void main(){gl_Position=vec4(pos,0.,1.);uv=vec2((pos.x+1.)*.5,(1.-pos.y)*.5);}'));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,'precision highp float;uniform sampler2D frame;varying vec2 uv;void main(){vec2 q=vec2((uv.x*'+(size-1)+'.+.5)/'+(size*2)+ '.,uv.y);vec3 rgb=texture2D(frame,q).rgb;float a=clamp((texture2D(frame,q+vec2(.5,0.)).r-.008)/.984,0.,1.);gl_FragColor=vec4(rgb*a,a);}'));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);
    const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const a=gl.getAttribLocation(p,'pos');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);gl.viewport(0,0,size,size);
    return v=>{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,v);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)};
  }
  // Lower resolution fallback if WebGL is unavailable; no black video surface.
  c.width=c.height=512;const ctx=c.getContext('2d'),tmp=document.createElement('canvas');tmp.width=1024;tmp.height=512;const t=tmp.getContext('2d',{willReadFrequently:true});
  return v=>{t.drawImage(v,0,0,1024,512);const rgb=t.getImageData(0,0,512,512),alpha=t.getImageData(512,0,512,512);for(let i=0;i<rgb.data.length;i+=4)rgb.data[i+3]=alpha.data[i];ctx.putImageData(rgb,0,0)};
}
function paintPacked(){if(!packedDraw)return;const v=idle.classList.contains('inactive')?action:idle;if(v.readyState<2)return;if(v===packedLast&&v.currentTime===packedTime)return;try{packedDraw(v);transform(characterCanvas,v===idle?character.idleTransform:character.actionTransform);packedLast=v;packedTime=v.currentTime}catch(e){console.warn('Packed video draw',e)}}
function packedTick(){packedFrame=requestAnimationFrame(packedTick);if(!document.hidden)paintPacked()}
function safePlay(v){if(!paused&&!playing&&!document.hidden&&v.src){v.muted=true;v.playsInline=true;v.play().catch(()=>{})}}
document.addEventListener('pointerdown',()=>{if(playing&&action.paused&&!paused&&!document.hidden)resumeAction();else if(!playing&&idle.paused)safePlay(idle)},{passive:true});
function characterVideoPath(c,kind){
  if(packed&&c[kind+'IOS'])return c[kind+'IOS'];
  const compact=document.documentElement.classList.contains('tablet-device') || matchMedia('(pointer: coarse), (max-width: 900px)').matches;
  return !compact && c[kind+'HQ'] ? c[kind+'HQ'] : c[kind];
}
async function loadCharacter(){
  try{
    const r=await fetch('characters/characters.json?v=20261203-5',{cache:'no-cache'});if(!r.ok)throw Error('characters');const cs=await r.json();if(!Array.isArray(cs)||!cs.length)throw Error('characters empty');const key='um-market-last-character';let last=null;
    try{last=localStorage.getItem(key)}catch{}
    if(!last){try{last=sessionStorage.getItem(key)}catch{}}
    const available=cs.length>1?cs.filter(c=>c.id!==last):cs;
    character=available[Math.floor(Math.random()*available.length)];
    try{localStorage.setItem(key,character.id)}catch{}
    try{sessionStorage.setItem(key,character.id)}catch{}
    packed=appleMobile&&!!character.idleIOS&&(!character.action||!!character.actionIOS);
    if(packed){packedDraw=initPacked(character.idleIOSSize||1024);characterBox.classList.add('packed');characterCanvas.hidden=false;packedTick()}
    const idlePath=characterVideoPath(character,'idle'),actionPath=characterVideoPath(character,'action');transform(idle,character.idleTransform);transform(action,character.actionTransform);fitCharacter();new ResizeObserver(fitCharacter).observe(stage);
    idle.addEventListener('loadeddata',()=>{paintPacked();if(actionPath){action.preload='auto';action.src='characters/'+actionPath+'?v=20261203-5';action.load()}},{once:true});idle.src='characters/'+idlePath+'?v=20261203-5';safePlay(idle);
  }catch(e){console.warn(e)}
}
// One action is an independent playback session. Rotation never stops or rewinds it.
function finishAction(repeat=false){
  if(!playing)return;
  token++;playAttempt++;clearTimeout(watchdog);playing=false;
  // Only a natural completion can repeat, and only while the cylinder is moving.
  // Keep the action visible across the loop; never flash the idle video in between.
  if(repeat&&rotating&&playAction())return;
  action.pause();action.classList.add('inactive');idle.classList.remove('inactive');paintPacked();safePlay(idle);
}
// Recover only after a genuine playback failure (no progress for 20 seconds).
// A transient stalled/waiting event or a long clip is not a reason to truncate it.
function watchAction(){
  clearTimeout(watchdog);
  if(!playing||paused||document.hidden)return;
  const t=token,position=action.currentTime;
  watchdog=setTimeout(()=>{
    if(t!==token||!playing||paused||document.hidden)return;
    if(action.ended){finishAction(true);return}
    if(action.currentTime<=position+.001){console.warn('Action playback made no progress');finishAction();return}
    watchAction();
  },20000);
}
function pauseMotion(){
  playAttempt++;clearTimeout(watchdog);idle.pause();action.pause();
}
function resumeMotion(){
  if(paused||document.hidden)return;
  if(playing)resumeAction();else if(!playAction())safePlay(idle);
}
function showAction(){
  if(!playing||paused||document.hidden)return;
  action.classList.remove('inactive');idle.classList.add('inactive');idle.pause();paintPacked();
}
async function resumeAction(){
  if(!playing||paused||document.hidden)return;
  const t=token,attempt=++playAttempt;
  watchAction();
  try{
    await action.play();
    if(t===token&&attempt===playAttempt)showAction();
  }catch(e){
    if(t===token&&attempt===playAttempt&&!paused&&!document.hidden){console.warn('Action playback failed',e);finishAction()}
  }
}
action.onended=()=>finishAction(true);
action.onerror=()=>finishAction();
action.onplaying=showAction;
action.addEventListener('canplay',()=>{if(rotating&&!playing)playAction()});
function beginRotation(){
  rotating=true;
  // Start immediately, not after settling. Existing playback is never interrupted.
  playAction();
}
function endRotation(){
  rotating=false;
  if(!playing)safePlay(idle);
}
function playAction(){
  if(paused||!rotating||playing||document.hidden||!character?.action||!action.src||action.readyState<2||action.error)return false;
  try{action.currentTime=0}catch(e){console.warn('Action seek failed',e);return false}
  token++;playing=true;
  resumeAction();
  return true;
}
$('motion').onclick=()=>{
  paused=!paused;
  if(paused){pauseMotion()}else resumeMotion();
  $('motion').textContent=paused?'▶':'Ⅱ';$('motion').setAttribute('aria-label',paused?'再生を再開':'再生を停止');
};
let lastWheel=0;stage.addEventListener('wheel',e=>{if(e.target.closest('.detail-wrap .card')&&Math.abs(e.deltaY)>Math.abs(e.deltaX)&&e.target.closest('.card').scrollHeight>e.target.closest('.card').clientHeight)return;e.preventDefault();if(performance.now()-lastWheel<230)return;lastWheel=performance.now();const d=Math.abs(e.deltaY)>=Math.abs(e.deltaX)?e.deltaY:e.deltaX;if(d)browse(d>0?1:-1)},{passive:false});
stage.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.target.closest('#closeCard'))return;
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,card:e.target.closest('.detail-wrap .card')};
});
stage.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||drag.card)return;
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>12){try{stage.setPointerCapture(e.pointerId)}catch{}}
});
stage.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;drag=null;const dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(d.card&&Math.abs(dy)>Math.abs(dx)&&d.card.scrollHeight>d.card.clientHeight)return;
  const delta=Math.abs(dx)>=Math.abs(dy)?dx:dy;
  if(Math.abs(delta)>45){suppressClick=true;setTimeout(()=>suppressClick=false,250);browse(delta<0?1:-1)}
});
stage.addEventListener('pointercancel',()=>drag=null);
document.addEventListener('keydown',e=>{if(e.target.matches('select,input,textarea')||document.body.classList.contains('menu-open')||e.target.closest('#umSharedNavigation'))return;if(e.key==='ArrowRight')browse(1);else if(e.key==='ArrowLeft')browse(-1);else if(e.key==='Escape')closeCard()});new ResizeObserver(layout).observe(stage);if(paused)$('motion').textContent='▶';loadData();loadCharacter();setInterval(loadData,60000);document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseMotion()}else{loadData();resumeMotion()}});

if(document.fonts){Promise.allSettled([document.fonts.load('500 24px Teko'),document.fonts.load('600 80px Teko'),document.fonts.load('700 33px "Zen Maru Gothic"',labels.map(l=>l[1]).join(''))]).then(()=>{cardData();layout()})}

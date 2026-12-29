"use strict";
const $=id=>document.getElementById(id);
const groups=[['X RECRUITMENT','X募集投稿数','取得した募集総数'],['RECRUITMENT TIMELINE','募集投稿時期の推移','取得した募集総数'],['POSTING PATTERNS','時間帯・曜日','投稿時刻確認件数'],['SYNCHRO LEVEL','シンクロレベル分布','平均シンクロLV'],['COMMANDER PROFILE','指揮官プロフィール','募集指揮官総数'],['UNION PREFERENCES','希望するユニオン条件','条件記載の総数'],['EXTRA','番外編','該当指揮官総数']];
const labels=groups.map(g=>g.slice(0,2));
const icons=[['M11 50V45Q11 34 24 34T37 45V50','M40 36Q53 36 53 47V50','M24 28A8 8 0 1 0 24 12A8 8 0 1 0 24 28','M43 28A7 7 0 1 0 43 14'],['M10 52V43M23 52V35M36 52V27M49 52V17M9 33Q31 29 51 9M39 9H51V21'],['M32 8A24 24 0 1 0 32 56A24 24 0 1 0 32 8','M32 18V32L43 39'],['M11 22L32 11L53 22L32 33Z','M11 32L32 43L53 32','M11 42L32 53L53 42'],['M11 31A21 21 0 0 1 48 17L53 22','M53 10V22H41','M53 33A21 21 0 0 1 16 47L11 42','M11 54V42H23'],['M10 15H54M10 32H54M10 49H54','M22 10V20M43 27V37M27 44V54'],['M32 8L39 24L56 26L43 38L46 55L32 47L18 55L21 38L8 26L25 24Z']];

let snapshot=null,mode=null,index=-1,raf=0,drag=null,suppressClick=false;
// Preserve initial automatic detail mode; closing a card switches to compact browsing.
let detailMode=true;
const N=groups.length,TAU=Math.PI*2,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,ring=$('ring'),stage=$('stage');
// Single cylinder with staggered vertical levels. Empty front at zero angle.
const slots=[{tier:0,a:40,y:8},{tier:2,a:91,y:-4},{tier:0,a:143,y:0},{tier:1,a:194,y:20},{tier:2,a:246,y:6},{tier:1,a:297,y:-23},{tier:2,a:320,y:-3}];
const rad=d=>d*Math.PI/180;let angle=0,target=0;
const cards=groups.map((g,i)=>{const b=document.createElement('button');b.className='card-hit';b.type='button';b.setAttribute('aria-label',g[1]);b.onclick=e=>{if(!suppressClick||e.detail===0)choose(i)};ring.append(b);return b});
const dots=groups.map((g,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',g[1]);b.onclick=()=>selectCard(i,detailMode);$('dots').append(b);return b});
function data(){if(!snapshot)return null;if(mode!=='TOTAL')return snapshot.months.find(d=>d.id===mode)||null;const [a,b]=fullPeriod();return !a||!b?null:a.id===b.id?a:snapshot.ranges[a.id+':'+b.id]||null}
function monthlyTotal(d){return mode==='TOTAL'&&d?.aggregationMode==='monthly_sum'}
function value(i){const d=data();return fmt(d?[d.sum,d.sum,postingTimeCount(d),d.avg,d.n,d.conditionN,d.extraN][i]:null)}
const TW=768,TH=324,margin=14,CW=740,CH=296;
function rr(c,x,y,w,h,r){c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else{c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}}
function texture(i){const c=document.createElement('canvas');c.width=TW;c.height=TH;const x=c.getContext('2d');x.translate(margin,margin);
 // Simple Card 05: clear tile, restrained white edge and a subdued gray brand.
 const ink='#193c53',muted='#435965',edge='rgba(255,255,255,.96)';
 x.save();rr(x,1,2,CW-2,CH-2,28);x.shadowColor='rgba(65,85,100,.16)';x.shadowBlur=14;x.shadowOffsetY=5;x.fillStyle='rgba(210,220,226,.36)';x.fill();x.restore();
 rr(x,1,1,CW-2,CH-2,28);const glass=x.createLinearGradient(0,0,CW,CH);glass.addColorStop(0,'rgba(240,245,248,.28)');glass.addColorStop(.5,'rgba(255,255,255,.12)');glass.addColorStop(1,'rgba(218,229,235,.27)');x.fillStyle=glass;x.fill();x.lineWidth=2.6;x.strokeStyle=edge;x.shadowColor='rgba(255,255,255,.36)';x.shadowBlur=7;x.stroke();x.shadowBlur=0;
 rr(x,3.5,3.5,CW-7,CH-7,25);x.strokeStyle='rgba(112,137,151,.17)';x.lineWidth=1;x.stroke();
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
  g.addColorStop(0,'rgba(113,204,223,.82)');g.addColorStop(.45,'rgba(113,204,223,.72)');g.addColorStop(1,'rgba(113,204,223,0)');
  x.strokeStyle=g;x.lineWidth=4;x.lineCap='round';x.beginPath();x.moveTo(1.5,72);x.lineTo(1.5,29.5);x.arcTo(1.5,1.5,29.5,1.5,28);x.lineTo(86,1.5);x.stroke();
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
 return {textures(cs){cs.forEach((c,i)=>{if(!tex[i])tex[i]=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex[i]);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c)})},draw(items,w,h){const d=Math.min(devicePixelRatio||1,w<600?1:1.5);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);for(const o of items){gl.bindTexture(gl.TEXTURE_2D,tex[o.i]);gl.uniform1f(op,o.opacity);gl.uniform2f(light,o.lightLeft,o.lightRight);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(o.vertices),gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLE_STRIP,0,o.vertices.length/5)}}};
}
// Canvas fallback uses the same projected strip geometry on browsers without WebGL.
function fallback(canvas){const c=canvas.getContext('2d');let ts=[];return {textures(v){ts=v},draw(items,w,h){const d=Math.min(devicePixelRatio||1,w<600?1:1.5),W=Math.round(w*d),H=Math.round(h*d);if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,W,H);c.imageSmoothingEnabled=true;for(const o of items){const im=ts[o.i];if(!im)continue;const samples=new Array(W);for(let j=0;j<o.cols.length-1;j++){const a=o.cols[j],b=o.cols[j+1];const ax=a.top.x*d,bx=b.top.x*d,dx=bx-ax;if(Math.abs(dx)<.00001)continue;const lo=Math.max(0,Math.ceil(Math.min(ax,bx)-.5)),hi=Math.min(W-1,Math.floor(Math.max(ax,bx)-.5));for(let px=lo;px<=hi;px++){const t=(px+.5-ax)/dx,k=a.top.k+(b.top.k-a.top.k)*t;const prev=samples[px];if(prev&&prev.k<=k)continue;const u=a.u+(b.u-a.u)*t,sw=Math.min(TW,Math.max(.5,Math.abs((b.u-a.u)*TW/dx)));samples[px]={k,u,sw,top:(a.top.y+(b.top.y-a.top.y)*t)*d,bottom:(a.bottom.y+(b.bottom.y-a.bottom.y)*t)*d}}}c.globalAlpha=o.opacity;for(let px=0;px<W;px++){const v=samples[px];if(!v)continue;const sx=Math.max(0,Math.min(TW-v.sw,v.u*TW-v.sw/2));c.globalAlpha=o.opacity;c.drawImage(im,sx,0,v.sw,TH,px,v.top,1,v.bottom-v.top);if(sx<margin+90&&o.lightLeft>0){c.globalAlpha=o.opacity*o.lightLeft;c.drawImage(edgeReflection,sx,0,v.sw,TH,px,v.top,1,v.bottom-v.top)}if(sx+v.sw>TW-margin-90&&o.lightRight>0){c.globalAlpha=o.opacity*o.lightRight;c.drawImage(rightReflection,sx,0,v.sw,TH,px,v.top,1,v.bottom-v.top)}}}c.globalAlpha=1}}}

const renderers=[renderer($('backCanvas')),renderer($('frontCanvas'))];
// Smartphone only: narrower radius, a slightly elevated camera, and real front/back
// strip separation. Desktop/tablet retain the previously approved cylinder geometry.
function isPhoneLayout(w,h){
  return w<600 || (!document.documentElement.classList.contains('tablet-device') && matchMedia('(pointer: coarse)').matches && Math.min(w,h)<480);
}
const stripSamples=Array.from({length:33},(_,j)=>j/32);
function layout(updateHits=!rotating){
  const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
  const mobile=isPhoneLayout(w,h),r=mobile?Math.min(w*.45,h*.48):Math.min(Math.max(w*.39,h*.38),h*.62,580);
  const cam=r*(mobile?4.1:3.65),cy=h*(mobile?.49:.52),levels=mobile?[h*.205,h*.015,-h*.19]:[h*.245,h*.015,-h*.245];
  const half=mobile?.50:.445,hh=r*half/2.5,pitch=mobile?.21:0,cp=Math.cos(pitch),sp=Math.sin(pitch),items=[];
  for(let i=0;i<N;i++){
    const s=slots[i],a=rad(s.a)-angle,z=Math.cos(a),front=z>=0,y=levels[s.tier]+s.y*(mobile?.42:1),flip=!front;
    const project=(xx,zz,yy)=>{
      const depth=zz*cp+yy*sp,vertical=yy*cp-zz*sp,p=cam/(cam-depth);
      return{x:w/2+xx*p,y:cy-vertical*p,k:(cam-depth)/cam};
    };
    const span=half*TW/CW,left=a-span,right=a+span,ts=mobile?stripSamples.slice():stripSamples;
    if(mobile){ // Add exact intersections of the cylinder with the character's depth plane.
      for(let k=Math.ceil((left-Math.PI/2)/Math.PI);k<=Math.floor((right-Math.PI/2)/Math.PI);k++){
        const t=(Math.PI/2+k*Math.PI-left)/(right-left);if(t>1e-7&&t<1-1e-7)ts.push(t);
      }
      ts.sort((a,b)=>a-b);
    }
    const expanded=detailMode&&i===index;
    if(expanded&&!updateHits)continue;
    const cols=ts.map(t=>{
      const theta=left+(right-left)*t,xx=r*Math.sin(theta),zz=r*Math.cos(theta);
      return {top:project(xx,zz,y+hh*TH/CH),bottom:project(xx,zz,y-hh*TH/CH),u:flip?1-t:t,theta};
    });
    if(updateHits){
      const hit=cards[i],pts=cols.map(c=>c.top).concat(cols.map(c=>c.bottom).reverse());
      hit.style.clipPath=`polygon(${pts.map(p=>`${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`).join(',')})`;
      hit.style.zIndex=front?65+Math.round(z*30):22+Math.round((z+1)*20);
      hit.style.visibility=Math.abs(z)<.10||expanded?'hidden':'visible';
      hit.setAttribute('aria-pressed',String(expanded));
    }
    if(expanded)continue;
    const add=(part,isFront)=>{
      if(part.length<2)return;
      const vertices=[];for(const c of part)for(const [q,v] of [[c.top,0],[c.bottom,1]])vertices.push((q.x/w*2-1)*q.k,(1-q.y/h*2)*q.k,q.k,c.u,v);
      const depth=Math.cos((part[0].theta+part.at(-1).theta)/2);
      const side=Math.sin(a)*(flip?-1:1),strength=(isFront?.36:.11)+(isFront?.46:.16)*Math.abs(side);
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
  const from=angle,start=performance.now(),duration=reduce||from===target?0:230;
  const tick=()=>{
    const t=duration?Math.min(1,(performance.now()-start)/duration):1;
    angle=from+(target-from)*(1-Math.pow(1-t,3));
    if(t===1)angle=target;
    layout(t===1);
    if(t<1)raf=requestAnimationFrame(tick);else{raf=0;onSettled?.()}
  };
  tick();
}
// A single cyan trace travels around the opened card, independently of its scroll content.
const detailTrace=$('detailTrace'),tracePath=detailTrace.querySelector('rect');
let traceAnimation=null;
function stopDetailTrace(){if(traceAnimation){traceAnimation.cancel();traceAnimation=null}detailTrace.setAttribute('hidden','')}
function startDetailTrace(){
  stopDetailTrace();if(reduce||!tracePath.animate)return;
  const wrap=$('details').getBoundingClientRect(),card=$('card'),r=card.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const radius=parseFloat(getComputedStyle(card).borderTopLeftRadius)||28;
  Object.assign(detailTrace.style,{left:(r.left-wrap.left)+'px',top:(r.top-wrap.top)+'px',width:r.width+'px',height:r.height+'px'});
  tracePath.setAttribute('width',Math.max(0,r.width-3));tracePath.setAttribute('height',Math.max(0,r.height-3));tracePath.setAttribute('rx',Math.max(0,radius-1.5));
  detailTrace.removeAttribute('hidden');
  const animation=tracePath.animate([{strokeDashoffset:'0',opacity:0},{opacity:1,offset:.10},{opacity:1,offset:.86},{strokeDashoffset:'-100',opacity:0}],{duration:1500,easing:'linear',fill:'forwards'});
  traceAnimation=animation;
  animation.onfinish=()=>{if(traceAnimation===animation)stopDetailTrace()};
}
new ResizeObserver(()=>{if(traceAnimation)stopDetailTrace()}).observe(stage);
function closeCard(){
  // Keep the current angle and compact selection; do not re-open on the next swipe.
  detailMode=false;
  stopDetailTrace();$('details').hidden=true;
  layout();updateDots();
}
function selectCard(i,expand){
  rotating=true;ring.inert=true;
  detailMode=expand;
  index=(i%N+N)%N;
  stopDetailTrace();$('details').hidden=true;
  target=nearest(rad(slots[index].a),angle);
  updateDots();
  animate(()=>{if(detailMode){render();$('details').hidden=false;startDetailTrace()}ring.inert=false;rotating=false});
}
function choose(i){selectCard(i,true)}
function browse(delta){selectCard(index<0?(delta>0?0:N-1):index+delta,detailMode)}
function updateDots(){dots.forEach((b,i)=>{b.classList.toggle('active',i===index);b.setAttribute('aria-pressed',String(i===index))})}
const names=['レイド準備期間','ハード攻略・終了期間','報酬配布・移籍可能','レイド後'];
const guide=['公式Xでの開催発表から、レイド初日（ノーマル攻略日）まで','レイド2日目（ハード攻略）から、報酬配布前日まで','報酬配布日（月曜日）から7日間','報酬配布週の翌日から、次回レイドの開催発表まで'];
const empty='<p class="empty">集計データなし</p>';
const monthLabel=id=>id.replace(/^(\d{4})-(\d{2})$/,(_,y,m)=>`${y}年${Number(m)}月`);
const isSpecial=m=>m?.kind==='special';
const containsSpecial=()=>snapshot?.months.some(isSpecial);
const periodMonth=m=>monthLabel(m.id.slice(0,7));
const raidLabel=m=>isSpecial(m)?m.title+'（特別開催）':m?.raid?`第${m.raid}回ユニオンレイド`:'';
const safeText=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usesSpecialComparison=d=>isSpecial(d)||(mode==='TOTAL'?containsSpecial():isSpecial(snapshot?.months[snapshot.months.findIndex(m=>m.id===d?.id)-1]));
function periodLabel(){if(!mode)return '—';if(mode==='TOTAL')return `TOTAL${monthlyTotal(data())?(containsSpecial()?'（期間別合算）':'（月別合算）'):''} / ${rangeMonthLabel(...fullPeriod())}`;const m=snapshot?.months.find(d=>d.id===mode);return m?`${periodMonth(m)} ／ ${safeText(raidLabel(m))}`:monthLabel(mode)}
function specialTimeline(d){
 const fmtDay=iso=>{const t=Date.parse(iso);if(!Number.isFinite(t))return '';const day=new Date(t+9*3600000);return `${day.getUTCMonth()+1}/${day.getUTCDate()}`;};
 const span=(a,b)=>{const x=fmtDay(a),y=fmtDay(b);return x&&y?(x===y?x:x+'～'+y):'未集計';};
 const known=[d.counts?.[0],d.counts?.[1]].filter(Number.isFinite);
 const rows=[{label:d.title+'期間',count:known.length?known.reduce((a,b)=>a+b,0):null,date:span(d.periodStartIso,d.eventEndAt),desc:'特別開催期間の募集投稿を集計'}];
 if(d.movementWindows?.length||d.counts?.[2]!=null)rows.push({label:'移籍可能期間',count:d.counts?.[2]??null,date:d.movementWindows?.length?span(d.movementWindows[0].startAt,d.movementWindows.at(-1).endAt):d.dates?.[2]||'未集計',desc:'公式仕様で確認できた指定期間'});
 if(d.counts?.[3]!=null)rows.push({label:'開催終了後',count:d.counts[3],date:d.dates?.[3]||'未集計',desc:'開催終了から次回集計期間の開始まで'});
 const labels=rows.map(r=>[safeText(r.label)]),counts=rows.map(r=>r.count),dates=rows.map(r=>safeText(r.date));
 return chart(labels,counts,dates)+`<section class="guide"><dl>${rows.map(r=>`<div class="guide-row"><dt>${safeText(r.label)}<span class="guide-period">（${safeText(r.date)}）</span></dt><dd>${safeText(r.desc)}</dd></div>`).join('')}</dl></section>`;
}
function timeline(d){
 if(isSpecial(d))return specialTimeline(d);
 const mixed=mode==='TOTAL'&&containsSpecial();
 const labels=mixed?[['準備'],['開催・攻略'],['指定期間'],['終了後']]:[['レイド準備'],['ハード攻略'],['報酬配布'],['レイド後']];
 const n=mixed?['準備期間','開催・攻略期間','報酬配布／移籍指定期間','開催終了後']:names;
 const g=mixed?['各開催の準備期間','通常レイドの攻略・終了期間と特別レイドの開催中','通常レイドの報酬配布期間と特別開催の指定された移籍可能期間','各開催の終了後']:guide;
 return chart(labels,d.counts,d.dates||[])+`<section class="guide"><dl>${n.map((name,i)=>{const date=d.dates?.[i];const label=typeof date==='string'&&/^(?:\d{1,2}\/\d{1,2})(?:～\d{1,2}\/\d{1,2})?$/.test(date)?date:date==='未集計'?'未集計':'';return `<div class="guide-row"><dt>${name}${label?`<span class="guide-period">（${label}）</span>`:''}</dt><dd>${g[i]}</dd></div>`}).join('')}</dl>${mixed?'<p class="hint">通常開催と特別開催を対応する区分で合算しています。</p>':''}</section>`;
}
function peakMetric(d){
 const p=d.peak;
 if(!p||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isSafeInteger(p.count)||p.count<1)return ['応募投稿のピーク','—',''];
 const [y,m,day]=p.date.split('-').map(Number);
 return ['応募投稿のピーク',fmt(p.count),'件',`${y}/${m}/${day}${p.ties>1?`（同率${p.ties}日・最初の日）`:''}`];
}
function timingMetric(label,values,format,unit){
 if(!Array.isArray(values)||!values.length||!values.every(n=>Number.isSafeInteger(n)&&n>=0))return [label,'—',''];
 const count=Math.max(...values);if(!count)return [label,'—',''];
 const indices=values.map((n,i)=>n===count?i:-1).filter(i=>i>=0);
 if(indices.length===1)return [label,format(indices[0]),unit,`${fmt(count)}件`];
 const valuesHtml=indices.map(i=>`<span class="timing-tie-value">${format(i)}<small>${unit}</small></span>`).join('');
 return [label,`<span class="timing-tie-values">${valuesHtml}</span>`,'',`各${fmt(count)}件`];
}
function timingMetricRows(d){
 const days=['月','火','水','木','金','土','日'];
 return [peakMetric(d),timingMetric('多い曜日',d.timing?.weekdays,i=>'<span class="weekday-glyph">'+days[i]+'</span>','曜日'),timingMetric('多い時間帯',d.timing?.hours,i=>`${i}<span class="timing-range-separator">〜</span>${i+1}`,'時')];
}
function commanderProfile(d){
 const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
 const row=(label,v)=>{const n=count(v);return '<div class="profile-row"><span>'+label+'</span><b>'+fmt(n)+(n==null?'':'<small>名</small>')+'</b></div>';};
 const tendency=[['所属ユニオンの解散・活動停止',d.disbandN],['リアル事情による移籍',d.timeConstraintN],['初心者（自己申告）',d.begin],['復帰勢（自己申告）',d.returning]].map(([label,v])=>row(label,v)).join('');
 const combat=[['ユニオンレイド総ダメージ',d.raidDamageN],['戦闘力',d.powerN],['ソロレイド戦績',d.soloN]].map(([label,v])=>row(label,v)).join('');
 return '<div class="profile-grid"><div class="profile-column">'+section('指揮官の募集傾向','<div class="profile-rows">'+tendency+'</div>')+'</div><div class="profile-column profile-membership">'+section('加入希望の内訳',membershipNumbers(d,row))+'</div><div class="profile-column profile-combat">'+section('戦力情報',row('戦力情報の記載総数',d.battleN)+'<div class="profile-rows">'+combat+'</div>')+'</div></div>';
}
function recruitmentWordStats(d){
 const stats=d.wordStats;
 return stats?.version===1&&Number.isSafeInteger(stats.known)&&stats.known>=0&&stats.known<=d.saved?stats:null;
}
function recruitmentWordRows(values,known,topOnly=false){
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ranked=Array.isArray(values)?values.filter(r=>Array.isArray(r)&&typeof r[0]==='string'&&Number.isSafeInteger(r[1])&&r[1]>0&&r[1]<=known).sort((a,b)=>b[1]-a[1]):[];
 const rows=topOnly?ranked.filter(r=>r[1]===ranked[0]?.[1]):ranked;
 return rows.map(([label,count])=>'<div class="preference-value"><span>'+escape(label)+'</span><b>'+fmt(count)+'件</b></div>').join('');
}
function recruitmentWordGroup(title,rows){
 return '<div class="preference-group"><div class="preference-head"><b>'+title+'</b></div>'+(rows?'<div class="preference-values">'+rows+'</div>':empty)+'</div>';
}
function recruitmentWordDetails(d){
 const stats=recruitmentWordStats(d);if(!stats)return section('募集表現・ハッシュタグ',empty);
 return '<section class="section recruitment-words"><div class="preference-grid recruitment-word-grid">'+recruitmentWordGroup('よく使われる募集表現',recruitmentWordRows(stats.expressions,stats.known))+recruitmentWordGroup('募集関連ハッシュタグ',recruitmentWordRows(stats.hashtags,stats.known))+'</div><p class="hint">本文確認 '+fmt(stats.known)+'／'+fmt(d.saved)+'件（複数該当あり）</p></section>';
}
function recruitmentWordSummary(d){
 const stats=recruitmentWordStats(d);if(!stats)return '';
 return '<div class="summary-words">'+recruitmentWordGroup('Xで最も使われる募集表現・ハッシュタグ',recruitmentWordRows(stats.expressions,stats.known,true)+recruitmentWordRows(stats.hashtags,stats.known,true))+'</div>';
}
function slvRankSummary(d){
 const legacyBands=['399以下','400～499','500～599','600～699','700～799','800以上'],bands=Array.from({length:13},(_,i)=>`${i*100||1}～${i*100+99}`),stats=d.slvRank;
 const title='SLV別 希望ユニオンランク';
 const legacy=stats?.version===1,labels=legacy?legacyBands:bands;let previous=-1;
 const valid=[1,2].includes(stats?.version)&&Number.isSafeInteger(stats.known)&&stats.known>=0&&stats.known<=d.known&&Array.isArray(stats.rows)&&(legacy?stats.rows.length===labels.length:stats.rows.length<=labels.length)&&stats.rows.every((r,i)=>{
  if(!Array.isArray(r)||r.length!==3)return false;
  const pos=labels.indexOf(r[0]);if(pos<=previous||(legacy?pos!==i:r[1]<=0))return false;previous=pos;
  return Number.isSafeInteger(r[1])&&r[1]>=0&&Array.isArray(r[2])&&r[2].length===4&&r[2].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=r[1])&&r[2].reduce((s,n)=>s+n,0)>=r[1]&&r[2][0]+r[2][1]<=r[1];
 })&&stats.rows.reduce((s,r)=>s+r[1],0)===stats.known;
 const wrap=(content,label='')=>'<section class="section summary-ranks" aria-label="'+title+'"><div class="preference-head rank-title"><b>'+title+'</b>'+(label?'<span class="hint">'+label+'</span>':'')+'</div>'+content+'</section>';
 if(!valid)return wrap(empty);
 const activeRows=stats.rows.filter(r=>r[1]>0),max=Math.max(1,...activeRows.flatMap(r=>r[2]));
 const body=activeRows.map(([label,,counts])=>'<tr><th scope="row">'+label+'</th>'+counts.map(n=>'<td class="rank-heat-'+(n?Math.ceil(n/max*3):0)+'">'+(n?fmt(n):'—')+'</td>').join('')+'</tr>').join('');
 const partial=monthlyTotal(d)&&snapshot?.months.some(m=>m.known>0&&(!m.slvRank||(!legacy&&m.slvRank.version===1&&m.slvRank.rows?.some(([label,n])=>n>0&&!bands.includes(label)))));
 const countLabel=fmt(stats.known)+(monthlyTotal(d)?'名（延べ）':'名')+(stats.known<30?'・参考値':'')+(partial?'・集計可能な月のみ':'');
 if(!activeRows.length)return wrap(empty,countLabel);
 return wrap('<table class="rank-heatmap" aria-label="シンクロレベル帯別の希望ランク人数（複数該当あり）"><thead><tr><th scope="col">SLV</th><th scope="col" title="チャレンジャー">CH</th><th scope="col" title="ダイヤ以上希望（チャレンジャー明示を除く）">ダイヤ</th><th scope="col">プラチナ</th><th scope="col">金以下</th></tr></thead><tbody>'+body+'</tbody></table>',countLabel);
}
function detail(d){if(!d)return empty;const n=d.n,known=d.known,combined=monthlyTotal(d);
switch(index){case 0:{const repeated=Number.isSafeInteger(d.saved)&&Number.isSafeInteger(n)&&n>=0&&d.saved>=n?d.saved-n:null;const rows=[[d.avgApprox?'平均シンクロLV（概算）':'平均シンクロLV',fmt(d.avg),''],['複数回目の応募投稿数（初回を除く）',fmt(repeated),repeated==null?'':'件'],[usesSpecialComparison(d)?'前回も募集していた指揮官':'前月も募集していた指揮官',fmt(d.previous),d.previous==null?'':'名'],...timingMetricRows(d)];return '<div class="market-summary-grid"><div class="summary-overview"><div class="metrics timing-metrics">'+rows.map(r=>metric(...r)).join('')+'</div></div><div class="summary-rank-column">'+slvRankSummary(d)+recruitmentWordSummary(d)+'</div></div>';}
case 1:return timeline(d);
case 2:return postingTimeCharts(d);
case 3:return '<section class="section">'+slvChart(d)+metrics([['最低LV',fmt(d.min)],['中央値',fmt(d.median)],['最高LV',fmt(d.max)],['SLV確認人数',fmt(known),'名',`集計対象：${fmt(n)}名`]])+(combined&&d.median==null?`<p class="hint">TOTALの中央値は${containsSpecial()?'期間別':'月別'}統計から算出できないため未表示です。</p>`:'')+'</section>';
case 4:return commanderProfile(d);
case 5:return '<section class="section">'+conditionBreakdown(d)+'</section>';
case 6:{
 const rows=['ユーモア・ネタ募集','推しキャラへの愛','複数人での移籍','お試し加入','ユニオン運営経験者','間接的な募集投稿'].map(label=>{
  const v=Array.isArray(d.extraDetails)?d.extraDetails.find(r=>Array.isArray(r)&&r[0]===label)?.[1]:null;
  const n=Number.isSafeInteger(v)&&v>=0&&(!Number.isSafeInteger(d.n)||v<=d.n)?v:null;
  return [label,fmt(n),n==null?'':'名'];
 });
  return '<section class="section">'+metrics(rows)+'</section>'+recruitmentWordDetails(d);}}}
function render(){if(index<0||!detailMode)return;const d=data(),g=groups[index];$('card').classList.toggle('market-summary-card',index===0);$('card').innerHTML=`<button type="button" id="closeCard" class="close" aria-label="閉じる"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button><div class="card-top"><div class="brand">${periodLabel()}${d?.partial?'（集計途中）':''}</div><div class="count">${String(index+1).padStart(2,'0')} / ${String(N).padStart(2,'0')}</div></div><div class="data"><div class="symbol" aria-hidden="true"><svg viewBox="0 0 64 64">${icons[index].map(p=>`<path d="${p}"/>`).join('')}</svg></div><div class="labels"><div class="en">${g[0]}</div><div class="ja">${g[1]}</div></div><div class="total"><div class="number">${value(index)}${d&&value(index)!=='—'?(index<3?'<small>件</small>':index===4?'<small>名</small>':''):''}</div><div class="total-label">${monthlyTotal(d)&&index===4?'延べ指揮官数':index===3&&d?.avgApprox?'平均シンクロLV（概算）':g[2]}</div>${index===0&&d?`<div class="total-label">${usesSpecialComparison(d)?"前回比":"前月比"} ${fmt(d.changePercent)}${d.changePercent==null?'':'%'}</div>`:''}</div></div>${detail(d)}<div class="foot"><span>UNION MARKET</span><span>${snapshot?.asOf||''}</span></div>`;$('closeCard').onclick=closeCard;$('card').scrollTop=0}
// Use the recorded ADMIN phase labels; for an open period end at the snapshot date.
function periodDates(m){
  if(!m)return {start:'',end:'',partial:false};
  const spans=(m.dates||[]).map(v=>String(v).match(/(\d{1,2}\/\d{1,2})\s*[～〜~–-]\s*(\d{1,2}\/\d{1,2})/)).filter(Boolean);
  const asOf=String(snapshot?.asOf||'').match(/^\d{4}-(\d{2})-(\d{2})/);
  const startIso=isSpecial(m)&&m.periodStartIso?new Date(Date.parse(m.periodStartIso)+9*3600000).toISOString().slice(0,10):'';
  const specialStart=startIso?`${Number(startIso.slice(5,7))}/${Number(startIso.slice(8,10))}`:'';
  return {start:m.periodStart||specialStart||spans[0]?.[1]||'',end:m.partial?(asOf?`${Number(asOf[1])}/${Number(asOf[2])}`:''):(m.periodEnd||spans.at(-1)?.[2]||''),partial:!!m.partial};
}
function dateLabel(a,b=a){
  const start=periodDates(a),end=periodDates(b);
  return start.start&&end.end?`${start.start} ～ ${end.end}${end.partial?'（集計中）':''}`:'期間データなし';
}
function fullPeriod(){const ms=snapshot?.months||[];return [ms[0],ms.at(-1)]}
function rangeMonthLabel(a,b){return !a||!b?'—':a.id.slice(0,7)===b.id.slice(0,7)?periodMonth(a):`${periodMonth(a)} ～ ${a.id.slice(0,4)===b.id.slice(0,4)?Number(b.id.slice(5,7))+'月':periodMonth(b)}`}
function refresh(){
  cardData();layout();render();
  const m=snapshot?.months.find(d=>d.id===mode),[a,b]=fullPeriod(),total=mode==='TOTAL';
  $('periods').querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.period===mode)));
  $('periodTitle').textContent=total?(monthlyTotal(data())?'TOTAL（延べ）':'TOTAL'):m?periodMonth(m):'—';
  $('periodRaid').textContent=total?rangeMonthLabel(a,b):raidLabel(m);
  $('periodDates').textContent=total?dateLabel(a,b):m?dateLabel(m):'';
  $('periodToggle').setAttribute('aria-label',`集計期間を選択：${$('periodTitle').textContent} ${$('periodRaid').textContent} ${$('periodDates').textContent}`);
  const totalOption=$('periods').querySelector('[data-period="TOTAL"]');
  if(totalOption){totalOption.querySelector('.option-sub').textContent=rangeMonthLabel(a,b);totalOption.querySelector('.option-dates').textContent=dateLabel(a,b)}
}
function setupPeriods(){
  const ms=[...snapshot.months].reverse();
  const latest=ms[0].id;
  if(mode!=='TOTAL'&&!ms.some(m=>m.id===mode))mode=latest;
  $('periods').replaceChildren(...[{id:'TOTAL'},...ms].map(m=>{
    const b=document.createElement('button');b.type='button';b.className='period-option';b.dataset.period=m.id;
    const title=document.createElement('span'),sub=document.createElement('small'),dates=document.createElement('small');
    title.textContent=m.id==='TOTAL'?(Object.values(snapshot.ranges||{}).some(d=>d.aggregationMode==='monthly_sum')?'TOTAL（延べ）':'TOTAL'):periodMonth(m);sub.className='option-sub';dates.className='option-dates';
    sub.textContent=raidLabel(m);dates.textContent=m.id==='TOTAL'?'':dateLabel(m);b.append(title,sub,dates);
    b.onclick=()=>{mode=m.id;refresh();togglePeriod(false)};return b;
  }));
  refresh();
}
function togglePeriod(open){$('periodPanel').hidden=!open;$('periodToggle').setAttribute('aria-expanded',String(open))}
$('periodToggle').onclick=()=>togglePeriod($('periodPanel').hidden);
$('periodClose').onclick=()=>togglePeriod(false);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.period-menu'))togglePeriod(false)});
async function loadData(){if(rotating)return;try{const r=await fetch('/nikke-union-market-data/data.json',{cache:'no-cache'});if(!r.ok)throw Error('data');const next=await r.json();if(next.version!==1||!Array.isArray(next.months)||!next.months.length||next.months.some(m=>isSpecial(m)&&(!/^\d{4}-\d{2}-special-[a-z0-9-]+$/.test(m.id)||typeof m.title!=='string'||!Number.isFinite(Date.parse(m.periodStartIso)))))throw Error('schema');const changed=JSON.stringify(next)!==JSON.stringify(snapshot);snapshot=next;if(changed)setupPeriods();$('snapshot').textContent=`集計 ${snapshot.asOf} 時点`;$('status').textContent='' }catch(e){$('status').textContent=snapshot?'集計更新に失敗（前回値を表示）':'集計データを読み込めません'}}
let character=null,paused=reduce,rotating=false;const idle=$('idle');
const characterBox=document.querySelector('.character'),characterCanvas=$('characterCanvas');
const appleMobile=/iPad|iPhone|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let packedDraw=null,packedFrame=0,lastPackedFrame=-1;
function transform(v,t){t=t||{scale:1,x:0,y:0};v.style.transform=`translate(${t.x*100}%,${t.y*100}%) scale(${t.scale})`}
function fitCharacter(){
  if(!character)return;
  const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
  const b=character.idleBounds||[0,0,1,1],t=character.idleTransform||{scale:1,x:0,y:0};
  const a=[.5+(b[0]-.5)*t.scale+t.x,1+(b[1]-1)*t.scale+t.y,.5+(b[2]-.5)*t.scale+t.x,1+(b[3]-1)*t.scale+t.y],top=a[1],bottom=a[3];
  const marginTop=Math.max(14,h*.035),marginBottom=Math.max(56,h*.085),usable=Math.max(1,h-marginTop-marginBottom);
  const baseSize=Math.min(usable/Math.max(.1,bottom-top),w*(w<600?2.0:1.1),w*.98/Math.max(.1,a[2]-a[0]));
  const zoom=character.idleDisplayScale||1;
  const size=zoom>1?Math.min(baseSize*zoom,Math.max(1,h-2)/Math.max(.1,bottom-top),Math.max(1,w-2)/Math.max(.1,a[2]-a[0])):baseSize*zoom;
  let position=marginTop+(usable-(bottom-top)*size)/2-top*size;
  if(zoom>1)position=Math.max(1-top*size,Math.min(h-1-bottom*size,position));
  characterBox.style.width=size+'px';characterBox.style.height=size+'px';characterBox.style.top=position+'px';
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
function paintPacked(){
  if(idle.readyState<2)return;
  try{packedDraw(idle)}catch(error){console.warn('Packed video draw',error)}
}
function stopPackedFrames(){
  if(!packedFrame)return;
  if(idle.cancelVideoFrameCallback)idle.cancelVideoFrameCallback(packedFrame);
  else cancelAnimationFrame(packedFrame);
  packedFrame=0;
}
function schedulePackedFrame(){
  if(!packedDraw||packedFrame||idle.paused||document.hidden)return;
  if(idle.requestVideoFrameCallback){
    packedFrame=idle.requestVideoFrameCallback(()=>{
      packedFrame=0;paintPacked();schedulePackedFrame();
    });
  }else{
    packedFrame=requestAnimationFrame(()=>{
      packedFrame=0;
      const decoded=idle.getVideoPlaybackQuality?.().totalVideoFrames;
      const frame=decoded||idle.currentTime;
      if(frame!==lastPackedFrame){paintPacked();lastPackedFrame=frame}
      schedulePackedFrame();
    });
  }
}
function safePlay(){if(!paused&&!document.hidden&&idle.src){idle.muted=true;idle.playsInline=true;idle.play().catch(()=>{})}}
document.addEventListener('pointerdown',()=>{if(idle.paused)safePlay()},{passive:true});
async function loadCharacter(){
  try{
    const r=await fetch('characters/characters.json?v=20261223-crust-scale-v1',{cache:'no-cache'});if(!r.ok)throw Error('characters');const cs=await r.json();if(!Array.isArray(cs)||!cs.length)throw Error('characters empty');const key='um-market-last-character';let last=null;
    try{last=localStorage.getItem(key)}catch{}
    if(!last){try{last=sessionStorage.getItem(key)}catch{}}
    const available=cs.length>1?cs.filter(c=>c.id!==last):cs;
    character=available[Math.floor(Math.random()*available.length)];
    try{localStorage.setItem(key,character.id)}catch{}
    try{sessionStorage.setItem(key,character.id)}catch{}
    const packed=appleMobile&&!!character.idleIOS;
    if(packed){
      packedDraw=initPacked(character.idleIOSSize||1024);
      characterBox.classList.add('packed');characterCanvas.hidden=false;
      transform(characterCanvas,character.idleTransform);
      idle.addEventListener('loadeddata',paintPacked,{once:true});
      idle.addEventListener('playing',schedulePackedFrame);
      idle.addEventListener('pause',stopPackedFrames);
    }
    const idlePath=packed?character.idleIOS:character.idle;
    transform(idle,character.idleTransform);fitCharacter();new ResizeObserver(fitCharacter).observe(stage);
    idle.src='characters/'+idlePath+'?v=20261203-6';safePlay();
  }catch(e){console.warn(e)}
}
function pauseMotion(){idle.pause()}
function resumeMotion(){safePlay()}
$('motion').onclick=()=>{
  paused=!paused;
  if(paused){pauseMotion()}else resumeMotion();
  $('motion').textContent=paused?'▶':'Ⅱ';$('motion').setAttribute('aria-label',paused?'再生を再開':'再生を停止');
};
const pageZoomed=()=> (window.visualViewport?.scale||1)>1.01;
const syncPageZoom=()=>document.documentElement.classList.toggle('page-pinch-zoomed',pageZoomed());
window.visualViewport?.addEventListener('resize',syncPageZoom,{passive:true});
syncPageZoom();
let wheelAt=-Infinity,wheelDistance=0,wheelStepped=false;
stage.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey||pageZoomed())return;
  const vertical=Math.abs(e.deltaY)>=Math.abs(e.deltaX),card=e.target.closest('.detail-wrap .card');
  if(card&&vertical&&card.scrollHeight>card.clientHeight)return;
  e.preventDefault();
  const now=performance.now();
  if(now-wheelAt>180){wheelDistance=0;wheelStepped=false}
  wheelAt=now;
  if(wheelStepped)return;
  wheelDistance+=(vertical?e.deltaY:e.deltaX)*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1);
  if(Math.abs(wheelDistance)<36)return;
  wheelStepped=true;browse(Math.sign(wheelDistance));
},{passive:false});
document.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'&&!e.isPrimary){drag=null;suppressClick=true}
},true);
stage.addEventListener('pointerdown',e=>{
  if(!e.isPrimary)return;
  suppressClick=false;
  if(e.button!==0||e.target.closest('#closeCard'))return;
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,card:e.target.closest('.detail-wrap .card')};
});
stage.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||drag.card)return;
  if(!stage.hasPointerCapture(e.pointerId)&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>12){
    suppressClick=true;stage.setPointerCapture(e.pointerId);
  }
});
stage.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const d=drag;drag=null;const dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(d.card&&Math.abs(dy)>Math.abs(dx)&&d.card.scrollHeight>d.card.clientHeight)return;
  const touch=e.pointerType==='touch';
  if(touch&&pageZoomed()&&Math.abs(dy)>Math.abs(dx))return;
  const delta=Math.abs(dx)>=Math.abs(dy)?dx:dy;
  if(Math.abs(delta)*(touch?(window.visualViewport?.scale||1):1)>36){suppressClick=true;browse(delta<0?1:-1)}
});
stage.addEventListener('pointercancel',()=>drag=null);
document.addEventListener('keydown',e=>{if(e.target.matches('select,input,textarea')||document.body.classList.contains('menu-open')||e.target.closest('#umSharedNavigation'))return;if(e.key==='ArrowRight')browse(1);else if(e.key==='ArrowLeft')browse(-1);else if(e.key==='Escape')closeCard()});new ResizeObserver(()=>layout()).observe(stage);if(paused)$('motion').textContent='▶';loadData();loadCharacter();setInterval(loadData,60000);document.addEventListener('visibilitychange',()=>{if(document.hidden){stopPackedFrames();pauseMotion()}else{loadData();resumeMotion()}});

if(document.fonts){const refreshFonts=()=>Promise.allSettled([document.fonts.load('500 24px Teko'),document.fonts.load('600 80px Teko'),document.fonts.load('700 33px "Zen Maru Gothic"',labels.map(l=>l[1]).join(''))]).then(()=>{cardData();layout()});refreshFonts();window.addEventListener('um:fontstylesready',refreshFonts,{once:true})}

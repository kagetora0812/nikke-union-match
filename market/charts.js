"use strict";
const fmt=n=>n==null?'—':Number(n).toLocaleString('ja-JP'), pct=(n,d)=>n==null||!d?'—':(100*n/d).toFixed(1);
function metric(l,v,u='',note=''){return `<div class="metric"><span class="key">${l}</span><strong>${v}${u?`<small>${u}</small>`:''}</strong>${note?`<p class="hint">${note}</p>`:''}</div>`}
function metrics(rows){return `<div class="metrics">${rows.map(r=>metric(...r)).join('')}</div>`}
function section(t,h){return `<section class="section"><h2>${t}</h2>${h}</section>`}
function hbars(labels,vals){const max=Math.max(...vals,1);return `<div class="hbars">${labels.map((l,i)=>`<div class="hbar"><span>${l}</span><div class="track"><i style="width:${100*vals[i]/max}%"></i></div><b>${fmt(vals[i])}名</b></div>`).join('')}</div>`}
function chart(labels,vals,dates=[]){const w=640,h=dates.length?245:208,left=38,right=628,top=24,base=dates.length?184:168,peak=Math.max(...vals,1),step0=peak>100?40:peak>40?20:10,max=Math.max(step0*4,Math.ceil(peak/step0)*step0),step=(right-left)/vals.length,bw=Math.min(48,step*.62);let s=`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${labels.map((l,i)=>l.join('')+' '+vals[i]).join('、')}">`;for(let i=0;i<=4;i++){let y=base-(base-top)*i/4;s+=`<line class="gridline" x1="${left}" x2="${right}" y1="${y}" y2="${y}"/><text x="29" y="${y+4}" text-anchor="end">${Math.round(max*i/4)}</text>`}vals.forEach((v,i)=>{const x=left+step*(i+.5),bh=(base-top)*(v??0)/max;s+=`<rect class="bar" x="${x-bw/2}" y="${base-bh}" width="${bw}" height="${bh}" rx="3"/><text class="val" x="${x}" y="${base-bh-7}" text-anchor="middle">${v==null?"—":v}</text><text class="phase" x="${x}" y="${base+19}" text-anchor="middle">${labels[i].map((l,j)=>`<tspan x="${x}" dy="${j?16:0}">${l}</tspan>`).join('')}</text>${dates.length?`<text class="date" x="${x}" y="${base+51}" text-anchor="middle">${dates[i]}</text>`:''}`});return s+'</svg>'}

// Card 03: separate scales for the LV distribution and the unknown share.
function slvChart(d){
 const known=d.known,n=d.n;if(!Number.isSafeInteger(known)||!Number.isSafeInteger(n)||known<0||n<known)return '<p class="empty">集計データなし</p>';
 const valid=v=>Number.isInteger(v)&&v>=1&&v<=1200,band=v=>Math.floor(v/100)*100;
 const exact=new Map();for(const row of d.distribution||[]){const m=/^(1|[1-9][0-9]*00)～([0-9]+)$/.exec(row[0]);const lo=m?Number(m[1])===1?0:Number(m[1]):row[0]==='1200'?1200:null;if(lo!==null&&lo<=1200&&Number.isSafeInteger(row[1])&&row[1]>=0)exact.set(lo,row[1]);}
 const exactN=[...exact.values()].reduce((a,b)=>a+b,0),complete=exactN===known,minimum=new Map();if(!complete){for(const v of [d.min,d.max])if(valid(v)&&!exact.has(band(v)))minimum.set(band(v),1);}
 const missing=Math.max(0,known-exactN-[...minimum.values()].reduce((a,b)=>a+b,0));
 const last=Math.max(900,valid(d.max)?band(d.max):0,...exact.keys());const bins=Array.from({length:last/100+1},(_,i)=>{const lo=i*100;const outside=valid(d.min)&&valid(d.max)&&(lo<band(d.min)||lo>band(d.max));return {lo,v:exact.has(lo)?exact.get(lo):minimum.has(lo)?minimum.get(lo):complete||outside?0:null,lower:minimum.has(lo)}});
 const peak=Math.max(1,...bins.map(b=>b.v??0)),step=Math.max(1,Math.ceil(peak/4)),max=step*4,unknown=n-known,share=n?unknown/n:0;
 const left=32,right=500,top=24,base=160,width=(right-left)/bins.length,bw=Math.min(32,width*.64);
 let s='<svg class="chart slv-chart" viewBox="0 0 640 218" role="img" aria-label="シンクロLV分布・確認'+known+'名・未確認'+unknown+'名">';
 for(let i=0;i<=4;i++){const y=base-(base-top)*i/4;s+='<line class="gridline" x1="'+left+'" x2="'+right+'" y1="'+y+'" y2="'+y+'"/><text x="24" y="'+(y+4)+'" text-anchor="end">'+step*i+'</text>';}
 for(let i=0;i<bins.length;i++){const b=bins[i],x=left+width*(i+.5),h=(base-top)*(b.v??0)/max;const label=b.v===null?'—':b.lower?b.v+'+':String(b.v);s+='<rect class="bar" x="'+(x-bw/2)+'" y="'+(base-h)+'" width="'+bw+'" height="'+h+'" rx="2"/><text class="slv-value" x="'+x+'" y="'+(base-h-7)+'" text-anchor="middle">'+label+'</text><text class="slv-band" x="'+x+'" y="179" text-anchor="middle">'+(b.lo||1)+(b.lo===1200?'':'～')+'</text>';}
 const h=(base-top)*share;s+='<line class="slv-divider" x1="515" x2="515" y1="17" y2="200"/><rect class="slv-unknown" x="548" y="'+(base-h)+'" width="50" height="'+h+'" rx="3"/><text class="slv-value" x="573" y="'+Math.max(15,base-h-7)+'" text-anchor="middle">'+fmt(unknown)+'</text><text class="slv-band" x="573" y="179" text-anchor="middle">未確認</text><text x="573" y="195" text-anchor="middle">'+(n?(share*100).toFixed(1)+'%':'—')+'</text><text x="573" y="211" text-anchor="middle">割合尺度</text></svg>';
 return s+(!complete?'<p class="hint">当時のLV帯内訳が未確定：'+fmt(missing)+'名'+(minimum.size?'（＋は最低人数）':'')+'</p>':'');
}

const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/../app.js','utf8');
const fn=(src,name)=>{
 const start=src.indexOf('function '+name+'(');
 assert(start>=0,name);
 const end=src.indexOf('\n}',start)+2;
 assert(end>start);
 return src.slice(start,end);
};
const base=Date.parse('2026-12-16T14:00:00Z');
let now=base+3600000;
let timers=new Map(), timerId=0;
let elements=[], emptyMessage='';
const cards=[];
const list={querySelectorAll:()=>elements.filter(e=>!e.card.removed),querySelector:()=>cards.some(c=>!c.removed)?{}:null};
const ctx=vm.createContext({
 Date:class extends Date{static now(){return now}},
 Intl,Number,String,Math,console,URL,
 document:{getElementById:()=>list},$:(sel)=>list,
 clearTimeout:id=>timers.delete(id),
 setTimeout:(f,ms)=>{timers.set(++timerId,{f,ms});return timerId},
 renderUnionCounts:()=>{},
 showEmpty:message=>{emptyMessage=message},
 currentSearchType:'commander'
});
const helpers=['escapeHtml','getRecruitmentPlatform','isXRecruitmentUrl','getXPostId','isNewRecruitment','buildXCollectedTextHtml','buildXListedSourceLink','getXCollectedTextHtml','showXEmbedFallback','getXListedPeriod','isPublicXListedCandidate','getXListedRemaining','updateXListedCountdowns','buildXCollectedCard','getRemainingTime','updateCountdowns'];
vm.runInContext('const X_LISTED_HOURS=48;const forceNewBadge=false;let forceExpiryWarning=false;const X_EMBED_RECOVERY_INTERVAL_MS=1800000;'+
'let xListedExpiryTimer=null;'+helpers.map(n=>fn(source,n)).join('\n'),ctx);
const originalItem={listed_at:new Date(base).toISOString(),source_url:'https://x.com/example/status/123456789',text_excerpt:'PRIVATE_TEST_BODY',author_handle:'test',slv:770};
const union={...originalItem,expires_at:new Date(base+72*3600000).toISOString(),source_url:'https://x.com/example/status/987654321'};
const get=ctx.getXListedPeriod;
assert.equal(get(originalItem,'commander').expiresAt,base+48*3600000);
assert.equal(get({...originalItem,expires_at:new Date(base+72*3600000).toISOString()},'commander').expiresAt,base+48*3600000);
assert.equal(get(originalItem,'union'),null);
assert.equal(get({...union,expires_at:'invalid'},'union'),null);
assert.equal(get({...union,expires_at:new Date(now).toISOString()},'union'),null);
assert.equal(get({...union,listed_at:new Date(now+1000).toISOString()},'union'),null);
assert.equal(get({...union,source_url:'https://example.com/1'},'union'),null);
const commanderHtml=ctx.buildXCollectedCard(originalItem,'commander');
const unionHtml=ctx.buildXCollectedCard(union,'union');
assert.match(commanderHtml,/⌛ 残り 1日 23時間 0分/);
assert.match(unionHtml,/⌛ 残り 2日 23時間 0分/);
assert.doesNotMatch(commanderHtml + unionHtml, /x-listed-period|x-collected-card-head|掲載：|掲載終了：/);
for (const html of [commanderHtml, unionHtml]) {
  assert.match(html, /class="card-head card-head-minimal">\s*<div class="card-head-status">\s*<span class="new-badge">NEW<\/span>\s*<div class="countdown x-listed-countdown"[^>]*>[^<]*<\/div>\s*<\/div>\s*<span class="x-listed-badge">/);
}
assert.match(commanderHtml,/PRIVATE_TEST_BODY/);
assert.doesNotMatch(unionHtml,/PRIVATE_TEST_BODY|data-text-excerpt|data-slv|data-author-handle/);
assert.match(unionHtml,/Xで元の投稿を開く/);
assert.match(commanderHtml,/NEW/);
const failedUnion={removed:false,remove(){this.removed=true}};
const target={isConnected:true,dataset:{xListingKind:'union',recruitmentUrl:union.source_url,textExcerpt:'PRIVATE_TEST_BODY'},classList:{contains:c=>c==='x-collected-embed'},closest:()=>failedUnion};
ctx.showXEmbedFallback(target);
assert.equal(failedUnion.removed,true);
const add=(expiry)=>{
 const card={dataset:{listedAt:originalItem.listed_at},removed:false,newBadge:true,querySelector(){return this.newBadge?{remove:()=>{this.newBadge=false}}:null},remove(){this.removed=true}};
 const e={card,dataset:{xListedExpires:String(expiry)},textContent:'',closest:()=>card,classList:{toggle:(name,value)=>{assert.equal(name,'deadline-near');e.warning=value}}};
 cards.push(card);elements.push(e);return e;
};
const commander=add(base+48*3600000);
const unionElem=add(base+72*3600000);
const manual={removed:false};cards.push(manual);
ctx.updateXListedCountdowns();
assert.equal(commander.textContent,'⌛ 残り 1日 23時間 0分');
assert.equal(timers.size,1);
assert.equal([...timers.values()][0].ms,47*3600000);
now=base+24*3600000;ctx.updateXListedCountdowns();assert.equal(commander.card.newBadge,false);
now=base+42*3600000-1;ctx.updateXListedCountdowns();
assert.equal(commander.warning,false);
now+=1;ctx.updateXListedCountdowns();
assert.equal(commander.warning,true);assert.equal(unionElem.warning,false);
assert.equal(commander.textContent,'⚠ 残り 6時間 0分');
assert.match(ctx.buildXCollectedCard(originalItem,'commander'),/class="countdown x-listed-countdown deadline-near"[^>]*>⚠ 残り 6時間 0分/);
now=base+48*3600000-500;ctx.updateXListedCountdowns();
assert.equal(commander.textContent,'⚠ 残り 1分未満');
assert.equal([...timers.values()][0].ms,500);
now+=500;[...timers.values()][0].f();
assert.equal(commander.card.removed,true);assert.equal(unionElem.card.removed,false);assert.equal(manual.removed,false);
now=base+72*3600000;ctx.updateXListedCountdowns();assert.equal(unionElem.card.removed,true);assert.equal(manual.removed,false);
manual.removed=true;const last=add(now+500);ctx.updateXListedCountdowns();now+=500;ctx.updateXListedCountdowns();assert.equal(last.card.removed,true);assert.match(emptyMessage,/指揮官/);
const recheck=add(now+3600000);recheck.dataset.xListedVisibleUntil=String(now+100);ctx.updateXListedCountdowns();now+=100;ctx.updateXListedCountdowns();assert.equal(recheck.card.removed,true);
assert.equal(ctx.getXListedRemaining(NaN),null);
assert.equal(ctx.buildXCollectedCard(originalItem,'commander'),'');
assert.equal(ctx.buildXCollectedCard(union,'union'),'');
assert.equal((source.match(/loadPublicXListedCandidates\(\)/g)||[]).length,2);
assert.equal((source.match(/buildXCollectedCard\(item, "commander"\)/g)||[]).length,1);
assert.equal((source.match(/buildXCollectedCard\(item, "union"\)/g)||[]).length,1);
assert.match(source,/x_union_public_list/);
assert.match(source,/display_until/);
// Both manual card templates and the registration preview show status first.
assert.equal((source.match(/<div class="card-head-status">\s*\$\{newBadge\}\s*<div\s+class="countdown \$\{remaining\.className\}"/g)||[]).length,2);
assert.match(source, /<div class="card-head-status"><span class="new-badge">NEW<\/span><div class="countdown">残り14日<\/div>/);
// Manual expiry warning keeps the existing 24-hour threshold and never inserts a badge.
assert.doesNotMatch(source, /deadline-badge|deadlineBadge|締切間近/);
const manualCountdown={
  dataset:{expires:new Date(now+24*3600000+1).toISOString()},
  closest:()=>({remove(){manualCountdown.removed=true}})
};
ctx.document.querySelectorAll=()=>[manualCountdown];
ctx.updateCountdowns();
assert.doesNotMatch(manualCountdown.textContent,/⚠/);
now+=1;ctx.updateCountdowns();
assert.equal(manualCountdown.className,'countdown deadline-near');
assert.equal(manualCountdown.textContent,'⚠ 残り 1日 0時間 0分');
manualCountdown.dataset.expires=new Date(now+48*3600000).toISOString();
ctx.updateCountdowns();
assert.doesNotMatch(manualCountdown.className,/deadline-near/);
assert.equal(ctx.getXListedRemaining(now+7*3600000).warning,false);
vm.runInContext('forceExpiryWarning=true',ctx);
assert.equal(ctx.getRemainingTime(manualCountdown.dataset.expires).text,'⚠ 残り 2日 0時間 0分');
assert.equal(ctx.getXListedRemaining(now+7*3600000).text,'⚠ 残り 7時間 0分');
assert.equal(ctx.getXListedRemaining(now),null);
assert.equal(ctx.getRemainingTime(new Date(now).toISOString()).expired,true);
console.log('X_LISTED_CARD_OFFLINE_TEST_OK: NEW first, manual 24h warning, X 6h warning, no legacy badge, union public RPC, expiry and verification freshness, failed union embed hidden');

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
 document:{getElementById:()=>list},
 clearTimeout:id=>timers.delete(id),
 setTimeout:(f,ms)=>{timers.set(++timerId,{f,ms});return timerId},
 showEmpty:message=>{emptyMessage=message},
 currentSearchType:'commander'
});
const helpers=['escapeHtml','getRecruitmentPlatform','isXRecruitmentUrl','getXPostId','isNewRecruitment','buildXCollectedTextHtml','buildXListedSourceLink','getXCollectedTextHtml','showXEmbedFallback','getXListedPeriod','isPublicXListedCandidate','formatXListedRemaining','updateXListedCountdowns','buildXCollectedCard','getRemainingTime','updateCountdowns'];
vm.runInContext('const X_LISTED_HOURS=48;const forceNewBadge=false;const forceDeadlineBadge=false;const X_EMBED_RECOVERY_INTERVAL_MS=1800000;'+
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
const target={isConnected:true,dataset:{xListingKind:'union',recruitmentUrl:union.source_url,textExcerpt:'PRIVATE_TEST_BODY'},classList:{contains:c=>c==='x-collected-embed'}};
ctx.showXEmbedFallback(target);
assert.doesNotMatch(target.innerHTML,/PRIVATE_TEST_BODY/);
assert.match(target.innerHTML,/https:\/\/x.com\/example\/status\/987654321/);
const add=(expiry)=>{
 const card={dataset:{listedAt:originalItem.listed_at},removed:false,newBadge:true,querySelector(){return this.newBadge?{remove:()=>{this.newBadge=false}}:null},remove(){this.removed=true}};
 const e={card,dataset:{xListedExpires:String(expiry)},textContent:'',closest:()=>card};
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
now=base+48*3600000-500;ctx.updateXListedCountdowns();
assert.equal(commander.textContent,'⌛ 残り 1分未満');
assert.equal([...timers.values()][0].ms,500);
now+=500;[...timers.values()][0].f();
assert.equal(commander.card.removed,true);assert.equal(unionElem.card.removed,false);assert.equal(manual.removed,false);
now=base+72*3600000;ctx.updateXListedCountdowns();assert.equal(unionElem.card.removed,true);assert.equal(manual.removed,false);
manual.removed=true;const last=add(now+500);ctx.updateXListedCountdowns();now+=500;ctx.updateXListedCountdowns();assert.equal(last.card.removed,true);assert.match(emptyMessage,/指揮官/);
assert.equal(ctx.formatXListedRemaining(NaN),'');
assert.equal(ctx.buildXCollectedCard(originalItem,'commander'),'');
assert.equal(ctx.buildXCollectedCard(union,'union'),'');
assert.equal((source.match(/loadPublicXListedCandidates\(\)/g)||[]).length,2);
assert.equal((source.match(/buildXCollectedCard\(item, "commander"\)/g)||[]).length,1);
assert.equal((source.match(/buildXCollectedCard\(item, "union"\)/g)||[]).length,0);
// Both manual card templates and the registration preview show status first.
assert.equal((source.match(/<div class="card-head-status">\s*\$\{newBadge\}\s*\$\{deadlineBadge\}\s*<div\s+class="countdown \$\{remaining\.className\}"/g)||[]).length,2);
assert.match(source, /<div class="card-head-status"><span class="new-badge">NEW<\/span><div class="countdown">残り14日<\/div>/);
// The existing minute tick inserts "締切間近" before the timer, even after the card was rendered.
let manualBadge=null,insertions=0;
const badgeWrap={querySelector:()=>manualBadge};
const manualCountdown={
  dataset:{expires:new Date(now+2*3600000).toISOString()},
  closest:()=>({querySelector:()=>badgeWrap}),
  insertAdjacentHTML(position,html){
    assert.equal(position,'beforebegin');
    assert.match(html,/締切間近/);
    insertions++;
    manualBadge={remove(){manualBadge=null}};
  }
};
ctx.document.querySelectorAll=()=>[manualCountdown];
ctx.updateCountdowns();
ctx.updateCountdowns();
assert.equal(insertions,1);
manualCountdown.dataset.expires=new Date(now+48*3600000).toISOString();
ctx.updateCountdowns();
assert.equal(manualBadge,null);
console.log('X_LISTED_CARD_OFFLINE_TEST_OK: badges first in all listing headers, minute insertion, 48h commander, explicit union expiry, NEW 24h, exact timer, empty state, fallback isolation, no union live connection');

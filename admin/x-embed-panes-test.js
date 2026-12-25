"use strict";
// Offline regression test: runs the actual list/embedding functions with a small DOM/SDK double.
// No X API, network, Supabase, or browser package needed.
const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), vm=require("node:vm");
const app=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
new vm.Script(app);
assert.equal((html.match(/rel="preconnect" href="https:\/\/platform\.twitter\.com"/g)||[]).length,1);
assert.match(html,/\[data-recruitment-pane\] \{ display: contents; \}/);
assert.match(html,/\[data-recruitment-pane\]\[hidden\] \{ display: none !important; \}/);
assert.match(html,/<div data-recruitment-pane="commander"><\/div>\s*<div data-recruitment-pane="union" hidden><\/div>/);
const slice=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)+a.length));
const code=[
 slice("function getXPostId(value)","// ========================================\n// ページ切替"),
 slice("let countdownTimer =","// ========================================\n// 卒業ちしかんカウンター"),
 slice("let activeRegisteredUnionCount =","async function loadTotalRegisteredUnionCount()"),
 slice("function getXListedPeriod(","// ========================================\n// フィルター"),
].join("\n");
let scroll=0,serial=0;
const callbacks=new Map();
function later(fn,ms=0){const id=++serial;callbacks.set(id,{fn,ms});return id;}
function clear(id){callbacks.delete(id);}
const tick=async()=>{for(let i=0;i<8;i++){await Promise.resolve();for(const [id,t] of [...callbacks])if(t.ms===0){callbacks.delete(id);t.fn();}}};
function classes(initial=[]){const set=new Set(initial);return {contains:x=>set.has(x),add:x=>set.add(x),remove:x=>set.delete(x),toggle(x,force){const value=force??!set.has(x);value?set.add(x):set.delete(x);return value;}};}
class El{
 constructor(tag="div",cls=[]){this.tag=tag;this.classList=classes(cls);this.dataset={};this.children=[];this.parent=null;this.hidden=false;this.style={setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}};this.textContent="";this._html="";this.detachCount=0;}
 get childNodes(){return this.children;}
 get isConnected(){return this===root||this.parent?.isConnected||false;}
 get innerHTML(){return this._html;}
 set innerHTML(value){this._html=value;this.replaceChildren();if(this.dataset.recruitmentPane)this.insertAdjacentHTML("beforeend",value);}
 appendChild(e){if(e.parent)e.remove();e.parent=this;this.children.push(e);return e;}
 replaceChildren(...nodes){for(const c of this.children){c.parent=null;c.detachCount++;}this.children=[];nodes.forEach(c=>this.appendChild(c));}
 remove(){if(this.parent){const parent=this.parent;parent.children=parent.children.filter(c=>c!==this);this.parent=null;this.detachCount++;}}
 setAttribute(){} removeAttribute(){}
 matches(sel){if(sel==="[data-recruitment-pane]")return !!this.dataset.recruitmentPane;
   if(sel==="article.card")return this.tag==="article"&&this.classList.contains("card");
   if(sel.startsWith("."))return this.classList.contains(sel.slice(1));
   return this.tag===sel;}
 closest(sel){for(let t=this;t;t=t.parent)if(t.matches(sel))return t;return null;}
 getBoundingClientRect(){const pane=this.closest("[data-recruitment-pane]");const article=this.closest("article.card");
   if(pane?.hidden||(article?.dataset.xEmbedSuppressed==="true"&&!article.classList.contains("x-embed-recovering")))return {top:0,bottom:0,height:0,width:0};
   const i=article?.parent?.children.indexOf(article)||0,top=i*320-scroll;return {top,bottom:top+300,height:this.tag==="iframe"?230:300,width:340};}
 querySelectorAll(sel){
   if(sel===":scope > article.card")return this.children.filter(c=>c.matches("article.card"));
   const all=[];function collect(e){for(const c of e.children){all.push(c);collect(c);}}collect(this);
   if(sel==="[data-x-listed-expires]")return all.filter(e=>"xListedExpires" in e.dataset);
   if(sel==="[data-expires]")return all.filter(e=>"expires" in e.dataset);
   if(sel===".x-embed:not([data-loaded])")return all.filter(e=>e.matches(".x-embed")&&!e.dataset.loaded);
   if(sel==='.x-collected-embed[data-loaded="failed"]')return all.filter(e=>e.matches(".x-collected-embed")&&e.dataset.loaded==="failed");
   return all.filter(e=>e.matches(sel));
 }
 querySelector(sel){if(sel===".x-saved-text, .x-embed-error, .x-listed-source-link")return this._html?{}:null;return this.querySelectorAll(sel)[0]||null;}
 insertAdjacentHTML(_position,markup){
   // The real rendering functions construct the HTML. Decode only the
   // stable attributes consumed by the lifecycle/queue in this DOM double.
   for(const record of markup.matchAll(/<article\b[\s\S]*?<\/article>/g)){
     const m=record[0],card=new El("article",["card",m.includes("x-collected-card")?"x-collected-card":"commander-card",...(m.includes("x-embed-pending")?["x-embed-pending"]:[])]);
     const attr=(name)=>m.match(new RegExp(name+'="([^"]*)"'))?.[1];
     if(attr("data-listed-at"))card.dataset.listedAt=attr("data-listed-at");
     if(attr("data-x-listed-expires")){const expiry=new El();expiry.dataset.xListedExpires=attr("data-x-listed-expires");if(attr("data-x-listed-visible-until"))expiry.dataset.xListedVisibleUntil=attr("data-x-listed-visible-until");card.appendChild(expiry);}
     if(attr("data-post-id")){const embed=new El("div",["x-embed","x-collected-embed"]);embed.dataset={postId:attr("data-post-id"),xListingKind:attr("data-x-listing-kind"),recruitmentUrl:attr("data-recruitment-url"),textExcerpt:"test"};card.appendChild(embed);}
     this.appendChild(card);
   }
 }
}
const root=new El(),commander=new El(),union=new El(),empty=new El("div",["hidden"]),p=new El("p"),page=new El("div",["active"]);
commander.dataset.recruitmentPane="commander";union.dataset.recruitmentPane="union";union.hidden=true;root.appendChild(commander);root.appendChild(union);empty.appendChild(p);
const nodes={"#recruitmentList":root,"#emptyState":empty,"#slvFilter":{value:""},"#unionRankFilter":{value:""}};
const doc={
 hidden:false,createElement:t=>new El(t),addEventListener(){},getElementById:id=>id==="listPage"?page:nodes["#"+id]||null,
 querySelector(s){if(s.includes('data-recruitment-pane="commander"'))return root.children.find(x=>x.dataset.recruitmentPane==="commander")||null;if(s.includes('data-recruitment-pane="union"'))return root.children.find(x=>x.dataset.recruitmentPane==="union")||null;return nodes[s]||null;},
 querySelectorAll(s){if(s==="#recruitmentList > [data-recruitment-pane]")return root.children.filter(x=>x.dataset.recruitmentPane);return root.querySelectorAll(s);}
};
const now=Date.now(),listed=new Date(now-60000).toISOString(),end=new Date(now+172800000-60000).toISOString();
const row=(id)=>({source_url:"https://x.com/i/web/status/"+id,listed_at:listed,expires_at:end,display_until:end,slv:700,text_excerpt:"text"});
const rows={commander:Array.from({length:12},(_,i)=>row("100"+i)),union:Array.from({length:8},(_,i)=>row("200"+i))};
const calls=[],pending=new Map();
const sb={from(){return {select(){return this},eq(){return this},gt(){return this},order(){return Promise.resolve({data:[],error:null})}}},rpc(name){return Promise.resolve({data:rows[name==="commander_rpc"?"commander":"union"],error:null});}};
const sdk={widgets:{createTweet(id,stage){calls.push(id);const iframe=new El("iframe");stage.appendChild(iframe);return new Promise(resolve=>pending.set(id,(ok=true)=>resolve(ok?iframe:null)));}}};
const ctx=vm.createContext({document:doc,window:{innerHeight:800,twttr:sdk},console,URL,Date,Promise,Number,
 setTimeout:later,clearTimeout:clear,setInterval:()=>0,clearInterval(){},
 $:s=>nodes[s]||null,sb,currentSearchType:"commander",X_LISTED_HOURS:48,X_LISTED_MAX_ITEMS:100,X_LISTED_PUBLIC_RPC:"commander_rpc",
 forceExpiryWarning:false,escapeHtml:s=>String(s??""),isXRecruitmentUrl:()=>true,isNewRecruitment:()=>true,
 getMobileScrollShell:()=>null,loadGraduatedCommanderCount:async()=>0,loadTotalRegisteredUnionCount:async()=>0});
vm.runInContext(code,ctx);
const fn=name=>vm.runInContext(name,ctx);
const load=async type=>{ctx.currentSearchType=type;await fn("loadRecruitments")();await tick();};
const embed=(pane,id)=>pane.querySelectorAll(".x-embed").find(t=>t.dataset.postId===id);
const finish=async (id,ok=true)=>{assert.ok(pending.has(id),id);const resolve=pending.get(id);pending.delete(id);resolve(ok);await tick();};
const fireDelay=async ms=>{for(const [id,t] of [...callbacks])if(t.ms===ms){callbacks.delete(id);t.fn();}await tick();};
(async()=>{
 await load("commander");
 assert.deepEqual(calls,["1000","1001","1002","1003"]);
 assert.equal(commander.children.length,12);
 await finish("1000");
 const first=embed(commander,"1000"),frame=first.querySelector("iframe");
 assert.equal(first.dataset.loaded,"true");assert.ok(frame);assert.equal(frame.parent.detachCount,0);
 await load("union");
 assert.equal(commander.hidden,true);assert.equal(union.hidden,false);
 assert.equal(union.children.length,8);
 assert.equal(calls.filter(id=>id.startsWith("200")).length,4);
 await finish("1001");
 assert.equal(embed(commander,"1001").dataset.loaded,"loading");
 assert.equal(typeof embed(commander,"1001")._xEmbedResume,"function");
 await finish("2000");
 const uframe=embed(union,"2000").querySelector("iframe");
 assert.equal(uframe.parent.detachCount,0);
 const failing=embed(union,"2002"), failedCard=failing.closest("article.card");
 const beforeFailure=calls.length;
 await finish("2002",false);
 // First failure hides immediately and frees a slot before its background retry.
 assert.equal(failing.dataset.loaded,"failed");
 assert.equal(failedCard.dataset.xEmbedSuppressed,"true");
 assert.equal(calls.length,beforeFailure+1);
 assert.notEqual(calls.at(-1),"2002");
 assert.equal(pending.has("2002"),false);
 await fireDelay(3000);
 // Pending posts have priority over the invisible confirmation attempt.
 assert.equal(pending.has("2002"),false);
 for(let i=0;i<12&&!pending.has("2002");i++){
   for(const id of [...pending.keys()].filter(id=>id.startsWith("200")))await finish(id);
 }
 assert.equal(pending.has("2002"),true);
 assert.equal(failedCard.classList.contains("x-embed-recovering"),true);
 assert.equal(failedCard.inert,true);
 await finish("2002",false);
 await fireDelay(3000);
 assert.equal(pending.has("2002"),false); // No immediate retry loop after two failures.
 assert.equal(failing.dataset.loaded,"failed");
 assert.equal(union.children.length,8);
 assert.match(failing.innerHTML,/Xで元の投稿を開く/);
 assert.equal(failedCard.dataset.xEmbedSuppressed,"true");
 assert.equal(failedCard.getBoundingClientRect().height,0);
 assert.equal(failedCard.isConnected,true);
 assert.equal(fn("getVisibleRecruitmentCards")(union).length,7);
 assert.equal(failedCard.inert,true);
 assert.doesNotMatch(failing.innerHTML,/x-embed-retry/);
 assert.equal(fn("queueFailedXEmbedRetry")(failing),false); // same 30min automatic cooldown

 await load("commander");
 assert.equal(embed(commander,"1000"),first);
 assert.equal(first.querySelector("iframe"),frame);
 assert.equal(calls.filter(id=>id==="1000").length,1);
 assert.equal(embed(commander,"1001").dataset.loaded,"true");
 // Background continues, but a scrolled-to card takes the next available slot.
 scroll=11*320;
 const before=calls.length;
 await finish([...pending.keys()].find(id=>id.startsWith("100")));
 assert.equal(calls.length,before+1);
 assert.equal(calls.at(-1),"10011");
 for(let i=0;i<20;i++){
   const ids=[...pending.keys()].filter(id=>id.startsWith("100"));
   if(!ids.length)break;
   assert.ok(ids.length<=4);
   for(const id of ids)await finish(id);
 }
 assert.equal(commander.querySelectorAll(".x-embed").filter(e=>e.dataset.loaded==="true").length,12);
 const expiry=embed(union,"2001").closest("article.card").querySelector("[data-x-listed-expires]");
 expiry.dataset.xListedVisibleUntil=String(now-1);
 fn("updateXListedCountdowns")();
 assert.equal(union.children.length,7);assert.equal(commander.children.length,12);
 assert.equal(empty.classList.contains("hidden"),true);
 await load("union");
 assert.equal(embed(union,"2000").querySelector("iframe"),uframe);
 assert.equal(calls.filter(id=>id==="2000").length,1);
 assert.equal(union.children.length,7);
 assert.equal(embed(union,"2002"),failing);
 // A manual retry bypasses cooldown but cannot enqueue the same post twice.
 assert.equal(fn("queueFailedXEmbedRetry")(failing,true),true);
 assert.equal(fn("queueFailedXEmbedRetry")(failing,true),false);
 fn("renderXEmbeds")();await tick();
 for(let i=0;i<12&&!pending.has("2002");i++){
   for(const id of [...pending.keys()].filter(id=>id.startsWith("200")))await finish(id);
 }
 assert.equal(calls.filter(id=>id==="2002").length,3);
 assert.equal(failedCard.classList.contains("x-embed-recovering"),true);
 assert.equal(failedCard.dataset.xEmbedSuppressed,"true");
 assert.equal(failedCard.inert,true);
 assert.equal(fn("getVisibleRecruitmentCards")(union).length,6);
 await finish("2002");
 assert.equal(failing.dataset.loaded,"true");
 assert.equal(failedCard.dataset.xEmbedSuppressed,undefined);
 assert.equal(failedCard.classList.contains("x-embed-recovering"),false);
 assert.equal(failedCard.inert,false);
 assert.equal(fn("getVisibleRecruitmentCards")(union).length,7);
 assert.equal(failing.querySelector("iframe").parent.detachCount,0);
 assert.equal(union.children.length,7);
 assert.equal(calls.filter(id=>id==="2000").length,1);
 nodes["#unionRankFilter"].value="ゴールド";await load("union");
 assert.equal(union.children.length,0);assert.equal(empty.classList.contains("hidden"),false);
 await load("commander");
 assert.equal(commander.children.length,12);assert.equal(first.querySelector("iframe"),frame);
 assert.equal(empty.classList.contains("hidden"),true);
 // A late RPC response from the other tab cannot overwrite the active view.
 const baseRpc=sb.rpc, waiters=[];
 sb.rpc=name=>new Promise(resolve=>waiters.push({name,resolve}));
 ctx.currentSearchType="union";
 const stale=fn("loadRecruitments")();
 sb.rpc=baseRpc;
 await load("commander");
 for(const {name,resolve} of waiters)resolve({data:rows[name==="commander_rpc"?"commander":"union"],error:null});
 await stale;await tick();
 assert.equal(commander.hidden,false);assert.equal(union.hidden,true);
 assert.equal(commander.children.length,12);assert.equal(first.querySelector("iframe"),frame);
 // Commander fallback remains visible and keeps the saved text, unlike union suppression.
 const failedCommander=embed(commander,"10011");
 fn("showXEmbedFallback")(failedCommander);
 assert.equal(failedCommander.dataset.loaded,"failed");
 assert.equal(failedCommander.closest("article.card").dataset.xEmbedSuppressed,undefined);
 assert.match(failedCommander.innerHTML,/X投稿の本文/);
 assert.equal(fn("getVisibleRecruitmentCards")(commander).length,12);
 // Registration/management preview embeds outside the list still start directly.
 const preview=new El("div",["x-embed"]);preview.dataset.postId="999";root.appendChild(preview);
 fn("renderXEmbeds")();await tick();await finish("999");
 assert.equal(preview.dataset.loaded,"true");preview.remove();
 // Cached old HTML: app creates both panes even without the new markup/CSS.
 root.replaceChildren();
 const fallback=fn("activateRecruitmentPane")("union");
 assert.equal(root.children.length,2);
 assert.equal(fallback.dataset.recruitmentPane,"union");
 assert.equal(fallback.style.display,"contents");
 assert.equal(root.children.find(n=>n!==fallback).hidden,true);
 assert.equal(root.children.find(n=>n!==fallback).style.display,"none");
 // An unavailable SDK is not a permanent post failure: recover immediately once it becomes ready.
 ctx.currentSearchType="union";
 const sdkLateCard=new El("article",["card","x-collected-card","x-embed-pending"]);
 const sdkLate=new El("div",["x-embed","x-collected-embed"]);
 sdkLate.dataset={postId:"3000",xListingKind:"union",recruitmentUrl:"https://x.com/i/web/status/3000"};
 sdkLateCard.appendChild(sdkLate);fallback.appendChild(sdkLateCard);
 ctx.window.twttr=undefined;
 fn("renderXEmbeds")(10);await tick();
 assert.equal(sdkLate.dataset.loaded,"failed");assert.equal(sdkLate._xEmbedSdkUnavailable,true);
 assert.equal(sdkLateCard.dataset.xEmbedSuppressed,"true");
 ctx.window.twttr=sdk;
 fn("renderXEmbeds")();await tick();
 assert.equal(sdkLate.dataset.loaded,"loading");assert.equal(sdkLate._xEmbedSdkUnavailable,false);
 await finish("3000");assert.equal(sdkLate.dataset.loaded,"true");assert.equal(sdkLateCard.dataset.xEmbedSuppressed,undefined);
 // An unresolved X response has a bounded first attempt. A late response must not unhide it.
 const slowCard=new El("article",["card","x-collected-card","x-embed-pending"]);
 const slow=new El("div",["x-embed","x-collected-embed"]);
 slow.dataset={postId:"3001",xListingKind:"union",recruitmentUrl:"https://x.com/i/web/status/3001"};
 slowCard.appendChild(slow);fallback.appendChild(slowCard);
 fn("renderXEmbeds")();await tick();assert.equal(slow.dataset.loaded,"loading");
 await fireDelay(12000);assert.equal(slow.dataset.loaded,"failed");assert.equal(slowCard.dataset.xEmbedSuppressed,"true");
 await finish("3001");assert.equal(slow.dataset.loaded,"failed");assert.equal(slowCard.dataset.xEmbedSuppressed,"true");
 // Switching tabs during retry delay preserves the queued retry, but does not start hidden traffic.
 ctx.currentSearchType="commander";fn("activateRecruitmentPane")("commander");
 await fireDelay(3000);assert.equal(pending.has("3001"),false);assert.equal(slow._xEmbedRecoveryRequested,true);
 ctx.currentSearchType="union";fn("activateRecruitmentPane")("union");fn("renderXEmbeds")();await tick();
 assert.equal(pending.has("3001"),true);assert.equal(slowCard.dataset.xEmbedSuppressed,"true");
 await finish("3001");assert.equal(slow.dataset.loaded,"true");assert.equal(slowCard.dataset.xEmbedSuppressed,undefined);
 console.log("X_EMBED_PANES_TEST_OK: 4 parallel, visible priority, complete background, two cached DOMs, hidden completion, hidden expiry, independent filters, stale response, preview, first failure suppressed and slot freed, background retry, no retry loop, late SDK recovery, timeout/late response, hidden retry, commander fallback, no iframe detachment");
})().catch(error=>{console.error(error);process.exitCode=1;});

const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/../app.js','utf8');
const start=source.indexOf('let activeRegisteredUnionCount = null;');
const end=source.indexOf('// ========================================\n// Xシェア文',start);
assert(start>=0&&end>start);
const now0=Date.parse('2026-12-24T01:00:00+09:00');
let now=now0;
const counters=Object.fromEntries(['#unionCountTop','#unionCount','#totalUnionCountTop'].map(id=>[id,{textContent:'0'}]));
let requests=0, response={data:11,error:null};
const ctx=vm.createContext({
  Date:class extends Date{static now(){return now}},
  console:{error(){}},$:(id)=>counters[id],
  sb:{rpc:async name=>{assert.equal(name,'get_active_union_member_count');requests++;return response}}
});
vm.runInContext(source.slice(start,end),ctx);
const manual=Array.from({length:6},()=>({}));
const x=Array.from({length:5},()=>({display_until:new Date(now0+60*60*1000).toISOString()}));
const count=id=>Number(counters[id].textContent);
(async()=>{
  // Existing list may finish before the registered-count RPC.
  ctx.setUnionCountData(manual,x);
  assert.equal(count('#unionCountTop'),11);
  assert.equal(count('#totalUnionCountTop'),11);
  assert.equal(requests,0);
  await ctx.loadTotalRegisteredUnionCount();
  assert.equal(count('#totalUnionCountTop'),16);
  assert.equal(requests,1);
  // Reverse order on subsequent refresh; no accumulation or extra queries.
  await ctx.loadTotalRegisteredUnionCount();
  ctx.setUnionCountData(manual,x);
  assert.equal(count('#totalUnionCountTop'),16);
  assert.equal(count('#unionCount'),11);
  assert.equal(requests,2);
  // RPC failure keeps last successful site total, not the X-included recruiting count.
  response={error:{message:'offline'}};
  await ctx.loadTotalRegisteredUnionCount();
  assert.equal(count('#totalUnionCountTop'),16);
  now=now0+60*60*1000;ctx.renderUnionCounts();
  assert.equal(count('#totalUnionCountTop'),11);
  assert.equal(count('#unionCountTop'),6);
  ctx.setUnionCountData(manual,[]);
  assert.equal(count('#totalUnionCountTop'),11);
  assert.equal(requests,3);
  // Existing shared public-list fetch is still one call and one definition.
  assert.equal((source.match(/loadPublicXUnionCandidates\(\)/g)||[]).length,2);
  assert.match(source,/setUnionCountData\(unions, xCollectedUnions\);/);
  assert.match(source,/function updateXListedCountdowns\(\)[\s\S]*?renderUnionCounts\(now\);/);
  console.log('X_UNION_TOP_COUNT_TEST_OK: 6+5 recruiting, 11+5 total, refresh order, no extra RPC, expiry, error fallback');
})().catch(e=>{console.error(e);process.exitCode=1});

"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const js=fs.readFileSync(path.join(__dirname,"market.js"),"utf8");
const chunk=(from,to)=>js.slice(js.indexOf(from),js.indexOf(to,js.indexOf(from)));
const source=[
  chunk("function data(){","function value("),
  chunk("const names=","function peakMetric("),
  chunk("function periodDates(","function refresh("),
].join("\n");
const normal={id:"2026-12",raid:47,partial:false,dates:["11/27～12/4","12/4～12/13","12/14～12/20","12/21～12/28"],counts:[2,3,4,5],periodEnd:"12/28"};
const special={id:"2027-01-special-raid-rush",kind:"special",title:"レイドラッシュ",partial:true,periodStartIso:"2026-12-30T15:00:00.000Z",eventEndAt:"2027-01-27T20:00:00.000Z",movementWindows:[],counts:[3,7,null,null],dates:["12/31","12/31～1/7","未集計","未集計"]};
const total={id:normal.id+":"+special.id,aggregationMode:"monthly_sum",counts:[5,10,4,7],dates:[]};
const ctx=vm.createContext({snapshot:{asOf:"2027-01-10",months:[normal,special],ranges:{[total.id]:total}},mode:normal.id,chart:(labels,counts)=>JSON.stringify({labels,counts})});
vm.runInContext(source,ctx);
const evalIn=code=>vm.runInContext(code,ctx);
assert.equal(evalIn("periodLabel()"),"2026年12月 ／ 第47回ユニオンレイド");
assert.match(evalIn("timeline(data())"),/ハード攻略/);
ctx.mode=special.id;
assert.equal(evalIn("periodLabel()"),"2027年1月 ／ レイドラッシュ（特別開催）");
assert.equal(evalIn("dateLabel(data())"),"12/31 ～ 1/10（集計中）");
assert.match(evalIn("timeline(data())"),/"labels":\[\["レイドラッシュ期間"\]\],"counts":\[10\]/);
assert.match(evalIn("timeline(data())"),/12\/31～1\/28/);
assert.doesNotMatch(evalIn("timeline(data())"),/移籍可能期間|開催終了後|開催準備/);
special.movementWindows=[{startAt:"2027-01-23T15:00:00Z",endAt:"2027-01-27T20:00:00Z"}];
special.counts[2]=4;
assert.match(evalIn("timeline(data())"),/"counts":\[10,4\]/);
special.movementWindows=[];special.counts[2]=null;special.counts[3]=2;
assert.match(evalIn("timeline(data())"),/"counts":\[10,2\]/);
special.counts[3]=null;
assert.equal(evalIn("timeline(data()).includes('ハード攻略')"),false);
ctx.mode="TOTAL";
assert.equal(evalIn("data().id"),total.id);
assert.equal(evalIn("periodLabel()"),"TOTAL（期間別合算） / 2026年12月 ～ 2027年1月");
assert.match(evalIn("timeline(data())"),/通常開催と特別開催/);
ctx.snapshot={asOf:"2026-12-24",months:[normal],ranges:{}};
ctx.mode=normal.id;
assert.equal(evalIn("periodLabel()"),"2026年12月 ／ 第47回ユニオンレイド");
assert.equal(evalIn("usesSpecialComparison(data())"),false);
console.log("MARKET_PERIOD_UI_SELF_TEST_OK");

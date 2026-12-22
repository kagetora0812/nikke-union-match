"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname,"..");
const tracker = fs.readFileSync(path.join(root,"shared/page-access.js"),"utf8");
const admin = fs.readFileSync(path.join(root,"creator-admin.html"),"utf8");
function checkTracker(page, pathname, expected) {
  const records=[];
  const store=new Map([["nikke_union_match_visitor_v1","browser-fixture-123"]]);
  const context=vm.createContext({
    document:{currentScript:{dataset:{page}}},location:{pathname},window:{},
    localStorage:{getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)},
    crypto:{randomUUID:()=>"fixture-uuid"},Date,Math,JSON,console,
    fetch:(url,options)=>{records.push({url,options});return Promise.resolve({ok:true});}
  });
  vm.runInContext(tracker,context); vm.runInContext(tracker,context);
  assert.equal(records.length,expected);
  if(expected){
    assert.deepEqual(JSON.parse(records[0].options.body),{p_visitor_id:"browser-fixture-123",p_page_key:page});
    assert.equal(records[0].options.keepalive,true);
    assert.match(records[0].url,/record_site_page_visit$/);
  }
}
for(const page of ["union","market","chronicle","creators","guide"])checkTracker(page,"/published",1);
checkTracker("admin","/creator-admin.html",0);
checkTracker("market","/creator-admin.html",0);
checkTracker("top","/index.html",0);
checkTracker("bot","/bot.html",0);

const access=admin.slice(admin.indexOf("    const accessPages = ["),admin.indexOf("    function initAccessDeviceMonths()"));
assert.ok(access.length>1000);
let buttons=["today","yesterday","7d","30d","all"].map(period=>({dataset:{period},setAttribute(k,v){this[k]=v;},addEventListener(k,fn){this[k]=fn;}}));
const elements=new Map();
const element=key=>{if(!elements.has(key))elements.set(key,{innerHTML:"",textContent:""});return elements.get(key)};
const fixture={periods:{"7d":{total:{pv:21,unique:8},top:{pv:12,unique:7},bot:{pv:9,unique:5},market:{pv:0,unique:0}},yesterday:{total:{pv:4,unique:3},market:{pv:null,unique:null}}},daily:[{date:"2026-12-22",pv:3,unique:2}],coverage_start:"2026-12-22"};
let calls=0;
const ctx=vm.createContext({
  $:element, document:{querySelectorAll:()=>buttons},
  clearMessage(){},formatAccessNumber:n=>Number(n).toLocaleString("ja-JP"),
  escapeHtml:s=>String(s),getToken:()=>"test-token",showLogin(){throw Error("unexpected login")},showMessage(){throw Error("unexpected error")},
  sb:{rpc:async(name,args)=>{assert.equal(name,"admin_get_page_access_stats");assert.equal(args.p_token,"test-token");calls++;return {data:fixture,error:null}}},
  console
});
(async()=>{
  vm.runInContext(access,ctx);
  await vm.runInContext("loadAccessStats()",ctx);
  const rows=element("#accessPageRows").innerHTML;
  assert.match(rows,/access-total-row.*?総合<\/th><td>21<\/td><td>8<\/td>/);
  assert.match(rows,/マーケット<\/th><td>0<\/td><td>0<\/td>/);
  assert.match(element("#accessDailyRows").innerHTML,/12\/22/);
  buttons.find(b=>b.dataset.period==="yesterday").click();
  assert.match(element("#accessPageRows").innerHTML,/マーケット<\/th><td>—<\/td><td>—<\/td>/);
  assert.equal(buttons.find(b=>b.dataset.period==="yesterday")["aria-pressed"],"true");
  assert.equal(calls,1,"period changes must not cause additional RPCs");
  for(const id of ["openAccessStatsBtn","openUnionRegistryBtn","openPassReissueBtn","openRecruitmentImageBtn","openXCandidateAdminBtn","openXScheduleBtn","openCreatorAdminBtn","openSystemCheckBtn","menuLogoutBtn"]){
    assert.equal((admin.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  }
  const unionSection=admin.match(/<section\s+id="unionRegistrySection"[\s\S]*?<\/section>/)[0];
  for(const id of ["unionRegistryList","unionRegistryView","unionRegistryExitView","autoLeaveList"])assert.ok(unionSection.includes('id="'+id+'"'));
  assert.doesNotMatch(admin,/id="(?:menuSection|autoLeaveSection|switchToPassReissue|switchToRecruitmentDisplay|accessTodayPv)"/);
  assert.doesNotMatch(admin,/loadBotAccessStats\(|loadBotGuildOverview\(|id="botGuildOverview"/);
  assert.match(admin,/openRecruitmentImageBtn"\)\?\.addEventListener\("click", showRecruitmentImageAdmin\)/);
  console.log("ADMIN_ACCESS_SELF_TEST_OK: tracker allowlist, dedup, period switching, unavailable counts, nav IDs, merged union/BOT");
})().catch(e=>{console.error(e);process.exitCode=1;});

"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const admin = fs.readFileSync(path.join(__dirname,"../creator-admin.html"),"utf8");
const code = admin.slice(admin.indexOf("    function getUnionRegistryKind("),admin.indexOf("    async function loadPassReissueTargets("));
const refresh = admin.slice(admin.indexOf("    async function refreshUnionBotAdmin("),admin.indexOf('    $("#openSystemCheckBtn")', admin.indexOf("    async function refreshUnionBotAdmin(")));
const open = {id:"reg-a",union_identity_id:"a",union_name:"同名ユニオン",union_rank:"プラチナ",recruitment_id:"rec-a",created_at:"2026-12-01",expires_at:"2099-01-01"};
const listing = {...open,id:"reg-b",union_identity_id:"b",recruitment_id:null};
const exit = {...open,id:"reg-c",union_identity_id:"c",union_name:"退出対象",recruitment_id:null};
const memberships = [open,listing,exit];
const good = data=>({data,error:null});
const failure = {data:null,error:{message:"fixture failure"}};
const status = good([
  {union_identity_id:"a",guild_id:"123456789012345678",pass_linked:true,x_recruitment_enabled:true,morning_login_enabled:false},
  {union_identity_id:"a",guild_id:"123456789012345679",pass_linked:true,x_recruitment_enabled:false,morning_login_enabled:true},
  {union_identity_id:"c",guild_id:"123456789012345680",pass_linked:false}
]);
const leave = good({snapshot:{"123456789012345680":{reason:"pass_not_linked"}},updated_at:"2026-12-22T00:00:00Z"});
const notifications = good([{guild_id:"123456789012345678",commander_notification_enabled:true,union_notification_enabled:false}]);
const delivery = good([{guild_id:"123456789012345678",error_message:"Missing Access",last_error_at:"2026-12-22T00:00:00Z"}]);
const elements = new Map();
const $ = key=>{
  if (!elements.has(key)) {
    const flags = new Set();
    elements.set(key,{value:"open",textContent:"",innerHTML:"",replaceChildren(){this.innerHTML="";},
      classList:{add:c=>flags.add(c),remove:c=>flags.delete(c),toggle:(c,v)=>v?flags.add(c):flags.delete(c),contains:c=>flags.has(c)}});
  }
  return elements.get(key);
};
const calls = [];
let statuses = status, delivered = delivery, notified = notifications;
const sb = {
  rpc:async (name,args)=>{
    calls.push(name);
    return ({
      creator_admin_token_valid:good(true),
      get_active_union_member_count:good(3),
      creator_admin_union_bot_status:statuses,
      creator_admin_bot_notification_usage:notified,
      creator_admin_bot_delivery_errors:delivered,
      creator_admin_auto_leave_countdown:leave
    })[name];
  },
  from:name=>{
    calls.push(name);
    return {
      select(){return this;},gt(){return this;},
      order:async()=>good(memberships),
      in:async()=>good([{id:"rec-a",status:"open",x_url:"https://x.com/example/status/1",expires_at:"2099-01-01"}])
    };
  }
};
let exitReads=0;
const ctx = vm.createContext({
  $,sb,console:{warn(){},error(){}},getToken:()=>"fixture-token",clearToken(){},showLogin(){throw Error("Unexpected auth")},
  unionRegistryItems:[],unionRegistryBotStatusAvailable:false,unionRegistryBotSummary:"",unionRegistryLoaded:false,
  AUTO_LEAVE_REASONS:{pass_not_linked:"PASS未連携"},
  escapeHtml:s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c])),
  formatAdminDate:s=>String(s||""),formatAdminCountdown:()=>"残り 3日",
  loadAutoLeaveAdmin:async promise=>{assert.equal(await promise,leave);exitReads++;}
});
function view(name){
  $("#unionRegistryView").value=name;
  vm.runInContext("renderUnionRegistry()",ctx);
  return $("#unionRegistryList").innerHTML;
}
(async()=>{
  vm.runInContext(code+"\n"+refresh,ctx);
  await vm.runInContext("refreshUnionBotAdmin()",ctx);
  for(const name of ["creator_admin_union_bot_status","creator_admin_auto_leave_countdown","creator_admin_bot_delivery_errors","creator_admin_bot_notification_usage","union_registrations"])
    assert.equal(calls.filter(n=>n===name).length,1,name);
  assert.equal(exitReads,1);
  let rows=view("open");
  assert.equal((rows.match(/<article class="union-registry-card">/g)||[]).length,1);
  assert.match(rows,/123456789012345678/);
  assert.match(rows,/123456789012345679/);
  assert.match(rows,/指揮官通知 ON/);
  assert.match(rows,/ユニオン通知 OFF/);
  assert.match(rows,/管理通知エラー：Missing Access/);
  assert.match(rows,/data-auto-countdown-target/);
  assert.doesNotMatch(rows,/123456789012345680/);
  rows=view("listing_only");
  assert.match(rows,/BOT未連携/);
  assert.match(rows,/退出対象/);
  assert.doesNotMatch(rows,/123456789012345678|123456789012345679/);
  rows=view("bot");
  assert.equal((rows.match(/<article class="union-registry-card">/g)||[]).length,1);
  assert.match(rows,/同名ユニオン/);
  assert.doesNotMatch(rows,/123456789012345680/);
  view("exit");
  assert.equal($("#unionRegistryMemberView").classList.contains("hidden"),true);
  assert.equal($("#unionRegistryExitView").classList.contains("hidden"),false);
  view("open");
  assert.equal($("#unionRegistryMemberView").classList.contains("hidden"),false);
  assert.equal($("#unionRegistryExitView").classList.contains("hidden"),true);
  // Partial RPC failure must not turn unknown notification/delivery into false OFF.
  notified=delivered=failure;
  await vm.runInContext("refreshUnionBotAdmin()",ctx);
  rows=view("open");
  assert.match(rows,/指揮官通知 未確認/);
  assert.match(rows,/配信状況 未確認/);
  statuses=failure;
  await vm.runInContext("refreshUnionBotAdmin()",ctx);
  assert.match(view("open"),/BOT情報 未取得/);
  assert.equal(view("bot"),"");
  assert.match($("#unionRegistryEmpty").textContent,/取得できません/);
  assert.deepEqual([...admin.match(/<select id="unionRegistryView">([\s\S]*?)<\/select>/)[1].matchAll(/<option value="([^"]+)">/g)].map(x=>x[1]),["open","listing_only","bot","exit"]);
  assert.doesNotMatch(admin,/id="botGuildOverview"|function loadBotGuildOverview/);
  console.log("UNION_BOT_SELF_TEST_OK: four views, identity join, multi-guild, exit exclusion, errors, single RPCs");
})().catch(e=>{console.error(e);process.exitCode=1;});

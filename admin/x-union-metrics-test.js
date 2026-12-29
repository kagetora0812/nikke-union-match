"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const html=fs.readFileSync(path.join(__dirname,"..","creator-admin.html"),"utf8");
const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(x=>!x[1].includes("src=")&&!x[1].includes("type=\"application/"));
for(const script of scripts)new vm.Script(script[2]);
const nodes=new Map();
const $=key=>{if(!nodes.has(key))nodes.set(key,{textContent:"",innerHTML:"",value:"",addEventListener(){}});return nodes.get(key);};
const phases=["raid_prep","raid_hard_end","reward_movement","post_raid"];
const data=phases.map((phase,i)=>({raid_no:47,raid_month_number:12,raid_start_at:"2026-12-04T00:00:00Z",raid_end_at:"2026-12-10T00:00:00Z",phase,
 phase_start_at:"2026-12-04T00:00:00Z",phase_end_at:"2026-12-10T00:00:00Z",search_count:i===3?2:4,candidate_count:i===3?55:100,new_listing_count:i===3?10:12,
 union_candidate_count:i===3?18:null,union_listed_count:i===3?14:null,union_unknown_count:i===3?1:4,union_publication_pending_count:0}));
const replies={
 creator_admin_x_delivery_recent:{days:[{jst_date:"2026-12-25",candidate_count:43,union_candidate_count:18,union_listed_count:14,notified_posts:9,notified_guilds:5}]},
 creator_admin_x_schedule_history:[
  {executed_at:"2026-12-25T14:00:06Z",status:"success",candidate_count:43,union_candidate_count:18,stored_count:9,union_listed_count:14,discord_delivery_count:45},
  {executed_at:"2026-12-23T14:00:06Z",status:"success",candidate_count:12,union_candidate_count:null,stored_count:1,union_listed_count:null,discord_delivery_count:5}
 ],
 creator_admin_x_raid_phases:data
};
const sandbox={$,console,formatAccessNumber:n=>Number(n).toLocaleString("ja-JP"),escapeHtml:s=>String(s),formatXScheduleDate:s=>s,getToken:()=>"test-token",sb:{rpc:async(name,args)=>{assert.equal(args.p_token,"test-token");return {data:replies[name],error:null};}}};
const source=[section("    function xSpecialTitleAt(","    function unionMetric("),section("    function unionMetric(","    async function loadXFlashState()"),section("    async function loadXLearningPhaseMetrics()","    async function loadXSearchHistory()"),section("    async function loadXSearchHistory()","    async function loadXSchedule()")].join("\n");
vm.createContext(sandbox);vm.runInContext(source,sandbox);
(async()=>{
 assert.equal(sandbox.formatXPhase("raid_hard_end","レイドラッシュ"),"レイドラッシュ期間");
 assert.equal(sandbox.formatXPhase("raid_hard_end"),"レイドハード終了");
 const schedule=sandbox.normalizeXScheduleRows({special_periods:[{title:"レイドラッシュ",periodStartIso:"2026-12-30T15:00:00Z",eventEndAt:"2027-01-27T20:00:00Z"}],rows:[{planned_at:"2026-12-31T14:00:00Z",phase:"raid_hard_end"},{planned_at:"2026-12-30T14:00:00Z",phase:"post_raid"}]});
 assert.equal(schedule[0].specialTitle,"レイドラッシュ");assert.equal(schedule[1].specialTitle,"");
 assert.equal(sandbox.unionMetric(null),"—");assert.equal(sandbox.unionMetric(0,{unit:"件"}),"0件");
 assert.equal(sandbox.unionMetric(null,{pending:true}),"処理中");
 await sandbox.loadXDeliveryRecent();
 assert.match($("#xDeliveryRecentBody").innerHTML,/<td>43件<\/td>\s*<td>18件<\/td>\s*<td>14件<\/td>\s*<td>9件<\/td>/);
 await sandbox.loadXSearchHistory();
 assert.match($("#xSearchHistoryBody").innerHTML,/<td>43<\/td><td>18<\/td><td>9<\/td><td>14<\/td><td>45<\/td>/);
 assert.match($("#xSearchHistoryBody").innerHTML,/<td>12<\/td><td>—<\/td><td>1<\/td><td>—<\/td>/);
 await sandbox.loadXLearningPhaseMetrics();
 assert.doesNotMatch($("#xRaidPreviewGraph").innerHTML,/18\*<\/text>/);
 assert.match($("#xRaidPreviewGraph").innerHTML,/14\*<\/text>/);
 assert.match($("#xRaidPreviewGraph").innerHTML,/—<\/text>/);
 assert.match($("#xRaidPreviewTotals").textContent,/ユニオン掲載 14件\*/);
 assert.equal(($("#xRaidPreviewGraph").innerHTML.match(/<svg/g)||[]).length,1);
 assert.equal(($("#xRaidPreviewGraph").innerHTML.match(/<rect/g)||[]).length,9);
 for (const [color,count] of [["#8997A5",4],["#4D86AE",4],["#244E75",1]]) assert.equal(($("#xRaidPreviewGraph").innerHTML.match(new RegExp(`fill="${color}"`,"g"))||[]).length,count);
 assert.match($("#xLearningPhaseCharts").innerHTML,/X取得総数（共通）/);
 assert.match($("#xLearningPhaseCharts").innerHTML,/指揮官掲載（参考）/);
 assert.match($("#xLearningPhaseCharts").innerHTML,/ユニオン掲載/);
 assert.doesNotMatch($("#xLearningPhaseCharts").innerHTML,/うちユニオン候補/);
 assert.doesNotMatch($("#xLearningPhaseCharts").innerHTML,/xUnionRaidPreviewGraph/);
 replies.creator_admin_x_raid_phases=[...data,{period_kind:"special",period_id:"2027-01-special-raid-rush",period_title:"レイドラッシュ",raid_month_number:1,raid_no:null,raid_start_at:"2026-12-30T15:00:00Z",raid_end_at:"2027-01-27T20:00:00Z",phase:"raid_rush",phase_start_at:"2026-12-30T15:00:00Z",phase_end_at:"2027-01-27T20:00:00Z",search_count:1,candidate_count:21,new_listing_count:5,union_listed_count:4}];
 await sandbox.loadXLearningPhaseMetrics();
 assert.match($("#xLearningPhaseCharts").innerHTML,/レイドラッシュ｜1月度/);
 assert.match($("#xRaidPreviewGraph").innerHTML,/レイドラッシュ期間/);
 assert.doesNotMatch($("#xRaidPreviewGraph").innerHTML,/レイド準備期間|レイドハード終了|報酬配布/);
 assert.equal(($("#xRaidPreviewGraph").innerHTML.match(/<rect/g)||[]).length,3);
 assert.match($("#xRaidPreviewTotals").textContent,/X取得総数21件/);
 replies.creator_admin_x_schedule_history=[];
 await sandbox.loadXSearchHistory();
 assert.match($("#xSearchHistoryBody").innerHTML,/colspan="8"/);
 console.log("X_UNION_ADMIN_METRICS_TEST_OK: real count fields, 43/18/14, unknown vs zero, phase and history, no new search");
})().catch(e=>{console.error(e);process.exitCode=1;});

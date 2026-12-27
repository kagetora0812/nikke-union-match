"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const html=fs.readFileSync(path.join(__dirname,"..","creator-admin.html"),"utf8");
for(const [,attrs,source] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!attrs.includes("src=")&&!attrs.includes('type="application/'))new vm.Script(source);
const source=html.slice(html.indexOf("    function renderXUnionCandidates()"),html.indexOf("    async function loadXCandidates()",html.indexOf("    function renderXUnionCandidates()")));
const calls=[],messages=[],nodes=new Map();
const $=id=>{if(!nodes.has(id))nodes.set(id,{textContent:"",innerHTML:"",classList:{toggle(){}}});return nodes.get(id);};
let confirmations=0,confirm=true,error=null;
const rows=[
 {post_id:"1",union_name:"-AE-",union_id:"33893",state:"pending",source_url:"https://x.com/i/web/status/1",review_reason:"旧掲載と名前の表記差",posted_at:"12/27",review_deadline:"12/28"},
 {post_id:"2",union_name:"ももの天然水",state:"review_expired",source_url:"https://x.com/i/web/status/2",review_reason:"投稿者と募集条件差"},
 {post_id:"3",union_name:"UNFRAMED",state:"published",source_url:"https://x.com/i/web/status/3"}
];
const sandbox={$,xUnionCandidateItems:[],xCandidateRequest:1,escapeHtml:s=>String(s).replaceAll("<","&lt;"),safeUrl:s=>s,formatAdminDate:s=>s,window:{confirm(){confirmations++;return confirm;},prompt(){throw Error("URL prompt is forbidden");}},getToken:()=>"token",showLogin(){},clearToken(){},showMessage:(el,msg,type)=>messages.push({msg,type}),loadXCandidates:async()=>{},sb:{rpc:async(name,args)=>{calls.push({name,args});return name.endsWith("_v2")?{data:rows,error:null}:{data:error?null:{ok:true},error};}}};
vm.createContext(sandbox);vm.runInContext(source,sandbox);
(async()=>{
 await sandbox.loadXUnionCandidates("token",1);
 assert.equal(calls[0].name,"creator_admin_x_union_list_v2");
 assert.match($("#xCandidateSummary").textContent,/確認待ち：1件 ／ 公開中：1件/);
 const markup=$("#xCandidateList").innerHTML;
 assert.match(markup,/確認理由：.*旧掲載と名前の表記差/);
 assert.match(markup,/確認期限 12\/28/);
 assert.match(markup,/確認期限切れ/);
 assert.equal((markup.match(/data-x-union-action="approve"/g)||[]).length,1);
 const btn={disabled:false};
 await sandbox.actXUnionCandidate("1","approve",btn);
 assert.equal(confirmations,1);assert.equal(calls[1].name,"creator_admin_x_union_action");
 assert.deepEqual(JSON.parse(JSON.stringify(calls[1].args)),{p_token:"token",p_post_id:"1",p_action:"approve",p_handle:null});
 assert.equal(btn.disabled,false);assert.match(messages.at(-1).msg,/掲載しました/);
 confirm=false;await sandbox.actXUnionCandidate("1","approve",btn);assert.equal(calls.length,2);
 confirm=true;await sandbox.actXUnionCandidate("2","approve",btn);assert.equal(calls.length,2);
 error={message:"NEWER_UNION_POST_EXISTS"};await sandbox.actXUnionCandidate("1","approve",btn);assert.match(messages.at(-1).msg,/より新しい投稿/);
 console.log("X_UNION_QUICK_APPROVAL_TEST_OK: reason, deadline, one confirmation, no paste, expired guard, newer rejection");
})().catch(e=>{console.error(e);process.exitCode=1;});

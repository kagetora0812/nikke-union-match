'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');
const code = stripTypeScriptTypes(fs.readFileSync(__dirname + '/web-push-settings.ts','utf8').replace(/^import[^\n]*\n/,''));
let handler, row = null;
let writes = 0;
const origin = 'https://kagetora0812.github.io';
const subscription = {endpoint:'https://test.invalid/push',keys:{p256dh:'mock-key',auth:'mock-auth'}};
vm.runInNewContext(code,{
  Deno:{env:{get:name=>name==='SUPABASE_URL'?'https://mock.supabase.co':'mock-service-key'},serve:fn=>handler=fn},
  Response, URL, AbortSignal,
  fetch:async (url,opts)=>{
    if (!opts.method) return Response.json(row?[row]:[]);
    writes++;
    if (opts.method==='DELETE') row=null;
    else row={id:'mock-id',notify_expiry:false,notify_x_union:false,notify_x_union_since:null,...row,...JSON.parse(opts.body)};
    return new Response(null,{status:204});
  }
});
async function request(action, settings={}, sub=subscription) {
  const res=await handler(new Request('https://mock.supabase.co/functions/v1/web-push-settings/settings',{
    method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({action,subscription:sub,...settings})
  }));
  return {status:res.status,...await res.json()};
}
(async()=>{
  assert.equal((await request('save',{notify_x:true})).notify_x_union,false);
  assert.equal(row.notify_x_union,false);
  assert.equal((await request('save',{notify_x:true,notify_x_union:true})).notify_x_union,true);
  const since=row.notify_x_union_since;
  assert.ok(since);
  assert.equal((await request('get')).notify_x_union,true);
  await request('save',{notify_x:false,notify_site:true});
  assert.equal(row.notify_x_union,true);
  assert.equal(row.notify_x_union_since,since);
  await request('save',{notify_x_union:true});
  assert.equal(row.notify_x_union_since,since);
  const n=writes;
  assert.equal((await request('save',{notify_x_union:'true'})).status,400);
  assert.equal((await request('save',{notify_x_union:false},{...subscription,keys:{...subscription.keys,auth:'wrong'}})).status,403);
  assert.equal(writes,n);
  await request('save',{notify_x_union:false});
  assert.equal(row.notify_x_union,false);
  assert.equal(row.notify_x_union_since,null);
  await request('save',{notify_x_union:true});
  assert.equal((await request('disable')).enabled,false);
  assert.equal(row,null);
  console.log('WEB_PUSH_SETTINGS_TEST_OK: default off, save/restore, old client, stable opt-in, invalid, ownership, disable');
})().catch(err=>{console.error(err);process.exitCode=1;});

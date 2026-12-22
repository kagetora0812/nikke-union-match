/* Page-view analytics for previously untracked public pages. Top and BOT
 * keep their established counters. No user profile or raw URL is sent. */
(() => {
  'use strict';
  const page = document.currentScript?.dataset.page;
  if (!['union','market','chronicle','creators','guide'].includes(page)) return;
  if (/(?:^|\/)creator-admin\.html$/i.test(location.pathname)) return;
  if (window.__umPageAccessRecorded) return;
  window.__umPageAccessRecorded = true;
  const key = 'nikke_union_match_visitor_v1';
  const newId = () => globalThis.crypto?.randomUUID?.() || 'v-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
  let visitorId;
  try {
    visitorId = localStorage.getItem(key);
    if (!/^[A-Za-z0-9._:-]{8,128}$/.test(visitorId || '')) {
      visitorId = newId();
      localStorage.setItem(key,visitorId);
    }
  } catch (_) { visitorId = newId(); }
  const apiKey = 'sb_publishable_xSjnNTnh667o9IesU5g5Kw_xcdg9bbh';
  fetch('https://igoekrvpgnjberppiawf.supabase.co/rest/v1/rpc/record_site_page_visit', {
    method:'POST', mode:'cors', cache:'no-store', keepalive:true,
    headers:{'Content-Type':'application/json',apikey:apiKey},
    body:JSON.stringify({p_visitor_id:visitorId,p_page_key:page})
  }).then(r=>{if(!r.ok)console.debug('[UM access]',r.status);}).catch(()=>{});
})();

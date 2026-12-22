-- Page-level analytics; existing top and BOT daily tables remain authoritative.
-- New pages are measured only after rollout (2026-12-22 JST).
create schema um_access_private;
revoke all on schema um_access_private from public, anon, authenticated;

create table um_access_private.page_daily (
  access_date date not null,
  page_key text not null check (page_key in ('union','market','chronicle','creators','guide')),
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{32}$'),
  pageviews bigint not null default 1 check (pageviews > 0),
  primary key (access_date, page_key, visitor_hash)
);
alter table um_access_private.page_daily enable row level security;
revoke all on table um_access_private.page_daily from public, anon, authenticated;

-- Use the same hash as the existing top and BOT counters. No raw identifiers,
-- URLs, IP addresses, or page content are stored.
create function public.record_site_page_visit(p_visitor_id text, p_page_key text)
returns void language plpgsql security definer
set search_path = ''
as $$
declare
  v_id text := btrim(coalesce(p_visitor_id,''));
begin
  if length(v_id) not between 8 and 128
     or v_id !~ '^[A-Za-z0-9._:-]+$'
     or p_page_key is null
     or p_page_key not in ('union','market','chronicle','creators','guide') then
    return;
  end if;
  insert into um_access_private.page_daily as d (access_date, page_key, visitor_hash)
  values ((now() at time zone 'Asia/Tokyo')::date, p_page_key, md5(v_id))
  on conflict (access_date, page_key, visitor_hash)
  do update set pageviews = d.pageviews + 1;
end;
$$;
revoke all on function public.record_site_page_visit(text,text) from public, anon, authenticated;
grant execute on function public.record_site_page_visit(text,text) to anon, authenticated;

-- Internal aggregate, inaccessible to the Data API. Browser uniqueness is
-- deduplicated across every page and across days for the selected period.
create function um_access_private.snapshot(p_today date)
returns jsonb language sql stable
set search_path = ''
as $$
  with page_rows as materialized (
    select access_date, 'top'::text as page_key, visitor_hash, pageviews::bigint as pv
    from public.site_access_daily where access_date <= p_today
    union all
    select access_date, 'bot', visitor_hash, occurrences::bigint
    from public.bot_page_action_daily where event = 'pageview' and access_date <= p_today
    union all
    select access_date, page_key, visitor_hash, pageviews
    from um_access_private.page_daily where access_date <= p_today
  ),
  periods(period_key, first_day, last_day) as (
    values ('today',p_today,p_today), ('yesterday',p_today-1,p_today-1),
      ('7d',p_today-6,p_today), ('30d',p_today-29,p_today),
      ('all',date '0001-01-01',p_today)
  ),
  pages(page_key) as (
    values ('total'),('top'),('union'),('market'),('chronicle'),('creators'),('bot'),('guide')
  ),
  counts as (
    select p.period_key,
      case when grouping(r.page_key) = 1 then 'total' else r.page_key end as page_key,
      sum(r.pv)::bigint as pv, count(distinct r.visitor_hash)::bigint as unique_count
    from periods p join page_rows r on r.access_date between p.first_day and p.last_day
    group by grouping sets ((p.period_key,r.page_key),(p.period_key))
  ),
  matrices as (
    select p.period_key, jsonb_object_agg(k.page_key,
      case when k.page_key in ('union','market','chronicle','creators','guide')
        and p.last_day < date '2026-12-22'
        then jsonb_build_object('pv',null,'unique',null)
        else jsonb_build_object('pv',coalesce(c.pv,0),'unique',coalesce(c.unique_count,0))
      end) as items
    from periods p cross join pages k
    left join counts c on c.period_key=p.period_key and c.page_key=k.page_key
    group by p.period_key
  ),
  daily_counts as (
    select access_date, sum(pv)::bigint as pv, count(distinct visitor_hash)::bigint as unique_count
    from page_rows where access_date between p_today-6 and p_today
    group by access_date
  ),
  days as (
    select (p_today-i)::date as day from generate_series(0,6) as g(i)
  )
  select jsonb_build_object(
    'coverage_start','2026-12-22',
    'periods',(select jsonb_object_agg(period_key,items) from matrices),
    'daily',(select jsonb_agg(jsonb_build_object('date',d.day,'pv',coalesce(c.pv,0),'unique',coalesce(c.unique_count,0)) order by d.day desc)
      from days d left join daily_counts c on c.access_date=d.day)
  );
$$;
revoke all on function um_access_private.snapshot(date) from public, anon, authenticated;

create function public.admin_get_page_access_stats(p_token uuid)
returns jsonb language plpgsql stable security definer
set search_path = ''
as $$
begin
  if public.creator_admin_token_valid(p_token) is not true then
    raise exception 'ADMIN_SESSION_INVALID';
  end if;
  return um_access_private.snapshot((now() at time zone 'Asia/Tokyo')::date);
end;
$$;
revoke all on function public.admin_get_page_access_stats(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_page_access_stats(uuid) to anon, authenticated;

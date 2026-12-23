-- 한눈(PRJ-0344) 5단계: 공개 범위, 허용할 사이트, 조회 수
alter table public.glance_embeds
  add column scope text not null default 'link' check (scope in ('public', 'link', 'private')),
  add column domains text[] not null default '{}' check (cardinality(domains) <= 10 and octet_length(domains::text) <= 1500);
grant update (scope, domains) on public.glance_embeds to authenticated;

-- 하루·사이트마다 숫자 하나만 쌓는다. 독자를 알아볼 수 있는 것은 남기지 않는다.
create table public.glance_views (
  code text not null references public.glance_embeds(code) on delete cascade,
  day date not null,
  host text not null default '',
  n integer not null default 0,
  primary key (code, day, host)
);
alter table public.glance_views enable row level security;
revoke all on public.glance_views from anon, authenticated;
grant select on public.glance_views to authenticated;
create policy glance_views_select on public.glance_views for select to authenticated
  using (exists (select 1 from public.glance_embeds e where e.code = glance_views.code and e.owner = (select auth.uid())));

-- 독자용: 나만 보기(private)와 멈춘 차트는 없는 것과 똑같이 답한다
create function public.glance_open(p_code text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('data', data, 'scope', scope, 'domains', to_jsonb(domains)) from public.glance_embeds where code = p_code and live and scope <> 'private'
$$;
create function public.glance_rule(p_code text) returns text[] language sql stable security definer set search_path = '' as $$
  select domains from public.glance_embeds where code = p_code and live and scope <> 'private'
$$;
create function public.glance_view(p_code text, p_host text) returns void language plpgsql security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'Asia/Seoul')::date; v_host text := lower(coalesce(p_host, ''));
begin
  if not exists (select 1 from public.glance_embeds where code = p_code and live and scope <> 'private') then return; end if;
  if v_host !~ '^[a-z0-9.-]{0,120}$' then v_host := ''; end if;
  -- 거짓 이름으로 줄이 끝없이 늘지 않게 하루 50곳까지만 따로 적는다
  if v_host <> '' and not exists (select 1 from public.glance_views where code = p_code and day = v_day and host = v_host)
     and (select count(*) from public.glance_views where code = p_code and day = v_day) >= 50 then v_host := ''; end if;
  insert into public.glance_views as t (code, day, host, n) values (p_code, v_day, v_host, 1)
  on conflict (code, day, host) do update set n = least(t.n + 1, 1000000000);
end $$;
create function public.glance_public() returns table (code text, published_at timestamptz) language sql stable security definer set search_path = '' as $$
  select e.code, e.published_at from public.glance_embeds e where e.live and e.scope = 'public' and e.domains = '{}' order by e.published_at desc limit 5000
$$;
-- 주인용: RLS가 내 것만 걸러 준다
create function public.glance_live() returns table (chart_id uuid, scope text, views bigint) language sql stable security invoker set search_path = '' as $$
  select e.chart_id, e.scope, coalesce((select sum(v.n) from public.glance_views v where v.code = e.code), 0)::bigint from public.glance_embeds e where e.live and e.owner = (select auth.uid())
$$;
create function public.glance_stats(p_code text) returns jsonb language sql stable security invoker set search_path = '' as $$
  with v as (select day, host, n from public.glance_views where code = p_code), t as (select (now() at time zone 'Asia/Seoul')::date d)
  select jsonb_build_object(
    'total', coalesce((select sum(n) from v), 0),
    'days', (select jsonb_agg(jsonb_build_object('day', g::date, 'n', coalesce((select sum(n) from v where day = g::date), 0)) order by g) from t, generate_series(t.d - 13, t.d, interval '1 day') g),
    'hosts', coalesce((select jsonb_agg(jsonb_build_object('host', host, 'n', s)) from (select host, sum(n) s from v group by host order by s desc, host limit 10) h), '[]'))
$$;
revoke all on function public.glance_open(text), public.glance_rule(text), public.glance_view(text, text), public.glance_public(), public.glance_live(), public.glance_stats(text) from public, anon, authenticated;
grant execute on function public.glance_open(text), public.glance_rule(text), public.glance_view(text, text), public.glance_public() to anon, authenticated;
grant execute on function public.glance_live(), public.glance_stats(text) to authenticated;

-- 4단계 화면이 쓰던 함수: 5단계 배포가 끝나면 지운다(004)
create or replace function public.glance_embed(p_code text) returns jsonb language sql stable security definer set search_path = '' as $$
  select data from public.glance_embeds where code = p_code and live and scope <> 'private' and domains = '{}'
$$;

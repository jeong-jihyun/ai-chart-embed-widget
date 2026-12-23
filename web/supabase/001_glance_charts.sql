-- 한눈(PRJ-0344): 로그인한 사람의 차트 보관함. 본인 것만 읽고 쓴다. (2026-12-23 운영 DB 반영됨)
create table public.glance_charts (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) <= 200),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1500000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index glance_charts_owner_idx on public.glance_charts (owner, updated_at desc);
alter table public.glance_charts enable row level security;
revoke all on public.glance_charts from anon, authenticated;
grant select, insert, update, delete on public.glance_charts to authenticated;
create policy glance_charts_select on public.glance_charts for select to authenticated using (owner = (select auth.uid()));
create policy glance_charts_insert on public.glance_charts for insert to authenticated with check (owner = (select auth.uid()));
create policy glance_charts_update on public.glance_charts for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy glance_charts_delete on public.glance_charts for delete to authenticated using (owner = (select auth.uid()));

-- 무료 용량을 여러 앱이 함께 쓰므로 한 사람당 100개까지
create function public.glance_charts_quota() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if (select count(*) from public.glance_charts where owner = new.owner and id <> new.id) >= 100 then
    raise exception 'GLANCE_QUOTA' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.glance_charts_quota() from public, anon, authenticated;
create trigger glance_charts_quota before insert on public.glance_charts for each row execute function public.glance_charts_quota();

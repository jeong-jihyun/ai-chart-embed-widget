-- 한눈(PRJ-0344) 4단계: 게시한 차트. 그린 숫자만 담은 사본(data)이라 원본 표는 나가지 않는다.
create table public.glance_embeds (
  code text primary key check (code ~ '^[A-Za-z0-9]{12}$'),
  chart_id uuid not null unique references public.glance_charts(id) on delete cascade,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1500000),
  live boolean not null default true,
  published_at timestamptz not null default now()
);
create index glance_embeds_owner_idx on public.glance_embeds (owner);
alter table public.glance_embeds enable row level security;
revoke all on public.glance_embeds from anon, authenticated;
grant select, insert, delete on public.glance_embeds to authenticated;
grant update (data, live, published_at) on public.glance_embeds to authenticated; -- 주소(code)와 연결된 차트는 바꿀 수 없다
create policy glance_embeds_select on public.glance_embeds for select to authenticated using (owner = (select auth.uid()));
create policy glance_embeds_insert on public.glance_embeds for insert to authenticated
  with check (owner = (select auth.uid()) and exists (select 1 from public.glance_charts c where c.id = chart_id and c.owner = (select auth.uid())));
create policy glance_embeds_update on public.glance_embeds for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy glance_embeds_delete on public.glance_embeds for delete to authenticated using (owner = (select auth.uid()));

-- 독자는 주소를 아는 차트 하나만 읽는다. 목록은 볼 수 없다.
create function public.glance_embed(p_code text) returns jsonb language sql stable security definer set search_path = '' as $$
  select data from public.glance_embeds where code = p_code and live
$$;
revoke all on function public.glance_embed(text) from public;
grant execute on function public.glance_embed(text) to anon, authenticated;

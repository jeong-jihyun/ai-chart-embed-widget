-- 4단계 화면이 쓰던 함수. 5단계부터 glance_open 을 쓰므로 지운다. (2026-12-24 운영 DB 반영됨)
drop function if exists public.glance_embed(text);

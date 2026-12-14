-- 씬업 보안 강화: 로그인 회원 컬럼 최소화 (2026-12-14)
-- Supabase SQL Editor에서 실행하세요. 재실행해도 안전합니다(idempotent).
-- 전제: schema.sql(actor_applications, is_admin()),
--       schema-producer.sql(show_applications),
--       schema-booking.sql + schema-daily-casting.sql(예매·날짜별 캐스팅 컬럼)
--
-- 배경(점검 결과):
-- 비로그인(anon)에게는 공개 컬럼만 열려 있었지만, 로그인 회원
-- (authenticated)에게는 actor_applications·show_applications 전체
-- 컬럼 select가 열려 있었습니다. RLS는 승인 행을 누구나 읽게 하므로,
-- 아무 회원이나 API로 직접 조회하면 승인된 배우·공연의 소유자 이메일,
-- 제작사 담당자 이름·전화번호·이메일, 반려 사유까지 받을 수 있었습니다.
-- 화면은 공개 조회에서 최소 컬럼만 요청했지만 API 직접 호출은 막지 못했습니다.
--
-- 조치:
-- 1) 본인 전체 조회·관리자 전체 조회는 security definer RPC로만 합니다.
-- 2) authenticated의 직접 select를 anon과 같은 공개 컬럼으로 줄입니다.
--    insert/update/delete 권한과 RLS 정책은 그대로입니다.
--    (저장 후 returning도 화면이 공개 컬럼만 받도록 함께 바꿨습니다.)

-- ------------------------------------------------------------
-- 1. 본인·관리자 전체 조회 RPC
-- ------------------------------------------------------------
create or replace function public.my_actor_applications()
returns setof public.actor_applications
language sql
stable
security definer
set search_path = public
as $$
  select * from public.actor_applications
  where auth.uid() is not null and user_id = auth.uid()
  order by created_at desc;
$$;
revoke all on function public.my_actor_applications() from public, anon;
grant execute on function public.my_actor_applications() to authenticated;

create or replace function public.admin_actor_applications()
returns setof public.actor_applications
language sql
stable
security definer
set search_path = public
as $$
  select * from public.actor_applications
  where public.is_admin()
  order by created_at desc;
$$;
revoke all on function public.admin_actor_applications() from public, anon;
grant execute on function public.admin_actor_applications() to authenticated;

create or replace function public.my_show_applications()
returns setof public.show_applications
language sql
stable
security definer
set search_path = public
as $$
  select * from public.show_applications
  where auth.uid() is not null and user_id = auth.uid()
  order by created_at desc;
$$;
revoke all on function public.my_show_applications() from public, anon;
grant execute on function public.my_show_applications() to authenticated;

create or replace function public.admin_show_applications()
returns setof public.show_applications
language sql
stable
security definer
set search_path = public
as $$
  select * from public.show_applications
  where public.is_admin()
  order by created_at desc;
$$;
revoke all on function public.admin_show_applications() from public, anon;
grant execute on function public.admin_show_applications() to authenticated;

-- ------------------------------------------------------------
-- 2. authenticated 직접 select를 공개 컬럼으로 축소
--    (owner_email·user_id·contact_*·reject_reason·reviewed_at 제외)
-- ------------------------------------------------------------
revoke select on public.actor_applications from authenticated;
grant select (id, name, actor_type, school, department, grade,
              gender, birthdate, agency, fields, education, debut, body, intro,
              works, photo, status, created_at)
  on public.actor_applications to authenticated;

revoke select on public.show_applications from authenticated;
grant select (id, company_name, title, subtitle, show_type, genre,
              sub_genres, start_date, end_date, venue, venue_address, poster,
              description, synopsis, casting, price, prices, runtime, age_grade,
              ticket_url, schedule, notices, performance_time, credits, status,
              created_at, booking_enabled, booking_price,
              booking_payment_method, booking_capacity, booking_note,
              daily_casting)
  on public.show_applications to authenticated;

notify pgrst, 'reload schema';

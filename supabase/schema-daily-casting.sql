-- 씬업 날짜별 캐스팅 (2026-12-14)
-- 제작사가 공연 업로드 시 날짜·회차마다 다른 출연 배우를 설정하면
-- 공연 상세 "날짜별 캐스팅"에서 관객이 날짜를 골라 확인할 수 있습니다.
-- 형식: [{"date":"2026-12-20","time":"14:00",
--         "cast":[{"name":"김배우","role":"주인공"}]}]
-- Supabase SQL Editor에서 schema.sql, schema-producer.sql 실행 후 이 파일을
-- 실행하세요. 재실행해도 안전합니다(idempotent).
-- show_applications에 컬럼만 추가합니다(예매 기능과 같은 테이블).

alter table public.show_applications
  add column if not exists daily_casting jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'show_applications_daily_casting_check'
  ) then
    alter table public.show_applications
      add constraint show_applications_daily_casting_check
      check (jsonb_typeof(daily_casting) = 'array'
        and jsonb_array_length(daily_casting) <= 200
        and pg_column_size(daily_casting) <= 200000);
  end if;
end $$;

-- 날짜별 캐스팅은 공개 공연 정보입니다. 비회원 공개 조회 컬럼에 추가합니다
-- (schema-booking.sql의 컬럼 단위 grant에 이어 붙입니다).
grant select (daily_casting) on public.show_applications to anon;

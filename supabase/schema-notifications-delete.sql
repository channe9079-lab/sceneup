-- 씬업 알림 지우기 (본인 알림만)
-- Supabase SQL Editor에서 schema.sql 실행 후 이 파일을 실행하세요. 재실행해도 안전합니다.
--
-- 1) 개인 알림(user_id = 본인)은 본인이 행을 삭제할 수 있습니다.
-- 2) 전체 발송 알림(user_id null)은 행을 지우면 다른 사람 알림까지 사라지므로,
--    notification_hides에 본인 숨김 기록만 남겨 본인에게만 안 보이게 합니다.

-- 개인 알림 본인 삭제 정책
drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own"
  on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- 전체 발송 알림 본인 숨김 기록
create table if not exists public.notification_hides (
  user_id         uuid not null references auth.users(id) on delete cascade,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (user_id, notification_id)
);

alter table public.notification_hides enable row level security;

drop policy if exists "notification_hides_all_own" on public.notification_hides;
create policy "notification_hides_all_own"
  on public.notification_hides for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create index if not exists idx_notification_hides_user
  on public.notification_hides (user_id);

-- 가입 전에 발송된 전체 알림은 신규 회원에게 보이지 않게 합니다.
-- (개인 알림인 환영 알림은 user_id = 본인 정책으로 그대로 보입니다.
--  프로필이 없는 경우 기존처럼 전체 발송분을 보여줍니다.)
drop policy if exists "notifications_select_broadcast" on public.notifications;
create policy "notifications_select_broadcast"
  on public.notifications for select to authenticated
  using (
    user_id is null
    and target in ('all_members', 'all_actors')
    and created_at >= coalesce(
      (select created_at from public.profiles where id = auth.uid()),
      '-infinity'::timestamptz
    )
  );

notify pgrst, 'reload schema';

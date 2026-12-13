-- 씬업 공연 업로드 개방 (2026-12-13)
-- 공연 업로드는 제작사 승인 여부와 상관없이 로그인한 누구나 신청할 수 있습니다.
-- 신청한 공연은 pending 상태로 들어가고, 관리자 승인 후에만 공개됩니다.
-- Supabase SQL Editor에서 이 파일을 실행하세요. (schema-producer.sql 실행 이후)

drop policy if exists "show_applications_insert_approved_producer"
  on public.show_applications;
drop policy if exists "show_applications_insert_any_member"
  on public.show_applications;
create policy "show_applications_insert_any_member"
  on public.show_applications for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
  );

drop policy if exists "show_applications_update_own_pending_or_admin"
  on public.show_applications;
create policy "show_applications_update_own_pending_or_admin"
  on public.show_applications for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (user_id = auth.uid() and status = 'pending')
  );

-- 씬업 공연 업로드 제작사 회원 전용 (2026-12-13)
-- 공연 업로드는 제작사로 회원가입한 회원에게만 보입니다(관리자 제외).
-- 제작사 승인 검토 중이어도 가입 유형이 제작사면 신청할 수 있고,
-- 신청한 공연은 pending 상태로 들어가 관리자 승인 후에만 공개됩니다.
-- Supabase SQL Editor에서 이 파일을 실행하세요. (schema-producer.sql, schema-upload-open.sql 실행 이후)

create or replace function public.is_producer_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_admin()
    or exists (
      select 1 from public.profiles
      where id = auth.uid()
        and member_type = 'producer'
    ),
    false
  );
$$;

drop policy if exists "show_applications_insert_any_member"
  on public.show_applications;
drop policy if exists "show_applications_insert_approved_producer"
  on public.show_applications;
drop policy if exists "show_applications_insert_producer_member"
  on public.show_applications;
create policy "show_applications_insert_producer_member"
  on public.show_applications for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and public.is_producer_member()
  );

drop policy if exists "show_applications_update_own_pending_or_admin"
  on public.show_applications;
create policy "show_applications_update_own_pending_or_admin"
  on public.show_applications for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (user_id = auth.uid() and status = 'pending'
        and public.is_producer_member())
  );

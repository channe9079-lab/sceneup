-- 씬업 배우 모집 공고 접근 제한 (2026-12-14)
-- Supabase SQL Editor에서 실행하세요. 재실행해도 안전합니다(idempotent).
-- 전제: schema.sql(is_admin(), profiles), schema-producer.sql(member_type),
--       schema-social.sql(casting_posts, casting_applications)이 먼저 실행돼 있어야 합니다.
--
-- 배우 모집 공고(casting_posts)는 배우 회원과 제작사 회원만 읽을 수 있습니다.
-- 배우 회원은 가입 구분이 배우(actor)이거나, 배우 등록 신청이 검토 중/승인인 회원입니다.
-- 관리자는 운영을 위해 읽을 수 있습니다. 비회원(anon)과 일반 회원은 읽을 수 없습니다.
-- 공고 작성은 기존대로 승인된 제작사 본인만, 지원은 배우·제작사 회원만 가능합니다.
-- 지원자↔제작사 메시지(has_casting_relation)는 기존 관계를 그대로 사용합니다.

-- ------------------------------------------------------------
-- 접근 확인 헬퍼 (RLS 재귀 없이 조회)
-- ------------------------------------------------------------
create or replace function public.can_view_casting()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    public.is_admin()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.member_type in ('actor', 'producer')
    )
    or exists (
      select 1 from public.actor_applications a
      where a.user_id = auth.uid()
        and a.status in ('pending', 'approved')
    )
  );
$$;
revoke all on function public.can_view_casting() from public, anon;
grant execute on function public.can_view_casting() to authenticated;

-- ------------------------------------------------------------
-- 컬럼 권한: 비회원에게는 공고 읽기를 주지 않습니다.
-- ------------------------------------------------------------
revoke all on public.casting_posts from anon;
revoke all on public.casting_posts from authenticated;
grant select, insert, update, delete on public.casting_posts to authenticated;

-- ------------------------------------------------------------
-- RLS 정책 교체
-- ------------------------------------------------------------
drop policy if exists "casting_posts_select" on public.casting_posts;
create policy "casting_posts_select" on public.casting_posts
  for select to authenticated
  using (
    public.can_view_casting()
    and (status = 'open' or producer_id = auth.uid() or public.is_admin())
  );

-- 작성/수정/삭제는 기존 정책을 그대로 유지하되, 재실행 안전을 위해 다시 만듭니다.
drop policy if exists "casting_posts_insert_producer" on public.casting_posts;
create policy "casting_posts_insert_producer" on public.casting_posts
  for insert to authenticated
  with check (producer_id = auth.uid() and public.is_approved_producer());
drop policy if exists "casting_posts_update_own_or_admin" on public.casting_posts;
create policy "casting_posts_update_own_or_admin" on public.casting_posts
  for update to authenticated
  using (producer_id = auth.uid() or public.is_admin())
  with check (producer_id = auth.uid() or public.is_admin());
drop policy if exists "casting_posts_delete_own_or_admin" on public.casting_posts;
create policy "casting_posts_delete_own_or_admin" on public.casting_posts
  for delete to authenticated
  using (producer_id = auth.uid() or public.is_admin());

-- 지원은 공고를 볼 수 있는 배우·제작사 회원만 가능합니다.
-- (자기 공고 지원·마감 공고 지원 차단은 기존 guard 트리거가 유지합니다.)
drop policy if exists "casting_applications_insert_own" on public.casting_applications;
create policy "casting_applications_insert_own" on public.casting_applications
  for insert to authenticated
  with check (applicant_id = auth.uid() and public.can_view_casting());

notify pgrst, 'reload schema';

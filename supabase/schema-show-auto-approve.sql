-- 씬업 제작사 공연 업로드 자동 등록 (2026-12-14)
-- 승인된 제작사(producer_status = 'approved')가 공연을 업로드하면
-- 관리자 검토 없이 바로 approved 상태로 등록되어 공개 목록에 표시됩니다.
-- 제작사 승인 전(pending/rejected) 회원이 올린 공연은 기존대로 pending으로
-- 남아 공개되지 않고, 제작사가 아닌 회원은 기존대로 업로드할 수 없습니다.
-- 관리자는 기존대로 승인·반려·삭제할 수 있습니다.
-- Supabase SQL Editor에서 schema-producer.sql, schema-upload-producer-only.sql
-- 실행 후 이 파일을 실행하세요. 재실행해도 안전합니다(idempotent).
-- 기존에 pending으로 쌓인 공연은 이 파일이 일괄 승인하지 않습니다.

-- ------------------------------------------------------------
-- 0. 판정 함수 (없으면 생성, 있으면 같은 정의로 교체)
-- ------------------------------------------------------------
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

create or replace function public.is_approved_producer()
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
        and producer_status = 'approved'
    ),
    false
  );
$$;

-- ------------------------------------------------------------
-- 1. 자동 등록 트리거: 승인된 제작사의 insert를 approved로 강제
--    화면을 우회해 pending/rejected로 넣어도 approved로 등록되고,
--    승인 전 제작사는 approved로 넣어도 아래 RLS가 막습니다.
-- ------------------------------------------------------------
create or replace function public.auto_approve_show_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and new.user_id = auth.uid()
     and public.is_approved_producer() then
    new.status := 'approved';
    new.reject_reason := '';
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_auto_approve_show_application
  on public.show_applications;
create trigger trg_auto_approve_show_application
  before insert on public.show_applications
  for each row execute function public.auto_approve_show_application();

-- ------------------------------------------------------------
-- 2. 수정 보호 트리거 교체
--    승인된 제작사가 자기 공연을 수정하면 바로 공개 상태(approved)를
--    유지·복원합니다. 승인 전 제작사의 수정은 pending으로만 갑니다.
--    소유자·작성 시각은 본인이 바꿀 수 없고, 관리자는 제한이 없습니다.
-- ------------------------------------------------------------
create or replace function public.protect_show_application_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.user_id       := old.user_id;
    new.owner_email   := old.owner_email;
    new.created_at    := old.created_at;
    if old.user_id = auth.uid() and public.is_approved_producer() then
      new.status        := 'approved';
      new.reject_reason := '';
      new.reviewed_at   := now();
    else
      new.status        := 'pending';
      new.reject_reason := '';
      new.reviewed_at   := null;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_show_application_fields
  on public.show_applications;
create trigger trg_protect_show_application_fields
  before update on public.show_applications
  for each row execute function public.protect_show_application_fields();

-- ------------------------------------------------------------
-- 3. RLS 교체: 제작사 회원만, approved는 승인된 제작사만
-- ------------------------------------------------------------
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
    and public.is_producer_member()
    and (
      status = 'pending'
      or (status = 'approved' and public.is_approved_producer())
    )
  );

drop policy if exists "show_applications_update_own_pending_or_admin"
  on public.show_applications;
create policy "show_applications_update_own_pending_or_admin"
  on public.show_applications for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      user_id = auth.uid()
      and public.is_producer_member()
      and (
        status = 'pending'
        or (status = 'approved' and public.is_approved_producer())
      )
    )
  );

-- 조회(approved 공개)·삭제(본인·관리자) 정책은 기존 그대로 둡니다.

-- ------------------------------------------------------------
-- 4. 등록 완료 알림 문구 (승인 알림이 이미 설치된 경우에만)
--    schema-approval-notify.sql의 notify_member가 있을 때만 알림
--    트리거를 같은 이름으로 교체합니다. 자동 등록(insert) 때는
--    "바로 등록됐어요", 관리자가 대기 건을 승인할 때는 기존 승인
--    문구, 반려는 기존 문구를 씁니다.
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.show_applications') is not null
     and to_regprocedure('public.notify_member(uuid,text,text,text)') is not null then
    execute $f$
      create or replace function public.notify_show_application_review()
      returns trigger
      language plpgsql
      security definer
      set search_path = public
      as $q$
      begin
        if new.status = 'approved' and tg_op = 'INSERT' then
          perform public.notify_member(new.user_id,
            '공연이 바로 등록됐어요',
            format('"%s" 공연이 검토 없이 바로 씬업에 공개됐어요. 마이페이지 내 공연에서 확인할 수 있어요.', new.title),
            'mypage.html');
        elsif new.status = 'approved'
           and old.status is distinct from 'approved' then
          perform public.notify_member(new.user_id,
            '공연 등록이 승인됐어요',
            format('축하해요! "%s" 공연이 씬업에 공개됐어요. 마이페이지 내 공연에서 확인할 수 있어요.', new.title),
            'mypage.html');
        elsif new.status = 'rejected'
           and (tg_op = 'INSERT' or old.status is distinct from 'rejected') then
          perform public.notify_member(new.user_id,
            '공연 등록 신청이 반려됐어요',
            format('"%s" 신청이 반려됐어요. %s내용을 수정해서 다시 등록할 수 있어요.',
              new.title,
              case when nullif(btrim(coalesce(new.reject_reason, '')), '') is not null
                   then format('반려 사유: %s. ', btrim(new.reject_reason)) else '' end),
            'mypage.html');
        end if;
        return new;
      end;
      $q$
    $f$;
    execute 'drop trigger if exists trg_notify_show_application_review
             on public.show_applications';
    execute 'create trigger trg_notify_show_application_review
             after insert or update of status on public.show_applications
             for each row execute function public.notify_show_application_review()';
  end if;
end $$;

notify pgrst, 'reload schema';

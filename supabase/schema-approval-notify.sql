-- 씬업 승인/반려 알림 (2026-12-14)
-- Supabase SQL Editor에서 기존 스키마(schema.sql, schema-producer.sql,
-- schema-actor-claims.sql) 실행 후 이 파일을 실행하세요. 재실행해도 안전합니다.
--
-- 배우 등록 신청(actor_applications), 제작사 승인(profiles.producer_status),
-- 공연 업로드 신청(show_applications), 배우 페이지 인수 신청(actor_claims)의
-- 상태가 approved/rejected 로 바뀌면 해당 회원에게 개인 알림(notifications)을
-- 서버 트리거가 자동으로 넣습니다. 헤더 벨·마이페이지 알림함·배너는 기존
-- 알림 시스템을 그대로 재사용합니다.
-- 반려 알림에는 반려 사유(있으면)와 다시 신청하기 유도가 들어갑니다.
-- 반려된 제작사는 reapply_producer() RPC로 다시 신청(pending)할 수 있습니다.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 0. 알림 링크 허용 목록 확장 (producer/upload/community 페이지 추가)
--    기존 notifications_bounds 제약이 있으면 새 목록으로 교체합니다.
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.notifications') is not null then
    alter table public.notifications drop constraint if exists notifications_bounds;
    alter table public.notifications
      add constraint notifications_bounds
      check (char_length(coalesce(title, '')) between 1 and 100
         and char_length(coalesce(body, '')) <= 1000
         and char_length(coalesce(target, '')) <= 20
         and (link is null or link = ''
              or link ~ '^(index|genres|actors|mypage|register|admin|edit-profile|edit-account|producer|upload|community)\.html(#.*)?$')
      ) not valid;
  end if;
end $$;

-- ------------------------------------------------------------
-- 1. 알림 삽입 헬퍼 (트리거 전용)
-- ------------------------------------------------------------
create or replace function public.notify_member(
  p_user_id uuid, p_title text, p_body text, p_link text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null then return; end if;
  insert into public.notifications (user_id, target, title, body, link)
  values (p_user_id, 'member', left(p_title, 100), left(p_body, 1000), p_link);
end;
$$;
revoke all on function public.notify_member(uuid, text, text, text) from public, anon, authenticated;

-- ------------------------------------------------------------
-- 2. 배우 등록 신청 승인/반려 알림
-- ------------------------------------------------------------
create or replace function public.notify_actor_application_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'approved'
     and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    perform public.notify_member(new.user_id,
      '배우 등록이 승인됐어요',
      format('축하해요! %s 배우 페이지가 씬업에 공개됐어요. 마이페이지에서 프로필을 꾸미고, 제작사 모집 공고에도 지원해보세요.', new.name),
      'mypage.html');
  elsif new.status = 'rejected'
     and (tg_op = 'INSERT' or old.status is distinct from 'rejected') then
    perform public.notify_member(new.user_id,
      '배우 등록 신청이 반려됐어요',
      format('%s내용을 확인하고 수정해서 다시 신청할 수 있어요. 마이페이지에서 "수정 후 다시 제출"을 눌러주세요.',
        case when nullif(btrim(coalesce(new.reject_reason, '')), '') is not null
             then format('반려 사유: %s. ', btrim(new.reject_reason)) else '' end),
      'mypage.html');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_actor_application_review on public.actor_applications;
create trigger trg_notify_actor_application_review
  after insert or update of status on public.actor_applications
  for each row execute function public.notify_actor_application_review();

-- ------------------------------------------------------------
-- 3. 제작사 승인/반려 알림 (profiles.producer_status)
-- ------------------------------------------------------------
create or replace function public.notify_producer_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.member_type = 'producer'
     and old.producer_status is distinct from new.producer_status then
    if new.producer_status = 'approved' then
      perform public.notify_member(new.id,
        '제작사 승인이 완료됐어요',
        '축하해요! 제작사로 승인됐어요. 이제 공연을 직접 올리고, 배우 모집 공고를 올려 배우들과 소통할 수 있어요.',
        'producer.html');
    elsif new.producer_status = 'rejected' then
      perform public.notify_member(new.id,
        '제작사 신청이 반려됐어요',
        format('%s제작사 정보를 확인하고 마이페이지에서 다시 신청할 수 있어요.',
          case when nullif(btrim(coalesce(new.producer_reject_reason, '')), '') is not null
               then format('반려 사유: %s. ', btrim(new.producer_reject_reason)) else '' end),
        'mypage.html');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_producer_review on public.profiles;
create trigger trg_notify_producer_review
  after update of producer_status on public.profiles
  for each row execute function public.notify_producer_review();

-- ------------------------------------------------------------
-- 4. 공연 업로드 신청 승인/반려 알림
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.show_applications') is not null then
    execute $f$
      create or replace function public.notify_show_application_review()
      returns trigger
      language plpgsql
      security definer
      set search_path = public
      as $q$
      begin
        if new.status = 'approved'
           and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
          perform public.notify_member(new.user_id,
            '공연 등록이 승인됐어요',
            format('축하해요! "%s" 공연이 씬업에 공개됐어요. 마이페이지 내 공연에서 확인할 수 있어요.', new.title),
            'mypage.html');
        elsif new.status = 'rejected'
           and (tg_op = 'INSERT' or old.status is distinct from 'rejected') then
          perform public.notify_member(new.user_id,
            '공연 등록 신청이 반려됐어요',
            format('"%s" 신청이 반려됐어요. %s내용을 수정해서 다시 신청할 수 있어요.',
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

-- ------------------------------------------------------------
-- 5. 배우 페이지 인수 신청 승인/반려 알림
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.actor_claims') is not null then
    execute $f$
      create or replace function public.notify_actor_claim_review()
      returns trigger
      language plpgsql
      security definer
      set search_path = public
      as $q$
      begin
        if new.status = 'approved'
           and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
          perform public.notify_member(new.user_id,
            '배우 페이지 연결이 승인됐어요',
            format('축하해요! %s 배우 페이지를 넘겨받았어요. 마이페이지에서 페이지를 꾸미고 프로필을 수정할 수 있어요.', new.actor_name),
            'mypage.html');
        elsif new.status = 'rejected'
           and (tg_op = 'INSERT' or old.status is distinct from 'rejected') then
          perform public.notify_member(new.user_id,
            '배우 페이지 연결 신청이 반려됐어요',
            format('%s가입 정보를 확인하고 마이페이지에서 다시 신청할 수 있어요.',
              case when nullif(btrim(coalesce(new.reject_reason, '')), '') is not null
                   then format('반려 사유: %s. ', btrim(new.reject_reason)) else '' end),
            'mypage.html');
        end if;
        return new;
      end;
      $q$
    $f$;
    execute 'drop trigger if exists trg_notify_actor_claim_review
             on public.actor_claims';
    execute 'create trigger trg_notify_actor_claim_review
             after insert or update of status on public.actor_claims
             for each row execute function public.notify_actor_claim_review()';
  end if;
end $$;

-- ------------------------------------------------------------
-- 6. 반려된 제작사 다시 신청하기
--    본인 프로필이 제작사 + 반려 상태일 때만 pending으로 되돌립니다.
--    protect_profile_fields 트리거가 일반 회원의 producer_status 변경을
--    되돌리므로, RPC가 트랜잭션 플래그를 세우고 뒤에 실행되는
--    trg_zzz_producer_reapply 트리거가 다시 신청을 반영합니다.
--    (플래그는 이 RPC 안에서만 세울 수 있고, 본인·반려 상태일 때만 동작)
-- ------------------------------------------------------------
create or replace function public.apply_producer_reapply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(current_setting('sceneup.reapply_producer', true), '') = '1'
     and new.id = auth.uid()
     and old.member_type = 'producer'
     and old.producer_status = 'rejected' then
    new.producer_status := 'pending';
    new.producer_reject_reason := '';
    new.producer_reviewed_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_zzz_producer_reapply on public.profiles;
create trigger trg_zzz_producer_reapply
  before update on public.profiles
  for each row execute function public.apply_producer_reapply();

create or replace function public.reapply_producer()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if auth.uid() is null then return 'not_logged_in'; end if;
  select producer_status into v_status
  from public.profiles
  where id = auth.uid() and member_type = 'producer';
  if not found then return 'not_producer'; end if;
  if v_status is distinct from 'rejected' then return 'not_rejected'; end if;

  perform set_config('sceneup.reapply_producer', '1', true);
  update public.profiles
     set producer_status = 'pending',
         producer_reject_reason = '',
         producer_reviewed_at = null
   where id = auth.uid();
  perform set_config('sceneup.reapply_producer', '', true);
  return 'reapplied';
end;
$$;
revoke all on function public.reapply_producer() from public, anon;
grant execute on function public.reapply_producer() to authenticated;

notify pgrst, 'reload schema';

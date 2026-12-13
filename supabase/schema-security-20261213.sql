-- 씬업 개인정보·보안 강화 (2026-12-13)
-- Supabase SQL Editor에서 이 파일 전체를 실행하세요. 재실행해도 안전합니다.
-- 전제: schema.sql 실행 완료. actor_claims / actor_page_customizations /
-- inquiries 테이블이 없으면 해당 부분은 건너뜁니다.
--
-- 막는 것:
--  1) 배우 본인 확인(actor_claims) 자가 승인: 브라우저가 계산한 match_score로
--     status='approved'를 직접 넣을 수 있던 문제 -> 신청은 pending만 허용,
--     승인은 관리자만.
--  2) 승인된 배우 연결 전체 조회 시 다른 회원의 생년월일·이메일·이름까지
--     보이던 문제 -> 본인·관리자만 조회, 중복 확인은 최소 정보 RPC로.
--  3) profiles.claimed_actor_* / member_type을 본인이 직접 바꿔 배우·제작사
--     권한을 얻는 문제 -> 일반 회원은 되돌림(관리자만 변경).
--  4) 배우 페이지 꾸미기를 아무 배우 페이지에나 먼저 등록해 차지하는 문제
--     -> 승인된 연결/승인된 배우 신청 소유자만 저장·수정.
--  5) 문의(inquiries) 삽입 시 status/answer를 위조하는 문제와 과도한 길이.
--  7) profiles 직접 삽입으로 제작사 승인·쿠폰·배우 연결 자가 부여 (7절)
--  8) 후기·관람·예매·찜 텍스트 길이·범위 상한 (8절)
--  6) 회원 탈퇴 시 로그인 계정(auth.users)이 남아 되살아나는 문제
--     -> delete_my_account() RPC로 본인 계정까지 삭제.

-- ------------------------------------------------------------
-- 1. 회원 탈퇴 RPC (본인만, 최종 관리자는 실수 방지 위해 차단)
-- ------------------------------------------------------------
create or replace function public.delete_my_account()
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  my_id uuid := auth.uid();
  my_email text;
begin
  if my_id is null then
    raise exception 'not logged in';
  end if;
  select lower(email) into my_email from auth.users where id = my_id;
  if my_email = 'channe9079@gmail.com' then
    raise exception 'the super admin account cannot be deleted here';
  end if;

  -- user_id가 set null인 신청 기록은 소유자 이메일 기준으로 함께 지웁니다.
  if to_regclass('public.actor_applications') is not null then
    delete from public.actor_applications
      where user_id = my_id or lower(coalesce(owner_email, '')) = my_email;
  end if;
  if to_regclass('public.show_applications') is not null then
    delete from public.show_applications
      where user_id = my_id or lower(coalesce(owner_email, '')) = my_email;
  end if;
  if to_regclass('public.inquiries') is not null then
    delete from public.inquiries where user_id = my_id;
  end if;

  -- auth 계정 삭제: profiles·favorites·reservations·reviews·watched·
  -- tastes·comments·actor_claims·actor_page_customizations 등
  -- on delete cascade 기록이 함께 삭제됩니다.
  delete from auth.users where id = my_id;
  return true;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ------------------------------------------------------------
-- 2. actor_claims: 자가 승인 차단 + 조회 최소화
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.actor_claims') is null then
    raise notice 'actor_claims 없음: 건너뜀';
    return;
  end if;

  -- 중복 연결 확인용 최소 정보 RPC (actor_key + 소유자 id만)
  execute $f$
    create or replace function public.approved_actor_claim_keys()
    returns table (actor_key text, user_id uuid)
    language sql
    stable
    security definer
    set search_path = public
    as $q$
      select actor_key, user_id
      from public.actor_claims
      where status = 'approved'
    $q$
  $f$;
  execute 'revoke all on function public.approved_actor_claim_keys() from public, anon';
  execute 'grant execute on function public.approved_actor_claim_keys() to authenticated';

  execute 'drop policy if exists "actor_claims_select" on public.actor_claims';
  execute $p$
    create policy "actor_claims_select"
      on public.actor_claims for select to authenticated
      using (user_id = auth.uid() or public.is_admin())
  $p$;

  execute 'drop policy if exists "actor_claims_insert_own" on public.actor_claims';
  execute $p$
    create policy "actor_claims_insert_own"
      on public.actor_claims for insert to authenticated
      with check (
        public.is_admin()
        or (user_id = auth.uid() and status = 'pending')
      )
  $p$;
end $$;

-- ------------------------------------------------------------
-- 3. profiles 보호 필드 확장 (claimed_actor_*, member_type 포함)
--    존재하는 컬럼만 골라 보호 함수를 다시 만듭니다.
-- ------------------------------------------------------------
do $$
declare
  extra text := '';
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles'
               and column_name = 'producer_status') then
    extra := extra || '
    new.producer_status        := old.producer_status;
    new.producer_reject_reason := old.producer_reject_reason;
    new.producer_reviewed_at   := old.producer_reviewed_at;';
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles'
               and column_name = 'claimed_actor_id') then
    extra := extra || '
    new.claimed_actor_id       := old.claimed_actor_id;
    new.claimed_actor_name     := old.claimed_actor_name;
    new.actor_claim_status     := old.actor_claim_status;';
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles'
               and column_name = 'member_type') then
    extra := extra || '
    new.member_type            := old.member_type;';
  end if;

  execute format($f$
    create or replace function public.protect_profile_fields()
    returns trigger
    language plpgsql
    security definer
    set search_path = public
    as $q$
    begin
      if auth.uid() is not null and not public.is_admin() then
        new.id         := old.id;
        new.email      := old.email;
        new.role       := old.role;
        new.points     := old.points;
        new.coupons    := old.coupons;
        new.created_at := old.created_at;%s
      end if;
      return new;
    end;
    $q$
  $f$, extra);

  execute 'drop trigger if exists trg_profiles_protect on public.profiles';
  execute 'create trigger trg_profiles_protect
             before update on public.profiles
             for each row execute function public.protect_profile_fields()';
  execute 'drop trigger if exists trg_protect_profile_fields on public.profiles';
  execute 'create trigger trg_protect_profile_fields
             before update on public.profiles
             for each row execute function public.protect_profile_fields()';
end $$;

-- ------------------------------------------------------------
-- 4. actor_page_customizations: 승인된 소유자만 저장·수정
-- ------------------------------------------------------------
do $$
declare
  owns text;
begin
  if to_regclass('public.actor_page_customizations') is null then
    raise notice 'actor_page_customizations 없음: 건너뜀';
    return;
  end if;

  owns := 'public.is_admin()';
  if to_regclass('public.actor_claims') is not null then
    owns := owns || '
      or exists (select 1 from public.actor_claims c
                 where c.actor_key = actor_page_customizations.actor_key
                   and c.user_id = auth.uid() and c.status = ''approved'')';
  end if;
  if to_regclass('public.actor_applications') is not null then
    owns := owns || '
      or exists (select 1 from public.actor_applications a
                 where a.id::text = actor_page_customizations.actor_key
                   and a.user_id = auth.uid() and a.status = ''approved'')';
  end if;

  execute 'drop policy if exists "actor_customize_insert_own" on public.actor_page_customizations';
  execute format($p$
    create policy "actor_customize_insert_own"
      on public.actor_page_customizations for insert to authenticated
      with check (user_id = auth.uid() and (%s))
  $p$, owns);

  execute 'drop policy if exists "actor_customize_update_own" on public.actor_page_customizations';
  execute format($p$
    create policy "actor_customize_update_own"
      on public.actor_page_customizations for update to authenticated
      using (user_id = auth.uid() or public.is_admin())
      with check (public.is_admin() or (user_id = auth.uid() and (%s)))
  $p$, owns);
end $$;

-- ------------------------------------------------------------
-- 5. inquiries: 상태·답변 위조 차단 + 길이 제한
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.inquiries') is null then
    raise notice 'inquiries 없음: 건너뜀';
    return;
  end if;
  execute 'drop policy if exists "inquiries_insert_any" on public.inquiries';
  execute $p$
    create policy "inquiries_insert_any"
      on public.inquiries for insert to anon, authenticated
      with check (
        (user_id is null or user_id = auth.uid())
        and status = 'pending'
        and coalesce(answer, '') = ''
        and answered_at is null
        and char_length(btrim(title)) between 1 and 120
        and char_length(btrim(body)) between 1 and 3000
        and char_length(coalesce(email, '')) <= 200
        and char_length(coalesce(name, '')) <= 50
        and char_length(coalesce(contact, '')) <= 100
        and char_length(coalesce(category, '')) <= 50
      )
  $p$;
end $$;

-- ------------------------------------------------------------
-- 6. 비로그인(anon) 공개 조회 컬럼 최소화 (2026-12-13 추가)
--    RLS는 행만 거르므로, 승인 행을 직접 API로 조회하면 소유자 이메일·
--    담당자 연락처·반려 사유까지 받을 수 있습니다. anon에게는 화면에
--    쓰는 공개 컬럼만 select 권한을 줍니다. (로그인 회원의 본인·관리자
--    전체 조회는 그대로이며, 클라이언트도 공개 조회는 최소 컬럼만 요청)
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.actor_applications') is not null then
    execute 'revoke select on public.actor_applications from anon';
    execute 'grant select (id, name, actor_type, school, department, grade,
             gender, birthdate, agency, fields, education, debut, body, intro,
             works, photo, status, created_at)
             on public.actor_applications to anon';
  end if;

  if to_regclass('public.show_applications') is not null then
    execute 'revoke select on public.show_applications from anon';
    execute 'grant select (id, company_name, title, subtitle, show_type, genre,
             sub_genres, start_date, end_date, venue, venue_address, poster,
             description, synopsis, casting, price, prices, runtime, age_grade,
             ticket_url, schedule, notices, performance_time, credits, status,
             created_at)
             on public.show_applications to anon';
  end if;

  if to_regclass('public.comments') is not null then
    execute 'revoke select on public.comments from anon';
    execute 'grant select (id, work_id, author_name, body, created_at)
             on public.comments to anon';
    -- 작성자 이름·작품 id 길이 제한 (본문 500자는 테이블 check가 담당)
    execute 'drop policy if exists "comments_insert_own" on public.comments';
    execute $p$
      create policy "comments_insert_own"
        on public.comments for insert to authenticated
        with check (
          user_id = auth.uid()
          and char_length(btrim(author_name)) between 1 and 50
          and char_length(work_id) between 1 and 100
        )
    $p$;
  end if;
end $$;

-- ------------------------------------------------------------
-- 7. profiles 직접 삽입 시 권한 자가 부여 차단 (2026-12-14 추가)
--    가입 트리거가 만든 프로필을 지운 뒤 직접 insert하면 기존 정책은
--    role/points만 막아서 coupons·producer_status='approved'·
--    claimed_actor_*를 스스로 넣을 수 있었습니다. 로그인 회원의 직접
--    삽입은 안전한 기본값으로 강제합니다. (가입 트리거 경로는
--    auth.uid()가 없어 영향 없음, 관리자 삽입도 그대로)
-- ------------------------------------------------------------
do $$
declare
  extra text := '';
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles'
               and column_name = 'producer_status') then
    extra := extra || '
      new.producer_status        := case when new.member_type = ''producer''
                                         then ''pending'' end;
      new.producer_reject_reason := '''';
      new.producer_reviewed_at   := null;';
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles'
               and column_name = 'claimed_actor_id') then
    extra := extra || '
      new.claimed_actor_id       := null;
      new.claimed_actor_name     := '''';
      new.actor_claim_status     := null;';
  end if;

  execute format($f$
    create or replace function public.guard_profile_insert()
    returns trigger
    language plpgsql
    security definer
    set search_path = public
    as $q$
    begin
      -- 표시용 텍스트 길이 상한 (가입 메타데이터 경유 포함, 화면 maxlength보다 넉넉히)
      new.name     := left(new.name, 100);
      new.nickname := left(new.nickname, 100);
      new.phone    := left(new.phone, 30);
      new.region   := left(new.region, 100);
      if auth.uid() is not null and not public.is_admin() then
        new.role       := 'member';
        new.points     := 0;
        new.coupons    := '[]'::jsonb;
        new.created_at := now();%s
      end if;
      return new;
    end;
    $q$
  $f$, extra);

  execute 'drop trigger if exists trg_profiles_guard_insert on public.profiles';
  execute 'create trigger trg_profiles_guard_insert
             before insert on public.profiles
             for each row execute function public.guard_profile_insert()';
end $$;

-- ------------------------------------------------------------
-- 8. 본인 기록(후기·관람·예매·찜) 길이·범위 상한 (2026-12-14 추가)
--    직접 API로 거대한 텍스트를 넣어 저장 공간·관리자 화면을
--    부풀리는 것을 막습니다. 기존 행은 건드리지 않고, 이후
--    insert/update에만 적용되는 check 제약입니다.
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.reviews') is not null
     and not exists (select 1 from pg_constraint
                     where conname = 'reviews_content_len') then
    execute 'alter table public.reviews add constraint reviews_content_len
             check (char_length(coalesce(content, '''')) <= 2000
                and char_length(work_id) <= 100
                and char_length(coalesce(work_title, '''')) <= 200) not valid';
  end if;
  if to_regclass('public.watched') is not null
     and not exists (select 1 from pg_constraint
                     where conname = 'watched_text_len') then
    execute 'alter table public.watched add constraint watched_text_len
             check (char_length(coalesce(comment, '''')) <= 2000
                and char_length(coalesce(work_id, '''')) <= 100
                and char_length(coalesce(work_title, '''')) <= 200
                and char_length(coalesce(venue, '''')) <= 200
                and char_length(coalesce(seat, '''')) <= 100) not valid';
  end if;
  if to_regclass('public.reservations') is not null
     and not exists (select 1 from pg_constraint
                     where conname = 'reservations_bounds') then
    execute 'alter table public.reservations add constraint reservations_bounds
             check (qty between 1 and 100
                and (amount is null or amount between 0 and 100000000)
                and char_length(work_id) <= 100
                and char_length(coalesce(work_title, '''')) <= 200
                and char_length(coalesce(seat_grade, '''')) <= 100) not valid';
  end if;
  if to_regclass('public.favorites') is not null
     and not exists (select 1 from pg_constraint
                     where conname = 'favorites_target_len') then
    execute 'alter table public.favorites add constraint favorites_target_len
             check (char_length(target_id) <= 100) not valid';
  end if;
end $$;

notify pgrst, 'reload schema';

-- ------------------------------------------------------------
-- 9. 제작사 공연·배우 신청 입력 길이·범위 상한 (2026-12-14 추가)
--    승인 전 신청이라도 직접 API로 거대한 텍스트·포스터를 넣어
--    관리자 검토 화면과 공개 목록을 부풀리는 것을 막습니다.
--    기존 행은 건드리지 않는 not valid 제약입니다.
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.show_applications') is not null
     and not exists (select 1 from pg_constraint
                     where conname = 'show_applications_text_len') then
    execute 'alter table public.show_applications
             add constraint show_applications_text_len
             check (char_length(coalesce(company_name, '''')) <= 100
                and char_length(coalesce(contact_name, '''')) <= 50
                and char_length(coalesce(contact_phone, '''')) <= 20
                and char_length(coalesce(contact_email, '''')) <= 100
                and char_length(coalesce(owner_email, '''')) <= 100
                and char_length(coalesce(subtitle, '''')) <= 100
                and char_length(coalesce(show_type, '''')) <= 20
                and char_length(coalesce(venue, '''')) <= 100
                and char_length(coalesce(venue_address, '''')) <= 200
                and char_length(coalesce(poster, '''')) <= 3000000
                and char_length(coalesce(description, '''')) <= 2000
                and char_length(coalesce(synopsis, '''')) <= 5000
                and char_length(coalesce(runtime, '''')) <= 50
                and char_length(coalesce(age_grade, '''')) <= 50
                and char_length(coalesce(ticket_url, '''')) <= 2048
                and char_length(coalesce(schedule, '''')) <= 2000
                and char_length(coalesce(notices, '''')) <= 5000
                and char_length(coalesce(performance_time, '''')) <= 200
                and (price is null or price between 0 and 10000000)
                and (start_date is null or end_date is null or end_date >= start_date)
             ) not valid';
  end if;
end $$;

notify pgrst, 'reload schema';

-- ------------------------------------------------------------
-- 10. actor_page_customizations 공개 조회 컬럼 최소화 (2026-12-14 추가)
--    꾸미기 설정은 공개 페이지 디자인이라 누구나 조회할 수 있지만,
--    행 전체를 조회하면 소유자 이메일(owner_email)과 회원 id까지
--    받을 수 있었습니다. 화면이 쓰는 actor_key·style만 공개하고,
--    소유자 이메일은 저장 자체를 비웁니다(user_id로 충분합니다).
--    style 크기 상한으로 직접 API를 통한 거대한 jsonb 삽입도 막습니다.
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.actor_page_customizations') is null then
    raise notice 'actor_page_customizations 없음: 건너뜀';
    return;
  end if;

  execute 'revoke select on public.actor_page_customizations from anon, authenticated';
  execute 'grant select (actor_key, style)
             on public.actor_page_customizations to anon';
  execute 'grant select (actor_key, style, user_id)
             on public.actor_page_customizations to authenticated';

  -- 이미 저장된 소유자 이메일 비우기 (탈퇴 삭제는 user_id cascade가 담당)
  execute 'update public.actor_page_customizations
              set owner_email = '''' where owner_email <> ''''';

  execute $f$
    create or replace function public.clear_customization_owner_email()
    returns trigger
    language plpgsql
    security definer
    set search_path = public
    as $q$
    begin
      new.owner_email := '';
      return new;
    end;
    $q$
  $f$;
  execute 'drop trigger if exists trg_customizations_clear_owner_email
             on public.actor_page_customizations';
  execute 'create trigger trg_customizations_clear_owner_email
             before insert or update on public.actor_page_customizations
             for each row execute function public.clear_customization_owner_email()';

  if not exists (select 1 from pg_constraint
                  where conname = 'actor_customizations_bounds') then
    execute 'alter table public.actor_page_customizations
             add constraint actor_customizations_bounds
             check (char_length(actor_key) between 1 and 100
                and pg_column_size(style) <= 4000000) not valid';
  end if;
end $$;

notify pgrst, 'reload schema';

-- ------------------------------------------------------------
-- 11. notifications 위조·변조 차단 + tastes 크기 상한 (2026-12-14 추가)
--    알림 삽입 정책이 열려 있으면 일반 회원도 직접 API로
--    target='all_members' 전체 공지(피싱 문구 포함)를 보낼 수 있습니다.
--    일반 회원은 본인에게 오는 환영 알림(user_id=본인, target='member')만
--    넣을 수 있고, 전체·배우 대상 발송은 관리자만 가능합니다.
--    수정도 일반 회원은 읽음 표시(is_read)만 바꿀 수 있게 되돌립니다.
--    제목·본문·링크 길이와 링크 허용 목록(프론트와 동일)도 강제합니다.
--    tastes(취향)는 거대한 배열을 넣어 저장소를 부풀리지 못하게 막습니다.
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.notifications') is not null then
    execute $f$
      create or replace function public.guard_notification_write()
      returns trigger
      language plpgsql
      security definer
      set search_path = public
      as $q$
      begin
        if auth.uid() is not null and not public.is_admin() then
          if tg_op = 'INSERT' then
            if new.user_id is distinct from auth.uid()
               or coalesce(new.target, '') <> 'member' then
              raise exception 'only admins can send notifications to others';
            end if;
          elsif tg_op = 'UPDATE' then
            new.user_id := old.user_id;
            new.target  := old.target;
            new.title   := old.title;
            new.body    := old.body;
            new.link    := old.link;
          end if;
        end if;
        return new;
      end;
      $q$
    $f$;
    execute 'drop trigger if exists trg_notifications_guard_write
             on public.notifications';
    execute 'create trigger trg_notifications_guard_write
             before insert or update on public.notifications
             for each row execute function public.guard_notification_write()';

    if not exists (select 1 from pg_constraint
                    where conname = 'notifications_bounds') then
      execute 'alter table public.notifications
               add constraint notifications_bounds
               check (char_length(coalesce(title, '''')) between 1 and 100
                  and char_length(coalesce(body, '''')) <= 1000
                  and char_length(coalesce(target, '''')) <= 20
                  and (link is null or link = ''''
                       or link ~ ''^(index|genres|actors|mypage|register|admin|edit-profile|edit-account)\.html(#.*)?$'')
               ) not valid';
    end if;
  end if;

  if to_regclass('public.tastes') is not null
     and not exists (select 1 from pg_constraint
                     where conname = 'tastes_size_bound') then
    execute 'alter table public.tastes
             add constraint tastes_size_bound
             check (pg_column_size(genres) <= 20000
                and pg_column_size(works) <= 20000
                and pg_column_size(actors) <= 20000) not valid';
  end if;
end $$;

notify pgrst, 'reload schema';

-- ------------------------------------------------------------
-- 12. 배우 사진·공연 포스터 형식 제한 (2026-12-14 추가)
--     회원·제작사 입력 이미지가 SVG(data:image/svg+xml, 스크립트 포함 가능)
--     나 javascript: 주소로 저장돼 공개 페이지에 실리는 것을 서버에서도
--     막습니다. 화면(app.js safeImageSrc)과 같은 허용 목록입니다:
--     data:image/(jpeg|png|webp|gif) 또는 https 주소 또는 assets/ 경로.
--     기존 행은 건드리지 않는 not valid 제약입니다.
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('public.actor_applications') is not null
     and not exists (select 1 from pg_constraint
                     where conname = 'actor_applications_photo_format') then
    execute 'alter table public.actor_applications
             add constraint actor_applications_photo_format
             check (photo is null or photo = ''''
                or photo ~ ''^data:image/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$''
                or photo ~ ''^https://[^[:space:]"]+$''
                or photo ~ ''^assets/[A-Za-z0-9._~%/-]+$''
             ) not valid';
  end if;

  if to_regclass('public.show_applications') is not null
     and not exists (select 1 from pg_constraint
                     where conname = 'show_applications_poster_format') then
    execute 'alter table public.show_applications
             add constraint show_applications_poster_format
             check (poster is null or poster = ''''
                or poster ~ ''^data:image/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$''
                or poster ~ ''^https://[^[:space:]"]+$''
                or poster ~ ''^assets/[A-Za-z0-9._~%/-]+$''
             ) not valid';
  end if;
end $$;

notify pgrst, 'reload schema';

-- ------------------------------------------------------------
-- 13. 댓글 도배 방지 (2026-12-14 추가)
--     같은 회원이 10초 안에 댓글을 연달아 달거나, 60초 안에 같은
--     내용을 다시 다는 것을 서버에서도 막습니다. 화면(app.js
--     댓글 쿨다운)과 같은 기준이며, 화면을 우회한 직접 요청도
--     여기서 걸립니다.
-- ------------------------------------------------------------
create or replace function public.sceneup_comment_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is not null and exists (
    select 1 from public.comments c
    where c.user_id = new.user_id
      and c.created_at > now() - interval '10 seconds'
  ) then
    raise exception 'comment_rate_limited' using errcode = 'P0001';
  end if;
  if new.user_id is not null and exists (
    select 1 from public.comments c
    where c.user_id = new.user_id
      and c.body = new.body
      and c.created_at > now() - interval '60 seconds'
  ) then
    raise exception 'comment_duplicate' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

do $$
begin
  if to_regclass('public.comments') is not null then
    execute 'drop trigger if exists comments_rate_limit on public.comments';
    execute 'create trigger comments_rate_limit
             before insert on public.comments
             for each row execute function public.sceneup_comment_rate_limit()';
  end if;
end $$;

notify pgrst, 'reload schema';

-- ------------------------------------------------------------
-- 14. 후기·문의 도배 방지 (2026-12-14 추가)
--     화면(app.js 후기 15초·문의 30초 쿨다운, 같은 내용 10분
--     중복 차단)과 같은 기준을 서버에서도 적용합니다. 화면을
--     우회한 직접 API 요청으로 후기 포인트·쿠폰을 반복 수령하거나
--     관리자 문의함을 채우는 것을 막습니다.
--     비회원 문의는 연락처(contact)가 같은 경우에만 중복으로 봅니다.
-- ------------------------------------------------------------
create or replace function public.sceneup_review_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is not null and exists (
    select 1 from public.reviews r
    where r.user_id = new.user_id
      and r.created_at > now() - interval '15 seconds'
  ) then
    raise exception 'review_rate_limited' using errcode = 'P0001';
  end if;
  if new.user_id is not null and exists (
    select 1 from public.reviews r
    where r.user_id = new.user_id
      and r.work_id = new.work_id
      and coalesce(r.content, '') = coalesce(new.content, '')
      and r.created_at > now() - interval '10 minutes'
  ) then
    raise exception 'review_duplicate' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function public.sceneup_inquiry_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is not null and exists (
    select 1 from public.inquiries i
    where i.user_id = new.user_id
      and i.created_at > now() - interval '30 seconds'
  ) then
    raise exception 'inquiry_rate_limited' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.inquiries i
    where i.title = new.title
      and i.body = new.body
      and i.created_at > now() - interval '10 minutes'
      and ((new.user_id is not null and i.user_id = new.user_id)
        or (new.user_id is null and coalesce(new.contact, '') <> ''
            and i.contact = new.contact))
  ) then
    raise exception 'inquiry_duplicate' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

do $$
begin
  if to_regclass('public.reviews') is not null then
    execute 'drop trigger if exists reviews_rate_limit on public.reviews';
    execute 'create trigger reviews_rate_limit
             before insert on public.reviews
             for each row execute function public.sceneup_review_rate_limit()';
  end if;
  if to_regclass('public.inquiries') is not null then
    execute 'drop trigger if exists inquiries_rate_limit on public.inquiries';
    execute 'create trigger inquiries_rate_limit
             before insert on public.inquiries
             for each row execute function public.sceneup_inquiry_rate_limit()';
  end if;
end $$;


-- ------------------------------------------------------------
-- 15. 배우·공연·본인확인 신청 도배 방지 (2026-12-14 추가)
--     신청 3종(actor_applications·show_applications·actor_claims)은
--     관리자 검토를 거치므로, 화면을 우회한 직접 API 요청으로
--     검토함을 채우거나 같은 신청을 쌓지 못하게 막습니다.
--     같은 회원이 10분에 5건을 넘겨 신청하거나, 검토 대기(pending)
--     중인 같은 대상(이름·제목·배우)을 다시 신청하면 거부합니다.
--     관리자가 직접 넣는 승인 데이터는 제한하지 않습니다.
-- ------------------------------------------------------------
create or replace function public.sceneup_application_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent_count int;
  duplicate_pending boolean;
begin
  if new.user_id is null or public.is_admin() then
    return new;
  end if;
  if tg_table_name = 'actor_applications' then
    select count(*) into recent_count from public.actor_applications a
     where a.user_id = new.user_id
       and a.created_at > now() - interval '10 minutes';
    duplicate_pending := coalesce(new.status, 'pending') = 'pending' and exists (
      select 1 from public.actor_applications a
       where a.user_id = new.user_id
         and a.status = 'pending'
         and a.name = new.name);
  elsif tg_table_name = 'show_applications' then
    select count(*) into recent_count from public.show_applications a
     where a.user_id = new.user_id
       and a.created_at > now() - interval '10 minutes';
    duplicate_pending := coalesce(new.status, 'pending') = 'pending' and exists (
      select 1 from public.show_applications a
       where a.user_id = new.user_id
         and a.status = 'pending'
         and a.title = new.title);
  else
    select count(*) into recent_count from public.actor_claims a
     where a.user_id = new.user_id
       and a.created_at > now() - interval '10 minutes';
    duplicate_pending := coalesce(new.status, 'pending') = 'pending' and exists (
      select 1 from public.actor_claims a
       where a.user_id = new.user_id
         and a.status = 'pending'
         and a.actor_key = new.actor_key);
  end if;
  if recent_count >= 5 then
    raise exception 'application_rate_limited' using errcode = 'P0001';
  end if;
  if duplicate_pending then
    raise exception 'application_duplicate_pending' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['actor_applications', 'show_applications', 'actor_claims'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists %I_rate_limit on public.%I', t, t);
      execute format('create trigger %I_rate_limit
                      before insert on public.%I
                      for each row execute function public.sceneup_application_rate_limit()', t, t);
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------
-- 16. AI 질문 로그 서버 측 마스킹 (2026-12-14 추가)
--     클라이언트 마스킹을 우회해 RPC를 직접 불러도, 저장 직전에
--     이메일·전화·주민번호·생년월일·카드/계좌 숫자 묶음·비밀번호 값·
--     상세 주소를 서버가 다시 가립니다. page_path의 쿼리스트링도
--     잘라 토큰·코드가 남지 않게 합니다.
--     (ai_question_logs가 아직 없으면 트리거만 건너뜁니다.)
-- ------------------------------------------------------------
create or replace function public.sceneup_mask_ai_text(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(
    regexp_replace(coalesce(p_text, ''),
      '(비밀번호|패스워드|password|인증번호|otp)\s*(는|은|:|=)?\s*\S+', '\1 [가림]', 'gi'),
      '\d{6}\s*-\s*[1-4]\d{6}', '[가림]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[가림]', 'g'),
      '(https?://[^\s?]+)\?[^\s]*', '\1?[가림]', 'g'),
      '(01[016789]|02|0[3-9]\d)[-. ]?\d{3,4}[-. ]?\d{4}', '[가림]', 'g'),
      '(19\d{2}|200\d|201[0-5])\s*[-./]\s*(0?[1-9]|1[0-2])\s*[-./]\s*(0?[1-9]|[12]\d|3[01])', '[가림]', 'g'),
      '(19\d{2}|200\d|201[0-5])년\s*\d{1,2}월\s*\d{1,2}일', '[가림]', 'g'),
      '(\d{3,6}-\d{2,6}-\d{2,6}|\d{2,6}-\d{3,6}-\d{2,6}|\d{2,6}-\d{2,6}-\d{3,6})(-\d{2,6})*', '[가림]', 'g'),
      '[가-힣]+(로|길)\s*\d+(-\d+)?', '[가림]', 'g'),
      '\d+동\s*\d+호', '[가림]', 'g'),
      '(내 이름은|제 이름은)\s*[가-힣]{2,4}', '\1 [가림]', 'g'),
      '\d{6,}', '[가림]', 'g')
$$;

create or replace function public.sceneup_ai_log_mask()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.question := left(public.sceneup_mask_ai_text(new.question), 300);
  new.answer_preview := left(public.sceneup_mask_ai_text(new.answer_preview), 300);
  new.page_path := left(split_part(coalesce(new.page_path, '/'), '?', 1), 200);
  return new;
end;
$$;

do $$
begin
  if to_regclass('public.ai_question_logs') is not null then
    execute 'drop trigger if exists ai_question_logs_mask on public.ai_question_logs';
    execute 'create trigger ai_question_logs_mask
             before insert on public.ai_question_logs
             for each row execute function public.sceneup_ai_log_mask()';
  end if;
end $$;

notify pgrst, 'reload schema';

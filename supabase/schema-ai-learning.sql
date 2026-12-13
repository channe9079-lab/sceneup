-- 씬업 AI 자기학습 루프 (2026-12-14)
-- 실제 사용자 질문·답변 일부·도움 여부 피드백을 수집해,
-- 못 답한 질문과 "아쉬워요" 피드백을 AI 강화 작업의 우선 학습 큐로 씁니다.
-- 개인정보 최소화: 클라이언트에서 이메일·전화번호·긴 숫자 등을 [가림] 처리한 뒤
-- 전송하고, 회원 계정과 연결하지 않으며, 무작위 세션 ID만 저장합니다.
-- 조회는 최종 관리자만, 학습 큐 접근은 토큰(해시만 저장) 검증 함수로만 가능합니다.
-- Supabase SQL Editor에서 이 파일을 실행하세요.

create extension if not exists pgcrypto;

create table if not exists public.ai_question_logs (
  id uuid primary key,
  session_id text not null check (char_length(session_id) between 8 and 80),
  question text not null check (char_length(question) <= 300),
  answer_preview text not null default '' check (char_length(answer_preview) <= 300),
  answered boolean not null default false,
  card_count integer not null default 0 check (card_count >= 0),
  feedback smallint check (feedback in (-1, 1)),
  page_path text not null default '/' check (char_length(page_path) <= 200),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists ai_question_logs_created_idx
  on public.ai_question_logs (created_at desc);
create index if not exists ai_question_logs_queue_idx
  on public.ai_question_logs (reviewed_at, answered, created_at desc);
create index if not exists ai_question_logs_session_idx
  on public.ai_question_logs (session_id, created_at desc);

alter table public.ai_question_logs enable row level security;

-- 조회는 최종 관리자만. 직접 insert/update/delete 정책은 만들지 않습니다.
-- 기록·피드백·학습 큐는 아래 security definer 함수로만 오갑니다.
drop policy if exists "ai logs select super admin" on public.ai_question_logs;
create policy "ai logs select super admin"
  on public.ai_question_logs for select
  to authenticated
  using (public.is_super_admin());

revoke all on public.ai_question_logs from anon, authenticated;
grant select on public.ai_question_logs to authenticated;

-- 질문·답변 기록: 길이 검증 + 같은 세션 1분 20건 초과 시 무시(도배 방지)
create or replace function public.log_ai_question(
  p_id uuid,
  p_session_id text,
  p_question text,
  p_answer_preview text,
  p_answered boolean,
  p_card_count integer,
  p_page_path text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_id is null
     or p_session_id is null
     or char_length(p_session_id) < 8
     or char_length(p_session_id) > 80
     or p_question is null
     or char_length(btrim(p_question)) = 0 then
    return;
  end if;
  if (select count(*) from public.ai_question_logs
      where session_id = p_session_id
        and created_at > now() - interval '1 minute') >= 20 then
    return;
  end if;
  insert into public.ai_question_logs
    (id, session_id, question, answer_preview, answered, card_count, page_path)
  values
    (p_id,
     p_session_id,
     left(btrim(p_question), 300),
     left(coalesce(p_answer_preview, ''), 300),
     coalesce(p_answered, false),
     least(greatest(coalesce(p_card_count, 0), 0), 50),
     left(coalesce(nullif(p_page_path, ''), '/'), 200))
  on conflict (id) do nothing;
end;
$$;

-- 도움 여부 피드백: 기록한 세션 본인만 갱신할 수 있습니다.
create or replace function public.ai_question_feedback(
  p_id uuid,
  p_session_id text,
  p_feedback smallint
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_id is null or p_session_id is null or p_feedback not in (-1, 1) then
    return;
  end if;
  update public.ai_question_logs
     set feedback = p_feedback
   where id = p_id
     and session_id = p_session_id;
end;
$$;

-- 학습 큐: 토큰 해시가 맞을 때만 미검토 질문을 돌려줍니다.
-- 못 답한 질문(answered=false)과 아쉬워요(feedback=-1)를 먼저, 그다음 최신순.
create or replace function public.ai_learning_queue(
  p_token text,
  p_limit integer default 50
)
returns table (
  id uuid,
  question text,
  answer_preview text,
  answered boolean,
  feedback smallint,
  card_count integer,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
       <> '94c967fccc3c6fa2ec040fc0c94eb04048b4a7c096876f41bea3500c15a93e3d' then
    return;
  end if;
  return query
    select l.id, l.question, l.answer_preview, l.answered,
           l.feedback, l.card_count, l.created_at
      from public.ai_question_logs l
     where l.reviewed_at is null
     order by (l.answered = false or l.feedback = -1) desc,
              l.created_at desc
     limit least(greatest(coalesce(p_limit, 50), 1), 100);
end;
$$;

-- 학습 완료 표시: 검토한 질문들을 큐에서 내립니다.
create or replace function public.ai_learning_mark_reviewed(
  p_token text,
  p_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count integer;
begin
  if encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
       <> '94c967fccc3c6fa2ec040fc0c94eb04048b4a7c096876f41bea3500c15a93e3d' then
    return 0;
  end if;
  update public.ai_question_logs
     set reviewed_at = now()
   where id = any(coalesce(p_ids, '{}'::uuid[]))
     and reviewed_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- 수집 현황 통계 (토큰 검증 후에만)
create or replace function public.ai_question_stats(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_stats jsonb;
begin
  if encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
       <> '94c967fccc3c6fa2ec040fc0c94eb04048b4a7c096876f41bea3500c15a93e3d' then
    return null;
  end if;
  select jsonb_build_object(
           'total', count(*),
           'unreviewed', count(*) filter (where reviewed_at is null),
           'unanswered', count(*) filter (where answered = false),
           'negative_feedback', count(*) filter (where feedback = -1),
           'positive_feedback', count(*) filter (where feedback = 1)
         )
    into v_stats
    from public.ai_question_logs;
  return v_stats;
end;
$$;

-- 오래된 로그 정리: 검토 완료 후 180일 지난 로그 삭제 (개인정보처리방침 보관 기간)
create or replace function public.ai_learning_cleanup(p_token text)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count integer;
begin
  if encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
       <> '94c967fccc3c6fa2ec040fc0c94eb04048b4a7c096876f41bea3500c15a93e3d' then
    return 0;
  end if;
  delete from public.ai_question_logs
   where reviewed_at is not null
     and created_at < now() - interval '180 days';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.log_ai_question(uuid, text, text, text, boolean, integer, text) from public;
revoke all on function public.ai_question_feedback(uuid, text, smallint) from public;
revoke all on function public.ai_learning_queue(text, integer) from public;
revoke all on function public.ai_learning_mark_reviewed(text, uuid[]) from public;
revoke all on function public.ai_question_stats(text) from public;
revoke all on function public.ai_learning_cleanup(text) from public;
grant execute on function public.log_ai_question(uuid, text, text, text, boolean, integer, text) to anon, authenticated;
grant execute on function public.ai_question_feedback(uuid, text, smallint) to anon, authenticated;
grant execute on function public.ai_learning_queue(text, integer) to anon, authenticated;
grant execute on function public.ai_learning_mark_reviewed(text, uuid[]) to anon, authenticated;
grant execute on function public.ai_question_stats(text) to anon, authenticated;
grant execute on function public.ai_learning_cleanup(text) to anon, authenticated;

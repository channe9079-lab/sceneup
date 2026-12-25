/* 씬업 Supabase 연동 레이어
 * - Supabase JS v2 CDN(@supabase/supabase-js@2)이 로드된 경우에만 클라이언트를 만듭니다.
 * - CDN 로드 실패/오프라인이면 window.SceneUpDB.available === false 로 두고,
 *   app.js가 기존 localStorage 동작으로 폴백합니다.
 * - anon key는 공개용 키입니다. 실제 접근 제어는 DB의 RLS 정책이 담당합니다.
 */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://xtnrcqnwgnboobfvvghw.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0bnJjcW53Z25ib29iZnZ2Z2h3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMzkwMzYsImV4cCI6MjExMjcxNTAzNn0.eHcJ6gXqZxhRPUq1CizQagjiN2wecltBWXFPI6mvKY8';

  var client = null;
  try {
    if (window.supabase && typeof window.supabase.createClient === 'function'
        && SUPABASE_URL.indexOf('http') === 0 && SUPABASE_ANON_KEY.length > 20) {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }
  } catch (e) {
    client = null;
  }

  function isOfflineError(error) {
    if (!error) return false;
    var msg = String(error.message || error || '').toLowerCase();
    return !error.status && (msg.indexOf('fetch') >= 0 || msg.indexOf('network') >= 0
      || msg.indexOf('failed to') >= 0 || msg.indexOf('load failed') >= 0);
  }

  function warn(scope, error) {
    if (error && window.console) console.warn('[SceneUpDB] ' + scope, error.message || error);
  }

  // 조회: 실패하면 null (호출 쪽에서 localStorage 폴백)
  function selectRows(build, scope) {
    if (!client) return Promise.resolve(null);
    return Promise.resolve(build(client)).then(function (res) {
      if (res.error) { warn(scope, res.error); return null; }
      return res.data || [];
    }).catch(function (e) { warn(scope, e); return null; });
  }
  function selectOne(build, scope) {
    return selectRows(build, scope).then(function (rows) {
      return rows && rows.length ? rows[0] : null;
    });
  }
  // 삽입: returning 행을 돌려받되, RLS 때문에 returning만 막히면 returning 없이 재시도
  function insertRow(table, row, scope, returning, returningColumns) {
    if (!client) return Promise.resolve(null);
    var q = client.from(table).insert(row);
    if (returning === false) {
      return Promise.resolve(q).then(function (res) {
        if (res.error) { warn(scope, res.error); return null; }
        return row;
      }).catch(function (e) { warn(scope, e); return null; });
    }
    // returning 컬럼을 안 넘긴 호출도 전체 행을 받지 않게 id만 기본값으로 둡니다.
    return Promise.resolve(q.select(returningColumns || 'id').single()).then(function (res) {
      if (!res.error) return res.data;
      if (res.error.code === '42501' || res.error.status === 401 || res.error.status === 403) {
        return insertRow(table, row, scope, false);
      }
      warn(scope, res.error);
      return null;
    }).catch(function (e) { warn(scope, e); return null; });
  }
  function updateRows(table, patch, column, value, scope) {
    if (!client) return Promise.resolve(false);
    return Promise.resolve(client.from(table).update(patch).eq(column, value)).then(function (res) {
      if (res.error) { warn(scope, res.error); return false; }
      return true;
    }).catch(function (e) { warn(scope, e); return false; });
  }
  function deleteRows(table, column, value, scope) {
    if (!client) return Promise.resolve(false);
    return Promise.resolve(client.from(table).delete().eq(column, value)).then(function (res) {
      if (res.error) { warn(scope, res.error); return false; }
      return true;
    }).catch(function (e) { warn(scope, e); return false; });
  }

  var SceneUpDB = {
    client: client,
    available: !!client,
    url: SUPABASE_URL,
    currentUserId: null,
    isOfflineError: isOfflineError,

    /* ---------- 인증 ---------- */
    signUp: function (email, password, metadata, options) {
      if (!client) return Promise.resolve({ user: null, session: null, error: new Error('offline'), offline: true });
      return client.auth.signUp({
        email: email,
        password: password,
        options: { data: metadata || {}, emailRedirectTo: options && options.emailRedirectTo }
      }).then(function (res) {
        if (res.error) return { user: null, session: null, error: res.error, offline: isOfflineError(res.error) };
        var user = res.data && res.data.user;
        var session = res.data && res.data.session;
        if (session && user) SceneUpDB.currentUserId = user.id;
        return { user: user || null, session: session || null, error: null, offline: false };
      }).catch(function (e) {
        return { user: null, session: null, error: e, offline: true };
      });
    },
    // 이메일 인증 메일 재발송 (가입 인증용)
    resendVerification: function (email, emailRedirectTo) {
      if (!client) return Promise.resolve({ ok: false, message: 'offline' });
      return client.auth.resend({
        type: 'signup', email: email,
        options: { emailRedirectTo: emailRedirectTo }
      }).then(function (res) {
        if (res.error) return { ok: false, message: res.error.message || 'resend failed' };
        return { ok: true };
      }).catch(function (e) { return { ok: false, message: (e && e.message) || 'resend failed' }; });
    },
    // 가입 인증번호 확인: Confirm signup 메일 템플릿의 {{ .Token }} 6자리 코드.
    // 성공하면 이메일이 확인되고 세션이 생깁니다.
    verifySignupOtp: function (email, token) {
      if (!client) return Promise.resolve({ user: null, session: null, error: new Error('offline'), offline: true });
      var cleanEmail = String(email || '').trim().toLowerCase();
      var cleanToken = String(token || '').replace(/\D/g, '');
      var attempt = function (type) {
        return client.auth.verifyOtp({ email: cleanEmail, token: cleanToken, type: type })
          .then(function (res) {
            if (res.error) return { user: null, session: null, error: res.error, offline: isOfflineError(res.error) };
            var user = res.data && res.data.user;
            var session = res.data && res.data.session;
            if (session && user) SceneUpDB.currentUserId = user.id;
            return { user: user || null, session: session || null, error: null, offline: false };
          }).catch(function (e) {
            return { user: null, session: null, error: e, offline: true };
          });
      };
      return attempt('signup').then(function (result) {
        if (!result.error || result.offline) return result;
        var msg = String(result.error.message || '');
        // 서버 버전에 따라 가입 확인 토큰을 type 'email'로만 받는 경우가 있어,
        // 번호 불일치·만료로 실패하면 같은 번호로 한 번만 다시 확인합니다.
        // (연결 오류·시도 제한은 재시도하지 않습니다)
        if (/rate|too many/i.test(msg)) return result;
        if (!/invalid|expired|token|otp/i.test(msg)) return result;
        return attempt('email').then(function (retry) {
          return retry.error ? result : retry;
        });
      });
    },
    signIn: function (email, password) {
      if (!client) return Promise.resolve({ user: null, session: null, error: new Error('offline'), offline: true });
      return client.auth.signInWithPassword({ email: email, password: password }).then(function (res) {
        if (res.error) return { user: null, session: null, error: res.error, offline: isOfflineError(res.error) };
        var user = res.data && res.data.user;
        if (user) SceneUpDB.currentUserId = user.id;
        return { user: user || null, session: (res.data && res.data.session) || null, error: null, offline: false };
      }).catch(function (e) {
        return { user: null, session: null, error: e, offline: true };
      });
    },
    signOut: function () {
      SceneUpDB.currentUserId = null;
      // CDN 로드 실패로 클라이언트가 없거나 로그아웃 요청이 오프라인으로
      // 실패하면 localStorage의 Supabase 세션 토큰(sb-…-auth-token)이
      // 그대로 남아, 공용 기기에서 토큰 원문이 노출되고 다음 접속 때
      // 로그아웃한 계정 세션이 되살아날 수 있습니다. 성공·실패와
      // 상관없이 토큰과 PKCE 검증값 키를 직접 지웁니다.
      var purgeStoredAuthTokens = function () {
        try {
          var stale = [];
          for (var i = 0; i < window.localStorage.length; i++) {
            var key = window.localStorage.key(i);
            if (key && /^sb-[a-z0-9-]+-auth-token(?:-code-verifier)?$/i.test(key)) stale.push(key);
          }
          stale.forEach(function (key) { window.localStorage.removeItem(key); });
        } catch (e) { /* 저장소 접근 불가 환경에서는 조용히 넘어갑니다 */ }
      };
      if (!client) { purgeStoredAuthTokens(); return Promise.resolve(true); }
      return client.auth.signOut()
        .then(function () { purgeStoredAuthTokens(); return true; })
        .catch(function () { purgeStoredAuthTokens(); return false; });
    },
    getSessionUser: function () {
      if (!client) return Promise.resolve(null);
      return client.auth.getSession().then(function (res) {
        var user = res && res.data && res.data.session && res.data.session.user;
        SceneUpDB.currentUserId = user ? user.id : null;
        return user || null;
      }).catch(function () { return null; });
    },
    onAuthChange: function (cb) {
      if (!client || typeof cb !== 'function') return null;
      var sub = client.auth.onAuthStateChange(function (event, session) {
        var user = session && session.user;
        SceneUpDB.currentUserId = user ? user.id : null;
        try { cb(event, session || null, user || null); } catch (e) { warn('onAuthChange', e); }
      });
      return sub && sub.data && sub.data.subscription;
    },
    // 비밀번호 찾기: 가입한 이메일로 재설정 인증번호 메일을 보냅니다.
    // 기존 비밀번호는 어디에도 평문으로 없어 알려줄 수 없고, 인증 후 새 비밀번호를 정합니다.
    // 메일 템플릿(Reset password)에 {{ .Token }}이 있어야 6자리 번호가 표시됩니다.
    sendPasswordReset: function (email, redirectTo) {
      if (!client) return Promise.resolve({ ok: false, message: 'offline', offline: true });
      return client.auth.resetPasswordForEmail(email, { redirectTo: redirectTo })
        .then(function (res) {
          if (res.error) return { ok: false, message: res.error.message || 'reset failed', offline: isOfflineError(res.error) };
          return { ok: true };
        }).catch(function (e) { return { ok: false, message: (e && e.message) || 'reset failed', offline: true }; });
    },
    // 비밀번호 재설정 인증번호 확인: 성공하면 세션이 생겨 새 비밀번호를 설정할 수 있습니다.
    verifyRecoveryOtp: function (email, token) {
      if (!client) return Promise.resolve({ user: null, session: null, error: new Error('offline'), offline: true });
      return client.auth.verifyOtp({ email: email, token: token, type: 'recovery' })
        .then(function (res) {
          if (res.error) return { user: null, session: null, error: res.error, offline: isOfflineError(res.error) };
          var user = res.data && res.data.user;
          var session = res.data && res.data.session;
          if (session && user) SceneUpDB.currentUserId = user.id;
          return { user: user || null, session: session || null, error: null, offline: false };
        }).catch(function (e) {
          return { user: null, session: null, error: e, offline: true };
        });
    },
    updatePassword: function (password) {
      if (!client) return Promise.resolve(false);
      return client.auth.updateUser({ password: password }).then(function (res) {
        if (res.error) { warn('updatePassword', res.error); return false; }
        return true;
      }).catch(function (e) { warn('updatePassword', e); return false; });
    },

    /* ---------- 프로필 ---------- */
    // 본인 프로필도 화면·동기화에 쓰는 컬럼만 받습니다. 전체 컬럼 조회면
    // 앞으로 profiles에 민감 컬럼이 추가될 때 그대로 브라우저로
    // 내려오고, 아바타 data URL 같은 큰 값도 매 로그인마다 받습니다.
    fetchProfile: function (userId) {
      return selectOne(function (c) {
        return c.from('profiles').select(
          'id,email,name,nickname,birthdate,gender,phone,region,interests,'
          + 'marketing_agree,role,member_type,company_name,company_contact_name,'
          + 'company_phone,company_email,company_website,company_intro,'
          + 'producer_status,producer_reject_reason,producer_reviewed_at,'
          + 'claimed_actor_id,claimed_actor_name,actor_claim_status,'
          + 'points,coupons,created_at')
          .eq('id', userId).limit(1);
      }, 'fetchProfile');
    },
    // 알림 수신자 지정 등 id만 필요한 조회입니다. 이름·연락처 등
    // 다른 개인정보 컬럼은 받지 않습니다.
    findProfileByEmail: function (email) {
      return selectOne(function (c) {
        return c.from('profiles').select('id').eq('email', email).limit(1);
      }, 'findProfileByEmail');
    },
    upsertProfile: function (row) {
      if (!client) return Promise.resolve(null);
      return Promise.resolve(client.from('profiles').upsert(row, { onConflict: 'id' })
        .select('id,email,name,nickname,birthdate,gender,phone,region,interests,marketing_agree,role,member_type,company_name,company_contact_name,company_phone,company_email,company_website,company_intro,producer_status,producer_reject_reason,producer_reviewed_at,claimed_actor_id,claimed_actor_name,actor_claim_status,points,coupons,created_at')
        .single())
        .then(function (res) {
          if (res.error) { warn('upsertProfile', res.error); return null; }
          return res.data;
        }).catch(function (e) { warn('upsertProfile', e); return null; });
    },
    updateProfile: function (userId, patch) {
      return updateRows('profiles', patch, 'id', userId, 'updateProfile');
    },
    // 실패 사유까지 돌려주는 프로필 수정. 닉네임 중복처럼 사용자에게
    // 이유를 알려야 하는 곳에서 씁니다. duplicate=true면 닉네임 중복입니다.
    updateProfileResult: function (userId, patch) {
      if (!client) return Promise.resolve({ ok: false, duplicate: false, offline: true });
      return Promise.resolve(client.from('profiles').update(patch).eq('id', userId))
        .then(function (res) {
          if (!res.error) return { ok: true, duplicate: false, offline: false };
          warn('updateProfileResult', res.error);
          var msg = String(res.error.message || '');
          return {
            ok: false,
            duplicate: res.error.code === '23505' || msg.indexOf('nickname_taken') >= 0,
            offline: isOfflineError(res.error)
          };
        }).catch(function (e) {
          warn('updateProfileResult', e);
          return { ok: false, duplicate: false, offline: true };
        });
    },
    // 닉네임 사용 가능 여부만 확인합니다(다른 회원 정보는 받지 않음).
    // schema-nickname-unique-20261214.sql 실행 전이면 available=null(확인 불가)로
    // 돌려줘, 호출 쪽이 가입·저장을 막지 않고 서버 트리거에 맡깁니다.
    nicknameAvailable: function (nickname) {
      if (!client) return Promise.resolve({ available: null, offline: true });
      return Promise.resolve(client.rpc('nickname_available', { p_nickname: nickname }))
        .then(function (res) {
          if (res.error) {
            warn('nicknameAvailable', res.error);
            return { available: null, offline: isOfflineError(res.error) };
          }
          return { available: res.data === true, offline: false };
        }).catch(function (e) {
          warn('nicknameAvailable', e);
          return { available: null, offline: true };
        });
    },
    deleteProfile: function (userId) {
      return deleteRows('profiles', 'id', userId, 'deleteProfile');
    },
    // 회원 탈퇴: 로그인 계정(auth.users)까지 서버에서 삭제합니다.
    // supabase/schema-security-20261213.sql 실행 후 동작하며,
    // 미실행이면 false를 돌려줘 호출 쪽이 프로필 삭제로 폴백합니다.
    deleteMyAccount: function () {
      if (!client) return Promise.resolve(false);
      return Promise.resolve(client.rpc('delete_my_account')).then(function (res) {
        if (res.error) { warn('deleteMyAccount', res.error); return false; }
        SceneUpDB.currentUserId = null;
        return true;
      }).catch(function (e) { warn('deleteMyAccount', e); return false; });
    },
    // 관리자 회원 목록용: 화면에 쓰는 컬럼만 받습니다.
    // 포인트·쿠폰 등 쓰지 않는 개인정보는 제외합니다.
    listProfiles: function () {
      return selectRows(function (c) {
        return c.from('profiles').select(
          'id,email,name,nickname,birthdate,gender,phone,region,interests,'
          + 'marketing_agree,role,member_type,company_name,company_contact_name,'
          + 'company_phone,company_email,company_website,company_intro,'
          + 'producer_status,producer_reject_reason,producer_reviewed_at,'
          + 'claimed_actor_id,claimed_actor_name,actor_claim_status,created_at');
      }, 'listProfiles');
    },

    /* ---------- 배우 등록 신청 ---------- */
    listApprovedActors: function () {
      return selectRows(function (c) {
        // 공개 배우 프로필만 조회합니다. 소유자 이메일·회원 id·반려 사유는 제외합니다.
        return c.from('actor_applications')
          .select('id,name,actor_type,school,department,grade,gender,birthdate,agency,fields,education,debut,body,intro,works,photo,status,created_at')
          .eq('status', 'approved')
          .order('created_at', { ascending: false });
      }, 'listApprovedActors');
    },
    // 본인·관리자 전체 조회(소유자 이메일·반려 사유 포함)는 RPC로만 합니다.
    // RPC가 실패하면 전체 컬럼 직접 조회로 폴백하지 않습니다.
    // (폴백이 있으면 권한 설정이 느슨해지는 순간 남의 연락처까지
    //  한 번에 받아오는 경로가 됩니다. 실패 시 null로 닫습니다.)
    listMyApplications: function (userId) {
      if (!client) return Promise.resolve(null);
      return Promise.resolve(client.rpc('my_actor_applications')).then(function (res) {
        if (res.error) { warn('listMyApplications', res.error); return null; }
        return res.data || [];
      }).catch(function () { return null; });
    },
    listAllApplications: function () {
      if (!client) return Promise.resolve(null);
      return Promise.resolve(client.rpc('admin_actor_applications')).then(function (res) {
        if (res.error) { warn('listAllApplications', res.error); return null; }
        return res.data || [];
      }).catch(function () { return null; });
    },
    insertApplication: function (row) {
      if (!client) return Promise.resolve(null);
      // returning은 공개 컬럼만 받습니다(전체 컬럼 returning은 권한에서 막힘).
      return Promise.resolve(client.from('actor_applications').insert(row)
        .select('id,name,actor_type,school,department,grade,gender,birthdate,agency,fields,education,debut,body,intro,works,photo,status,created_at')
        .single()).then(function (res) {
        if (!res.error) return res.data;
        if (res.error.code === '42501' || res.error.status === 401 || res.error.status === 403) {
          return insertRow('actor_applications', row, 'insertApplication', false)
            .then(function (saved) { return saved ? row : null; });
        }
        warn('insertApplication', res.error);
        return null;
      }).catch(function (e) { warn('insertApplication', e); return null; });
    },
    updateApplication: function (id, patch) {
      return updateRows('actor_applications', patch, 'id', id, 'updateApplication');
    },
    deleteApplication: function (id) {
      return deleteRows('actor_applications', 'id', id, 'deleteApplication');
    },

    /* ---------- 찜 / 최애 ---------- */
    listFavorites: function (userId) {
      return selectRows(function (c) {
        return c.from('favorites').select('kind,target_id').eq('user_id', userId);
      }, 'listFavorites');
    },
    addFavorite: function (userId, kind, targetId) {
      if (!client) return Promise.resolve(false);
      return Promise.resolve(client.from('favorites')
        .insert({ user_id: userId, kind: kind, target_id: targetId }))
        .then(function (res) {
          // 이미 찜한 경우(중복)는 성공으로 취급
          if (res.error && res.error.code !== '23505') { warn('addFavorite', res.error); return false; }
          return true;
        }).catch(function (e) { warn('addFavorite', e); return false; });
    },
    removeFavorite: function (userId, kind, targetId) {
      if (!client) return Promise.resolve(false);
      return Promise.resolve(client.from('favorites').delete()
        .eq('user_id', userId).eq('kind', kind).eq('target_id', targetId))
        .then(function (res) {
          if (res.error) { warn('removeFavorite', res.error); return false; }
          return true;
        }).catch(function (e) { warn('removeFavorite', e); return false; });
    },

    /* ---------- 예매 / 후기 / 관람 기록 ---------- */
    listReservations: function (userId) {
      return selectRows(function (c) {
        return c.from('reservations')
          .select('id,work_id,work_title,date,qty,seat_grade,amount,status')
          .eq('user_id', userId);
      }, 'listReservations');
    },
    insertReservation: function (row) { return insertRow('reservations', row, 'insertReservation', true, 'id'); },
    updateReservation: function (id, patch) { return updateRows('reservations', patch, 'id', id, 'updateReservation'); },
    deleteReservation: function (id) { return deleteRows('reservations', 'id', id, 'deleteReservation'); },

    listReviews: function (userId) {
      return selectRows(function (c) {
        return c.from('reviews')
          .select('id,work_id,work_title,content,rating,created_at')
          .eq('user_id', userId);
      }, 'listReviews');
    },
    insertReview: function (row) { return insertRow('reviews', row, 'insertReview', true, 'id'); },
    deleteReview: function (id) { return deleteRows('reviews', 'id', id, 'deleteReview'); },

    listWatched: function (userId) {
      return selectRows(function (c) {
        return c.from('watched')
          .select('id,work_id,work_title,watched_date,venue,seat,rating,comment')
          .eq('user_id', userId);
      }, 'listWatched');
    },
    insertWatched: function (row) { return insertRow('watched', row, 'insertWatched', true, 'id'); },
    updateWatched: function (id, patch) { return updateRows('watched', patch, 'id', id, 'updateWatched'); },
    deleteWatched: function (id) { return deleteRows('watched', 'id', id, 'deleteWatched'); },

    /* ---------- 취향 ---------- */
    getTaste: function (userId) {
      return selectOne(function (c) {
        return c.from('tastes').select('genres,works,actors').eq('user_id', userId).limit(1);
      }, 'getTaste');
    },
    saveTaste: function (userId, taste) {
      if (!client) return Promise.resolve(false);
      var row = {
        user_id: userId,
        genres: taste.genres || [],
        works: taste.works || [],
        actors: taste.actors || []
      };
      return Promise.resolve(client.from('tastes').upsert(row, { onConflict: 'user_id' }))
        .then(function (res) {
          if (res.error) { warn('saveTaste', res.error); return false; }
          return true;
        }).catch(function (e) { warn('saveTaste', e); return false; });
    },

    /* ---------- 알림 ---------- */
    listMyNotifications: function (userId) {
      // userId를 PostgREST or 필터 문자열에 넣기 전에 UUID 형태만 허용합니다.
      // 쉼표·괄호 등이 섞인 값으로 다른 조건을 끼워 넣는 필터 주입을 막습니다.
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(userId || ''))) {
        return Promise.resolve(null);
      }
      return selectRows(function (c) {
        return c.from('notifications')
          .select('id,user_id,target,title,body,link,is_read,created_at')
          .or('user_id.eq.' + userId + ',target.eq.all_members,target.eq.all_actors')
          .order('created_at', { ascending: false }).limit(100);
      }, 'listMyNotifications');
    },
    listAllNotifications: function () {
      return selectRows(function (c) {
        return c.from('notifications')
          .select('id,user_id,target,title,body,link,is_read,created_at')
          .order('created_at', { ascending: false }).limit(200);
      }, 'listAllNotifications');
    },
    insertNotification: function (row) {
      // 받는 사람 기준 select 정책에 걸릴 수 있어 returning 없이 삽입
      return insertRow('notifications', row, 'insertNotification', false);
    },
    markNotificationRead: function (id) {
      return updateRows('notifications', { is_read: true }, 'id', id, 'markNotificationRead');
    },
    deleteNotification: function (id) {
      return deleteRows('notifications', 'id', id, 'deleteNotification');
    },

    /* ---------- 배우 후원 ---------- */
    // 정산 계좌 등록 여부만 확인 (계좌번호는 후원자에게 공개되지 않음)
    checkDonationAccount: function (actorKey) {
      if (!client) return Promise.resolve(null);
      return Promise.resolve(client.rpc('donation_account_registered', { p_actor_key: actorKey }))
        .then(function (res) {
          if (res.error) { warn('checkDonationAccount', res.error); return null; }
          return res.data === true;
        }).catch(function (e) { warn('checkDonationAccount', e); return null; });
    },
    // 정산 계좌 전체 번호(account_number)는 브라우저로 내려보내지 않습니다.
    // 화면에는 은행명·예금주·등록 여부만 필요하고, 끝자리는 로컬 마스킹
    // 사본에서만 보여줍니다. 전체 번호는 서버(정산 처리)에만 둡니다.
    listMyDonationAccounts: function (userId) {
      return selectRows(function (c) {
        return c.from('actor_donation_accounts').select(
          'id,actor_application_id,actor_key,owner_user_id,owner_email,'
          + 'actor_name,bank_name,account_holder,consent_public,is_active,'
          + 'created_at,updated_at')
          .eq('owner_user_id', userId)
          .order('created_at', { ascending: false });
      }, 'listMyDonationAccounts');
    },
    upsertDonationAccount: function (row) {
      if (!client) return Promise.resolve(null);
      return Promise.resolve(client.from('actor_donation_accounts')
        .upsert(row, { onConflict: 'actor_key' })
        .select('id,actor_key,created_at,updated_at').single())
        .then(function (res) {
          if (res.error) { warn('upsertDonationAccount', res.error); return null; }
          return res.data;
        }).catch(function (e) { warn('upsertDonationAccount', e); return null; });
    },
    deleteDonationAccount: function (id) {
      return deleteRows('actor_donation_accounts', 'id', id, 'deleteDonationAccount');
    },
    insertDonation: function (row) {
      // returning 행 전체를 되받지 않습니다(후원자 이메일 등 재노출 방지).
      return insertRow('donations', row, 'insertDonation', false);
    },
    // 후원 내역도 화면에 쓰는 컬럼만 받습니다. 보낸/받은 내역에서는
    // 후원자 이메일을 받지 않고(관리자 목록에서만), 받은 내역에서는
    // 후원자 회원 id도 받지 않습니다.
    listSentDonations: function (userId) {
      return selectRows(function (c) {
        return c.from('donations').select(
          'id,donor_user_id,donor_name,actor_application_id,actor_key,'
          + 'actor_name,actor_owner_user_id,amount,fee_amount,actor_amount,'
          + 'message,status,created_at,completed_at')
          .eq('donor_user_id', userId)
          .order('created_at', { ascending: false });
      }, 'listSentDonations');
    },
    listReceivedDonations: function (userId) {
      return selectRows(function (c) {
        return c.from('donations').select(
          'id,donor_name,actor_application_id,actor_key,actor_name,'
          + 'actor_owner_user_id,amount,fee_amount,actor_amount,message,'
          + 'status,created_at,completed_at')
          .eq('actor_owner_user_id', userId)
          .order('created_at', { ascending: false });
      }, 'listReceivedDonations');
    },
    listAllDonations: function () {
      return selectRows(function (c) {
        return c.from('donations').select(
          'id,donor_email,donor_name,actor_key,actor_name,amount,'
          + 'fee_amount,actor_amount,message,status,created_at,completed_at')
          .order('created_at', { ascending: false });
      }, 'listAllDonations');
    },
    updateDonation: function (id, patch) {
      return updateRows('donations', patch, 'id', id, 'updateDonation');
    }
  };

  // 세션 복원 준비 완료 신호 (app.js가 기다릴 수 있게)
  SceneUpDB.ready = client
    ? SceneUpDB.getSessionUser().then(function (user) { return !!user; }).catch(function () { return false; })
    : Promise.resolve(false);

  window.SceneUpDB = SceneUpDB;

  /* 씬업 AI 자기학습 수집 레이어 (2026-12-14)
   * - 사용자가 AI 패널에 던진 질문과 답변 일부, 도움 여부 피드백을
   *   log_ai_question / ai_question_feedback RPC로 기록합니다.
   * - 이메일·전화번호·주민번호·긴 숫자는 [가림] 처리 후 전송하고,
   *   회원 계정과 연결하지 않습니다(무작위 세션 ID만 사용).
   * - 못 답한 질문·아쉬워요 피드백은 AI 강화 작업의 우선 학습 큐가 됩니다.
   * - 수집 실패는 조용히 무시해 패널 동작을 방해하지 않습니다. */
  (function initAiLearning() {
    try {
      // 브라우저 추적 거부 신호(Global Privacy Control·Do Not Track)를
      // 켠 방문자는 질문·피드백을 수집하지 않습니다. 안내 문구도 실제
      // 동작과 같게 바꿔, 수집하지 않으면서 수집한다고 말하지 않습니다.
      var trackingOptedOut = false;
      try {
        trackingOptedOut = navigator.globalPrivacyControl === true
          || navigator.doNotTrack === '1' || window.doNotTrack === '1';
      } catch (e) { trackingOptedOut = false; }
      var NOTE_TEXT = trackingOptedOut
        ? '씬업 데이터로 찾아드려요. 추적 거부 신호가 켜져 있어 질문은 수집하지 않아요.'
        : '씬업 데이터로 찾아드려요. 질문은 개인정보를 가린 뒤 AI 개선에 활용돼요.';
      var FALLBACK_PHRASES = [
        '딱 맞는 결과를 찾지 못했', '찾지 못했어요', '찾지 못했습니다',
        '정보가 없어요', '정보가 없습니다', '모르겠어요', '모르겠습니다',
        '확인하기 어려워요', '확인하기 어렵습니다', '답하기 어려워요',
        '아직 준비 중이에요', '준비 중입니다'
      ];
      var pendingQuestions = [];
      var memorySessionId = null;

      // 세션 ID는 질문 기록마다 서버로 나가므로, 저장소에 섞인 값(이메일·
      // 초대형 문자열 등)을 그대로 보내지 않게 발급 형태(ai-+32자리
      // 16진수)만 인정하고 아니면 새로 발급해 덮어씁니다.
      function validSessionId(value) {
        return /^ai-[0-9a-f]{32}$/i.test(String(value || '')) ? String(value) : '';
      }
      function sessionId() {
        try {
          var saved = validSessionId(window.sessionStorage.getItem('sceneup-ai-session'));
          if (saved) return saved;
          var created = 'ai-' + randomId().replace(/-/g, '');
          window.sessionStorage.setItem('sceneup-ai-session', created);
          return created;
        } catch (e) {
          if (!validSessionId(memorySessionId)) {
            memorySessionId = 'ai-' + randomId().replace(/-/g, '');
          }
          return memorySessionId;
        }
      }
      function randomId() {
        try {
          if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
          }
          if (window.crypto && window.crypto.getRandomValues) {
            var bytes = new Uint8Array(16);
            window.crypto.getRandomValues(bytes);
            bytes[6] = (bytes[6] & 0x0f) | 0x40;
            bytes[8] = (bytes[8] & 0x3f) | 0x80;
            var hex = '';
            for (var i = 0; i < bytes.length; i++) {
              hex += ('0' + bytes[i].toString(16)).slice(-2);
            }
            return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-'
              + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
          }
        } catch (e) { /* 아래 폴백 사용 */ }
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
          var r = Math.random() * 16 | 0;
          return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
        });
      }
      function maskPersonal(text) {
        // 수학 볼드 숫자(𝟎𝟏𝟎)·위첨자·아래첨자·동그라미 영문(ⓣⓔⓢⓣ)·
        // 다른 나라 숫자(٠١٠)로 써도 보통 숫자·영문으로 바꿉니다. 키캡
        // 이모지 숫자(0️⃣)의 보이지 않는 표시와 결합 악센트도 떼어냅니다.
        // 커뮤니티 표시 마스킹(js/app.js normalizeMaskChars)과 같은 기준입니다.
        var digitStarts = [0x1D7CE, 0x1D7D8, 0x1D7E2, 0x1D7EC, 0x1D7F6,
          0x1FBF0, 0x0660, 0x06F0, 0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66,
          0x0BE6, 0x0C66, 0x0CE6, 0x0D66, 0x0E50, 0x0ED0, 0x0F20, 0x1040,
          0x17E0, 0x1810, 0xA900, 0xA9D0, 0xA9F0, 0xAA50, 0xABF0];
        var letterStarts = [0x1D400, 0x1D434, 0x1D468, 0x1D49C, 0x1D4D0,
          0x1D504, 0x1D538, 0x1D56C, 0x1D5A0, 0x1D5D4, 0x1D608, 0x1D63C, 0x1D670];
        var superscript = {'⁰':'0', '¹':'1', '²':'2', '³':'3', '⁴':'4',
          '⁵':'5', '⁶':'6', '⁷':'7', '⁸':'8', '⁹':'9'};
        var normalized = '';
        var chars = Array.from(String(text || ''));
        for (var ci = 0; ci < chars.length; ci++) {
          var ch = chars[ci];
          var cp = ch.codePointAt(0);
          var mapped = superscript[ch] || ch;
          for (var di = 0; di < digitStarts.length; di++) {
            if (cp >= digitStarts[di] && cp < digitStarts[di] + 10) mapped = String(cp - digitStarts[di]);
          }
          for (var li = 0; li < letterStarts.length; li++) {
            if (cp >= letterStarts[li] && cp < letterStarts[li] + 26) mapped = String.fromCharCode(65 + cp - letterStarts[li]);
            if (cp >= letterStarts[li] + 26 && cp < letterStarts[li] + 52) mapped = String.fromCharCode(97 + cp - letterStarts[li] - 26);
          }
          if (cp >= 0x24B6 && cp <= 0x24CF) mapped = String.fromCharCode(65 + cp - 0x24B6);
          if (cp >= 0x24D0 && cp <= 0x24E9) mapped = String.fromCharCode(97 + cp - 0x24D0);
          if (cp >= 0x249C && cp <= 0x24B5) mapped = String.fromCharCode(97 + cp - 0x249C);
          if (cp >= 0x2080 && cp <= 0x2089) mapped = String(cp - 0x2080);
          if (cp >= 0x24F5 && cp <= 0x24FD) mapped = String(cp - 0x24F4);
          if (cp >= 0x2776 && cp <= 0x277E) mapped = String(cp - 0x2775);
          if (cp >= 0x278A && cp <= 0x2792) mapped = String(cp - 0x2789);
          if (cp >= 0x2474 && cp <= 0x247C) mapped = String(cp - 0x2473);
          if (cp >= 0x2469 && cp <= 0x2473) mapped = String(cp - 0x2469 + 10);
          if (cp >= 0x247D && cp <= 0x2487) mapped = String(cp - 0x247D + 10);
          if (cp === 0xFE6B) mapped = '@';
          if (cp === 0xFE52) mapped = '.';
          normalized += mapped;
        }
        return normalized
          .replace(/([0-9A-Za-z#*])[\uFE00-\uFE0F\u20D0-\u20F0]+/g, '$1')
          .replace(/([A-Za-z0-9])[\u0300-\u036F]+(?=[A-Za-z0-9@.\-])/g, '$1')
          // 전각 숫자·영문, 동그라미 숫자, 긴 하이픈으로 쓰면 아래
          // 가림 패턴을 빠져나가므로 먼저 보통 문자로 바꿉니다.
          .replace(/[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A\uFF20\uFF0E\uFF0D\uFF3F\uFF0B\uFF08\uFF09\uFF3D\uFF1A]/g,
            function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })
          .replace(/[\u24EA\u2460-\u2468]/g,
            function (ch) { return ch === '\u24EA' ? '0' : String(ch.charCodeAt(0) - 0x245F); })
          .replace(/(\d)[\u2010-\u2015\u2212](?=\d)/g, '$1-')
          .replace(/\u3000/g, ' ')
          // 보이지 않는 문자(제로폭 등)를 숫자 사이에 끼우면 아래
          // 가림 패턴을 빠져나가므로 먼저 제거합니다.
          .replace(/[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\u3164\uFEFF\uFFA0\uFFF0-\uFFFB\u{1BCA0}-\u{1BCA3}\u{1D173}-\u{1D17A}\u{E0001}\u{E0020}-\u{E007F}]/gu, '')
          // 전세보증금·월세·관리비 같은 주거 금액과 대출금·빚·잔고·
          // 예금/주식 평가액·카드값·퇴직금·유산·상속세 같은 본인 금융
          // 금액은 월급·연봉과 같은 기준으로 라벨 뒤 값만 가립니다.
          // 주거 금액은 조사가 있을 때만 가려 "월세 80만원짜리 원룸
          // 구해요"·"전세 3억 아파트 시세" 같은 매물 문장과 "월세
          // 계약 방법"·"퇴직금 계산 방법"은 그대로 둡니다. 산모수첩·
          // 임산부 등록·난임 시술 번호는 건강 내역을 특정할 수 있고,
          // 점·공백·붙여 쓴 MAC 주소와 카드·통장 비밀번호 앞뒷자리도
          // 기기 특정·인증에 쓰이는 값이라 함께 가립니다.
          .replace(/((?:(?:전세\s*보증금|전세금|보증금|월세|관리비))\s*(?:는|은|이|가|:|=)\s*[\"']?)(?:월\s*|연\s*)?(?:\d[\d,]*(?:\.\d+)?\s*(?:억|천만|만|천)\s*)?\d[\d,]*(?:\.\d+)?\s*(?:(?:억|천만|만|천)\s*원?|원)/g, '$1[가림]')
          .replace(/((?:(?:대출금|빚|잔고|(?:예금|적금|펀드|주식|코인|가상\s*자산)\s*(?:잔액|평가액|보유액|보유\s*금액)|카드값|할부금|실수령액|상여금|퇴직금|유산|상속세|증여세|재산세))\s*(?:는|은|이|가|:|=)?\s*[\"']?)(?:월\s*|연\s*)?(?:\d[\d,]*(?:\.\d+)?\s*(?:억|천만|만|천)\s*)?\d[\d,]*(?:\.\d+)?\s*(?:(?:억|천만|만|천)\s*원?|원)/g, '$1[가림]')
          .replace(/(((?:(?:산모\s*수첩\s*(?:번호)?|임산부\s*(?:등록\s*)?번호|난임\s*(?:시술\s*)?번호)))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
          .replace(/(((?:맥\s*주소|mac\s*(?:address)?))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?:(?:[0-9a-fA-F]{4}\.){2}[0-9a-fA-F]{4}|(?:[0-9a-fA-F]{2} ){5}[0-9a-fA-F]{2}|[0-9a-fA-F]{12}\b)/gi, '$1[가림]')
          .replace(/(?<![0-9A-Za-z.])(?=[0-9a-fA-F.]*[a-fA-F])(?:[0-9a-fA-F]{4}\.){2}[0-9a-fA-F]{4}(?![0-9A-Za-z.])/g, '[가림]')
          .replace(/((?:(?:카드|통장|계좌|도어락|공동\s*현관|현관|금고|사물함)\s*)?(?:비밀번호|비번|암호)\s*(?:앞|뒷|뒤)\s*(?:두\s*자리|한\s*자리|자리|숫자)?\s*(?:는|은|이|가|:|=)?\s*)\d{1,4}\b/g, '$1[가림]')
          // 병실·침대 번호, 사고·접수증 번호, 할인·프로모션 코드,
          // 긴 보안 코드도 공개 글 표시와 같은 기준으로 가립니다.
          .replace(/(((?:병실|침대|병상)\s*번호\s*(?:은|는|이|가|:|=)?\s*)\d{1,5}\s*(?:호|번)?|((?:병실\s*(?:은|는|이|가|:|=)\s*))\d{1,5}\s*호)(?![0-9])/g, function(m,a,b,c){ return (b||c)+'[가림]'; })
          .replace(/(((?:사고\s*번호|접수증\s*번호))\s*(?:는|은|이|가|:|=)?\s*)[A-Za-z0-9][A-Za-z0-9-]{5,}/g, '$1[가림]')
          .replace(/(((?:할인\s*코드|프로모션\s*코드|promo\s*code|discount\s*code))\s*(?:는|은|이|가|:|=|is)?\s*)(?=[A-Za-z0-9-]*\d)[A-Za-z0-9][A-Za-z0-9-]{3,}/gi, '$1[가림]')
          .replace(/(((?:보안\s*코드))\s*(?:는|은|이|가|:|=)?\s*)\d{4,8}\b/g, '$1[가림]')
          // 진단명·복용약·알레르기와 아이 학년·반·유치원 반 이름도
          // 공개 글 표시와 같은 기준으로 가립니다.
          .replace(/(((?:진단명|병명|복용\s*약|먹는\s*약|처방약|알레르기))\s*(?:은|는|이|가|:|=)\s*)(?!뭐|무엇|조회|검사|주의|방법|알려|확인|없|있)[가-힣A-Za-z][가-힣A-Za-z0-9]{1,19}(?:\s*\d+(?:\.\d+)?\s*(?:mg|g|ml|정|알))?/g, '$1[가림]')
          .replace(/\d{1,2}\s*학년\s*\d{1,2}\s*반(?:\s*\d{1,2}\s*번)?/g, '[가림]')
          // 소송·재판·판결 번호는 사건 조회에, 택배·물품·수하물·짐 번호는
          // 배송·보관 조회에, 사물함·락커 번호는 소지품이 있는 자리를
          // 드러내는 값이라 가립니다(보관함 번호만 가려지고 있었습니다).
          // 2단계 인증 시크릿과 숫자 백업·예비 코드, 짧은 복구키도 그 값만으로
          // 인증을 복제·우회할 수 있는데 기존 패턴을 빠져나갔습니다.
          // "소송번호 조회 방법"·"택배번호 조회"·"사물함 이용 안내"·
          // "백업코드 보관 방법"·"2단계 인증 설정 방법" 같은 문장은 그대로 둡니다.
          .replace(/(((?:(?:소송|재판|판결|택배|물품|보관\s*물품|수하물(?:\s*태그)?|짐)\s*번호|(?:사물함|락커|라커)\s*번호))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?:\d{4}[가-힣]{1,3}\d{2,}|\d{1,4}\b|(?=[A-Za-z0-9/-]*\d)[A-Za-z0-9]{2,}(?:[-/][A-Za-z0-9]{1,}){0,4})/gi, '$1[가림]')
          .replace(/((?:사물함|락커|라커)\s*(?:은|는)\s*)\d{1,4}\s*번/g, '$1[가림]')
          .replace(/(((?:(?:2\s*단계\s*인증|인증\s*앱|two[-\s]?factor|2fa)\s*(?:시크릿(?:\s*키)?|비밀\s*키|secret)|(?:백업|예비)\s*코드|backup\s*code|복구\s*키))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?:\d{4}(?:[ -]?\d{4}){1,3}|[A-Za-z0-9]{4}(?:-[A-Za-z0-9]{4}){1,3}|[A-Za-z2-7]{16,})/gi, '$1[가림]')
          .replace(/(((?:유치원|어린이집)\s*(?:반\s*)?(?:은|는|이|가|:|=)\s*)[가-힣]{2,10}반|((?:유치원|어린이집)\s*반\s*(?:은|는|이|가|:|=)\s*)[가-힣]{2,10})/g, function(m,x,y,z){ return (y||z)+'[가림]'; })
          // 보험·적금 등 가입번호, 하이패스·지역화폐·보건증·확정일자
          // 등 번호, 지번·필지번호, 보안카드 코드값, 장애등급·혈액형도
          // 공개 글과 같은 기준으로 가립니다.
          .replace(/(((?:(?:보험|적금|예금|펀드|신용\s*카드|체크\s*카드|카드|휴대폰|인터넷|IPTV|케이블|회원)\s*가입\s*번호|(?:적금|예금|펀드|개통|설치|연금\s*저축|CMA|IRP)\s*번호|(?:하이패스(?:\s*카드)?|지역\s*화폐(?:\s*카드)?)\s*번호|(?:보건증|건강\s*진단(?:결과)?서|확정\s*일자|건축물\s*대장|양육비\s*이행)\s*(?:번호)?))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
          .replace(/(((?:토지\s*)?(?:지번|필지\s*번호)\s*(?:주소)?)\s*(?:는|은|이|가|:|=)?\s*)\d+(?:-\d+){0,2}/g, '$1[가림]')
          .replace(/((보안\s*카드)\s*)앞자리\s*\d{1,3}\s*뒷자리\s*\d{3,8}/g, '$1[가림]')
          .replace(/((보안\s*카드\s*(?:\d{1,3}\s*번\s*)?(?:코드\s*(?:번호)?|번호)?)\s*(?:는|은|이|가|:|=)?\s*)\d{3,8}\b/g, '$1[가림]')
          .replace(/((?:장애\s*등급|혈액형)\s*(?:은|는|이|가|:|=)?\s*)(?:\d\s*급|심한\s*장애|심하지\s*않은\s*장애|(?:AB|A|B|O)\s*형)/g, '$1[가림]')
          // 전화번호를 한글 숫자로 풀어 쓰면(공일공 일이삼사 오육칠팔,
          // 010-일이삼사-5678처럼 섞어 써도) 숫자 패턴을 전부 빠져나갑니다.
          // 커뮤니티 표시 마스킹(js/app.js communityCleanText)과 같은 기준입니다.
          .replace(/(?:[공영일이삼사오육칠팔구][\s.-]?){10}[공영일이삼사오육칠팔구]|(?:공|영)[\s.-]?일[\s.-]?(?:공|영|일|육|칠|팔|구)(?:[\s.-]?[공영일이삼사오육칠팔구0-9]){7,8}|(?:공|영)[\s.-]?이(?:[\s.-]?[공영일이삼사오육칠팔구0-9]){7,8}|(?:010|011|016|017|018|019|02)[\s.-]?(?:[0-9]{3,4}[\s.-]?)?(?:[공영일이삼사오육칠팔구][\s.-]?){3,4}(?:[\s.-]?[공영일이삼사오육칠팔구0-9]){0,4}/g, '[가림]')
          // 영문·한자 숫자로 풀어 쓴 전화번호도 같은 기준입니다.
          .replace(/(?<![A-Za-z])(?:zero|oh)[\s-]one[\s-](?:zero|one|six|seven|eight|nine)(?:[\s-]?(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|\d)){7,8}(?![A-Za-z])|(?<!\d)01[016789][\s-]?(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)[\s-]?){3,4}(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|\d)[\s-]?){0,4}(?![A-Za-z])|零[\s.-]?一[\s.-]?[零一六七八九](?:[\s.-]?[零一二三四五六七八九0-9]){7,8}|(?:[零一二三四五六七八九][\s.-]?){10}[零一二三四五六七八九]/gi, '[가림]')
          // 비밀번호·인증번호처럼 말한 값 자체를 가립니다.
          // 뒤에 일반 단어가 오면(비밀번호 변경 방법) 가리지 않고
          // 값처럼 생긴 경우(영숫자·기호 4자 이상)만 가립니다.
          // 주민등록번호 뒷자리만 적거나, 하이픈 없이 붙여 쓴
          // 사업자등록번호(10자리)·건강보험증번호(11자리)는 기존
          // 주민번호(6-7자리)·하이픈 숫자 묶음 패턴을 빠져나갑니다.
          // 계정 복구/백업 코드와 OTP 시크릿(베이스32)도 그 값만으로
          // 계정에 들어갈 수 있어 같은 기준으로 가립니다.
          // 발급 방법·일반 문장은 그대로 둡니다.
          .replace(/((?:주민(?:등록)?\s*번호\s*뒷자리|외국인등록\s*번호\s*뒷자리|사업자등록\s*번호|법인등록\s*번호|건강보험(?:증)?\s*번호)\s*(?:는|은|이|가|:|=)?\s*)\d[\d-]{5,}\d/g, '$1[가림]')
          .replace(/((?:복구\s*코드|백업\s*코드|recovery\s*code|backup\s*code)\s*(?:는|은|이|가|:|=|is)?\s*)(?:[A-Za-z0-9]{4}(?:-[A-Za-z0-9]{4,})+|(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{8,})/gi, '$1[가림]')
          // 앱 비밀번호(영문 네 자씩 끊어 쓴 16자리)·복구 키(비트락커
          // 여섯 자리 묶음, 영문 묶음)·출입카드 UID(복제하면 그대로
          // 출입 가능)·보안 질문/비밀번호 힌트 답도 그 값만으로 계정·
          // 기기·건물에 들어갈 수 있는데 기존 패턴(비밀번호 조사+
          // 영숫자, 복구 코드)에 없어 그대로 보였습니다. 값처럼 생긴
          // 경우만 가려 "앱 비밀번호 만드는 방법"·"복구 키 보관 방법"·
          // "카드 UID 확인 방법"·"비밀번호 힌트 설정 방법" 같은 일반
          // 문장은 그대로 둡니다.
          .replace(/((?:앱\s*비밀번호|app\s*password)\s*(?:는|은|이|가|:|=|is)?\s*["']?)(?:[A-Za-z]{4}(?:[ -][A-Za-z]{4}){3}|[A-Za-z0-9]{4}(?:[ -][A-Za-z0-9]{4}){2,3}|(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{8,})/gi, '$1[가림]')
          .replace(/((?:복구\s*키|recovery\s*key|비트락커\s*(?:복구\s*)?키|bitlocker\s*(?:recovery\s*)?key)\s*(?:는|은|이|가|:|=|is)?\s*["']?)(?:\d{6}(?:[- ]\d{6}){2,7}|[A-Za-z0-9]{4}(?:-[A-Za-z0-9]{4}){2,7}|(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{12,})/gi, '$1[가림]')
          .replace(/(((?:출입\s*카드|rfid|nfc|카드|태그)\s*)?uid\s*(?:는|은|이|가|:|=|is)?\s*["']?)(?:(?:[0-9a-fA-F]{2}[:-]){3,9}[0-9a-fA-F]{2}|(?=[0-9a-fA-F]*\d)(?=[0-9a-fA-F]*[a-fA-F])[0-9a-fA-F]{8,14}\b|\d{8,12}\b)/gi, '$1[가림]')
          .replace(/((?:보안\s*질문\s*(?:답|답변)|비밀번호\s*힌트\s*(?:답|답변)?|security\s*question\s*answer|password\s*hint)\s*(?:는|은|이|가|:|=|is)?\s*["']?)(?!뭐|무엇|알려|설정|확인|변경|만들|어떻게|어디|언제|왜|방법)[가-힣A-Za-z0-9]{2,20}/gi, '$1[가림]')
          .replace(/((?:otp|totp|2fa|이중\s*인증|이단계\s*인증)\s*(?:시크릿|secret|키|key)\s*(?:는|은|이|가|:|=|is)?\s*)[A-Za-z2-7]{16,}/gi, '$1[가림]')
          // 지갑 시드 문구(니모닉·복구 문구)도 커뮤니티 표시 마스킹과
          // 같은 기준으로 가립니다. 평범한 영어 단어 나열이라 아래
          // 긴 덩어리 가림을 빠져나갑니다.
          .replace(/(((?:시드\s*(?:문구|구문|프레이즈)|니모닉(?:\s*(?:문구|구문|코드))?|복구\s*(?:문구|구문)|seed\s*phrase|mnemonic(?:\s*phrase)?|recovery\s*phrase))\s*(?:는|은|이|가|:|=|is)?\s*)(?:\d{1,2}[.)]\s*)?[a-z]{3,8}(?:[\s,]+(?:\d{1,2}[.)]\s*)?[a-z]{3,8}){11,23}/gi, '$1[가림]')
          // 비밀번호 해시(bcrypt·argon2·scrypt·crypt·pbkdf2)도
          // 커뮤니티 표시 마스킹과 같은 기준으로 가립니다.
          .replace(/-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|$)/g, '[가림]')
          .replace(/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}|\$argon2(?:id|i|d)\$(?:v=\d+\$)?m=\d+,t=\d+,p=\d+\$[A-Za-z0-9+/=]{8,}\$[A-Za-z0-9+/=]{8,}|\$scrypt\$(?:ln=\d+,r=\d+,p=\d+|\d+\$\d+\$\d+)\$[A-Za-z0-9+/=]{8,}\$[A-Za-z0-9+/=]{8,}|\$7\$[./A-Za-z0-9]{10,}\$[./A-Za-z0-9]{20,}|\$(?:1|5|6|apr1)\$(?:rounds=\d+\$)?[./A-Za-z0-9]{4,16}\$[./A-Za-z0-9]{20,}|\$y\$[./A-Za-z0-9]{3,}\$[./A-Za-z0-9]{8,}\$[./A-Za-z0-9]{20,}|pbkdf2(?:[-_:]sha(?:1|224|256|384|512))?[:$]\d{3,}[:$][A-Za-z0-9+/=_-]{4,}[:$][A-Za-z0-9+/=_-]{16,}/g, '[가림]')
          // 지갑 개인키(64자리 16진수·0x 표기, 비트코인 WIF, 솔라나
          // 비밀키)도 그 값만으로 지갑 전체를 가져갈 수 있어, 공개 글
          // 가림과 같은 기준으로 라벨 형태와 라벨 없는 형태를 가립니다.
          .replace(/((?:개인\s*키|프라이빗\s*키|(?<![A-Za-z])private\s*key)\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?:0x)?[A-Za-z0-9]{32,}/gi, '$1[가림]')
          .replace(/(?<![A-Za-z0-9])(?:0x[0-9a-fA-F]{64}|[0-9a-fA-F]{64}|5[1-9A-HJ-NP-Za-km-z]{50}|[KL][1-9A-HJ-NP-Za-km-z]{51}|(?=[1-9A-HJ-NP-Za-km-z]*\d)(?=[1-9A-HJ-NP-Za-km-z]*[a-z])(?=[1-9A-HJ-NP-Za-km-z]*[A-Z])[1-9A-HJ-NP-Za-km-z]{87,88})(?![A-Za-z0-9])/g, '[가림]')
          // 확장 개인키(xprv 등)와 age 비밀키도 커뮤니티 표시 마스킹과
          // 같은 기준으로 가립니다. 공개키(xpub·age1…)는 그대로 둡니다.
          .replace(/(?<![A-Za-z0-9])(?:[xyztuv]prv[1-9A-HJ-NP-Za-km-z]{100,110}|AGE-SECRET-KEY-1[QPZRY9X8GF2TVDW0S3JN54KHCE6MUA7L]{50,})(?![A-Za-z0-9])/g, '[가림]')
          // 라벨 없이 적은 여권번호(영문 한 자+숫자 8자리)도
          // 본인 확인에 그대로 쓰이는 값이라 가립니다.
          .replace(/(?<![A-Za-z0-9])[MSROD]\d{8}(?![0-9A-Za-z])/g, '[가림]')
          .replace(/(인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*(?:\d[ -]?){3,7}\d(?!\d)/gi, '$1 [가림]')
          .replace(/(비밀번호|패스워드|비번|암호|password|인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{4,}/gi, '$1 [가림]')
          // 한글이 섞인 비밀번호와 집 주소·우편번호 라벨도 공개 글
          // 가림과 같은 기준으로 가립니다. 공연장 주소와 일반 문장은
          // 그대로 둡니다.
          .replace(/((?:비밀번호|패스워드|비번|암호)\s*(?:는|은|이|가|:|=)?\s*["']?)[가-힣]{2,}[A-Za-z0-9!@#$%^&*._~+-]*\d[가-힣A-Za-z0-9!@#$%^&*._~+-]*/g, '$1[가림]')
          .replace(/((?:집\s*주소|우리집\s*주소|내\s*주소|상세\s*주소|거주지|사는\s*곳|배송지?\s*주소|수령지?\s*주소|받는\s*(?:분|사람)\s*주소|자택\s*주소|본가\s*주소|현재\s*주소|실거주지|택배\s*(?:받을\s*)?주소|우편물\s*(?:받을\s*)?주소)\s*(?:는|은|이|가|:|=)?\s*)(?:(?:[가-힣A-Za-z0-9]+(?:시|도|구|군|동|읍|면|리|로|길)\s*){2,}|[가-힣A-Za-z0-9]+(?:로|길)\s+)(?:\d+(?:-\d+)?\s*)?(?:\d+동\s*)?(?:\d+호)?/g, '$1[가림]')
          .replace(/((?:home\s*address|my\s*address)\s*(?:is|:|=)?\s*)\d+\s+[A-Za-z]+(?:\s+[A-Za-z]+){1,3}/gi, '$1[가림]')
          .replace(/((?:우편\s*번호)\s*(?:는|은|이|가|:|=)?\s*)\d{5}\b/g, '$1[가림]')
          .replace(/((?:주차\s*카드\s*번호|주차증\s*번호|신분증\s*번호|방문증\s*번호|마일리지\s*카드\s*번호|수강생\s*번호|학생\s*번호|원생\s*번호|환자\s*등록\s*번호|진료\s*카드\s*번호|병원\s*카드\s*번호)\s*(?:는|은|이|가|:|=)?\s*["\']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{4,}|[A-Za-z0-9]{2,}(?=[-/][A-Za-z0-9]))(?:[-/][A-Za-z0-9]{1,}| (?=[A-Za-z0-9]*\d)[A-Za-z0-9]{1,}){0,4}/g, '$1[가림]')
          .replace(/((?:배틀\s*태그|게이머\s*태그|(?:엑스박스|xbox)\s*(?:게이머\s*태그|아이디|id)?|psn\s*(?:아이디|id)|에픽\s*게임즈\s*(?:아이디|id|계정)|발로란트\s*(?:아이디|id))\s*(?:는|은|이|가|:|=|@)?\s*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}(?:#[A-Za-z0-9]{2,10})?/gi, '$1[가림]')
          .replace(/((?:nas|홈\s*서버|개인\s*서버|ddns)\s*(?:접속\s*)?(?:주소|도메인)?\s*(?:는|은|이|가|:|=|is)?\s*)(?:https?:\/\/)?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/gi, '$1[가림]')
          .replace(/(?<![A-Za-z0-9.-])[A-Za-z0-9-]+\.(?:synology\.me|duckdns\.org|ddns\.net|no-ip\.(?:com|org|biz)|dynu\.com|asuscomm\.com|myqnapcloud\.com|quickconnect\.to|ddnsfree\.com|freeddns\.org)\b/gi, '[가림]')
          // 출입·잠금 코드와 조사 없이 쓴 짧은 영숫자 비밀번호도
          // 공개 글 가림과 같은 기준으로 가립니다.
          .replace(/((?:금고|사물함|자물쇠|캐리어|택배함|스마트\s*락|현관|출입|와이파이|wifi|공유기|숙소|체크인|줌|zoom|회의)\s*(?:비밀번호|비번|암호|패스워드|패스\s*코드|passcode|password|번호|코드)\s*(?:는|은|이|가|:|=)?\s*["']?)(?:[#*]?\d{3,8}[*#]?\b|(?=[A-Za-z0-9!@#$%^&*._~+-]*\d)[A-Za-z0-9][A-Za-z0-9!@#$%^&*._~+-]{3,})/gi, '$1[가림]')
          .replace(/((?:금고|자물쇠|택배함|스마트\s*락|출입|현관)\s*(?:는|은|:|=)?\s*)\d{4,8}\b/g, '$1[가림]')
          .replace(/((?:비밀번호|패스워드|비번|암호)\s*(?:는|은|이|가|:|=)?\s*["']?[#*]?)(?=[A-Za-z0-9!@#$%^&*._~+-]*\d)[A-Za-z0-9][A-Za-z0-9!@#$%^&*._~+-]{3,}/g, '$1[가림]')
          // 원격 접속 아이디·코드·핀도 공개 글 가림과 같은
          // 기준으로 가립니다.
          .replace(/((?:팀뷰어|teamviewer|애니데스크|anydesk|러스트데스크|rustdesk|크롬\s*원격\s*데스크톱|chrome\s*remote\s*desktop|원격\s*(?:접속|데스크톱|지원|제어))\s*(?:아이디|id|주소|코드|번호|핀|pin)?\s*(?:는|은|이|가|:|=|is)?\s*["']?)(?:\d[ -]\d{3}[ -]\d{3}[ -]\d{3}|\d{3}[ -]\d{3}[ -]\d{3,4}|\d{4}-\d{4}|\d{6,10}\b|[A-Za-z0-9._-]+@ad\b|(?=[A-Za-z0-9-]*\d)[A-Za-z0-9][A-Za-z0-9-]{5,})/gi, '$1[가림]')
          // 출입카드·사원증·학생증·회원증·도서관 대출증 번호와 락커·우편함·
          // 키박스·기숙사·스터디카페 비밀번호/번호, CCTV·홈캠·NAS 접속
          // 아이디는 그 값만으로 남의 건물·공간·화면에 들어갈 수 있는데
          // 기존 패턴에 없어 그대로 보였습니다. 숫자가 섞인 값만 가려
          // "학생증 발급 방법"·"락커 이용 방법"·"CCTV 확인 방법" 같은
          // 문장은 그대로 둡니다.
          .replace(/((?:출입\s*카드|출입증|사원증|학생증|교직원증|공무원증|회원증|도서관\s*(?:대출증\s*)?번호|대출증\s*번호)(?:\s*번호)?\s*(?:는|은|이|가|:|=)?\s*)(?=[A-Za-z0-9-]*\d)[A-Za-z0-9][A-Za-z0-9-]{3,}/g, '$1[가림]')
          .replace(/((?:락커|우편함|키\s*박스)\s*(?:비밀번호|비번|암호|번호|코드)?\s*(?:는|은|이|가|:|=)?\s*)(?:[#*]?\d{3,8}[*#]?\b|(?=[A-Za-z0-9!@#$%^&*._~+-]*\d)[A-Za-z0-9][A-Za-z0-9!@#$%^&*._~+-]{3,})/g, '$1[가림]')
          .replace(/((?:기숙사|스터디\s*카페|독서실|헬스장|고시원)\s*(?:비밀번호|비번|암호|출입\s*(?:번호|코드)|번호|코드)\s*(?:는|은|이|가|:|=)?\s*)(?:[#*]?\d{3,8}[*#]?\b|(?=[A-Za-z0-9!@#$%^&*._~+-]*\d)[A-Za-z0-9][A-Za-z0-9!@#$%^&*._~+-]{3,})/g, '$1[가림]')
          .replace(/((?:CCTV|홈캠|IP\s*카메라|NAS|네트워크\s*드라이브)\s*(?:접속\s*)?(?:아이디|id|계정)\s*(?:는|은|이|가|:|=|@)?\s*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}/gi, '$1[가림]')
      // 티켓·기프티콘 바코드, 교환권·입장·예약 확인번호, 헌혈증 번호는
      // 그 값만으로 입장·사용·예약 조회가 되는데 기존 패턴에 없어
      // 그대로 보였습니다. 플러스 코드·what3words는 집 위치를 정확히
      // 가리키는 값이라 함께 가립니다. 숫자가 섞인 값만 가려
      // "바코드 스캔 방법"·"확인번호 조회 방법"·"플러스 코드 만드는
      // 방법" 같은 문장은 그대로 둡니다.
      .replace(/((?:(?:모바일\s*)?(?:티켓|입장권|탑승권|기프티콘|교환권|쿠폰|상품권)\s*(?:바코드|qr\s*코드)(?:\s*(?:번호|코드))?|바코드\s*(?:번호|코드)|교환권\s*(?:번호|코드)|입장\s*(?:코드|번호)|(?:예약\s*)?확인\s*(?:번호|코드)|헌혈증\s*(?:번호)?|confirmation\s*(?:number|code)|booking\s*(?:reference|code)|ticket\s*(?:barcode|number|code)|barcode\s*(?:number|code)|voucher\s*(?:number|code)|redemption\s*code)\s*(?:는|은|이|가|:|=|is)?\s*["']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z](?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      .replace(/((?:플러스\s*코드|plus\s*code)\s*(?:는|은|이|가|:|=|is)?\s*)[A-Za-z0-9]{4,8}\+[A-Za-z0-9]{2,3}\b/gi, '$1[가림]')
      .replace(/(?<![A-Za-z0-9+])[23456789CFGHJMPQRVWX]{6,8}\+[23456789CFGHJMPQRVWX]{2,3}(?![A-Za-z0-9])/g, '[가림]')
      .replace(/((?:what3words|w3w|세\s*단어\s*주소)\s*(?:주소)?\s*(?:는|은|이|가|:|=)?\s*)(?:\/?\/?\/?)[가-힣A-Za-z]{2,}\.[가-힣A-Za-z]{2,}\.[가-힣A-Za-z]{2,}/gi, '$1[가림]')
      .replace(/\/\/\/[가-힣A-Za-z]{2,}\.[가-힣A-Za-z]{2,}\.[가-힣A-Za-z]{2,}/g, '[가림]')
      // 수험·응시번호, 증명서 발급번호, 의료보험증·청약통장·드론
      // 등록·주차 정기권·배송조회 번호는 그 값으로 성적·서류 진위·
      // 배송 상태를 조회할 수 있는데 기존 패턴에 없어 그대로
      // 보였습니다. 공유 자전거·킥보드 잠금해제 코드도 그 값만으로
      // 남의 탈것을 열 수 있어 함께 가립니다. 숫자가 섞인 값만 가려
      // "수험번호 조회 방법"·"증명서 발급 방법"·"킥보드 잠금 방법"
      // 같은 문장은 그대로 둡니다.
      .replace(/((?:수험\s*번호|응시\s*번호|의료\s*보험증\s*(?:번호)?|(?:주택\s*)?청약\s*통장\s*(?:번호)?|드론\s*(?:등록|신고)\s*번호|무인\s*비행\s*장치\s*(?:등록|신고)\s*번호|주차\s*정기권\s*(?:번호)?|정기\s*주차\s*(?:등록\s*)?번호|배송\s*조회\s*(?:번호|코드)|(?:졸업\s*증명서|재학\s*증명서|성적\s*증명서|경력\s*증명서|인감\s*증명(?:서)?|주민\s*등록\s*등본|가족\s*관계\s*증명서|등본|증명서)\s*발급\s*(?:번호|코드)|candidate\s*(?:number|no\.?)|exam\s*(?:candidate\s*)?(?:number|id))\s*(?:는|은|이|가|:|=|is)?\s*["']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{4,}|[A-Za-z0-9]{2,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      .replace(/((?:(?:(?:(?:공유\s*)?(?:자전거|킥보드)|전동\s*킥보드|공유\s*바이크)\s*(?:잠금\s*해제|잠금|해제)\s*(?:코드|번호|비밀번호|비번)?|unlock\s*code))\s*(?:는|은|이|가|:|=|is)?\s*["']?)(?=[A-Za-z0-9-]*\d)[A-Za-z0-9]{3,12}(?:-[A-Za-z0-9]{1,}){0,2}/gi, '$1[가림]')
      // 자동차 키 코드·키넘버, 도메인 이전 인증코드(EPP), 검진·검사
      // 결과 조회 코드, 반려동물 내장칩·마이크로칩 번호, 계량기·회선·
      // 통신 가입·셋톱박스 번호, 띄어 쓴 등기 번호, 자전거 프레임
      // 번호는 그 값만으로 키 복제·도메인 이전·결과 조회·기기 특정이
      // 되는데 기존 패턴에 없어 그대로 보였습니다(내장칩·계량기·회선
      // 번호는 공개 글에 통째로 남았습니다). 신분증 발급일자는 본인
      // 확인 질문에 쓰이고, 휴대폰 잠금 패턴 숫자 순서도 그 값만으로
      // 잠금을 풀 수 있어 함께 가립니다. 숫자가 섞인 값만 가려
      // "키 코드 확인 방법"·"도메인 이전 방법"·"발급일자 확인 방법"·
      // "계량기 번호 보는 방법" 같은 문장은 그대로 둡니다.
      .replace(/(((?:(?:자동차|차량)\s*키\s*(?:코드|넘버|번호)|스마트\s*키\s*(?:코드|넘버|번호)|키\s*넘버|도메인\s*(?:이전\s*)?인증\s*코드|도메인\s*이전\s*코드|이전\s*인증\s*코드|EPP\s*(?:코드|code)?|(?:건강\s*)?검진\s*(?:결과\s*)?(?:조회\s*)?(?:코드|번호)|검사\s*결과\s*(?:조회\s*)?(?:코드|번호)|(?:반려\s*동물\s*)?내장\s*칩\s*(?:번호)?|마이크로\s*칩\s*(?:번호)?|(?:전기|가스|수도|온수)?\s*계량기\s*(?:번호)?|인터넷\s*회선\s*(?:번호)?|회선\s*번호|통신\s*가입\s*(?:번호)?|셋톱\s*박스\s*(?:번호)?|우편물\s*등기\s*(?:번호)?|등기\s+번호|자전거\s*프레임\s*(?:번호)?|프레임\s*번호))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      .replace(/(((?:주민\s*등록증|운전\s*면허(?:증)?|신분증|여권)\s*발급\s*(?:일자|일|날짜)?)\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?:\d{4}\s*(?:[-./]|년)\s*\d{1,2}\s*(?:[-./]|월)\s*\d{1,2}\s*일?|\d{2}[-./]\d{1,2}[-./]\d{1,2})/g, '$1[가림]')
      .replace(/(((?:휴대폰|스마트폰|화면)?\s*(?:잠금\s*패턴|패턴\s*잠금))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)\d(?:\s*[-·.]\s*\d){3,8}/g, '$1[가림]')
      // 개인통관고유부호, 대출번호, 선박·항공기 등록번호, 비자·사증
      // 번호, OTP 번호, 블루투스 페어링 코드, 카드 만료일·유효기간
      // 변형은 그 값만으로 통관·대출 조회·기기 연결이 되거나 카드
      // 결제에 쓰이는데 기존 패턴에 없어 공개 글에 그대로 남았고,
      // 개인통관고유부호는 AI 수집에서도 앞글자가 남았습니다.
      // 숫자가 섞인 값만 가려 "개인통관고유부호 발급 방법"·
      // "비자번호 조회 방법"·"카드 유효기간 확인 방법" 같은
      // 문장은 그대로 둡니다.
      .replace(/(((?:개인\s*통관\s*고유\s*부호|통관\s*고유\s*부호|개인\s*통관\s*부호|대출\s*(?:번호|계좌\s*번호)|선박\s*(?:등록\s*)?번호|항공기\s*(?:등록\s*번호|기호|등록\s*기호)|비자\s*번호|사증\s*번호|OTP\s*(?:번호|코드)?|(?:블루투스\s*)?페어링\s*(?:코드|번호)))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      .replace(/(((?:신용\s*카드|체크\s*카드|카드)\s*(?:유효\s*기간|유효\s*기한|만료일|만기일))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?:\d{1,2}\s*\/\s*\d{2,4}|\d{1,2}\s*월\s*\d{2,4}\s*년|\d{4}\s*년\s*\d{1,2}\s*월)/g, '$1[가림]')
      // 주문·결제·승인·거래·이체·송금·정산·환불·취소·반품·교환·
      // 입장권 번호와 접수·청구·상담·문의·수검·납부자·수용가·
      // 가맹점·단말기 번호도 공개 글 가림과 같은 기준으로 가립니다.
      .replace(/(((?:주문\s*번호|결제\s*번호|(?:카드\s*)?승인\s*번호|거래\s*번호|이체\s*번호|송금\s*번호|정산\s*번호|환불\s*번호|취소\s*번호|반품\s*번호|교환\s*번호|입장권\s*번호|접수\s*번호|청구\s*번호|상담\s*번호|문의\s*번호|수검\s*번호|납부자\s*번호|수용가\s*번호|가맹점\s*번호|단말기\s*번호|order\s*(?:number|no\.?)|payment\s*(?:number|id)|transaction\s*(?:number|id)|approval\s*(?:number|code)|receipt\s*(?:number|no\.?)))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/][A-Za-z0-9]{1,}| (?=[A-Za-z0-9]*\d)[A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      // 전자항공권·승차권·수강·입원·검체·검사·입영·전역·등재·
      // 변호사 등록·총기 허가·장기기증 등록·예방접종·외국인등록·
      // 재외동포 등록·난민 인정·귀화 허가·유전자 검사·조제·산재
      // 요양·예비군 훈련 번호, OTT 프로필 핀, 재설정·초대 링크
      // 토큰, eSIM 활성화 코드, 웹훅 주소도 공개 글과 같은
      // 기준으로 가립니다.
      .replace(/((((?:전자\s*항공권\s*번호|항공권\s*번호|승차권\s*번호|수강\s*번호|입원\s*번호|검체\s*번호|검사\s*번호|입영\s*번호|전역\s*번호|(?:선거인명부\s*)?등재\s*번호|변호사\s*등록\s*번호|총기\s*(?:소지\s*)?허가\s*번호|장기\s*기증\s*등록\s*번호|예방\s*접종\s*번호|외국인\s*등록\s*번호|재외동포\s*등록\s*번호|난민\s*인정\s*번호|귀화\s*허가\s*번호|유전자\s*검사\s*번호|조제\s*번호|산재\s*요양\s*번호|예비군\s*훈련\s*번호|(?:(?:넷플릭스|디즈니플러스|티빙|웨이브|왓챠|OTT)\s*)?프로필\s*(?:핀|pin))))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/][A-Za-z0-9]{1,}| (?=[A-Za-z0-9]*\d)[A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      .replace(/(?:https?:\/\/[^\s]*?(?:[?&](?:token|code|key|auth)=|\/(?:invite|reset|verify|auth)\/)[A-Za-z0-9._~%+\/=-]{16,}|LPA:\d\$[^\s$]+\$[A-Za-z0-9_-]+|(?<![A-Za-z0-9.-])(?:https?:\/\/)?(?:(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d{17,20}\/[A-Za-z0-9_-]{20,}|hooks\.slack\.com\/services\/T[A-Z0-9]{8,}\/B[A-Z0-9]{8,}\/[A-Za-z0-9]{20,}))/gi, '[가림]')
      // 민원·신고·고지(서)·납부·과세·지로·발급·배송·조회·구매·
      // 교통카드·승선권·이용권·초대권·관람권·정기권·회원권·응모·
      // 보증(서)·후원자·기부자·영수증·청구서·전표·세금계산서·
      // 주차/제품/정품/자전거/쿠폰/상품권/기프티콘 등록·성적표·
      // 병적·요양기관·의료기관·사업장(관리)·화물(관리)·컨테이너·
      // 선하증권·운송·수급·헌혈자·처방·접종·수리·입찰·송달·
      // 구독(자)·세대·허가 번호와 전문직 등록번호, 신청서·서류·문서·
      // 공문·결의·품의·기안·수험생·응시자·학적·학위·수료·계약서·
      // 약정·담보·대여·열람·검정 번호와 교번, 고용·산재보험·가입자·
      // 등기 고유·식별·특허/상표 등 등록·출원·복지카드·의료인 면허·
      // 제조·축산물 이력·인증서 번호도 공개 글과
      // 같은 기준으로 가립니다.
      .replace(/(((?:민원\s*번호|신고\s*번호|고지서?\s*번호|납부\s*번호|과세\s*번호|지로\s*번호|발급\s*번호|배송\s*번호|조회\s*번호|구매\s*번호|교통\s*카드\s*(?:등록\s*)?번호|승선권\s*번호|이용권\s*(?:등록\s*)?번호|초대권\s*(?:등록\s*)?번호|초대\s*번호|관람권\s*번호|정기권\s*번호|회원권\s*번호|응모\s*번호|보증서?\s*번호|후원자\s*번호|기부자\s*번호|영수증\s*번호|청구서\s*번호|전표\s*번호|세금\s*계산서\s*번호|주차\s*등록\s*번호|제품\s*등록\s*번호|정품\s*등록\s*번호|자전거\s*등록\s*번호|쿠폰\s*등록\s*번호|상품권\s*등록\s*번호|기프티콘\s*등록\s*번호|성적표\s*번호|병적\s*번호|요양\s*기관\s*(?:번호|기호)|의료\s*기관\s*번호|사업장\s*(?:관리\s*)?번호|화물\s*(?:관리\s*)?번호|컨테이너\s*번호|선하\s*증권\s*번호|운송\s*번호|수급\s*번호|헌혈자\s*번호|처방\s*번호|접종\s*번호|수리\s*번호|입찰\s*번호|송달\s*번호|구독자?\s*번호|세대\s*번호|허가\s*번호|(?:법무사|세무사|회계사|변리사|노무사|관세사|행정사|손해사정사|보험계리사|공인중개사)\s*등록\s*번호|신청서\s*번호|서류\s*번호|문서\s*번호|공문\s*번호|결의\s*번호|품의\s*번호|기안\s*번호|수험생\s*번호|응시자\s*번호|학적\s*번호|학위\s*번호|수료\s*번호|계약서\s*번호|약정\s*번호|담보\s*번호|대여\s*번호|열람\s*번호|검정\s*번호|교번|고용\s*보험\s*번호|산재\s*보험\s*번호|가입자\s*번호|(?:부동산\s*)?등기\s*(?:고유\s*)?번호|개체\s*식별\s*번호|식별\s*(?:번호|코드)|고유\s*번호|(?:특허|상표|디자인|실용신안|저작권)\s*(?:등록|출원)\s*번호|복지\s*카드\s*번호|(?:의사|간호사|약사|수의사|치과의사|한의사|조산사|물리치료사|작업치료사|임상병리사|방사선사|치과위생사|치과기공사|안경사|의무기록사|응급구조사|영양사|위생사)\s*면허\s*번호|제조\s*번호|(?:축산물\s*)?이력\s*번호|(?:공동|금융|공인)?\s*인증서\s*번호))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/][A-Za-z0-9]{1,}| (?=[A-Za-z0-9]*\d)[A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      // 영주권·영주증·여행증명서·국제운전면허증·선원수첩 번호,
      // 호출부호, 어선·이륜자동차·건설기계·수상레저기구 등록번호와
      // 영문 green card·call sign 등도 커뮤니티 표시 마스킹과
      // 같은 기준으로 가립니다(앞글자·지역명까지 통째로).
      .replace(/(((?:영주권\s*번호|영주증\s*번호|여행\s*증명서\s*번호|국제\s*운전\s*면허(?:증)?\s*번호|선원\s*수첩\s*번호|(?:무선국\s*)?호출\s*부호|어선\s*(?:등록\s*)?번호|이륜(?:자동차|차)\s*등록\s*번호|건설\s*기계\s*등록\s*번호|(?:동력\s*)?수상\s*레저\s*기구\s*등록\s*번호|green\s*card\s*(?:number|no\.?)|alien\s+registration\s*(?:number|no\.?)|permanent\s+resident\s+card\s*(?:number|no\.?)|residence\s+(?:permit|card)\s*(?:number|no\.?)|travel\s+document\s*(?:number|no\.?)|international\s+driving\s+(?:permit|licen[cs]e)\s*(?:number|no\.?)|call\s*sign|seaman'?s?\s+book\s*(?:number|no\.?)))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?:[가-힣]{2,4}[- ](?=[A-Za-z0-9-]*\d)[A-Za-z0-9]+(?:[- ][A-Za-z0-9]+){0,2}|(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/][A-Za-z0-9]{1,}| (?=[A-Za-z0-9]*\d)[A-Za-z0-9]{1,}){0,4})/gi, '$1[가림]')
      // 건축사 면허·등록번호, 전역증·병역증·예비군증·민방위증 번호,
      // 바우처(에너지·보육료) 번호, 연금 가입번호, 경로우대증·우대증·
      // 복지증·수급증 번호는 그 값만으로 자격·병역·수급 내역을 특정할
      // 수 있는데 기존 패턴에 없어 공개 글 표시·제출 전 경고·최근
      // 검색어에 그대로 남았고, 건축사 등록번호는 AI 질문 수집에서도
      // 남았습니다. 숫자가 섞인 값만 가려 "건축사 면허번호 조회 방법"·
      // "바우처번호 확인 방법"·"전역증 재발급 방법"·"국민연금 가입번호
      // 조회 방법"·"경로우대증 발급 방법" 같은 문장은 그대로 둡니다.
      .replace(/(((?:건축사\s*(?:면허|등록)\s*번호|(?:전역증|병역증|예비군증|민방위증)\s*(?:번호)?|(?:에너지\s*|보육료\s*)?바우처\s*(?:번호|코드)|(?:국민\s*|퇴직\s*|개인\s*|주택\s*)?연금\s*가입\s*번호|(?:경로\s*)?우대증\s*(?:번호)?|복지증\s*(?:번호)?|수급증\s*(?:번호)?|architect\s+licen[cs]e\s*(?:number|no\.?)|discharge\s+(?:certificate\s+)?(?:number|no\.?)))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      // 스팀키·게임키·제품키·라이선스키·윈도우키·인증키·활성화키·
      // CD키·리딤코드 같은 등록 키와 통관번호, 주택청약·청약 번호는
      // 그 값만으로 게임·소프트웨어를 등록하거나 통관·청약 내역을
      // 특정할 수 있는데, 키 값은 숫자가 없는 글자 묶음(ABCDE-FGHIJ-…)
      // 이라 숫자 섞인 값만 가리던 기존 패턴을 빠져나가 공개 글 표시·
      // 제출 전 경고·최근 검색어·AI 질문 수집에 그대로 남았습니다.
      // 하이픈 글자 묶음이나 숫자가 섞인 값만 가려 "스팀키 등록 방법"·
      // "제품키 확인 방법"·"통관번호 조회 방법"·"주택청약번호 확인
      // 방법" 같은 문장은 그대로 둡니다.
      .replace(/(((?:(?:스팀|게임|라이선스|라이센스|시리얼|제품|윈도우|오피스|인증|활성화|정품|등록|쿠폰|기프트|시디|CD)\s*키\s*(?:코드|번호)?|(?:리딤|교환|등록|활성화|시리얼|라이선스|라이센스)\s*코드|(?:product|licen[cs]e|activation|steam|game|serial|cd)\s*key|통관\s*번호|(?:주택\s*)?청약\s*(?:가입\s*)?번호))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?:[A-Za-z0-9]{3,}(?:-[A-Za-z0-9]{2,}){1,4}|(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4})/gi, '$1[가림]')
      // 장애인등록증·국가유공자증·사회복지사 자격번호, 여행자보험
      // 증서·합격증·자동차 등록번호와 사업 등록·인정·확인서 번호도
      // 공개 글과 같은 기준으로 가립니다.
      .replace(/((((?:장애인\s*등록증\s*(?:번호)?|국가\s*유공자증\s*(?:번호)?|보훈\s*대상자\s*(?:번호)?|사회복지사\s*자격\s*번호|감정\s*평가사\s*등록\s*번호|건설\s*기술인\s*등록\s*번호|여행자\s*보험\s*증서\s*번호|합격증\s*(?:번호)?|(?:자동차|차량|농기계)\s*등록\s*번호|(?:건설업|전기\s*공사업|정보통신\s*공사업|소방시설\s*공사업|주택건설\s*사업자|임대\s*사업자|중개\s*사무소|출판사|신문\s*사업|방송\s*사업자|프로그램|데이터베이스|반도체\s*배치설계|식물\s*신품종|농약|비료|사료|종자업|화장품\s*제조업|다단계\s*판매업|후원\s*방문\s*판매업|기간\s*통신\s*사업자|개인정보\s*처리자|감리원|측량업|지적\s*측량|부동산\s*개발업)\s*등록\s*번호|(?:기업\s*부설\s*연구소|연구개발\s*전담\s*부서)\s*인정\s*번호|나라장터\s*업체\s*등록\s*번호|입찰\s*참가\s*자격\s*등록\s*번호|(?:중소기업|벤처기업|소상공인)\s*확인서\s*(?:번호)?|원산지\s*증명서\s*(?:번호)?|품목\s*제조\s*보고\s*번호|게임물\s*등급\s*분류\s*(?:번호)?|우수\s*제품\s*지정\s*번호|소프트웨어\s*품질\s*인증\s*(?:번호)?|disability\s+(?:card|registration)\s*(?:number|no\.?)|veteran\s+(?:card\s+)?(?:number|no\.?)|social\s+worker\s+licen[cs]e\s*(?:number|no\.?)|travel\s+insurance\s+policy\s*(?:number|no\.?)|vehicle\s+registration\s*(?:number|no\.?)))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?))(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      // 배달·회사 등 주소와 호수·사서함·사업자/법인 번호도
      // 공개 글과 같은 기준으로 가립니다.
      .replace(/(((?:배달지?\s*주소|픽업\s*주소|방문\s*주소|찾아(?:올|갈)\s*주소|회사\s*주소|직장\s*주소|근무지\s*주소|사무실\s*주소))\s*(?:는|은|이|가|:|=)?\s*)(?:(?:[가-힣A-Za-z0-9]+(?:시|도|구|군|동|읍|면|리|로|길)\s*){2,}|[가-힣A-Za-z0-9]+(?:로|길)\s+)(?:\d+(?:-\d+)?\s*)?(?:\d+동\s*)?(?:\d+호)?/g, '$1[가림]')
      .replace(/((((?:(?:원룸|오피스텔|아파트|빌라|주택|집|우리집)\s*호수|호수|(?:우체국\s*)?사서함\s*(?:번호)?|사업자\s*번호|법인\s*번호))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?))(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}(?:호)?/gi, '$1[가림]')
      // 객실·보관함·카드키·열쇠·오디션 지원번호도 공개 글과
      // 같은 기준으로 가립니다.
      .replace(/((((?:(?:객실|호실|룸|방)\s*(?:번호)?|(?:물품|짐)?\s*보관함\s*(?:번호)?|코인\s*(?:락커|로커)\s*(?:번호)?|락커룸\s*(?:번호)?|엘리베이터\s*카드\s*(?:번호)?|카드키\s*(?:번호)?|(?:열쇠|차키|현관키|대문키|도어키)\s*(?:코드\s*)?(?:번호)?|오디션\s*지원\s*(?:번호)?|지원\s*번호|(?:hotel\s+)?room\s*(?:number|no\.?)|locker\s*(?:number|no\.?)|key\s*(?:number|no\.?)|elevator\s+card\s*(?:number|no\.?)))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?))(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      // 학원·공장·여행업 등 업종 등록번호, 어린이집 인가번호,
      // 어업권·광업권, 안전 인증번호도 공개 글과 같은 기준으로
      // 가립니다.
      .replace(/((((?:(?:학원|교습소|공장|여행업|관광\s*사업|자동차\s*정비업|중고\s*자동차\s*매매업|공연장|영화\s*상영관|게임\s*제공업|노래\s*연습장업|동물\s*판매업|동물\s*미용업|반려동물\s*위탁\s*관리업|대부업|탐정업|결혼\s*중개업|직업\s*소개소|유료\s*직업\s*소개\s*사업|자동차\s*대여\s*사업|주유소|석유\s*판매업|독극물\s*판매업|골재\s*채취업|식품\s*제조\s*가공업|식품\s*보존업|스키장업|요트장업|종합\s*체육\s*시설업|자동차\s*경주장|경마장|경륜장|경정장|할부\s*거래업|전자\s*금융업|자산\s*운용업|투자\s*자문업|투자\s*일임업|집합\s*투자업|보험\s*대리점|보험\s*중개사|세무\s*대리인|외부\s*감사인|감정\s*평가\s*법인|창업\s*투자\s*회사|벤처\s*투자\s*회사|할부\s*금융업|리스업|어촌계|농업\s*법인|영농\s*조합\s*법인|농업\s*회사\s*법인|어업\s*회사\s*법인|연구소\s*기업|이력\s*추적\s*관리|복권\s*판매점|우편\s*취급국|치과\s*기공소|방사선\s*작업\s*종사자|산림\s*사업\s*법인|목재\s*수입\s*유통업|종묘\s*생산업|선불\s*전자\s*지급\s*수단\s*발행업|전자\s*지급\s*결제\s*대행업|결제\s*대금\s*예치업|전자\s*고지\s*결제업|직불\s*전자\s*지급\s*수단\s*발행업|전자\s*채권\s*발행업)\s*등록\s*번호|어린이집\s*인가\s*번호|(?:신탁업|부동산\s*투자\s*회사|선박\s*투자\s*회사|상호\s*저축\s*은행|새마을\s*금고|신용\s*협동\s*조합|사회적\s*협동\s*조합)\s*인가\s*번호|(?:약국|안경\s*업소)\s*개설\s*등록\s*번호|담배\s*소매인\s*지정\s*번호|마을\s*기업\s*지정\s*번호|자활\s*기업\s*인정\s*번호|(?:우수\s*조달\s*제품|기술\s*거래\s*기관|기술\s*평가\s*기관|인재\s*육성형\s*중소기업|글로벌\s*강소기업)\s*지정\s*번호|(?:어업권|광업권|채굴권|탐사권)\s*(?:번호)?|(?:성능\s*인증|산림\s*인증|안전\s*인증|어린이\s*제품\s*안전\s*인증|생활\s*용품\s*안전\s*인증|전기\s*용품\s*안전\s*인증)\s*(?:번호)?|방송\s*통신\s*기자재\s*적합\s*인증\s*(?:번호)?|전자파\s*적합\s*등록\s*(?:번호)?|보안\s*적합성\s*검증\s*번호|암호\s*모듈\s*검증\s*번호|(?:academy|factory|travel\s+agency|pharmacy|daycare|kindergarten|fishing\s+right|mining\s+right|loan\s+business|detective|matchmaking\s+agency|employment\s+agency|car\s+rental\s+business|gas\s+station|performance\s+venue|cinema|karaoke|pet\s+shop|optical\s+shop|tobacco\s+retailer|lottery\s+retailer)\s+(?:registration|license|licence|right)?\s*(?:number|no\.?)))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?))(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/ ][A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      // 쉼표 없는 위도·경도 좌표쌍과 EIN·영국 운전면허·NHS·
      // national insurance·sort code·bank account·VAT·aadhaar
      // 영문 개인 번호도 공개 글과 같은 기준으로 가립니다.
      .replace(/((((?:(?<![A-Za-z])(?:ein|itin|nhs\s*(?:number|no\.?)?|national\s+insurance\s*(?:number|no\.?)?|sort\s*code|bank\s+account\s*(?:number|no\.?)?|vat\s*(?:number|no\.?)?|aadhaar\s*(?:number|no\.?)?|(?:driver'?s?|driving)\s+(?:license|licence)\s*(?:number|no\.?)?)))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?))(?=[A-Za-z0-9 /-]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z0-9]{1,}(?=[-/][A-Za-z0-9]))(?:[-/][A-Za-z0-9]{1,}| (?=[A-Za-z0-9]*\d)[A-Za-z0-9]{1,}){0,4}/gi, '$1[가림]')
      .replace(/(?<![\d.])(?:-?(?:[1-8]\d|90)\.\d{4,})\s*(?:,|\/|\s)\s*(?:-?(?:1[0-7]\d|[1-9]\d|180)\.\d{4,})(?![\d.])/g, '[가림]')
          // IMEI·기기 일련번호·시리얼번호·직원/사원번호, 제품키·
          // 라이선스 키·활성화 코드·스팀 키, 문화상품권·해피머니·
          // 기프트카드 핀번호도 공개 글 가림과 같은 기준으로 가립니다.
          .replace(/((?:(?:도서\s*문화\s*상품권|문화\s*상품권|도서\s*상품권|해피머니|컬쳐랜드|북앤라이프|기프트\s*카드|상품권)\s*(?:핀\s*번호|핀|인증\s*번호|번호|코드))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 -]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z](?=-[A-Za-z0-9]))(?:-[A-Za-z0-9]{1,}| [A-Za-z0-9]{2,}){0,4}/gi, '$1[가림]')
          .replace(/((?:(?:IMEI|기기\s*(?:일련\s*)?번호|일련\s*번호|시리얼\s*번호|직원\s*번호|사원\s*번호|제품\s*키|라이선스\s*키|활성화\s*(?:코드|키)|스팀\s*키|시디\s*키|cd\s*key|product\s*key|licen[cs]e\s*key|activation\s*code|serial\s*(?:number|no\.?)|steam\s*key|gift\s*card\s*(?:number|code|pin)))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 -]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z](?=-[A-Za-z0-9]))(?:-[A-Za-z0-9]{1,}| [A-Za-z0-9]{2,}){0,4}/gi, '$1[가림]')
          // 환자·진료·차트·처방전, 국민연금·피보험자·장기요양·
          // 장애등록·보훈, 동물등록, 차대번호(VIN)·엔진번호,
          // 유심(IMSI·ICCID·MEID·EID), 자격증·사건·전자납부 번호도
          // 공개 글 가림과 같은 기준으로 가립니다.
          .replace(/((?:사건\s*번호)\s*(?:는|은|이|가|:|=)?\s*)\d{4}[가-힣]{1,4}\d{1,7}\b/g, '$1[가림]')
          .replace(/(((?:환자\s*번호|진료\s*번호|차트\s*번호|처방전\s*번호|수진자\s*번호|병원\s*등록\s*번호|국민\s*연금(?:\s*가입자)?\s*번호|연금\s*(?:가입자|수급자)?\s*번호|고용\s*보험\s*피보험자\s*번호|피보험자\s*번호|장기\s*요양\s*(?:인정\s*)?번호|장애인?\s*등록\s*번호|국가\s*유공자\s*번호|보훈\s*번호|수급자\s*번호|반려\s*동물\s*등록\s*번호|동물\s*등록\s*번호|차대\s*번호|엔진\s*번호|자격증\s*번호|자격\s*번호|사건\s*번호|전자\s*납부\s*번호|납세자\s*번호|유심\s*(?:카드\s*)?번호|sim\s*카드\s*번호|IMSI(?![A-Za-z])|ICCID(?![A-Za-z])|MEID(?![A-Za-z])|EID(?![A-Za-z])|VIN(?![A-Za-z])|patient\s*(?:number|id)|medical\s*record\s*(?:number|id)|chart\s*number|prescription\s*number|pension\s*(?:number|id)|pet\s*registration\s*(?:number|id)|animal\s*registration\s*(?:number|id)|vehicle\s*identification\s*number|engine\s*number|certificate\s*number))\s*(?:는|은|이|가|:|=|is)?\s*[\"']?)(?=[A-Za-z0-9 -]*\d)(?:[A-Za-z0-9]{2,}|[A-Za-z](?=-[A-Za-z0-9]))(?:-[A-Za-z0-9]{1,}| [A-Za-z0-9]{2,}){0,4}/gi, '$1[가림]')
          // 핀번호·이름표 붙은 개인 번호·괄호 골뱅이 이메일도 공개 글
          // 가림과 같은 기준으로 가립니다.
          .replace(/((?:핀\s*번호|pin\s*번호|카드\s*핀)\s*(?:는|은|이|가|:|=)?\s*)\d{4,8}\b/gi, '$1[가림]')
          .replace(/((?:군번|보험\s*증권\s*번호|증권\s*번호|보험\s*번호|계약\s*번호|회원\s*번호|고객\s*번호|예약\s*번호)\s*(?:는|은|이|가|:|=)?\s*)(?=[A-Za-z0-9-]*\d)[A-Za-z0-9][A-Za-z0-9-]{5,}/g, '$1[가림]')
          .replace(/[A-Za-z0-9._%+-]+\s*[(\[]\s*(?:골뱅이|at|@)\s*[)\]]\s*[A-Za-z0-9-]+(?:\s*(?:[(\[]\s*(?:점|dot|\.)\s*[)\]]|\.)\s*[A-Za-z0-9-]+)+/gi, '[가림]')
          // 해외 전화번호(+44 20 …·0044 …)는 한국 번호 패턴만으로는
          // 국가번호 뒤가 그대로 보였고, 멤버십·마일리지·포인트·스카이패스
          // 번호와 항공 예약 코드(PNR), 보안카드 번호, 오토바이 번호판
          // (서울 강남 가 1234), 17~19자리 카드번호, 게임 아이디도 기존
          // 패턴에 없어 공개 글에 그대로 남았습니다. 조회·발급 방법 같은
          // 일반 문장과 가격(+44,000원)·공연장 주소는 그대로 둡니다.
          .replace(/(?<!\d)(?:\+\d{1,3}|00\d{1,3})[\s.-]\d{1,4}(?:[\s.-]\d{2,4}){2,4}(?!\d)|(?<!\d)\+\d{1,3}[\s.-]\d{2,4}[\s.-]\d{5,8}(?!\d)/g, '[가림]')
          .replace(/((?:멤버십\s*번호|마일리지\s*번호|포인트\s*번호|스카이패스(?:\s*번호)?|아시아나\s*클럽(?:\s*번호)?|탑승권\s*번호)\s*(?:는|은|이|가|:|=)?\s*)(?=[A-Za-z0-9-]*\d)[A-Za-z0-9][A-Za-z0-9-]{5,}/g, '$1[가림]')
          .replace(/((?:보안\s*카드(?:\s*번호)?)\s*(?:는|은|이|가|:|=)?\s*)\d{4}(?:[ ]\d{4}){0,3}\b/g, '$1[가림]')
          .replace(/((?:PNR|pnr|항공\s*예약\s*(?:코드|번호)|예약\s*코드)\s*(?:는|은|이|가|:|=)?\s*)(?:[A-Z0-9]{5,8}|(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{5,8})\b/g, '$1[가림]')
          .replace(/(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)\s+[가-힣]{1,3}\s*[가-힣]\s*\d{4}\b/g, '[가림]')
          .replace(/\b\d{17,19}\b|\b(?:\d{4}[- ]){4}\d{1,3}\b/g, '[가림]')
          .replace(/((?:스팀|배틀넷|닌텐도|플레이스테이션|엑스박스|게임|롤|리그\s*오브\s*레전드|라이엇)\s*(?:아이디|id|닉네임|계정)\s*(?:는|은|이|가|:|=|@)?\s*@?)(?:[A-Za-z0-9][A-Za-z0-9._#-]{2,29}|[가-힣]{2,}#[A-Za-z0-9]{2,5})/gi, '$1[가림]')
          // 여권·면허·주민등록처럼 번호를 말한 경우도 값까지 가립니다.
          .replace(/(여권\s*번호|운전면허\s*번호|면허\s*번호|주민등록\s*번호|주민\s*번호|계좌\s*번호|카드\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*(?:\d{2,6}(?:[ ]\d{2,7}){1,3}|(?=\S*\d)\S+)/gi, '$1 [가림]')
          // 영어·일본어 라벨로 적은 비밀번호·인증 코드·여권/면허/학번·
          // 계좌번호·생년월일은 한국어 라벨 패턴을 빠져나가 그대로 보였습니다.
          // 영어·일본어 화면이 있는 사이트라 같은 기준으로 가립니다.
          // "password is incorrect"·"passport renewal" 같은 일반 문장은
          // 값에 숫자·기호가 섞인 경우만 가려 그대로 둡니다.
          .replace(/(?:(?<![A-Za-z])(?:password|passwd|pwd)\s*(?::|=)\s*["']?\S{4,}|(?<![A-Za-z])(?:password|passwd|pwd)\s+is\s+["']?(?=\S*[\d!@#$%^&*])\S{4,}|(?:パスワード|パスコード|暗証番号)\s*(?:は|:|：|=)\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{4,})/gi, '[가림]')
          .replace(/((?:verification\s*code|security\s*code|one[-\s]?time\s*(?:code|password)|authentication\s*code|認証コード|確認コード|ワンタイムパスワード)\s*(?:is|:|=|は|：)?\s*)(?:\d[ -]?){3,7}\d(?!\d)/gi, '$1[가림]')
          .replace(/((?:(?:passport|driver'?s\s*licen[cs]e)\s*(?:number|no\.?|#)|passport|student\s*(?:id|number)|employee\s*(?:id|number)|パスポート番号|運転免許証?番号|学籍番号|学生番号|社員番号)\s*(?:is|:|=|は|：)?\s*["']?)(?=[A-Za-z0-9-]*\d)[A-Za-z0-9][A-Za-z0-9-]{5,}/gi, '$1[가림]')
          .replace(/((?:bank\s*account|account\s*(?:number|no\.?)|口座番号|口座)\s*(?:is|:|=|は|：)?\s*)(?:[0-9][0-9-]{8,}[0-9]|\d{2,6}(?:[ ]\d{2,7}){1,3})/gi,
            function (m, label) { return m.replace(/\D/g, '').length >= 9 ? label + '[가림]' : m; })
          .replace(/((?:date\s*of\s*birth|birth\s*date|birthday|(?<![A-Za-z])dob(?![A-Za-z])|生年月日)\s*(?:is|:|=|は|：)?\s*)(?:\d{4}\s*(?:[-./]|年)\s*\d{1,2}\s*(?:[-./]|月)\s*\d{1,2}日?|\d{1,2}[-./]\d{1,2}[-./]\d{2,4}|\d{1,2}[-./]\d{1,2}\b)/gi, '$1[가림]')
          // 은행명만 붙인 공백 계좌번호(국민은행 123456 04 123456)와
          // 아멕스(4-6-5)·다이너스(4-6-4) 카드도 같은 기준입니다.
          .replace(/((?:국민|신한|우리|하나|농협|기업|카카오|토스|케이|새마을|우체국|부산|대구|광주|전북|경남|제주|수협|신협|산업)(?:은행|뱅크)\s*(?:계좌\s*)?(?:는|은|이|가|:|=)?\s*)(?:[0-9][0-9-]{8,}[0-9]|\d{2,6}(?:[ ]\d{2,7}){1,3})/g,
            function (m, label) { return m.replace(/\D/g, '').length >= 9 ? label + '[가림]' : m; })
          .replace(/\b(?:3[47]\d{2}[- ]\d{6}[- ]\d{5}|3(?:0[0-5]|[689]\d)\d[- ]\d{6}[- ]\d{4}|3[47]\d{13}|3(?:0[0-5]|[689]\d)\d{11})\b/g, '[가림]')
          .replace(/((?:입금\s*계좌|계좌)\s*(?:는|은|이|가|:|=)?\s*)(?:[0-9][0-9-]{8,}[0-9]|\d{2,6}(?:[ ]\d{2,7}){1,3})/g,
            function (m, label) { return m.replace(/\D/g, '').length >= 9 ? label + '[가림]' : m; })
          // 붙여넣은 토큰·API 키처럼 긴 영숫자 덩어리(JWT 조각 포함)는 통째로 가립니다.
          .replace(/\bBearer\s+\S+/gi, 'Bearer [가림]')
          // 설정 파일(.env)·JSON 형태 비밀값과 Basic 인증·Authorization
          // 헤더 값도 커뮤니티 표시 마스킹과 같은 기준으로 가립니다.
          .replace(/((?<![A-Za-z0-9_-])["']?(?:[A-Za-z][A-Za-z0-9_-]*?(?:secret|token|password|passwd|credentials?)|(?:[A-Za-z][A-Za-z0-9_-]*?[_-])?(?:api|access|private|secret|signing|encryption|master)[_-]?key|(?:[A-Za-z][A-Za-z0-9_-]*?[_-])?service[_-]?role[_-]?key)["']?\s*[:=]\s*["']?)[^\s"',;}\]]{6,}/gi, '$1[가림]')
      // token:·pass:·DB_PASS=처럼 짧은 이름은 앞글자가 있어야 하는
      // 위 환경변수 패턴을 빠져나가, 값에 숫자가 섞인 경우만 가립니다.
      // "token: expired"·"pass: 공연장" 같은 일반 표기는 그대로 둡니다.
          .replace(/((?<![A-Za-z0-9_-])["']?(?:token|pass|(?:[A-Za-z][A-Za-z0-9_-]*?[_-])pass)["']?\s*[:=]\s*["']?)(?=[^\s"',;}\]]*\d)[^\s"',;}\]]{6,}/gi, '$1[가림]')
          .replace(/(\bBasic\s+)(?=[A-Za-z0-9+/=]*[a-z])(?=[A-Za-z0-9+/=]*[A-Z])(?=(?:[A-Za-z0-9+/=]*[\d+/=]|[A-Za-z0-9+/]{16,}))[A-Za-z0-9+/]{8,}={0,2}(?![A-Za-z0-9+/=])/g, '$1[가림]')
          .replace(/(\b[Aa]uthorization\s*[:=]\s*[A-Za-z]+\s+)(?=\S*(?:\d|[a-z]\S*[A-Z]|[A-Z]\S*[a-z]))\S{6,}/g, '$1[가림]')
          // 세션 쿠키 값(sessionid·PHPSESSID·connect.sid·Supabase 인증
          // 쿠키 조각 등)도 커뮤니티 표시 마스킹과 같은 기준으로 가립니다.
          .replace(/((?:__Secure-|__Host-)?(?:sb-[a-z0-9-]+-auth-token(?:\.\d+)?|(?:next-auth|authjs)\.session-token|connect\.sid|PHPSESSID|JSESSIONID|ASP\.NET_SessionId|laravel_session|_session_id|session_?id|__session|remember_(?:user_)?token|auth_token|csrftoken|csrf_token|xsrf-token|XSRF-TOKEN)["']?\s*[:=]\s*["']?)[^\s;,"'<>]{8,}/gi, '$1[가림]')
          .replace(/((?:세션\s*(?:쿠키|아이디|id|값)|로그인\s*쿠키)\s*(?:는|은|이|가|:|=)?\s*["']?)(?=[A-Za-z0-9._~%+/=-]*\d)[A-Za-z0-9][A-Za-z0-9._~%+/=-]{7,}/gi, '$1[가림]')
          // AWS·구글·슬랙·스트라이프·Supabase 개인 토큰·GitLab 키와
          // 구글 OAuth 시크릿(GOCSPX-)·토스페이먼츠 시크릿 키
          // (live_sk_/test_sk_)·메타/인스타그램 토큰(EAAC/IGQVJ)은
          // 커뮤니티 표시 마스킹과 같은 기준으로 따로 가립니다.
          .replace(/\b(?:(?:AKIA|ASIA)[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[A-Za-z0-9-]{10,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|GOCSPX-[A-Za-z0-9_-]{20,}|(?:live|test)_sk_[A-Za-z0-9_-]{16,}|EAAC[A-Za-z0-9]{20,}|IGQVJ[A-Za-z0-9_-]{20,}|whsec_[A-Za-z0-9]{16,}|sbp_[A-Za-z0-9]{20,}|glpat-[A-Za-z0-9_-]{20,})\b/g, '[가림]')
          // 구글 OAuth(ya29.)·SendGrid(SG.)·npm·Shopify·노션·Linear·
          // 허깅페이스·슬랙 앱·PyPI 토큰과 디스코드 봇 토큰은 조각이
          // 32자 미만이라 아래 긴 덩어리 가림을 빠져나가, 커뮤니티 표시
          // 마스킹과 같은 기준으로 통째로 가립니다.
          .replace(/\b(?:ya29\.[A-Za-z0-9_-]{20,}|SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}|npm_[A-Za-z0-9]{30,}|shp(?:at|ca|pa|ss)_[a-f0-9]{32}|ntn_[A-Za-z0-9]{20,}|lin_api_[A-Za-z0-9]{20,}|hf_[A-Za-z0-9]{30,}|xapp-[A-Za-z0-9-]{20,}|pypi-[A-Za-z0-9_.-]{20,}|[A-Za-z0-9_-]{24,28}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{27,})/g, '[가림]')
          // Twilio·DigitalOcean·Mailgun 토큰과 Azure AccountKey,
          // "API 키는 …" 라벨형 비밀값도 커뮤니티 표시 마스킹과
          // 같은 기준으로 가립니다(조각만 남지 않게 통째로).
          .replace(/\b(?:SK[0-9a-f]{32}|do[por]_v1_[0-9a-f]{64}|key-[0-9a-f]{32})\b/g, '[가림]')
          // Groq·xAI·Perplexity·Replicate 토큰과 비밀번호가 박힌 연결
          // 주소도 커뮤니티 표시 마스킹과 같은 기준으로 가립니다.
          // (연결 주소는 조각이 32자 미만이면 긴 덩어리 가림을 빠져나갑니다.)
          .replace(/\b(?:gsk_[A-Za-z0-9]{20,}|xai-[A-Za-z0-9]{20,}|pplx-[A-Za-z0-9]{20,}|r8_[A-Za-z0-9]{20,})\b/g, '[가림]')
          // Resend·Brevo·Figma·노션 구형·Airtable·Doppler·Vault·
          // Sentry 토큰도 커뮤니티 표시 마스킹과 같은 기준입니다.
          .replace(/\b(?:re_[A-Za-z0-9]{20,}|xkeysib-[A-Za-z0-9-]{20,}|figd_[A-Za-z0-9_-]{20,}|secret_[A-Za-z0-9]{20,}|pat[A-Za-z0-9]{14}\.[0-9a-f]{64}|dp\.(?:pt|st|sa|scim|audit|ct)\.[A-Za-z0-9]{20,}|hv[sb]\.[A-Za-z0-9]{20,}|sntrys_[A-Za-z0-9_=-]{20,})(?![A-Za-z0-9])/g, '[가림]')
          // Pinecone·Fireworks·LangSmith·PostHog 개인 키·Grafana·
          // PlanetScale·Contentful·Square 토큰도 커뮤니티 표시
          // 마스킹과 같은 기준입니다. (Square sq0atp- 토큰은 짧아
          // 아래 긴 덩어리 가림을 빠져나갑니다.)
          .replace(/\b(?:pcsk_[A-Za-z0-9_-]{20,}|fw_[A-Za-z0-9]{20,}|lsv2_(?:pt|sk)_[A-Za-z0-9_-]{20,}|phx_[A-Za-z0-9]{20,}|glsa_[A-Za-z0-9]{20,}(?:_[A-Za-z0-9]{4,})?|pscale_(?:tkn|pw|oauth)_[A-Za-z0-9_-]{20,}|CFPAT-[A-Za-z0-9_-]{20,}|sq0(?:atp|csp)-[A-Za-z0-9_-]{16,})(?![A-Za-z0-9])/g, '[가림]')
          // Docker Hub·Apify·Tavily·Cerebras·Jina·Paddle·Polar·
          // New Relic·Atlassian·GitLab 러너/배포·Heroku·Render·
          // OneSignal·Axiom·Honeycomb·Cal.com·HubSpot·1Password
          // 서비스 계정·WooCommerce 토큰도 커뮤니티 표시 마스킹과
          // 같은 기준입니다. (GitLab glrt-/gldt- 토큰은 짧아 아래
          // 긴 덩어리 가림을 빠져나갑니다.)
          .replace(/\b(?:dckr_pat_[A-Za-z0-9_-]{20,}|apify_api_[A-Za-z0-9]{20,}|tvly-(?:dev-)?[A-Za-z0-9]{20,}|csk-[A-Za-z0-9]{20,}|jina_[A-Za-z0-9]{20,}|pdl_(?:live|test)_apikey_[A-Za-z0-9]{20,}|polar_oat_[A-Za-z0-9]{20,}|NRAK-[A-Za-z0-9]{20,}|ATATT3xFfGF0[A-Za-z0-9_=-]{20,}|gl(?:rt|dt|soat|cbt)-[A-Za-z0-9_-]{16,}|HRKU-[A-Za-z0-9-]{20,}|rnd_[A-Za-z0-9]{20,}|os_v2_(?:app|org)_[A-Za-z0-9]{20,}|xaat-[A-Za-z0-9]{20,}|hcaik_[A-Za-z0-9]{20,}|cal_(?:live|test)_[A-Za-z0-9]{20,}|pat-(?:na1|eu1)-[A-Za-z0-9-]{20,}|ops_eyJ[A-Za-z0-9_-]{20,}|c[ks]_[0-9a-f]{32,}|tskey-(?:auth|api|client)-[A-Za-z0-9_-]{20,}|fo1_[A-Za-z0-9_-]{20,}|fm1_[A-Za-z0-9_-]{20,}|dapi[0-9a-f]{32}(?:-\d+)?)(?![A-Za-z0-9])/g, '[가림]')
          .replace(/(\b[a-z][a-z0-9+.-]{1,30}:\/\/)[^\s/@:]*:[^\s/@]+@/gi, '$1[가림]@')
          .replace(/((?:AccountKey|SharedAccessKey)\s*=\s*)[A-Za-z0-9+/=]{8,}/gi, '$1[가림]')
      // 구글 리프레시 토큰(1//…)·FCM 서버 키(AAAA…:APA91b…)·Neon
      // 비밀번호(npg_)·PayPal 액세스 토큰(A21AA…)도 그 값만으로 계정·
      // 푸시 발송·DB·결제에 들어갈 수 있어 같은 기준으로 가립니다.
      // 클라이언트 시크릿·어드민 키·웹훅 시크릿·리프레시 토큰처럼
      // 이름표가 붙은 비밀도 아래 라벨 목록에 넣어 함께 가립니다.
          .replace(/(?<![A-Za-z0-9_-])(?:1\/\/[A-Za-z0-9_-]{20,}|AAAA[A-Za-z0-9_-]{7}:APA91b[A-Za-z0-9_-]{20,}|npg_[A-Za-z0-9]{8,}|A21AA[A-Za-z0-9_-]{20,})(?![A-Za-z0-9_-])/g, '[가림]')
          .replace(/((?:API\s*키|시크릿\s*키|비밀\s*키|액세스\s*키|인증\s*키|앱\s*키|어드민\s*키|관리자\s*키|서버\s*키|서명\s*키|마스터\s*키|클라이언트\s*시크릿|웹훅\s*시크릿|액세스\s*토큰|인증\s*토큰|리프레시\s*토큰|갱신\s*토큰|세션\s*토큰|api\s*key|secret\s*key|access\s*token|app\s*key|admin\s*key|server\s*key|master\s*key|client\s*secret|webhook\s*secret|signing\s*secret|refresh\s*token|session\s*token)\s*(?:는|은|이|가|:|=|is\b)?\s*["']?)(?=[A-Za-z0-9._~+/=-]*\d)[A-Za-z0-9][A-Za-z0-9._~+/=-]{7,}/gi, '$1[가림]')
          // 디스코드·슬랙 웹훅 주소와 텔레그램 봇 토큰도 같은 기준입니다.
          // 슬랙 웹훅 마지막 조각은 32자 미만이라 아래 긴 덩어리 가림을
          // 빠져나갑니다.
          .replace(/(?<![A-Za-z0-9.-])(?:https?:\/\/)?(?:(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d{17,20}\/[A-Za-z0-9_-]{20,}|hooks\.slack\.com\/services\/T[A-Z0-9]{8,}\/B[A-Z0-9]{8,}\/[A-Za-z0-9]{20,})|(?<!\d)\d{8,10}:AA[A-Za-z0-9_-]{30,}(?![A-Za-z0-9_-])/gi, '[가림]')
          // 인증 링크 토큰(access_token·token_hash 등)과 초대·추천인
          // 코드도 계정·혜택에 그대로 쓰이는 비밀값이라 가립니다.
          // (주소 쿼리·프래그먼트는 아래에서 통째로도 가립니다.)
          .replace(/((?:^|[\s?&#])(?:access_token|refresh_token|provider_token|provider_refresh_token|token_hash|api_key|apikey|verification_code|token|secret|session|auth|code|key|sig|signature|x-amz-signature|x-goog-signature)=)[A-Za-z0-9._~%+/=-]{8,}/gi, '$1[가림]')
          // pwd·passcode·pin·auth_code처럼 이름 자체가 비밀인 대입은
          // 값이 짧아도 가립니다(커뮤니티 표시 가림과 같은 기준).
          .replace(/((?:^|[\s?&#])(?:pwd|passcode|pass_code|pin|pin_code|authcode|auth_code|otp|otp_code|verification|confirm_code|login_code|security_code|one_time_code)=)[A-Za-z0-9._~%+/=-]{4,}/gi, '$1[가림]')
          .replace(/(((?:초대\s*코드|추천인\s*코드))\s*(?:는|은|이|가|:|=)?\s*)[A-Za-z0-9][A-Za-z0-9-]{5,}/g, '$1[가림]')
          // 카카오페이·토스 송금 링크와 줌·구글미트 회의 링크/아이디도
          // 받는 사람·회의 참석자를 특정할 수 있어 가립니다.
          .replace(/(?<![A-Za-z0-9.-])(?:https?:\/\/)?(?:qr\.kakaopay\.com\/[A-Za-z0-9_-]+|toss\.me\/[A-Za-z0-9_-]+|(?:[A-Za-z0-9-]+\.)?zoom\.us\/j\/\d+(?:\?[^\s]*)?|meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3})/gi, '[가림]')
          .replace(/(((?:줌|zoom|회의)\s*(?:아이디|id))\s*(?:는|은|이|가|:|=)?\s*)\d{3}[- ]?\d{3,4}[- ]?\d{4}\b/gi, '$1[가림]')
          .replace(/[A-Za-z0-9_-]{32,}/g, '[가림]')
          // 회원 ID 같은 UUID와 IP 주소도 계정·기기를 특정할 수 있어 가립니다.
          .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[가림]')
          // 암호화폐 지갑 주소와 공백으로 나눠 쓴 IBAN은 위 긴 덩어리
          // 가림을 빠져나가, 커뮤니티 표시 마스킹과 같은 기준으로 가립니다.
          .replace(/(?<![A-Za-z0-9])(?:0x[0-9a-fA-F]{40}|bc1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34}|T[1-9A-HJ-NP-Za-km-z]{33})(?![A-Za-z0-9])|(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?(?![A-Za-z0-9])/g, '[가림]')
          .replace(/(((?:지갑|월렛|wallet)\s*(?:주소|address)?)\s*(?:는|은|이|가|:|=)?\s*)[A-Za-z0-9]{26,}/gi, '$1[가림]')
          .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[가림]')
          // IPv6·MAC 주소도 같은 기준입니다(시각 표기는 유지).
          .replace(/(?<![0-9A-Za-z:])(?:(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:){1,6}:(?:[0-9a-f]{1,4}:?){0,6}|::[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6}|(?:[0-9a-f]*[a-f][0-9a-f]*:){2,7}[0-9a-f]{1,4})(?![0-9A-Za-z:])|(?<![0-9A-Za-z])(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}(?![0-9A-Za-z])/gi, '[가림]')
          // 정밀 GPS 좌표(위도·경도)도 집 위치를 특정할 수 있어 가립니다.
          .replace(/-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}/g, '[가림]')
          .replace(/((?:위도|경도)\s*(?:는|은|이|가|:|=)?\s*)-?\d{1,3}\.\d{3,}/g, '$1[가림]')
          // 출생 연도 표기(1990년생, 90년생)
          .replace(/(?:19|20)\d{2}년생/g, '[가림]년생')
          .replace(/\b\d{2}년생/g, '[가림]년생')
          // 카톡·인스타 등 연락용 아이디를 말한 경우
          .replace(/(카카오톡|카톡|인스타그램|인스타|instagram|insta|텔레그램|telegram|디스코드|discord)\s*(아이디|id|계정)?\s*(는|은|이|가|:|=|@)?\s*@?(?![A-Za-z0-9._]*\.(?:com|me|net|gg)(?![A-Za-z0-9]))[A-Za-z0-9][A-Za-z0-9._]{2,29}/gi, '$1 [가림]')
          // 라인 아이디(코러스 라인·라인업과 구분해 아이디가 붙을 때만)와
          // 텔레그램·디스코드 등 초대 링크도 연락처라 가립니다.
          .replace(/(라인|line)\s*(아이디|id|계정)\s*(는|은|이|가|:|=|@)?\s*@?[A-Za-z0-9._]{3,30}/gi, '$1 [가림]')
          .replace(/(?<![A-Za-z0-9.-])(?:https?:\/\/)?(?:t\.me|telegram\.me|discord\.gg|discord\.com\/invite|line\.me|wa\.me|chat\.whatsapp\.com)\/\S*/gi, '[가림]')
          // 외국인등록번호(뒷자리 첫 숫자 5~8)와 공백·점 구분자 형태까지
          // 커뮤니티 표시 마스킹(js/app.js communityCleanText)과 같은 기준.
          .replace(/\d{6}(?:\s*[-._/·•:]\s*|\s+)\d{7}/g, '[가림]')
          .replace(/\b\d{13}\b/g, '[가림]')
          .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[가림]')
          // SNS·메신저 아이디(@핸들)와 오픈채팅 주소는 연락처라 가립니다.
          .replace(/(^|\s)@[A-Za-z0-9._]{3,30}\b/g, '$1[가림]')
          // 카카오 채널(pf.kakao.com)과 네이버 밴드 초대 링크·아이디도
          // 연락처라 가립니다("밴드"는 아이디·id·계정이 붙을 때만).
          .replace(/(?:open|pf)\.kakao\.com\/\S+/gi, '[가림]')
          .replace(/(네이버\s*밴드|밴드|band)\s*(아이디|id|계정)\s*(는|은|이|가|:|=|@)?\s*@?[A-Za-z0-9._]{3,30}/gi, '$1 [가림]')
          .replace(/(?<![A-Za-z0-9.-])(?:https?:\/\/)?band\.us\/\S*/gi, '[가림]')
          // 트위터(X)·틱톡·유튜브·페이스북·스레드 아이디와 SNS 프로필
          // 링크도 같은 연락처라 가립니다(영상·게시물 링크는 유지).
          .replace(/(트위터|틱톡|유튜브|페이스북|스레드)\s*(아이디|id|계정|채널)?\s*(는|은|이|가|:|=|@)?\s*@?[A-Za-z0-9][A-Za-z0-9._]{2,29}/gi, '$1 [가림]')
          .replace(/(?<![A-Za-z])(twitter|tiktok|youtube|facebook|threads|[Xx])\s*(아이디|id|계정|채널)\s*(는|은|이|가|:|=|@)?\s*@?[A-Za-z0-9][A-Za-z0-9._]{2,29}/gi, '$1 [가림]')
          .replace(/(?<![A-Za-z0-9.-])(?:https?:\/\/)?(?:www\.)?(?:facebook\.com\/profile\.php\?id=\d+|instagram\.com\/(?!p\/|reel\/|reels\/|stories\/|explore\/|accounts\/)[A-Za-z0-9][A-Za-z0-9._-]{2,29}|(?:x|twitter)\.com\/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|tiktok\.com\/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29}|(?:vm|vt)\.tiktok\.com\/[A-Za-z0-9]{4,}|youtube\.com\/(?:@|c\/|channel\/|user\/)[A-Za-z0-9][A-Za-z0-9._-]{2,29}|facebook\.com\/(?!watch|groups\/|events\/|share\/)[A-Za-z0-9][A-Za-z0-9._-]{2,29}|threads\.net\/@?[A-Za-z0-9][A-Za-z0-9._-]{2,29})/gi, '[가림]')
          // 네이버·깃허브·구글·블로그 아이디와 블로그·깃허브·
          // 링크인바이오 프로필 링크도 같은 연락처라 가립니다.
          .replace(/(?<![A-Za-z0-9.-])(?:https?:\/\/)?(?:www\.|m\.)?(?:blog\.naver\.com\/[^\s?]*\?[^\s]*?blogId=[A-Za-z0-9][A-Za-z0-9._-]{2,29}|blog\.naver\.com\/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|github\.com\/(?!login\b|settings\b|explore\b|features\b|pricing\b|about\b|join\b|search\b)[A-Za-z0-9][A-Za-z0-9-]{0,38}|linktr\.ee\/[A-Za-z0-9][A-Za-z0-9._-]{2,29}|velog\.io\/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|brunch\.co\.kr\/@[A-Za-z0-9][A-Za-z0-9._-]{2,29}|(?!(?:www|m)\.tistory\.com)[A-Za-z0-9][A-Za-z0-9-]{2,29}\.tistory\.com)/gi, '[가림]')
          .replace(/((?:네이버|깃허브|구글|블로그)\s*(?:블로그\s*)?(?:아이디|id|계정|주소)\s*(?:는|은|이|가|:|=|@)?\s*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}/gi, '$1 [가림]')
          // 뱅킹·증권사·쇼핑·OTT 계정 아이디도 같은 기준입니다.
          .replace(/((?:(?:인터넷\s*뱅킹|모바일\s*뱅킹|뱅킹|은행|증권사|증권|카드사|보험사|카카오|삼성|쿠팡|넷플릭스|티빙|웨이브|왓챠|배달의민족|요기요|당근마켓|번개장터|중고나라|11번가|지마켓|옥션|네이버\s*페이|카카오\s*페이|토스|페이코|(?<![A-Za-z])(?:internet\s+banking|mobile\s+banking|banking|netflix|coupang|samsung|kakao))\s*(?:아이디|id|계정|account)(?:\s*(?:아이디|id))?\s*(?:는|은|이|가|:|=|@|is)?\s*@?))[A-Za-z0-9][A-Za-z0-9._-]{2,29}/gi, '$1 [가림]')
          .replace(/((?<![A-Za-z])(?:naver|github|google)\s*(?:아이디|id|계정)\s*(?:는|은|이|가|:|=|@)?\s*@?)[A-Za-z0-9][A-Za-z0-9._-]{2,29}/gi, '$1 [가림]')
          // 주소에 붙은 토큰·코드가 새지 않게 쿼리스트링과
          // 값이 붙은 프래그먼트(#access_token=… 등)를 통째로 가립니다.
          .replace(/(https?:\/\/[^\s?]+)\?[^\s]*/g, '$1?[가림]')
          .replace(/(https?:\/\/[^\s#]+)#[^\s]*=[^\s]*/g, '$1#[가림]')
          // 국제 표기(+82)와 괄호 지역번호((010) 1234-5678) 전화번호까지 가립니다.
          .replace(/\(\+82\)\s*1[016789][-. /_·•:;,~|★☆#*+=]?\d{3,4}[-. /_·•:;,~|★☆#*+=]?\d{4}|\(?0\d{1,2}\)\s*\d{3,4}[-. /_·•:;,~|★☆#*+=]?\d{4}/g, '[가림]')
          .replace(/(?:\+82|0082)[-. /_·•:;,~|★☆#*+=]?1[016789][-. /_·•:;,~|★☆#*+=]?\d{3,4}[-. /_·•:;,~|★☆#*+=]?\d{4}/g, '[가림]')
          .replace(/(?:01[016789]|02|0[3-9]\d)[-. /_·•:;,~|★☆#*+=]?\d{3,4}[-. /_·•:;,~|★☆#*+=]?\d{4}/g, '[가림]')
          // 숫자를 한 자리씩 띄우거나 별표·샵 기호를 끼운 전화번호도 가립니다.
          .replace(/(?<!\d)(?:0[-\s★☆#*+=.]?1[-\s★☆#*+=.]?[016789]|01[016789]|0[-\s★☆#*+=.]?2|0[-\s★☆#*+=.]?[3-9][-\s★☆#*+=.]?\d)(?:[-\s★☆#*+=./_·•:;,~|]?\d){7,8}/g, '[가림]')
          // 생년월일 표기(1990-01-01, 1990.1.1, 1990년 1월 1일)
          .replace(/(?:19\d{2}|200\d|201[0-5])\s*[-./]\s*(?:0?[1-9]|1[0-2])\s*[-./]\s*(?:0?[1-9]|[12]\d|3[01])/g, '[가림]')
          .replace(/(?:19\d{2}|200\d|201[0-5])년\s*\d{1,2}월\s*\d{1,2}일/g, '[가림]')
          // 두 자리 연도 생년월일(생일은 90-01-01, 90년 1월 1일)도 가립니다.
          // 아래 연도 없는 생일 패턴이 앞부분만 먼저 가리지 않게 앞에 둡니다.
          .replace(/(생일|생년월일)\s*(은|는|이|가|:|=)?\s*\d{2}\s*[-./]\s*(?:0?[1-9]|1[0-2])\s*[-./]\s*(?:0?[1-9]|[12]\d|3[01])\b/g, '$1 [가림]')
          .replace(/\b\d{2}년\s*(?:0?[1-9]|1[0-2])월\s*(?:0?[1-9]|[12]\d|3[01])일/g, '[가림]')
          // 연도 없는 생일 표기(생일은 3월 5일, 생년월일 3/5)도 가립니다.
          .replace(/(생일|생년월일)\s*(은|는|이|가|:|=)?\s*\d{1,2}월\s*\d{1,2}일/g, '$1 [가림]')
          .replace(/(생일|생년월일)\s*(은|는|이|가|:|=)?\s*\d{1,2}[-./]\d{1,2}\b/g, '$1 [가림]')
          // 카드·계좌번호처럼 하이픈·점·공백으로 이어진 숫자 묶음
          .replace(/\d{4}[-. /_·•:;,~|★☆#*+=]\d{4}[-. /_·•:;,~|★☆#*+=]\d{4}[-. /_·•:;,~|★☆#*+=]\d{4}/g, '[가림]')
          .replace(/\d{2,6}(?:-\d{2,6}){2,}/g, m => m.replace(/\D/g, '').length >= 9 ? '[가림]' : m)
          // 상세 주소(도로명 번지, 동·호수)와 자기소개 이름
          .replace(/[가-힣]+(?:로|길)\s*\d+(?:-\d+)?/g, '[가림]')
          .replace(/\d+동\s*\d+호/g, '[가림]')
          .replace(/(?:[가-힣A-Za-z0-9]+)?(?:아파트|빌라|오피스텔|맨션)\s*\d+호/g, '[가림]')
          // CVC·카드 유효기간도 카드번호와 함께 쓰이는 비밀값이라 가립니다.
          .replace(/((?:(?<![A-Za-z])(?:cvc|cvv|cid)|보안\s*코드|카드\s*(?:뒷면|뒤)\s*(?:보안\s*)?(?:번호|코드)?)\s*(?:번호|코드)?\s*(?:는|은|이|가|:|=)?\s*)\d{3,4}\b/gi, '$1[가림]')
          .replace(/((?:카드\s*)?유효기간\s*(?:은|는|이|가|:|=)?\s*)(?:0?[1-9]|1[0-2])\s*\/\s*(?:2[5-9]|3\d)\b(?!\s*까지)/g, '$1[가림]')
          .replace(/(내 이름은|제 이름은|이름은|이름이)\s*(?!(뭐|무엇|어떻게|왜|언제))[가-힣]{2,4}/g, '$1 [가림]')
          .replace(/(저는|나는|전)\s*[가-힣]{2,4}(입니다|이에요|예요|이야|야)(?=[\s,.!?]|$)/g, '$1 [가림]$2')
          .replace(/(저는|나는|전)\s*[가-힣]{2,4}(라고|이라)\s*(해요|합니다|불러)/g, '$1 [가림]$2 $3')
          // 학교+학년·반 조합은 미성년 회원을 특정할 수 있어 함께 가립니다.
          // (대학교 이름만 묻는 질문은 그대로 둡니다.)
          .replace(/[가-힣A-Za-z0-9]+(?:초등학교|중학교|고등학교)\s*\d학년(?:\s*\d반)?/g, '[가림]')
          .replace(/등록된 이름은\s*\S+/g, '등록된 이름은 [가림]')
          // 이름 자기소개 변형("내 이름 홍길동", "이름 홍길동이야")도 가립니다.
          // "이름은 뭐예요" 같은 질문은 가리지 않습니다.
          .replace(/(내 이름|제 이름|이름)\s*(은|는|이|가)?\s*(?!(뭐|무엇|어떻게|왜|언제))[가-힣]{2,4}(?=[\s,.!?]|이야|예요|입니다|$)/g, '$1 [가림]')
          // 시·구·동까지 말한 주소와 아파트 이름+동 조합도 가립니다.
          .replace(/[가-힣]+(?:특별시|광역시|특별자치시|시)\s*[가-힣]+구\s*[가-힣0-9]+동/g, '[가림]')
          .replace(/[가-힣A-Za-z0-9]+아파트\s*\d+동/g, '[가림]')
          // 월·일만 말한 생일 표기(3월 5일생)도 가립니다.
          .replace(/\d{1,2}월\s*\d{1,2}일생/g, '[가림]')
          // 골뱅이·닷, (at)/(dot)으로 풀어 쓴 이메일도 가립니다.
          .replace(/[A-Za-z0-9._%+-]+\s*(?:골뱅이|@|\(at\)|\[at\]|\{at\})\s*[A-Za-z0-9.-]+\s*(?:닷|점|\.|\(dot\)|\[dot\]|\{dot\})\s*(com|net|kr|org|io|me)\b/gi, '[가림]')
          .replace(/\b[A-Za-z0-9._%+-]+\s+at\s+[A-Za-z0-9-]+\s+dot\s+(com|net|kr|org|io|me)\b/gi, '[가림]')
          // 차량 번호판(12가3456, 123가 4567)도 가립니다.
          .replace(/\b\d{2,3}[가나다라마거너더러머버서어저고노도로모보소오조구누두루무부수우주아바사자배하허호]\s?\d{4}\b/g, '[가림]')
          // 예매·주문·운송장 번호, 기프티콘·쿠폰 코드, 공동현관·
          // 도어락 번호도 조회·사용에 쓰이는 값이라 가립니다.
          .replace(/(((?:예매\s*번호|티켓\s*번호|주문\s*번호|운송장\s*번호|송장\s*번호|접수\s*번호|신청\s*번호|기프티콘\s*(?:번호|코드)|상품권\s*(?:번호|코드)|쿠폰\s*(?:번호|코드)))\s*(?:는|은|이|가|:|=)?\s*)[A-Za-z0-9][A-Za-z0-9-]{5,}/g, '$1[가림]')
          .replace(/(((?:공동\s*현관|도어락)\s*(?:비밀번호|비번|번호|코드)?\s*(?:는|은|:|=)?\s*[#*]?))\d{4,8}[*#]?\b/g, '$1[가림]')
          // 신용점수·장기요양등급 같은 등급과 연금·급여 수령액, 대출·
          // 계좌 잔액, 카드 한도, 월급·연봉 금액도 같은 기준으로 가립니다.
          .replace(/((((?:신용\s*(?:점수|등급)|장기\s*요양\s*등급|상이\s*등급|장애\s*정도|(?:병역\s*판정\s*)?신체\s*등급|건강\s*등급|보험\s*등급|credit\s*(?:score|rating)))\s*(?:는|은|이|가|:|=|is)?\s*)["']?)(?:\d{2,4}\s*점|\d\s*(?:등급|급)|심한\s*장애|심하지\s*않은\s*장애|\d{2,4}(?!\s*(?:가지|개|단계|방법)))/gi, '$1[가림]')
          .replace(/((((?:(?:기초|국민|퇴직|개인|주택|농지)\s*연금|실업\s*급여|육아\s*휴직\s*급여|아동\s*수당|부모\s*급여|건강\s*보험료|국민\s*연금\s*보험료|고용\s*보험료|산재\s*보험료|학자금\s*대출\s*잔액|전세\s*자금\s*대출|대출\s*잔액|연체\s*(?:금액|액)|카드\s*(?:이용\s*)?한도|이용\s*한도|(?:계좌|통장)\s*잔액|카드\s*(?:사용액|이용액|결제\s*예정\s*금액)|월급|연봉|급여액|소득\s*금액))(?:\s*(?:수령액|수급액|금액|액))?\s*(?:는|은|이|가|:|=)?\s*)["']?)(?:월\s*|연\s*)?(?:\d[\d,]*(?:\.\d+)?\s*(?:억|천만|만|천)\s*)?\d[\d,]*(?:\.\d+)?\s*(?:억|천만|만|천)?\s*원/g, '$1[가림]')
          .replace(/((((?:account\s*balance|salary|annual\s*income))\s*(?:is|:|=)?\s*)["']?)\$?\d[\d,]*(?:\.\d+)?/gi, '$1[가림]')
          // 운전 벌점·혈중알코올농도·체납액·소득분위/구간·수형번호도
          // 면허·형사·금융 상태와 가구 소득을 드러내 같은 기준으로
          // 라벨 뒤 값만 가립니다.
      .replace(/(((?:누적\s*)?벌점)\s*(?:은|는|이|가|:|=)?\s*)\d{1,3}\s*점?/g, '$1[가림]')
      .replace(/(((?:혈중\s*)?알코올\s*농도)\s*(?:는|은|이|가|:|=)?\s*)\d+(?:\.\d+)?\s*%?/g, '$1[가림]')
      .replace(/(((?:세금\s*)?체납\s*(?:액|금액)?)\s*(?:은|는|이|가|:|=)?\s*)(?:\d[\d,]*(?:\.\d+)?\s*(?:억|천만|만|천)\s*)?\d[\d,]*(?:\.\d+)?\s*(?:억|천만|만|천|원)/g, '$1[가림]')
      .replace(/(((?:학자금\s*)?(?:소득\s*(?:분위|구간)|지원\s*구간))\s*(?:은|는|이|가|:|=)?\s*)\d{1,2}\s*(?:분위|구간)?/g, '$1[가림]')
      .replace(/(((?:수형\s*(?:자\s*)?|수용\s*|재소자\s*)번호)\s*(?:는|은|이|가|:|=)?\s*)[A-Za-z0-9][A-Za-z0-9-]{1,}/g, '$1[가림]')
          // 혈압·혈당·콜레스테롤·체지방률·BMI·시력·몸무게 같은
          // 건강 수치와 임신 주수·출산 예정일·생리 주기 같은
          // 임신·생리 상태도 같은 기준으로 라벨 뒤 값만 가립니다.
    .replace(/((혈압)\s*(?:은|는|이|가|:|=)?\s*)\d{2,3}\s*\/\s*\d{2,3}\s*(?:mmHg)?/gi, '$1[가림]')
    .replace(/(((?:수축기|이완기)(?:\s*혈압)?)\s*(?:은|는|이|가|:|=)?\s*)\d{2,3}\b/g, '$1[가림]')
    .replace(/(((?:(?:공복|식후)\s*)?혈당|당화\s*혈색소|HbA1c|(?:총|LDL|HDL)?\s*콜레스테롤|중성\s*지방|체지방률|BMI|체질량\s*지수|허리\s*둘레|몸무게|체중)(?:\s*수치)?\s*(?:은|는|이|가|:|=)?\s*)\d+(?:\.\d+)?\s*(?:%|mg\/dL|mmHg|cm|kg|킬로(?:그램)?|센티(?:미터)?)?/gi, '$1[가림]')
    .replace(/((시력)\s*(?:은|는|이|가|:|=)?\s*)(?:(?:왼쪽|오른쪽|좌|우)\s*)?-?\d(?:\.\d+)?(?:\s*(?:왼쪽|오른쪽|좌|우)\s*-?\d(?:\.\d+)?)?/g, '$1[가림]')
    .replace(/(((?:안경|렌즈)\s*도수)\s*(?:는|은|이|가|:|=)?\s*)[+-]?\d+(?:\.\d+)?\s*(?:디옵터|D)?/g, '$1[가림]')
    .replace(/[+-]?\d+(?:\.\d+)?\s*디옵터/g, '[가림]')
    .replace(/((임신\s*(?:주수\s*(?:는|은|이|가|:|=)?)?\s*))\d{1,2}\s*주(?:차)?/g, '$1[가림]')
    .replace(/(((?:출산\s*예정일|마지막\s*생리일|생리\s*시작일|배란일))\s*(?:은|는|이|가|:|=)?\s*)(?:(?:\d{4}\s*년\s*)?\d{1,2}\s*월\s*\d{1,2}\s*일|\d{4}[-.\/]\d{1,2}[-.\/]\d{1,2})/g, '$1[가림]')
    .replace(/((생리\s*주기)\s*(?:는|은|이|가|:|=)?\s*)\d{1,2}\s*일/g, '$1[가림]')
    // 학점·내신·수능 등급/백분위·토익 같은 어학 점수·전교 등수는
    // 본인 학업 성적을 그대로 드러내는데 기존 패턴에 없어 공개 글
    // 표시·제출 전 경고·최근 검색어와 AI 질문 수집에 그대로 남았습
    // 니다. 라벨 뒤 값만 가려 "학점 계산 방법"·"토익 공부 방법"·
    // "수능 등급컷"·"내신 반영 비율" 같은 문장은 그대로 둡니다.
    .replace(/(((?:학점|GPA|평점\s*평균))\s*(?:은|는|이|가|:|=)?\s*)\d(?:\.\d{1,2})?(?!\d)(?:\s*\/\s*\d(?:\.\d)?)?/gi, '$1[가림]')
    .replace(/(((?:내신|수능|모의\s*고사)(?:\s*(?:등급|백분위|표준\s*점수))?)\s*(?:은|는|이|가|:|=)\s*)\d{1,3}(?:\.\d+)?(?!\d)\s*(?:등급|백분위|점|%)?/g, '$1[가림]')
    .replace(/(((?:내신|수능|모의\s*고사))\s*)\d(?:\.\d+)?\s*(?:등급|백분위)/g, '$1[가림]')
    .replace(/((내신)\s*)\d\.\d+/g, '$1[가림]')
    .replace(/(((?:표준\s*점수|백분위))\s*(?:는|은|이|가|:|=)?\s*)\d{1,3}(?:\.\d+)?(?!\d)/g, '$1[가림]')
    .replace(/(((?:토익\s*스피킹|토익|토플|텝스|아이엘츠|TOEIC|TOEFL|TEPS|IELTS)(?:\s*(?:점수|성적))?)\s*(?:은|는|이|가|:|=)?\s*)\d{1,4}(?:\.\d)?(?!\d)(?!\s*(?:년|월|일|회|차))\s*점?/gi, '$1[가림]')
    .replace(/(((?:오픽|OPIc|OPIC)(?:\s*(?:등급|레벨))?)\s*(?:은|는|이|가|:|=)?\s*)(?:AL|IH|IM[123]?|IL|NH|NM|NL)\b/g, '$1[가림]')
    .replace(/(((?:HSK|JLPT|JPT)(?:\s*(?:등급|레벨|점수))?)\s*(?:은|는|이|가|:|=)?\s*)(?:N[1-5]|\d\s*급|\d{3,4}\s*점)/gi, '$1[가림]')
    .replace(/(((?:전교|학년|반|학교)?\s*(?:등수|석차))\s*(?:는|은|이|가|:|=)?\s*)\d{1,4}(?!\d)\s*(?:등|위)?/g, '$1[가림]')
    // 순자산·총자산·자산 규모·내 집값, 연금 수령액·적립금·잔액,
    // 4대보험료·급여 공제액·소득세, 사업·임대·기타 소득·배당금,
    // 실업·구직급여·보훈 보상금, 월 지출·생활비와 주식·코인 보유
    // 수량, 산재 장해등급은 본인 자산·소득 상태를 그대로 드러내는데
    // 기존 패턴에 없어 공개 글 표시·제출 전 경고·최근 검색어와 AI
    // 질문 수집에 그대로 남았습니다. 라벨 뒤 값만 가려 "순자산 계산
    // 방법"·"주식 보유 수량 확인 방법"·"집값 전망"·"실업급여 계산
    // 방법" 같은 문장은 그대로 둡니다.
    .replace(/(((?:순자산|총자산|(?:자산\s*규모|내\s*집값|우리\s*집값)\s*(?:은|는|이|가)|(?:국민\s*연금|퇴직\s*연금|개인\s*연금|주택\s*연금|연금\s*저축|연금)\s*(?:예상\s*)?(?:월\s*)?(?:수령액|적립금|잔액)|4대\s*보험료|사대\s*보험료|급여\s*공제액|공제액|종합\s*소득세|지방\s*소득세|소득세|사업\s*소득|임대\s*소득|근로\s*소득|기타\s*소득|부업\s*소득|연봉\s*외\s*소득|배당\s*소득|배당금|실업\s*급여\s*일액|실업\s*급여|구직\s*급여|보훈\s*보상금|장해\s*보상금|이번\s*달\s*지출|월\s*지출|지출액|생활비)\s*(?:은|는|이|가|:|=)?\s*["']?))(?:월\s*|연\s*|하루\s*)?(?:\d[\d,]*(?:\.\d+)?\s*(?:억|천만|만|천)\s*)?\d[\d,]*(?:\.\d+)?\s*(?:(?:억|천만|만|천)\s*원?|원)/g, '$1[가림]')
    .replace(/(((?:주식|코인|가상\s*자산)\s*보유\s*수량)\s*(?:은|는|이|가|:|=)?\s*)\d[\d,]*(?:\.\d+)?\s*(?:주|개)/g, '$1[가림]')
    .replace(/(((?:주식|코인|비트코인|이더리움|가상\s*자산))\s*)\d[\d,]*(?:\.\d+)?\s*(?:주|개)(?=\s*보유)/g, '$1[가림]')
    .replace(/(((?:산재\s*)?장해\s*등급)\s*(?:은|는|이|가|:|=)?\s*)\d{1,2}\s*급/g, '$1[가림]')
    // 종교·신앙, 지지 정당·정치 성향, 성적 지향·성별 정체성 값과
    // 가족 이름도 공개 글과 같은 기준으로 가립니다.
    .replace(/(((?:내\s*)?(?:종교|신앙))\s*(?:은|는|이|가|:|=)?\s*)(?:불교|기독교|개신교|천주교|가톨릭|이슬람교|무슬림|힌두교|유대교|원불교|천도교|대순진리회|증산도|통일교|몰몬교|여호와의\s*증인|시크교|도교|무교|무신론자|무신론)(?:\s*(?:신자|인))?/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)(?:불교|기독교|개신교|천주교|가톨릭|이슬람교|무슬림|힌두교|유대교|원불교|천도교|대순진리회|증산도|통일교|몰몬교|여호와의\s*증인|시크교|도교|무교|무신론자|무신론)(?:\s*(?:신자|인))?(?=(?:야|이야|입니다|이에요|예요|이다|이고|이며|[\s.,!?]|$))/g, '$1[가림]')
    .replace(/(?:(?:불교|기독교|개신교|천주교|가톨릭|이슬람교|무슬림|힌두교|유대교|원불교|천도교|대순진리회|증산도|통일교|몰몬교|여호와의\s*증인|시크교|도교|무교|무신론자|무신론)\s*(?:신자|인)|무교|무신론자|여호와의\s*증인)(?=(?:야|이야|예요|이에요))/g, '[가림]')
    .replace(/(((?:지지\s*(?:하는\s*)?정당|투표할\s*정당|정치\s*성향))\s*(?:은|는|이|가|:|=)?\s*)(?:(?:더불어민주당|민주당|국민의힘|조국혁신당|개혁신당|진보당|정의당|기본소득당|사회민주당|녹색당|노동당|자유통일당|우리공화당|민생당)|(?:보수|진보|중도|좌파|우파|극좌|극우))/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)?(?:보수|진보|중도|좌파|우파|극좌|극우)\s*성향(?=(?:이야|야|예요|이에요|입니다|이다))/g, '$1[가림]')
    .replace(/(?:더불어민주당|민주당|국민의힘|조국혁신당|개혁신당|진보당|정의당|기본소득당|사회민주당|녹색당|노동당|자유통일당|우리공화당|민생당)\s*지지자(?=(?:야|이야|예요|이에요|입니다|이다))/g, '[가림]')
    .replace(/(((?:성적\s*지향|성별\s*정체성|젠더\s*정체성))\s*(?:은|는|이|가|:|=)?\s*)(?:동성애자|이성애자|양성애자|무성애자|범성애자|레즈비언|바이섹슈얼|트랜스젠더|시스젠더|논바이너리|젠더퀴어|트랜스\s*남성|트랜스\s*여성|인터섹스|게이|퀴어)/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)(?:동성애자|이성애자|양성애자|무성애자|범성애자|레즈비언|바이섹슈얼|트랜스젠더|시스젠더|논바이너리|젠더퀴어|트랜스\s*남성|트랜스\s*여성|인터섹스|게이|퀴어)(?=(?:야|이야|입니다|이에요|예요|이다|이고|이며|[\s.,!?]|$))/g, '$1[가림]')
    .replace(/(?:동성애자|이성애자|양성애자|무성애자|범성애자|레즈비언|바이섹슈얼|트랜스젠더|시스젠더|논바이너리|젠더퀴어|트랜스\s*남성|트랜스\s*여성|인터섹스|게이|퀴어)(?=(?:야|이야|예요|이에요))/g, '[가림]')
    .replace(/(((?:(?:배우자|아내|남편|자녀|아들|딸|아이|부모님|어머니|아버지|엄마|아빠|할머니|할아버지|형|누나|언니|오빠|동생))\s*이름)\s*(?:은|는|:|=)\s*)(?!(?:뭐|어떻게|추천|아직|정하지|미정))[가-힣]{2,4}(?=(?:야|이야|입니다|이에요|예요|이다|이고|이며|라고|이라|[\s.,!?]|$))/g, '$1[가림]')
    // 입대·전역 날짜, 남은 복무 기간, 소속 부대, 계급, 병역 처분·
    // 복무 형태도 공개 글과 같은 기준으로 가립니다.
    .replace(/((?:입대일|입영일|전역\s*예정일|전역일|소집일|복무\s*시작일|복무\s*종료일|자대\s*배치일)\s*(?:은|는|이|가|:|=)?\s*)(?:\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일|\d{2}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일|\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}\s*월\s*\d{1,2}\s*일)/g, '$1[가림]')
    .replace(/((?:복무\s*기간|남은\s*복무|전역까지)\s*(?:은|는|이|가|:|=)?\s*)(?:\d+\s*년\s*)?\d+\s*(?:개월|일)/g, '$1[가림]')
    .replace(/(전역\s*D\s*[-–]\s*)\d{1,4}/g, '$1[가림]')
    .replace(/((?:소속\s*부대|복무\s*부대|부대명|자대)\s*(?:은|는|이|가|:|=)\s*)(?:제\s*)?[가-힣0-9]{1,20}?(?:사단|여단|연대|대대|중대|소대|훈련소|사령부|학교|부대)/g, '$1[가림]')
    .replace(/(?:제\s*)?\d{1,3}\s*(?:보병\s*)?(?:사단|여단|연대|대대)(?=에서\s*(?:복무|근무))/g, '[가림]')
    .replace(/((?:계급)\s*(?:은|는|이|가|:|=)\s*)(?:이병|일병|상병|병장|하사|중사|상사|원사|준위|소위|중위|대위|소령|중령|대령)/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)(?:이병|일병|상병|병장|하사|중사|상사|원사)(?=(?:야|이야|입니다|이에요|예요|이다|이고|이며|[\s.,!?]|$))/g, '$1[가림]')
    .replace(/((?:병역\s*(?:처분|형태|구분)|복무\s*형태)\s*(?:은|는|이|가|:|=)\s*)(?:현역|보충역|전시\s*근로역|상근\s*예비역|사회\s*복무\s*요원|산업\s*기능\s*요원|전문\s*연구\s*요원|공중\s*보건\s*의사|병역\s*면제)/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)(?:보충역|상근\s*예비역|사회\s*복무\s*요원|산업\s*기능\s*요원|전문\s*연구\s*요원)(?=(?:야|이야|입니다|이에요|예요|이다|이고|이며|[\s.,!?]|$))/g, '$1[가림]')
    // 혼인·법적·신용 상태 선언과 혼인신고일·결혼기념일도 공개 글과
    // 같은 기준으로 가립니다.
    .replace(/(((?:혼인\s*(?:상태|여부|관계)|결혼\s*(?:상태|여부)))\s*(?:은|는|이|가|:|=)\s*)(?:미혼|기혼|이혼|재혼|사별|별거|돌싱|유부남|유부녀)/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)(?:미혼|기혼|돌싱|유부남|유부녀)(?=(?:야|이야|입니다|이에요|예요|이다|이고|이며|[\s.,!?]|$))/g, '$1[가림]')
    .replace(/(?:미혼|기혼|돌싱|유부남|유부녀)(?=(?:야|이야|예요|이에요))/g, '[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*(?:\d+\s*년\s*전에\s*)?)(?:이혼|재혼|사별)(?:했어요|했습니다|했어|했|한\s*상태|한\s*지)/g, '$1[가림]')
    .replace(/(((?:법적\s*상태|신용\s*상태|채무\s*상태))\s*(?:은|는|이|가|:|=)\s*)(?:파산|개인회생|개인\s*회생|신용\s*회복|채무\s*조정|압류|가압류|전과|집행\s*유예)/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)(?:파산(?:했|한|신청)|(?:개인\s*)?회생\s*(?:신청|중)|신용\s*회복\s*(?:신청|중)|채무\s*조정\s*(?:신청|중)|가?압류(?:당했|당한|됐|된)|전과(?:가|는)?\s*(?:있어요|있습니다|있어|있)|집행\s*유예\s*(?:중|기간)|벌금형(?:을)?\s*(?:받았|받은))/g, '$1[가림]')
    .replace(/(?:파산했어요|파산했습니다|(?:개인\s*)?회생\s*신청했어요|신용\s*회복\s*중이에요|채무\s*조정\s*중이에요|가?압류당했어요|전과가\s*있어요|집행\s*유예\s*중이에요)/g, '[가림]')
    .replace(/((?:혼인\s*신고일|이혼일|결혼\s*기념일|결혼일)\s*(?:은|는|이|가|:|=)?\s*)(?:\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일|\d{2}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일|\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}\s*월\s*\d{1,2}\s*일)/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*(?:\d+\s*년\s*전에\s*)?)(?:우울증|불안\s*장애|공황\s*장애|조울증|양극성\s*장애|조현병|강박\s*장애|외상\s*후\s*스트레스\s*장애|PTSD|ADHD)(?:\s*진단(?:을)?\s*(?:받았어요|받았습니다|받았어|받은)|(?:이|가)?\s*(?:있어요|있습니다|있어|있))/gi, '$1[가림]')
    .replace(/(?:우울증|불안\s*장애|공황\s*장애|조울증|양극성\s*장애|조현병|강박\s*장애|외상\s*후\s*스트레스\s*장애|PTSD|ADHD)\s*진단(?:을)?\s*(?:받았어요|받았습니다|받았어)/gi, '[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)?(?:정신건강의학과|정신과|심리\s*상담|정신\s*상담)(?:에|를|을)?\s*(?:다니고\s*있어요|다니고\s*있습니다|다녀요|받고\s*있어요|받고\s*있습니다|받는\s*중이에요|진료\s*중이에요|치료\s*중이에요)/gi, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)?(?:항우울제|항불안제|신경안정제)(?:를|을)?\s*(?:먹고\s*있어요|먹고\s*있습니다|복용\s*중이에요|복용하고\s*있어요)/gi, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*(?:\d+\s*년\s*전에\s*)?)?(?:유산|사산|임신\s*중단|낙태)\s*(?:했어요|했습니다|했어|한\s*적\s*있어요|한\s*적\s*있습니다)/gi, '$1[가림]')
    .replace(/(((?:정신\s*건강\s*상태|정신과\s*진료|심리\s*상담\s*기록|유산\s*경험|임신\s*중단\s*경험))\s*(?:은|는|이|가|:|=)\s*)(?!없|뭐|무엇|방법|조회|확인)[가-힣A-Za-z0-9][^\s.,!?]{0,19}/gi, '$1[가림]')
    // 복지 수급 상태·출신 배경·노조 가입·중독 선언도 공개 글과
    // 같은 기준으로 가립니다.
    .replace(/(((?:복지\s*수급\s*상태|수급\s*상태|수급\s*여부|복지\s*대상|출신\s*배경|(?:노조|노동조합)\s*가입\s*여부))\s*(?:은|는|이|가|:|=)\s*)(?!없|뭐|무엇|어떻게|어디|방법|조회|확인|신청|기준|할인|지원)[가-힣A-Za-z0-9][^\s.,!?]{0,19}/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)(?:(?:기초생활\s*수급자|차상위\s*계층|한부모\s*가정|소년소녀\s*가장|기초연금\s*수급자|수급자)|(?:탈북민|새터민|북한이탈주민|다문화\s*가정|입양아|고아))(?=(?:야|이야|입니다|이에요|예요|이었어|이었어요|이었습니다)|[\s.,!?]|$)/g, '$1[가림]')
    .replace(/(?:(?:기초생활\s*수급자|차상위\s*계층|한부모\s*가정|소년소녀\s*가장|기초연금\s*수급자|수급자)|(?:탈북민|새터민|북한이탈주민|다문화\s*가정|입양아|고아))(?=(?:야|이야|입니다|이에요|예요|이었어|이었어요|이었습니다))/g, '[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)?(?:입양됐어|입양됐어요|입양되었습니다|입양된\s*적\s*있어요|보육원에서\s*자랐어|보육원에서\s*자랐습니다|보육원\s*출신이야|보육원\s*출신입니다)/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)?(?:노조|노동조합)(?:에|의)?\s*(?:가입했어|가입했어요|가입했습니다|조합원이야|조합원입니다|조합원이에요)/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)?(?:알코올|도박|약물|마약)\s*중독(?:자)?(?=(?:야|이야|입니다|이에요|예요))/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)?(?:우울증|불안장애|공황장애|조울증|조현병|강박장애|외상후\s*스트레스\s*장애|PTSD)(?=(?:야|이야|입니다|이에요|예요))/g, '$1[가림]')
    // 범죄·폭력 피해 경험·자해/자살 시도 경험·HIV/성병 감염 선언도
    // 공개 글과 같은 기준으로 가립니다.
    .replace(/(((?:피해\s*경험|피해\s*사실|자해\s*경험|자살\s*시도\s*경험|감염\s*상태|감염\s*여부|HIV\s*감염\s*여부))\s*(?:은|는|이|가|:|=)\s*)(?!없|뭐|무엇|어떻게|방법|조회|확인|지원|상담)[가-힣A-Za-z0-9][^\s.,!?]{0,19}/gi, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)?(?:성폭력|성폭행|성추행|가정\s*폭력|학교\s*폭력|데이트\s*폭력|아동\s*학대|노인\s*학대|스토킹|범죄|사기|보이스피싱)\s*피해자(?=(?:야|이야|입니다|이에요|예요|이었어|이었어요|이었습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)피해자(?=(?:야|이야|입니다|이에요|예요|이었어|이었어요|이었습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)?(?:성폭력|성폭행|성추행|가정\s*폭력|학교\s*폭력|데이트\s*폭력|아동\s*학대|스토킹|몰카|불법\s*촬영)(?:을|를)?\s*(?:당했어요|당했습니다|당했어|당했|피해를\s*입었어요|피해를\s*입었습니다)/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*(?:\d+\s*년\s*전에\s*)?)?(?:자해(?:를)?\s*(?:했어요|했습니다|했어|한\s*적\s*있어요|한\s*적\s*있습니다|하고\s*있어요)|자살(?:을)?\s*시도(?:했어요|했습니다|했어|한\s*적\s*있어요|한\s*적\s*있습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)?(?:HIV|에이즈|AIDS|매독|임질|헤르페스|HPV|인유두종\s*바이러스|클라미디아|성병)(?:\s*(?:양성이에요|양성입니다|양성이야|환자입니다|환자예요|환자야|감염자입니다|감염자예요)|(?:에)?\s*감염(?:됐어요|되었습니다|됐어|된\s*상태예요))/gi, '$1[가림]')
    // 신체 질환·장애 유형·치료 진행 본인 선언도 공개 글과 같은 기준으로 가립니다.
    .replace(/(((?:질환명|장애\s*유형|장애\s*종류))\s*(?:은|는|이|가|:|=)\s*)(?!없|뭐|무엇|어떻게|방법|조회|확인|지원|상담|검사)[가-힣A-Za-z0-9][^\s.,!?]{0,19}/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*(?:\d+\s*년\s*전에\s*)?)(?:당뇨(?:병)?|고혈압|고지혈증|천식|아토피|알레르기|위암|폐암|유방암|대장암|간암|갑상선암|췌장암|자궁경부암|전립선암|혈액암|백혈병|림프종|암|치매|알츠하이머|파킨슨(?:병)?|뇌졸중|심근경색|협심증|신부전|간경화|희귀\s*질환|난치병|불임|난임|크론병|궤양성\s*대장염|루푸스|류마티스\s*관절염|빈혈|백반증|다낭성\s*난소\s*증후군|자궁내막증|방광염|요실금|치질|탈장|협착증|골다공증|대상포진|부정맥|아나필락시스|뇌경색|백내장|녹내장|황반변성|망막\s*박리|척추\s*측만(?:증)?|오십견|허리\s*디스크|목\s*디스크|폐경|갱년기|수면\s*무호흡(?:증)?|이명|위염|역류성\s*식도염|자궁\s*근종|틱\s*장애|습진|비염|통풍|과민성\s*대장\s*증후군|원형\s*탈모|하지\s*정맥류|담석|요로\s*결석|축농증|비문증|메니에르(?:병)?|손목\s*터널\s*증후군|족저\s*근막염|전립선\s*비대(?:증)?|과민성\s*방광|안면\s*신경\s*마비|수족\s*냉증|섬유\s*근육통|하지\s*불안\s*증후군|기면증|몽유병|야뇨증|지루성\s*피부염|한포진|심부전|췌장염|담낭염|맹장염|충수염|폐렴|기관지염|후두염|편도염|중이염|결막염|갑상선\s*기능\s*항진증|갑상선\s*기능\s*저하증|부비동염|인후염|십이지장염|요도염|전립선염|외이도염|각막염|지방간|위궤양|십이지장\s*궤양|대장\s*용종|신장\s*결석|요로\s*감염|인대\s*파열|회전근개\s*파열|퇴행성\s*관절염|강직성\s*척추염|건초염|활액낭염|좌골\s*신경통|삼차\s*신경통|편두통|이석증|돌발성\s*난청|안구\s*건조증|포도막염|사시|수족구|인플루엔자|B\s*형\s*간염|C\s*형\s*간염|난소암|흑색종|골육종|방광암|신장암|식도암|후두암|구강암|뇌종양|다발성\s*경화증|루게릭병|베체트병|쇼그렌\s*증후군|전신\s*홍반\s*루푸스|탈모증|무좀|아토피\s*피부염|만성\s*폐쇄성\s*폐질환|간경변|심방세동|폐동맥\s*고혈압|대동맥류|뇌동맥류|하지\s*동맥\s*폐색증|버거병|레이노병|섬유근통|만성\s*피로\s*증후군|심근병증|척수염|시신경염|각막궤양|유리체출혈|황반부종|당뇨\s*망막\s*병증|심내막염|반월상\s*연골\s*파열|아킬레스\s*건염|수두|홍역|풍진|백일해|파상풍|말라리아|뎅기열|사마귀|여드름|접촉성\s*피부염|두드러기|혈관\s*부종|척추\s*측만증|전립선\s*비대증|식중독|노로\s*바이러스|이하선염|늑간\s*신경통)(?:\s*진단(?:을)?\s*(?:받았어요|받았습니다|받았어|받은)|(?:이|가)?\s*(?:있어요|있습니다|있어)|\s*환자(?:예요|입니다|야)|(?:으로|로)\s*(?:입원했어요|입원했습니다|쓰러졌어요|수술받았어요|치료\s*중이에요))/g, '$1[가림]')
    .replace(/(?:당뇨(?:병)?|고혈압|고지혈증|천식|아토피|알레르기|위암|폐암|유방암|대장암|간암|갑상선암|췌장암|자궁경부암|전립선암|혈액암|백혈병|림프종|암|치매|알츠하이머|파킨슨(?:병)?|뇌졸중|심근경색|협심증|신부전|간경화|희귀\s*질환|난치병|불임|난임|크론병|궤양성\s*대장염|루푸스|류마티스\s*관절염|빈혈|백반증|다낭성\s*난소\s*증후군|자궁내막증|방광염|요실금|치질|탈장|협착증|골다공증|대상포진|부정맥|아나필락시스|뇌경색|백내장|녹내장|황반변성|망막\s*박리|척추\s*측만(?:증)?|오십견|허리\s*디스크|목\s*디스크|폐경|갱년기|수면\s*무호흡(?:증)?|이명|위염|역류성\s*식도염|자궁\s*근종|틱\s*장애|습진|비염|통풍|과민성\s*대장\s*증후군|원형\s*탈모|하지\s*정맥류|담석|요로\s*결석|축농증|비문증|메니에르(?:병)?|손목\s*터널\s*증후군|족저\s*근막염|전립선\s*비대(?:증)?|과민성\s*방광|안면\s*신경\s*마비|수족\s*냉증|섬유\s*근육통|하지\s*불안\s*증후군|기면증|몽유병|야뇨증|지루성\s*피부염|한포진|심부전|췌장염|담낭염|맹장염|충수염|폐렴|기관지염|후두염|편도염|중이염|결막염|갑상선\s*기능\s*항진증|갑상선\s*기능\s*저하증|부비동염|인후염|십이지장염|요도염|전립선염|외이도염|각막염|지방간|위궤양|십이지장\s*궤양|대장\s*용종|신장\s*결석|요로\s*감염|인대\s*파열|회전근개\s*파열|퇴행성\s*관절염|강직성\s*척추염|건초염|활액낭염|좌골\s*신경통|삼차\s*신경통|편두통|이석증|돌발성\s*난청|안구\s*건조증|포도막염|사시|수족구|인플루엔자|B\s*형\s*간염|C\s*형\s*간염|난소암|흑색종|골육종|방광암|신장암|식도암|후두암|구강암|뇌종양|다발성\s*경화증|루게릭병|베체트병|쇼그렌\s*증후군|전신\s*홍반\s*루푸스|탈모증|무좀|아토피\s*피부염|만성\s*폐쇄성\s*폐질환|간경변|심방세동|폐동맥\s*고혈압|대동맥류|뇌동맥류|하지\s*동맥\s*폐색증|버거병|레이노병|섬유근통|만성\s*피로\s*증후군|심근병증|척수염|시신경염|각막궤양|유리체출혈|황반부종|당뇨\s*망막\s*병증|심내막염|반월상\s*연골\s*파열|아킬레스\s*건염|수두|홍역|풍진|백일해|파상풍|말라리아|뎅기열|사마귀|여드름|접촉성\s*피부염|두드러기|혈관\s*부종|척추\s*측만증|전립선\s*비대증|식중독|노로\s*바이러스|이하선염|늑간\s*신경통|자폐(?:\s*스펙트럼)?|발달\s*장애|지적\s*장애|청각\s*장애|시각\s*장애|지체\s*장애|뇌병변\s*장애|언어\s*장애|장애인)\s*진단(?:을)?\s*(?:받았어요|받았습니다|받았어)/g, '[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)?(?:항암\s*치료|방사선\s*치료|화학\s*요법|투석|수혈|골수\s*이식|조혈모세포\s*이식|인슐린\s*주사|시험관\s*시술|인공\s*수정)(?:을|를)?\s*(?:중이에요|중입니다|받고\s*있어요|받고\s*있습니다|맞고\s*있어요|하고\s*있어요|받았어요|받았습니다|받았어|했어요|했습니다)/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)(?:자폐(?:\s*스펙트럼)?|발달\s*장애|지적\s*장애|청각\s*장애|시각\s*장애|지체\s*장애|뇌병변\s*장애|언어\s*장애|장애인)(?:이|가)?\s*(?:있어요|있습니다|있어)/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)(?:자폐(?:\s*스펙트럼)?|발달\s*장애|지적\s*장애|청각\s*장애|시각\s*장애|지체\s*장애|뇌병변\s*장애|언어\s*장애|장애인)(?:인)?(?=(?:야|이야|입니다|이에요|예요|이었어|이었어요|이었습니다))/g, '$1[가림]')
    // 인사고과·장기요양 등급, 색맹·색약, 중독 치료, 섭식장애, 전과 선언도 공개 글과 같은 기준으로 가립니다.
    .replace(/((?:인사고과|인사\s*평가|근무\s*평정|성과\s*평가)\s*(?:점수|등급)?\s*(?:에서|는|은|이|가|:|=)?\s*)(?:[SABCD]\s*등급|최상위|상위|중위|하위|최하위(?:\s*등급)?|\d{1,3}\s*점)(?!\s*(?:기준|제도))/g, '$1[가림]')
    .replace(/((?:장기\s*요양\s*(?:등급)?|요양\s*등급)\s*(?:은|는|이|가|:|=)?\s*)[1-5]\s*등급/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)?(?:색맹|색약|색각\s*이상|야맹증)(?:이야|입니다|이에요|예요|이\s*있어|이\s*있어요|이\s*있습니다|가\s*있어|가\s*있어요|가\s*있습니다|\s*진단(?:을)?\s*(?:받았어|받았어요|받았습니다))/g, '$1[가림]')
    .replace(/(?:도박|알코올|약물|마약|게임|쇼핑|인터넷|스마트폰|성)\s*중독(?:자)?\s*(?:치료\s*중|회복\s*중|상담\s*중|진단(?:을)?\s*(?:받았어|받았어요|받았습니다)|야|이야|입니다|이에요|예요|이다)/g, '[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)?(?:거식증|폭식증|섭식\s*장애|신경성\s*식욕\s*부진)(?:이\s*있어|이\s*있어요|이\s*있습니다|가\s*있어|가\s*있어요|가\s*있습니다|이야|입니다|이에요|예요|(?:으로|로)\s*치료\s*중(?:이야|이에요|입니다)?|\s*진단(?:을)?\s*(?:받았어|받았어요|받았습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)?(?:전과(?:가|는)?\s*(?:있어|있어요|있습니다)|전과자(?:야|이야|입니다|이에요|예요)|전과\s*기록(?:이|은)?\s*(?:있어|있어요|있습니다))/g, '$1[가림]')
    // 파산·연체·압류, 병역 면제, 이혼·임신, 학폭 가해·피해, 음주운전 적발,
    // 성전환 수술, 유전자 검사 결과 선언도 공개 글과 같은 기준으로 가립니다.
    .replace(/(?:파산\s*(?:신청|선고)(?:했어요|했습니다|했어|받았어요|받았습니다)|(?:개인\s*)?회생\s*(?:신청했어요|신청했습니다|중이에요|중입니다)|신용\s*회복\s*(?:신청했어요|신청했습니다|중이에요|중입니다)|채무\s*조정\s*(?:신청했어요|신청했습니다|중이에요|중입니다)|(?:카드값|대출|월세|통신비|세금|건강보험료)?\s*연체\s*(?:중이에요|중입니다|기록이\s*있어요|기록이\s*있습니다)|(?:급여|월급|통장|계좌|재산)(?:이|가)?\s*가?압류(?:됐어요|되었습니다|당했어요|당했습니다)|신용\s*불량자(?:예요|입니다|야|이야)|채무자(?:예요|입니다|야|이야))/g, '[가림]')
    .replace(/((?:학자금\s*대출)\s*(?:이|은|는|가|:|=)?\s*)(?:\d[\d,]*(?:\.\d+)?\s*(?:억|천만|만|천)\s*)?\d[\d,]*(?:\.\d+)?\s*(?:(?:억|천만|만|천)\s*원?|원)/g, '$1[가림]')
    .replace(/(?:(?:군\s*면제|병역\s*면제)(?:를|을)?\s*(?:받았어요|받았습니다|받았어|예요|입니다)|병역\s*면제\s*판정(?:을)?\s*(?:받았어요|받았습니다)|이혼(?:했어요|했습니다|했어)|미혼[모부](?:예요|입니다|야|이야)|임신\s*(?:했어요|했습니다|했어|중이에요|중입니다)|(?:불임|난임)(?:이에요|예요|입니다|판정(?:을)?\s*(?:받았어요|받았습니다)))/g, '[가림]')
    .replace(/(?:(?:학교\s*폭력|학폭)\s*(?:가해자|피해자)(?:였어요|였습니다|예요|입니다|야|이야)|음주\s*운전(?:으로)?\s*(?:적발됐어요|적발되었습니다|걸렸어요|처벌받았어요|처벌받았습니다)|성전환\s*수술(?:을)?\s*(?:했어요|했습니다|받았어요|받았습니다))/g, '[가림]')
    .replace(/((?:유전자\s*검사\s*결과)\s*(?:는|은|이|가|:|=)?\s*)(?:양성|음성)(?:이에요|입니다|이야|나왔어요|나왔습니다)?/g, '$1[가림]')
    // 소속 라벨값·귀화·장애인 등록·국가유공자 선언도 공개 글과
    // 같은 기준으로 가립니다.
    .replace(/((?:(?:최종\s*학력|학력|출신\s*학교|졸업\s*학교|다니는\s*학교|재학\s*(?:중인\s*)?학교|자녀\s*학교|아이\s*학교|아들\s*학교|딸\s*학교|직장명|회사명|다니는\s*회사|근무지|국적|출신\s*국가|성적\s*지향|성별\s*정체성))\s*(?:는|은|이|가|:|=)\s*[\"']?)(?!뭐|무엇|어떻게|어디|방법|조회|확인|신청|기준|검색|추천|기재|입력|공개|없|모르|알려|궁금|중요|상관)[가-힣A-Za-z0-9][^\s.,!?]{0,29}(?:\s[가-힣A-Za-z0-9][^\s.,!?]{0,19}(?:이야|입니다|이에요|예요|야|이다))?/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)?(?:외국인\s*(?:노동자|근로자)|국가\s*유공자|보훈\s*대상자|장애인\s*등록자)(?:야|이야|입니다|이에요|예요)/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가)\s*)?(?:장애인\s*등록(?:을)?\s*(?:했어|했어요|했습니다)|귀화(?:했어|했어요|했습니다|자(?:야|이야|입니다|이에요|예요)))/g, '$1[가림]')
    .replace(/((?:나는|저는|전)\s*)?(?:베트남|중국|일본|태국|필리핀|인도네시아|몽골|우즈베키스탄|러시아|미국|캐나다|영국|프랑스|독일|인도|파키스탄|방글라데시|스리랑카|캄보디아|미얀마|네팔|대만|홍콩|호주|뉴질랜드|브라질|멕시코|터키|튀르키예|이란|이라크|아프가니스탄|카자흐스탄|키르기스스탄|타지키스탄|우크라이나)\s*(?:사람|출신)(?:이야|입니다|이에요|예요|야)/g, '$1[가림]')
    // 정당원·대마·성매매·사채·노숙·조손가정·병역거부 선언도
    // 공개 글과 같은 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:정당\s*원|당원)(?:이에요|예요|입니다|이야|야)|대마(?:초)?\s*(?:를|을)?\s*(?:피웠어요|피웠습니다|피웠어|피워요|피웁니다|흡연했어요|흡연했습니다|사용했어요|사용했습니다)|성매매\s*(?:를|을)?\s*(?:했어요|했습니다|했어|알선했어요|알선했습니다)|사채\s*(?:빚|대출)?(?:이|가)?\s*(?:있어요|있습니다|있어)|사채(?:를)?\s*(?:썼어요|썼습니다|빌렸어요|빌렸습니다)|노숙자(?:예요|입니다|이야|야)|노숙\s*(?:중이에요|중입니다|하고\s*있어요|하고\s*있습니다)|조손\s*가정(?:이에요|예요|입니다|이야|야|에서\s*자랐어요|에서\s*자랐습니다)|(?:양심적\s*)?병역\s*거부(?:자)?\s*(?:예요|입니다|이야|야|했어요|했습니다|했어))/g, '$1[가림]')
    // 사실혼·동거·재혼·사별·파양·커밍아웃·난민, 실직·해고,
    // 강제추행·직장 내 괴롭힘 피해, 소년원·보호관찰·벌금형·
    // 기소유예·무혐의 선언도 공개 글과 같은 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:사실혼(?:이에요|예요|입니다|이야|야|관계(?:예요|입니다))|(?:동거|별거)\s*(?:중이에요|중입니다|하고\s*있어요|하고\s*있습니다)|(?:재혼|사별)(?:했어요|했습니다|했어)|파양(?:됐어요|되었습니다|됐어|당했어요|당했습니다)|커밍아웃(?:했어요|했습니다|했어)|난민(?:이에요|예요|입니다|이야|야|\s*인정(?:을)?\s*(?:받았어요|받았습니다)|\s*신청(?:을)?\s*(?:했어요|했습니다)))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:실직(?:했어요|했습니다|했어|상태(?:예요|입니다)|\s*중이에요|\s*중입니다)|무직(?:자)?(?:이에요|예요|입니다|이야|야)|해고(?:됐어요|되었습니다|됐어|당했어요|당했습니다)|권고\s*사직(?:을)?\s*(?:당했어요|당했습니다|받았어요|받았습니다|했어요|했습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:강제\s*추행(?:을)?\s*(?:당했어요|당했습니다|당했어)|강제\s*추행\s*피해자(?:예요|입니다|이야|야|였어요|였습니다)|직장\s*내\s*괴롭힘(?:을)?\s*(?:당했어요|당했습니다|겪었어요|겪었습니다)|직장\s*내\s*괴롭힘\s*피해자(?:예요|입니다|이야|야|였어요|였습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:소년원\s*(?:출신(?:이에요|예요|입니다|이야|야)|에\s*(?:있었어요|있었습니다|다녀왔어요|다녀왔습니다))|보호\s*관찰\s*(?:중이에요|중입니다|받고\s*있어요|받고\s*있습니다)|(?:벌금형|기소\s*유예|무혐의)(?:을|를)?\s*(?:받았어요|받았습니다|선고받았어요|선고받았습니다|처분받았어요|처분받았습니다))/g, '$1[가림]')
    // 성전환·불법체류·노조원·공익근무, 음주운전·정신병원 입원·
    // 성병·치매, 급여 수급·채무불이행·카드값 연체, 전세사기·
    // 보이스피싱 피해·이혼/양육권 소송 선언도 같은 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:성전환(?:했어요|했습니다|했어|수술(?:을)?\s*(?:받았어요|받았습니다|했어요|했습니다))|불법\s*체류자(?:예요|입니다|이야|야)|불법\s*체류\s*(?:중이에요|중입니다|하고\s*있어요|하고\s*있습니다)|(?:노동조합원|노조원)(?:이에요|예요|입니다|이야|야)|노조\s*(?:에)?\s*가입(?:했어요|했습니다|했어)|공익\s*(?:근무|복무)\s*(?:중이에요|중입니다|하고\s*있어요|하고\s*있습니다)|공익근무요원(?:이에요|예요|입니다|이야|야))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:음주\s*운전(?:했어요|했습니다|했어|으로\s*(?:적발됐어요|적발되었습니다|걸렸어요|걸렸습니다))|정신\s*(?:병원|과)(?:에)?\s*(?:입원했어요|입원했습니다|입원\s*중이에요|입원\s*중입니다)|성병(?:에)?\s*(?:걸렸어요|걸렸습니다|감염됐어요|감염되었습니다)|치매(?:예요|입니다|이야|야|진단(?:을)?\s*(?:받았어요|받았습니다)|판정(?:을)?\s*(?:받았어요|받았습니다)))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:장애인\s*연금|생계\s*급여|주거\s*급여|의료\s*급여)(?:를|을)?\s*(?:받아요|받습니다|받고\s*있어요|받고\s*있습니다|수급\s*중이에요|수급\s*중입니다)|채무\s*불이행자(?:예요|입니다|이야|야)|채무\s*불이행\s*(?:중이에요|중입니다|상태(?:예요|입니다))|(?:카드값|카드\s*대금)(?:을)?\s*연체(?:했어요|했습니다|중이에요|중입니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:전세\s*사기|보이스\s*피싱)(?:를|을)?\s*(?:당했어요|당했습니다|당했어)|(?:전세\s*사기|보이스\s*피싱)\s*피해자(?:예요|입니다|이야|야|였어요|였습니다)|(?:이혼|양육권|친자\s*확인)\s*소송\s*(?:중이에요|중입니다|하고\s*있어요|하고\s*있습니다))/g, '$1[가림]')
    // 구속·체포·입건·송치·기소·피의자/피고인·수사, 징역·실형 선고·
    // 수감·복역·출소, 전자발찌 착용·사회봉사/수강명령·출국금지·
    // 접근금지 명령·성범죄자 등록 본인 선언은 법적 상태를 특정하는
    // 정보인데 기존 패턴에 없어 공개 글 표시·제출 전 경고·최근
    // 검색어와 AI 질문 수집에 그대로 남았습니다. 본인 선언만 가려
    // "구속영장 심사 절차"·"피의자 권리 안내"·"징역형 기준"·
    // "교도소 소재 뮤지컬"·"전자발찌 제도 안내"·"출국금지 조회
    // 방법" 같은 일반 문장은 그대로 둡니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:구속|체포|입건|송치|기소)(?:됐어요|되었습니다|됐어|당했어요|당했습니다)|(?:피의자|피고인)(?:이에요|예요|입니다|이야|야|이었어요|이었습니다|였어요|였습니다)|수사(?:를)?\s*(?:받고\s*있어요|받고\s*있습니다|받았어요|받았습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:징역(?:형)?(?:\s*\d+\s*년(?:\s*\d+\s*개월)?)?(?:을)?\s*(?:선고받았어요|선고받았습니다|받았어요|받았습니다)|실형(?:\s*\d+\s*년(?:\s*\d+\s*개월)?)?(?:을)?\s*(?:선고받았어요|선고받았습니다|받았어요|받았습니다)|수감\s*(?:중이에요|중입니다|됐어요|되었습니다)|(?:교도소|구치소|유치장)(?:에)?\s*(?:수감\s*(?:중이에요|중입니다|됐어요|되었습니다)|있었어요|있었습니다|다녀왔어요|다녀왔습니다)|복역\s*(?:중이에요|중입니다|했어요|했습니다)|출소(?:했어요|했습니다|했어))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:전자\s*발찌(?:를)?\s*(?:차고\s*있어요|차고\s*있습니다|착용\s*중이에요|착용\s*중입니다|착용했어요|착용했습니다)|(?:사회\s*봉사|수강)\s*명령(?:을)?\s*(?:받았어요|받았습니다|이행\s*중이에요|이행\s*중입니다)|출국\s*금지(?:됐어요|되었습니다|당했어요|당했습니다|상태(?:예요|입니다))|접근\s*금지\s*명령(?:을)?\s*(?:받았어요|받았습니다)|성범죄자(?:로)?\s*(?:등록됐어요|등록되었습니다|등록\s*중이에요|등록\s*중입니다)|신상\s*정보\s*등록\s*(?:중이에요|중입니다|대상자(?:예요|입니다)))/g, '$1[가림]')
    // 무죄·유죄 판결·선고유예·치료감호·항소/상고/재심, 압수수색·
    // 소환조사·명예훼손/손해배상 소송·가처분, 보석 석방·신변보호·
    // 임시조치·퇴거명령 선언도 공개 글과 같은 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:무죄|유죄)(?:\s*(?:판결|선고))?(?:을|를)?\s*(?:받았어요|받았습니다|선고받았어요|선고받았습니다)|선고\s*유예(?:를)?\s*(?:받았어요|받았습니다)|치료\s*감호(?:를)?\s*(?:받았어요|받았습니다|중이에요|중입니다)|(?:항소|상고|재심)(?:을|를)?\s*(?:했어요|했습니다|신청했어요|신청했습니다|청구했어요|청구했습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:압수\s*수색(?:을)?\s*(?:당했어요|당했습니다|받았어요|받았습니다)|소환\s*(?:조사|장)(?:을|를)?\s*(?:받았어요|받았습니다)|참고인\s*조사(?:를)?\s*(?:받았어요|받았습니다)|(?:명예\s*훼손|손해\s*배상)\s*소송(?:에)?\s*(?:중이에요|중입니다|당했어요|당했습니다|걸렸어요|걸렸습니다)|가처분(?:\s*결정)?(?:을)?\s*(?:받았어요|받았습니다|신청당했어요|신청당했습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:보석(?:으로)?\s*(?:풀려났어요|풀려났습니다|석방됐어요|석방되었습니다)|신변\s*보호(?:를)?\s*(?:받고\s*있어요|받고\s*있습니다|신청했어요|신청했습니다)|임시\s*조치(?:를)?\s*(?:받았어요|받았습니다)|퇴거\s*명령(?:을)?\s*(?:받았어요|받았습니다))/g, '$1[가림]')
    // 장애 유형·질환·보조기기 본인 선언도 공개 글과 같은
    // 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:양극성\s*장애|경계성\s*인격\s*장애|지적\s*장애|시각\s*장애|청각\s*장애|지체\s*장애|뇌병변\s*장애|언어\s*장애|안면\s*장애|신장\s*장애|심장\s*장애|간\s*장애|호흡기\s*장애|자폐(?:\s*스펙트럼)?|아스퍼거(?:\s*증후군)?|[Aa][Dd][Hh][Dd])(?:이에요|예요|입니다|이야|야|가\s*있어요|가\s*있습니다|있어요|있습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:불면증|뇌전증|간질|파킨슨병|알츠하이머(?:병)?|투렛\s*증후군|희귀\s*질환|만성\s*질환|암\s*환자|당뇨(?:병)?|고혈압|천식|아토피|건선|탈모|난청|실명|전맹|빈혈|백반증|다낭성\s*난소\s*증후군|자궁내막증|방광염|요실금|치질|탈장|협착증|골다공증|대상포진|부정맥|아나필락시스|뇌경색|백내장|녹내장|황반변성|망막\s*박리|척추\s*측만(?:증)?|오십견|허리\s*디스크|목\s*디스크|폐경|갱년기|수면\s*무호흡(?:증)?|이명|위염|역류성\s*식도염|자궁\s*근종|틱\s*장애|습진|비염|통풍|과민성\s*대장\s*증후군|원형\s*탈모|하지\s*정맥류|담석|요로\s*결석|축농증|비문증|메니에르(?:병)?|손목\s*터널\s*증후군|족저\s*근막염|전립선\s*비대(?:증)?|과민성\s*방광|안면\s*신경\s*마비|수족\s*냉증|섬유\s*근육통|하지\s*불안\s*증후군|기면증|몽유병|야뇨증|지루성\s*피부염|한포진|심부전|췌장염|담낭염|맹장염|충수염|폐렴|기관지염|후두염|편도염|중이염|결막염|갑상선\s*기능\s*항진증|갑상선\s*기능\s*저하증|부비동염|인후염|십이지장염|요도염|전립선염|외이도염|각막염|지방간|위궤양|십이지장\s*궤양|대장\s*용종|신장\s*결석|요로\s*감염|인대\s*파열|회전근개\s*파열|퇴행성\s*관절염|강직성\s*척추염|건초염|활액낭염|좌골\s*신경통|삼차\s*신경통|편두통|이석증|돌발성\s*난청|안구\s*건조증|포도막염|사시|수족구|인플루엔자|B\s*형\s*간염|C\s*형\s*간염|난소암|흑색종|골육종|방광암|신장암|식도암|후두암|구강암|뇌종양|다발성\s*경화증|루게릭병|베체트병|쇼그렌\s*증후군|전신\s*홍반\s*루푸스|탈모증|무좀|아토피\s*피부염|만성\s*폐쇄성\s*폐질환|간경변|심방세동|폐동맥\s*고혈압|대동맥류|뇌동맥류|하지\s*동맥\s*폐색증|버거병|레이노병|섬유근통|만성\s*피로\s*증후군|심근병증|척수염|시신경염|각막궤양|유리체출혈|황반부종|당뇨\s*망막\s*병증|심내막염|반월상\s*연골\s*파열|아킬레스\s*건염|수두|홍역|풍진|백일해|파상풍|말라리아|뎅기열|사마귀|여드름|접촉성\s*피부염|두드러기|혈관\s*부종|척추\s*측만증|전립선\s*비대증|식중독|노로\s*바이러스|이하선염|늑간\s*신경통)(?:이에요|예요|입니다|이야|야|가\s*있어요|가\s*있습니다|있어요|있습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:휠체어(?:를)?\s*(?:타요|탑니다|사용해요|사용합니다|이용해요|이용합니다)|(?:의족|의수)(?:이에요|예요|입니다|착용해요|착용합니다)|인공\s*와우(?:를)?\s*(?:했어요|했습니다|착용해요|착용합니다)|보청기(?:를)?\s*(?:껴요|낍니다|착용해요|착용합니다|사용해요|사용합니다))/g, '$1[가림]')
    // 학적 처분·면허 취소/정지·비자 거부/추방 본인 선언도 공개 글과
    // 같은 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:(?:고등학교|중학교|대학교|대학|학교)\s*)?(?:자퇴|중퇴)(?:했어요|했습니다|했어|예요|입니다|이야|야)|퇴학(?:당했어요|당했습니다|처분(?:을)?\s*(?:받았어요|받았습니다))|(?:정학|학사\s*경고)(?:\s*처분)?(?:을)?\s*(?:받았어요|받았습니다|당했어요|당했습니다)|유급(?:했어요|했습니다|됐어요|되었습니다)|제적(?:됐어요|되었습니다|당했어요|당했습니다)|검정\s*고시\s*출신(?:이에요|예요|입니다|이야|야)|휴학\s*(?:중이에요|중입니다|했어요|했습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:운전\s*)?면허(?:가|를)?\s*(?:취소|정지)(?:됐어요|되었습니다|당했어요|당했습니다|\s*중이에요|\s*중입니다|처분(?:을)?\s*(?:받았어요|받았습니다)))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:비자\s*(?:거부|거절)(?:됐어요|되었습니다|당했어요|당했습니다)|추방(?:됐어요|되었습니다|당했어요|당했습니다)|입국\s*(?:거부|금지)(?:당했어요|당했습니다|됐어요|되었습니다)|여권\s*발급\s*(?:거부|거절)(?:됐어요|되었습니다|당했어요|당했습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:망명|난민)\s*신청(?:했어요|했습니다|했어|\s*중이에요|\s*중입니다)|사회\s*복무\s*요원(?:이에요|예요|입니다|이야|야|\s*근무\s*(?:중이에요|중입니다))|국적\s*(?:상실|이탈)(?:했어요|했습니다|됐어요|되었습니다)|체류\s*자격(?:이)?\s*(?:없어요|없습니다|만료됐어요|만료되었습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:징계(?:\s*처분)?(?:을)?\s*(?:받았어요|받았습니다|당했어요|당했습니다)|(?:해임|파면)(?:됐어요|되었습니다|당했어요|당했습니다)|(?:정직|감봉|견책)(?:\s*처분)?(?:을)?\s*(?:받았어요|받았습니다|당했어요|당했습니다)|강제\s*경매(?:를)?\s*(?:당했어요|당했습니다)|집(?:이)?\s*경매(?:에)?\s*(?:넘어갔어요|넘어갔습니다))/g, '$1[가림]')
    // 성희롱·강간 피해, 요양시설 입원·입소, 공공임대 거주 본인 선언도
    // 공개 글과 같은 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:(?:직장\s*내\s*)?성\s*희롱|강간)(?:을|를)?\s*(?:당했어요|당했습니다|당했어|겪었어요|겪었습니다)|(?:(?:직장\s*내\s*)?성\s*희롱|강간)\s*피해자(?:예요|입니다|이야|야|였어요|였습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:중환자실|호스피스|요양원|요양\s*병원|노인\s*요양\s*시설)(?:에)?\s*(?:입원했어요|입원했습니다|입원\s*중이에요|입원\s*중입니다|입소했어요|입소했습니다|입소\s*중이에요|입소\s*중입니다|생활\s*중이에요|생활\s*중입니다)|응급실(?:에)?\s*(?:실려\s*갔어요|실려\s*갔습니다|실려\s*가는\s*중이에요))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:영구\s*임대|국민\s*임대|행복\s*주택|매입\s*임대|전세\s*임대|공공\s*임대\s*주택|임대\s*주택|임대\s*아파트)(?:에)?\s*(?:살아요|삽니다|살고\s*있어요|살고\s*있습니다|거주해요|거주합니다|거주\s*중이에요|거주\s*중입니다|입주했어요|입주했습니다))/g, '$1[가림]')
    // 반지하·고시원·쉼터 거주, 수술·입원 이력·병력·가족력,
    // 출산 경험·모유수유 선언도 공개 글과 같은 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:반\s*지하|옥탑\s*방|고시원|쪽방|비닐\s*하우스|컨테이너\s*집|쉼터|보호\s*시설)(?:에|에서)?\s*(?:살아요|삽니다|살고\s*있어요|살고\s*있습니다|거주해요|거주합니다|거주\s*중이에요|거주\s*중입니다|입소했어요|입소했습니다|입소\s*중이에요|입소\s*중입니다|생활\s*중이에요|생활\s*중입니다|지내요|지냅니다|지내고\s*있어요|지내고\s*있습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:수술(?:을)?\s*(?:받았어요|받았습니다|했어요|했습니다)|입원\s*(?:했어요|했습니다|중이에요|중입니다)|(?:병력|가족력)(?:이|은|는)?\s*(?:있어요|있습니다)|(?:병력|가족력)\s*(?:는|은|이|:|=)\s*[가-힣A-Za-z0-9]{2,})/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:출산(?:했어요|했습니다|했어|경험(?:이)?\s*(?:있어요|있습니다))|아이(?:를)?\s*(?:낳았어요|낳았습니다)|모유\s*수유\s*(?:중이에요|중입니다|하고\s*있어요|하고\s*있습니다))/g, '$1[가림]')
    // 결핵·간염·한센병 감염, 폐쇄병동 입원, 아동·노인학대 피해,
    // 통원·재활·언어치료 선언도 공개 글과 같은 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:결핵|한센병|[ABC]형\s*간염)(?:이에요|예요|입니다|이야|야|에\s*걸렸어요|에\s*걸렸습니다|을\s*앓고\s*있어요|을\s*앓고\s*있습니다|\s*진단(?:을)?\s*(?:받았어요|받았습니다)|\s*치료\s*(?:중이에요|중입니다|받고\s*있어요|받고\s*있습니다))|(?:결핵|한센병)\s*환자(?:예요|입니다|이야|야))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:폐쇄\s*병동(?:에)?\s*(?:입원했어요|입원했습니다|입원\s*중이에요|입원\s*중입니다|들어가\s*있어요|들어가\s*있습니다)|(?:아동\s*학대|노인\s*학대)(?:를)?\s*(?:당했어요|당했습니다|당했어|겪었어요|겪었습니다)|(?:아동\s*학대|노인\s*학대)\s*피해자(?:예요|입니다|이야|야|였어요|였습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:통원|재활|언어)\s*치료(?:를)?\s*(?:받고\s*있어요|받고\s*있습니다|중이에요|중입니다|다녀요|다닙니다))/g, '$1[가림]')
    // 인공심장박동기·목발·지팡이·제왕절개·자연분만·위탁가정·보육원
    // 출신 선언도 공개 글과 같은 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:인공\s*심장\s*박동기|페이스메이커)(?:를)?\s*(?:삽입했어요|삽입했습니다|달았어요|달았습니다|하고\s*있어요|하고\s*있습니다|착용\s*중이에요|착용\s*중입니다)|(?:목발|지팡이)(?:을|를)?\s*(?:짚고\s*다녀요|짚고\s*다닙니다|짚고\s*걸어요|짚고\s*걷습니다|없이는\s*못\s*걸어요|없이는\s*못\s*걷습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:제왕\s*절개|자연\s*분만)(?:으로|로)?\s*(?:낳았어요|낳았습니다|출산했어요|출산했습니다|했어요|했습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:위탁\s*가정|보육원|고아원)(?:에서)?\s*(?:자랐어요|자랐습니다|컸어요|컸습니다|생활했어요|생활했습니다)|(?:위탁\s*가정|보육원|고아원)\s*출신(?:이에요|예요|입니다|이야|야))/g, '$1[가림]')
    // 장기이식·인공관절·스텐트·산소호흡기·인공호흡기·기관절개·
    // 장루·요루·인공항문 선언도 공개 글과 같은 기준으로 가립니다.
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:장기|신장|간|심장|폐|각막|췌장)\s*이식(?:을)?\s*(?:받았어요|받았습니다|했어요|했습니다)|(?:인공\s*관절|스텐트)(?:를)?\s*(?:넣었어요|넣었습니다|삽입했어요|삽입했습니다|했어요|했습니다|하고\s*있어요|하고\s*있습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:산소\s*호흡기|인공\s*호흡기)(?:를)?\s*(?:쓰고\s*있어요|쓰고\s*있습니다|사용해요|사용합니다|달고\s*있어요|달고\s*있습니다|착용\s*중이에요|착용\s*중입니다)|기관\s*절개(?:를)?\s*(?:했어요|했습니다|받았어요|받았습니다|하고\s*있어요|하고\s*있습니다))/g, '$1[가림]')
    .replace(/((?:나는|저는|전|제가|내가|저)\s*)?(?:(?:장루|요루|인공\s*항문)(?:를|을)?\s*(?:차고\s*있어요|차고\s*있습니다|달고\s*있어요|달고\s*있습니다|하고\s*있어요|하고\s*있습니다|했어요|했습니다|만들었어요|만들었습니다))/g, '$1[가림]')
          .replace(/\d{6,}/g, '[가림]');
      }
      // 포인트·쿠폰·예매처럼 본인 정보가 담긴 답변은 미리보기를 수집하지 않습니다.
      // 이름·취향·이메일·알림·마이페이지 답변도 본인 닉네임/이름이 들어가므로 제외합니다.
      function isPersonalAnswer(text) {
        // app.js의 본인 정보 답변 문구와 짝을 맞춥니다. 가린 이메일·지역·가입일·
        // 전화 뒷자리·출생 연도·포인트/쿠폰 수·신청 상태/반려 사유처럼 본인에게만
        // 해당하는 값이 미리보기로 저장되지 않게 합니다.
        return /(님\s*(포인트|쿠폰|이메일|알림|취향|마이페이지|후원|계정)|등록된 이름|등록된 지역|포인트는|쿠폰은|쓸 수 있는 쿠폰|예매 내역|찜한 공연|관람 기록|내 정보|회원 정보|후원 내역|알림은|취향 데이터|배우 등록이나 공연 신청 기록|씬업 관리자예요|제작사 상태는|이메일은\s*\S+@|계정:\s*\S+@|마이페이지예요|가입일은|전화번호는 뒤|년생으로 등록|관심 분야는|배우 등록 신청:|공연 신청\s|연결된 배우 페이지|포인트\s*[\d,]+P|쿠폰\s*\d+장|안 읽은 알림\s*\d+개|찜한 작품\s*\d+개|최애 배우\s*\d+명|관람 기록\s*\d+건|예매\s*\d+건|후기\s*\d+개)/.test(String(text || ''));
      }
      function cleanText(text, limit) {
        return maskPersonal(String(text || '').replace(/\s+/g, ' ').trim()).slice(0, limit);
      }
      function rpc(name, args) {
        if (!client || typeof client.rpc !== 'function') return;
        try {
          Promise.resolve(client.rpc(name, args)).then(function () {}, function () {});
        } catch (e) { /* 수집 실패는 조용히 무시 */ }
      }
      function answerText(botMsg) {
        var clone = botMsg.cloneNode(true);
        var extras = clone.querySelectorAll('.ai-result-list, .ai-follow-chips, .ai-feedback');
        for (var i = 0; i < extras.length; i++) extras[i].remove();
        return String(clone.textContent || '').replace(/\s+/g, ' ').trim();
      }
      function isAnswered(text) {
        for (var i = 0; i < FALLBACK_PHRASES.length; i++) {
          if (text.indexOf(FALLBACK_PHRASES[i]) >= 0) return false;
        }
        return true;
      }
      function addFeedbackButtons(botMsg, logId) {
        if (botMsg.querySelector('.ai-feedback')) return;
        var wrap = document.createElement('div');
        wrap.className = 'ai-feedback';
        wrap.setAttribute('style',
          'display:flex;gap:6px;align-items:center;margin-top:10px;'
          + 'font-size:11px;color:rgba(255,255,255,.55)');
        var label = document.createElement('span');
        label.textContent = '답변이 어땠어요?';
        wrap.appendChild(label);
        [['도움이 됐어요', 1], ['아쉬워요', -1]].forEach(function (pair) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = pair[0];
          btn.setAttribute('style',
            'background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);'
            + 'border-radius:999px;color:rgba(255,255,255,.75);cursor:pointer;'
            + 'font-size:11px;line-height:1;padding:5px 9px');
          btn.addEventListener('click', function () {
            rpc('ai_question_feedback', {
              p_id: logId,
              p_session_id: sessionId(),
              p_feedback: pair[1]
            });
            var buttons = wrap.querySelectorAll('button');
            for (var i = 0; i < buttons.length; i++) {
              buttons[i].disabled = true;
              buttons[i].style.opacity = buttons[i] === btn ? '1' : '.4';
              buttons[i].style.cursor = 'default';
            }
            label.textContent = '고마워요, 더 잘 답할게요.';
          });
          wrap.appendChild(btn);
        });
        botMsg.appendChild(wrap);
      }
      function handleBotMessage(botMsg) {
        // 추적 거부 신호를 켠 방문자는 기록도, 기록되지 않는 피드백
        // 버튼도 만들지 않습니다.
        if (trackingOptedOut) return;
        if (!botMsg || botMsg.dataset.aiLogged) return;
        if (botMsg.classList.contains('ai-msg-initial')) return;
        botMsg.dataset.aiLogged = '1';
        var question = pendingQuestions.length ? pendingQuestions.shift() : '';
        if (!question) {
          // 후속 칩 클릭처럼 폼 제출을 거치지 않은 질문은 바로 앞 사용자 메시지에서 가져옵니다.
          var prev = botMsg.previousElementSibling;
          if (prev && prev.classList.contains('ai-msg-user')) {
            question = String(prev.textContent || '').trim().slice(0, 1000);
          }
        }
        if (!question) return;
        var text = answerText(botMsg);
        var list = botMsg.querySelector('.ai-result-list');
        var logId = randomId();
        rpc('log_ai_question', {
          p_id: logId,
          p_session_id: sessionId(),
          p_question: cleanText(question, 300),
          p_answer_preview: isPersonalAnswer(text) ? '[본인 정보 답변]' : cleanText(text, 300),
          p_answered: isAnswered(text),
          p_card_count: list ? list.children.length : 0,
          p_page_path: String(window.location.pathname || '/').slice(0, 200)
        });
        addFeedbackButtons(botMsg, logId);
      }
      function scanNode(node) {
        if (!node || node.nodeType !== 1) return;
        if (node.classList && node.classList.contains('ai-panel-note')) {
          node.textContent = NOTE_TEXT;
        }
        var notes = node.querySelectorAll ? node.querySelectorAll('.ai-panel-note') : [];
        for (var i = 0; i < notes.length; i++) notes[i].textContent = NOTE_TEXT;
        if (node.classList && node.classList.contains('ai-msg-bot')) {
          handleBotMessage(node);
        }
        var bots = node.querySelectorAll ? node.querySelectorAll('.ai-msg-bot') : [];
        for (var j = 0; j < bots.length; j++) handleBotMessage(bots[j]);
      }

      // 폼 제출을 capture 단계에서 잡아, app.js가 입력값을 비우기 전에 질문을 보관합니다.
      document.addEventListener('submit', function (event) {
        // 추적 거부 신호를 켠 방문자는 가리기 전 원문 질문도 보관하지 않습니다.
        if (trackingOptedOut) return;
        var form = event.target;
        if (!form || form.id !== 'aiForm') return;
        var input = form.querySelector('#aiInput') || document.getElementById('aiInput');
        var question = input ? String(input.value || '').trim() : '';
        // 답변이 오지 않으면 가리기 전 원문 질문이 상한 없이 메모리에
        // 쌓이므로, 기록에 쓰는 길이(300자)보다 넉넉한 선에서 자르고
        // 최근 20개만 보관합니다.
        if (question) {
          pendingQuestions.push(question.slice(0, 1000));
          if (pendingQuestions.length > 20) {
            pendingQuestions.splice(0, pendingQuestions.length - 20);
          }
        }
      }, true);

      if (typeof MutationObserver === 'function' && document.body) {
        var observer = new MutationObserver(function (mutations) {
          mutations.forEach(function (mutation) {
            for (var i = 0; i < mutation.addedNodes.length; i++) {
              scanNode(mutation.addedNodes[i]);
            }
          });
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
      scanNode(document.body);
    } catch (e) { /* 수집 레이어 오류가 사이트 동작을 막지 않게 합니다 */ }
  })();
})();

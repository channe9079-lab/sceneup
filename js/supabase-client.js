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
      if (!client) return Promise.resolve(true);
      return client.auth.signOut().then(function () { return true; }).catch(function () { return false; });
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
      var NOTE_TEXT = '씬업 데이터로 찾아드려요. 질문은 개인정보를 가린 뒤 AI 개선에 활용돼요.';
      var FALLBACK_PHRASES = [
        '딱 맞는 결과를 찾지 못했', '찾지 못했어요', '찾지 못했습니다',
        '정보가 없어요', '정보가 없습니다', '모르겠어요', '모르겠습니다',
        '확인하기 어려워요', '확인하기 어렵습니다', '답하기 어려워요',
        '아직 준비 중이에요', '준비 중입니다'
      ];
      var pendingQuestions = [];
      var memorySessionId = null;

      function sessionId() {
        try {
          var saved = window.sessionStorage.getItem('sceneup-ai-session');
          if (saved && saved.length >= 8) return saved;
          var created = 'ai-' + randomId().replace(/-/g, '');
          window.sessionStorage.setItem('sceneup-ai-session', created);
          return created;
        } catch (e) {
          if (!memorySessionId) memorySessionId = 'ai-' + randomId().replace(/-/g, '');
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
          .replace(/[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, '')
          // 전화번호를 한글 숫자로 풀어 쓰면(공일공 일이삼사 오육칠팔,
          // 010-일이삼사-5678처럼 섞어 써도) 숫자 패턴을 전부 빠져나갑니다.
          // 커뮤니티 표시 마스킹(js/app.js communityCleanText)과 같은 기준입니다.
          .replace(/(?:[공영일이삼사오육칠팔구][\s.-]?){10}[공영일이삼사오육칠팔구]|(?:공|영)[\s.-]?일[\s.-]?(?:공|영|일|육|칠|팔|구)(?:[\s.-]?[공영일이삼사오육칠팔구0-9]){7,8}|(?:공|영)[\s.-]?이(?:[\s.-]?[공영일이삼사오육칠팔구0-9]){7,8}|(?:010|011|016|017|018|019|02)[\s.-]?(?:[0-9]{3,4}[\s.-]?)?(?:[공영일이삼사오육칠팔구][\s.-]?){3,4}(?:[\s.-]?[공영일이삼사오육칠팔구0-9]){0,4}/g, '[가림]')
          // 영문·한자 숫자로 풀어 쓴 전화번호도 같은 기준입니다.
          .replace(/(?<![A-Za-z])(?:zero|oh)[\s-]one[\s-](?:zero|one|six|seven|eight|nine)(?:[\s-]?(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|\d)){7,8}(?![A-Za-z])|(?<!\d)01[016789][\s-]?(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)[\s-]?){3,4}(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|\d)[\s-]?){0,4}(?![A-Za-z])|零[\s.-]?一[\s.-]?[零一六七八九](?:[\s.-]?[零一二三四五六七八九0-9]){7,8}|(?:[零一二三四五六七八九][\s.-]?){10}[零一二三四五六七八九]/gi, '[가림]')
          // 비밀번호·인증번호처럼 말한 값 자체를 가립니다.
          // 뒤에 일반 단어가 오면(비밀번호 변경 방법) 가리지 않고
          // 값처럼 생긴 경우(영숫자·기호 4자 이상)만 가립니다.
          .replace(/(비밀번호|패스워드|비번|암호|password|인증번호|인증\s*코드|otp)\s*(는|은|이|가|:|=)?\s*["']?[A-Za-z0-9!@#$%^&*._~+-]{4,}/gi, '$1 [가림]')
          // 여권·면허·주민등록처럼 번호를 말한 경우도 값까지 가립니다.
          .replace(/(여권\s*번호|운전면허\s*번호|면허\s*번호|주민등록\s*번호|주민\s*번호|계좌\s*번호|카드\s*번호|학번|사번)\s*(는|은|이|가|:|=)?\s*\S+/gi, '$1 [가림]')
          // 붙여넣은 토큰·API 키처럼 긴 영숫자 덩어리(JWT 조각 포함)는 통째로 가립니다.
          .replace(/\bBearer\s+\S+/gi, 'Bearer [가림]')
          // 인증 링크 토큰(access_token·token_hash 등)과 초대·추천인
          // 코드도 계정·혜택에 그대로 쓰이는 비밀값이라 가립니다.
          // (주소 쿼리·프래그먼트는 아래에서 통째로도 가립니다.)
          .replace(/((?:^|[\s?&#])(?:access_token|refresh_token|provider_token|provider_refresh_token|token_hash|api_key|apikey|verification_code|token|secret|session|auth|code|key)=)[A-Za-z0-9._~%+-]{8,}/gi, '$1[가림]')
          .replace(/(((?:초대\s*코드|추천인\s*코드))\s*(?:는|은|이|가|:|=)?\s*)[A-Za-z0-9][A-Za-z0-9-]{5,}/g, '$1[가림]')
          // 카카오페이·토스 송금 링크와 줌·구글미트 회의 링크/아이디도
          // 받는 사람·회의 참석자를 특정할 수 있어 가립니다.
          .replace(/(?<![A-Za-z0-9.-])(?:https?:\/\/)?(?:qr\.kakaopay\.com\/[A-Za-z0-9_-]+|toss\.me\/[A-Za-z0-9_-]+|(?:[A-Za-z0-9-]+\.)?zoom\.us\/j\/\d+(?:\?[^\s]*)?|meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3})/gi, '[가림]')
          .replace(/(((?:줌|zoom|회의)\s*(?:아이디|id))\s*(?:는|은|이|가|:|=)?\s*)\d{3}[- ]?\d{3,4}[- ]?\d{4}\b/gi, '$1[가림]')
          .replace(/[A-Za-z0-9_-]{32,}/g, '[가림]')
          // 회원 ID 같은 UUID와 IP 주소도 계정·기기를 특정할 수 있어 가립니다.
          .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[가림]')
          .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[가림]')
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
          .replace(/((?:cvc|cvv|보안\s*코드)\s*(?:는|은|이|가|:|=)?\s*)\d{3,4}\b/gi, '$1[가림]')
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
          .replace(/(((?:공동\s*현관|도어락))\s*(?:는|은|:|=)?\s*)\d{4,8}\b/g, '$1[가림]')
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
        if (!botMsg || botMsg.dataset.aiLogged) return;
        if (botMsg.classList.contains('ai-msg-initial')) return;
        botMsg.dataset.aiLogged = '1';
        var question = pendingQuestions.length ? pendingQuestions.shift() : '';
        if (!question) {
          // 후속 칩 클릭처럼 폼 제출을 거치지 않은 질문은 바로 앞 사용자 메시지에서 가져옵니다.
          var prev = botMsg.previousElementSibling;
          if (prev && prev.classList.contains('ai-msg-user')) {
            question = String(prev.textContent || '').trim();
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
        var form = event.target;
        if (!form || form.id !== 'aiForm') return;
        var input = form.querySelector('#aiInput') || document.getElementById('aiInput');
        var question = input ? String(input.value || '').trim() : '';
        if (question) pendingQuestions.push(question);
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

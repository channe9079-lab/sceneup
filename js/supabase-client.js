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
  function insertRow(table, row, scope, returning) {
    if (!client) return Promise.resolve(null);
    var q = client.from(table).insert(row);
    if (returning === false) {
      return Promise.resolve(q).then(function (res) {
        if (res.error) { warn(scope, res.error); return null; }
        return row;
      }).catch(function (e) { warn(scope, e); return null; });
    }
    return Promise.resolve(q.select().single()).then(function (res) {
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
    updatePassword: function (password) {
      if (!client) return Promise.resolve(false);
      return client.auth.updateUser({ password: password }).then(function (res) {
        if (res.error) { warn('updatePassword', res.error); return false; }
        return true;
      }).catch(function (e) { warn('updatePassword', e); return false; });
    },

    /* ---------- 프로필 ---------- */
    fetchProfile: function (userId) {
      return selectOne(function (c) {
        return c.from('profiles').select('*').eq('id', userId).limit(1);
      }, 'fetchProfile');
    },
    findProfileByEmail: function (email) {
      return selectOne(function (c) {
        return c.from('profiles').select('*').eq('email', email).limit(1);
      }, 'findProfileByEmail');
    },
    upsertProfile: function (row) {
      if (!client) return Promise.resolve(null);
      return Promise.resolve(client.from('profiles').upsert(row, { onConflict: 'id' }).select().single())
        .then(function (res) {
          if (res.error) { warn('upsertProfile', res.error); return null; }
          return res.data;
        }).catch(function (e) { warn('upsertProfile', e); return null; });
    },
    updateProfile: function (userId, patch) {
      return updateRows('profiles', patch, 'id', userId, 'updateProfile');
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
    listProfiles: function () {
      return selectRows(function (c) {
        return c.from('profiles').select('*');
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
    listMyApplications: function (userId) {
      return selectRows(function (c) {
        return c.from('actor_applications').select('*').eq('user_id', userId)
          .order('created_at', { ascending: false });
      }, 'listMyApplications');
    },
    listAllApplications: function () {
      return selectRows(function (c) {
        return c.from('actor_applications').select('*')
          .order('created_at', { ascending: false });
      }, 'listAllApplications');
    },
    insertApplication: function (row) {
      return insertRow('actor_applications', row, 'insertApplication');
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
        return c.from('favorites').select('*').eq('user_id', userId);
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
        return c.from('reservations').select('*').eq('user_id', userId);
      }, 'listReservations');
    },
    insertReservation: function (row) { return insertRow('reservations', row, 'insertReservation'); },
    updateReservation: function (id, patch) { return updateRows('reservations', patch, 'id', id, 'updateReservation'); },
    deleteReservation: function (id) { return deleteRows('reservations', 'id', id, 'deleteReservation'); },

    listReviews: function (userId) {
      return selectRows(function (c) {
        return c.from('reviews').select('*').eq('user_id', userId);
      }, 'listReviews');
    },
    insertReview: function (row) { return insertRow('reviews', row, 'insertReview'); },
    deleteReview: function (id) { return deleteRows('reviews', 'id', id, 'deleteReview'); },

    listWatched: function (userId) {
      return selectRows(function (c) {
        return c.from('watched').select('*').eq('user_id', userId);
      }, 'listWatched');
    },
    insertWatched: function (row) { return insertRow('watched', row, 'insertWatched'); },
    deleteWatched: function (id) { return deleteRows('watched', 'id', id, 'deleteWatched'); },

    /* ---------- 취향 ---------- */
    getTaste: function (userId) {
      return selectOne(function (c) {
        return c.from('tastes').select('*').eq('user_id', userId).limit(1);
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
      return selectRows(function (c) {
        return c.from('notifications').select('*')
          .or('user_id.eq.' + userId + ',target.eq.all_members,target.eq.all_actors')
          .order('created_at', { ascending: false });
      }, 'listMyNotifications');
    },
    listAllNotifications: function () {
      return selectRows(function (c) {
        return c.from('notifications').select('*')
          .order('created_at', { ascending: false });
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
    listMyDonationAccounts: function (userId) {
      return selectRows(function (c) {
        return c.from('actor_donation_accounts').select('*')
          .eq('owner_user_id', userId)
          .order('created_at', { ascending: false });
      }, 'listMyDonationAccounts');
    },
    upsertDonationAccount: function (row) {
      if (!client) return Promise.resolve(null);
      return Promise.resolve(client.from('actor_donation_accounts')
        .upsert(row, { onConflict: 'actor_key' }).select().single())
        .then(function (res) {
          if (res.error) { warn('upsertDonationAccount', res.error); return null; }
          return res.data;
        }).catch(function (e) { warn('upsertDonationAccount', e); return null; });
    },
    deleteDonationAccount: function (id) {
      return deleteRows('actor_donation_accounts', 'id', id, 'deleteDonationAccount');
    },
    insertDonation: function (row) {
      return insertRow('donations', row, 'insertDonation');
    },
    listSentDonations: function (userId) {
      return selectRows(function (c) {
        return c.from('donations').select('*')
          .eq('donor_user_id', userId)
          .order('created_at', { ascending: false });
      }, 'listSentDonations');
    },
    listReceivedDonations: function (userId) {
      return selectRows(function (c) {
        return c.from('donations').select('*')
          .eq('actor_owner_user_id', userId)
          .order('created_at', { ascending: false });
      }, 'listReceivedDonations');
    },
    listAllDonations: function () {
      return selectRows(function (c) {
        return c.from('donations').select('*')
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
})();

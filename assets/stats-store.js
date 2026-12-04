/* ============================================================================
 * 엔모클 5대 스텟 저장소 (v1 · localStorage)
 * ----------------------------------------------------------------------------
 * admin.html(원장님용 입력·발급 화면)과 app.html(회원 앱)이 같은 데이터를 본다.
 *
 * [나중에 Supabase 같은 무료 DB로 바꿀 때]
 *   이 파일 안의 load() / save() 두 함수만 서버 통신으로 바꾸면 된다.
 *   화면 코드는 아래 공개 함수(EnmoStats.xxx)만 쓰고 있으므로 손댈 필요가 없다.
 *
 *   권장 테이블 구조 (그대로 옮기면 됨)
 *     members : id(text, pk) | name(text) | memo(text) | photo(text) | focus(jsonb)
 *               | updated_at(timestamptz)
 *     records : member_id(text, fk) | label(text) | date(text) | comment(text)
 *               | coach(text) | stats(jsonb) | updated_at(timestamptz)
 *   한 회원 = members 1행 + records 1행(현재 회차). 회차를 쌓고 싶으면 records를
 *   여러 행으로 늘리고 app.html은 가장 최근 행을 읽게 하면 된다.
 *
 * 데이터 모양
 *   {
 *     version: 1,
 *     updatedAt: "2026-12-04T...",
 *     members: [{
 *       id, name, memo, photo(dataURL|null), focus:[x,y],
 *       record: {
 *         label: "2026.12 정기 평가 · 1차 → 2차",
 *         date:  "2026.12",
 *         stats: [{key:'flex', name:'유연성', before:52, after:64}, ... 5개],
 *         comment: "단지쌤 한마디",
 *         coach: "단지쌤",
 *         updatedAt: ISO
 *       }
 *     }]
 *   }
 * ==========================================================================*/
(function (global) {
  'use strict';

  var KEY = 'enmocl.stats.v1';
  var VERSION = 1;
  var COACH = '단지쌤';
  var FOOTER = '남양읍 엔조이모션클럽 · @enjoymotionclub';

  /* 5대 스텟 — 순서가 레이더 차트의 시계방향 순서다 (위: 유연성 → 오른쪽 위: 코어 ...) */
  var STATS = [
    { key: 'flex',     name: '유연성' },
    { key: 'core',     name: '코어' },
    { key: 'strength', name: '근력' },
    { key: 'balance',  name: '밸런스' },
    { key: 'cardio',   name: '심폐' }
  ];

  /* ---------------------------------------------------------------- 도우미 */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function uid(prefix) {
    return (prefix || 'm') + '_' + Date.now().toString(36) +
           Math.random().toString(36).slice(2, 6);
  }

  function score(v) {
    v = Number(v);
    if (!isFinite(v)) return 0;
    return Math.max(0, Math.min(100, Math.round(v)));
  }

  function nowISO() { return new Date().toISOString(); }

  function normName(name) {
    return String(name || '').replace(/\s*님\s*$/, '').replace(/\s+/g, '').trim();
  }

  /* ---------------------------------------------------------------- 기본값 */
  function makeRecord(label, date, before, after, comment, coach) {
    return {
      label: label || '1차 → 2차',
      date: date || '',
      stats: STATS.map(function (s, i) {
        return {
          key: s.key,
          name: s.name,
          before: score(before && before[i] != null ? before[i] : 0),
          after: score(after && after[i] != null ? after[i] : 0)
        };
      }),
      comment: comment || '',
      coach: coach || COACH,
      updatedAt: nowISO()
    };
  }

  function makeMember(name, before, after, opts) {
    opts = opts || {};
    return {
      id: opts.id || uid('m'),
      name: name,
      memo: opts.memo || '',
      photo: null,
      focus: [0.5, 0.5],
      record: makeRecord(opts.label, opts.date, before, after, opts.comment, opts.coach)
    };
  }

  /* ------------------------------------------------------------ 샘플 데이터
   * 실제 회원 4명(문진표 기준 · 2026-12-04) + 원장님 본인 예시 1명.
   * 수치는 화면을 확인하기 위한 **샘플**이다. 원장님이 실측값으로 바꿔 쓰면 된다.
   * ------------------------------------------------------------------------ */
  function seed() {
    var label = '2026.12 정기 평가 · 1차 → 2차';
    return {
      version: VERSION,
      updatedAt: nowISO(),
      members: [
        makeMember('김혜연', [52, 46, 55, 50, 58], [64, 59, 63, 62, 66], {
          id: 'm_kimhyeyeon',
          memo: '2026-12-02 첫 방문 · 네이버 예약 3회권 · 허리디스크 시술 후 재활',
          label: label, date: '2026.12',
          comment: '허리 부담 없이 코어를 쓰는 게 익숙해졌어요. 내년엔 밸런스까지 채워 봐요!'
        }),
        makeMember('이령아', [62, 54, 58, 57, 61], [74, 66, 66, 69, 70], {
          id: 'm_iryunga',
          memo: '2026-12-02 등록 · 하루 앉은 시간 10시간 · 허리·골반, 무릎',
          label: label, date: '2026.12',
          comment: '앉아 있는 시간이 길어도 허리·골반이 훨씬 편해졌어요. 무릎 힘까지 같이 올려 봐요.'
        }),
        makeMember('이성연', [44, 41, 49, 46, 52], [56, 55, 58, 57, 60], {
          id: 'm_iseongyeon',
          memo: '2026-12-04 등록 · 허리디스크 판정 · 목·어깨, 허리·골반 6/10',
          label: label, date: '2026.12',
          comment: '어깨에 힘 빼고 호흡하는 게 제일 큰 변화예요. 통증 살피면서 근력을 천천히 올려요.'
        }),
        makeMember('방세은', [58, 52, 60, 55, 64], [72, 68, 70, 74, 75], {
          id: 'm_bangseeun',
          memo: '2026-12-04 등록 · 손목·발목 3/10 · 체형·자세 교정',
          label: label, date: '2026.12',
          comment: '손목·발목 부담을 줄이면서 코어와 밸런스가 눈에 띄게 안정됐어요! 다음 달엔 근력 지구력까지 같이 끌어올려 봐요.'
        }),
        makeMember('천명훈', [60, 63, 66, 58, 62], [70, 72, 74, 68, 71], {
          id: 'm_cheonmyeonghun',
          memo: '원장님 본인 예시 데이터',
          label: label, date: '2026.12',
          comment: '코어가 잡히니 동작이 가벼워졌어요. 다음엔 심폐까지 같이 올려 봐요.'
        })
      ]
    };
  }

  /* ---------------------------------------------------------------- 입출력 */
  var state = null;
  var listeners = [];

  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || !Array.isArray(s.members)) return null;
      return migrate(s);
    } catch (e) { return null; }
  }

  /* 예전 버전 데이터를 지우지 않고 현재 모양으로 맞춰 준다. */
  function migrate(s) {
    s.version = VERSION;
    s.members = s.members.map(function (m) {
      m.id = m.id || uid('m');
      m.name = m.name || '이름 없음';
      m.memo = m.memo || '';
      m.photo = m.photo || null;
      m.focus = (m.focus && m.focus.length === 2) ? m.focus : [0.5, 0.5];
      m.record = m.record || makeRecord();
      m.record.stats = (m.record.stats || []).slice(0, STATS.length);
      while (m.record.stats.length < STATS.length) {
        var s2 = STATS[m.record.stats.length];
        m.record.stats.push({ key: s2.key, name: s2.name, before: 0, after: 0 });
      }
      m.record.stats.forEach(function (st, i) {
        st.key = st.key || STATS[i].key;
        st.name = st.name || STATS[i].name;
        st.before = score(st.before);
        st.after = score(st.after);
      });
      m.record.coach = m.record.coach || COACH;
      return m;
    });
    return s;
  }

  function save() {
    if (!state) return false;
    state.updatedAt = nowISO();
    try {
      global.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      // 사진이 너무 크면 용량 초과가 난다. 저장 실패는 화면에서 알려 준다.
      return false;
    }
  }

  function notify(reason) {
    listeners.forEach(function (fn) {
      try { fn(reason); } catch (e) { /* 한쪽 화면 오류가 다른 쪽을 막지 않게 */ }
    });
  }

  function ensure() {
    if (!state) {
      state = load();
      if (!state) { state = seed(); save(); }
    }
    return state;
  }

  function touch(reason) {
    var ok = save();
    notify(reason || 'change');
    return ok;
  }

  /* ---------------------------------------------------------------- 공개 API */
  var API = {
    KEY: KEY,
    VERSION: VERSION,
    STATS: STATS,
    COACH: COACH,
    FOOTER: FOOTER,

    /* --- 읽기 --- */
    all: function () { return ensure(); },
    members: function () { return clone(ensure().members); },
    member: function (id) {
      var list = ensure().members;
      for (var i = 0; i < list.length; i++) { if (list[i].id === id) return clone(list[i]); }
      return null;
    },
    /* 회원 앱에서 '김혜연' → 스텟 회원 찾기 (이름이 곧 연결고리) */
    findByName: function (name) {
      var n = normName(name);
      if (!n) return null;
      var list = ensure().members;
      for (var i = 0; i < list.length; i++) {
        if (normName(list[i].name) === n) return clone(list[i]);
      }
      return null;
    },
    statsOf: function (m) {
      return (m && m.record && m.record.stats) ? m.record.stats : [];
    },
    avg: function (stats, which) {
      if (!stats || !stats.length) return 0;
      var sum = 0;
      for (var i = 0; i < stats.length; i++) sum += Number(stats[i][which] || 0);
      return sum / stats.length;
    },

    /* --- 쓰기 --- */
    addMember: function (name) {
      var s = ensure();
      var m = makeMember(name || '새 회원', [50, 50, 50, 50, 50], [55, 55, 55, 55, 55], {
        label: '2026.12 정기 평가 · 1차 → 2차',
        date: (new Date().getFullYear()) + '.' + String(new Date().getMonth() + 1).padStart(2, '0'),
        comment: ''
      });
      s.members.push(m);
      var ok = touch('add');
      return { member: clone(m), saved: ok };
    },
    removeMember: function (id) {
      var s = ensure();
      s.members = s.members.filter(function (m) { return m.id !== id; });
      return touch('remove');
    },
    rename: function (id, name) {
      var s = ensure();
      s.members.forEach(function (m) { if (m.id === id) m.name = name; });
      return touch('rename');
    },
    setMemo: function (id, text) {
      var s = ensure();
      s.members.forEach(function (m) { if (m.id === id) m.memo = text; });
      return touch('memo');
    },
    /* 입력 패널의 값들을 한 번에 반영 */
    updateRecord: function (id, patch) {
      var s = ensure();
      var saved = true;
      s.members.forEach(function (m) {
        if (m.id !== id) return;
        var r = m.record;
        if (patch.label != null) r.label = patch.label;
        if (patch.date != null) r.date = patch.date;
        if (patch.comment != null) r.comment = patch.comment;
        if (patch.coach != null) r.coach = patch.coach;
        if (patch.stats) {
          patch.stats.forEach(function (st) {
            r.stats.forEach(function (cur) {
              if (cur.key === st.key) {
                if (st.before != null) cur.before = score(st.before);
                if (st.after != null) cur.after = score(st.after);
              }
            });
          });
        }
        r.updatedAt = nowISO();
      });
      saved = touch('record');
      return saved;
    },
    setPhoto: function (id, dataUrl, focus) {
      var s = ensure();
      s.members.forEach(function (m) {
        if (m.id !== id) return;
        m.photo = dataUrl || null;
        if (focus) m.focus = focus;
      });
      return touch('photo');
    },
    setFocus: function (id, fx, fy) {
      var s = ensure();
      s.members.forEach(function (m) {
        if (m.id !== id) return;
        m.focus = [Math.max(0, Math.min(1, fx)), Math.max(0, Math.min(1, fy))];
      });
      return touch('focus');
    },

    /* --- 백업 --- */
    toJSON: function () { return JSON.stringify(ensure(), null, 2); },
    importJSON: function (text) {
      var obj = (typeof text === 'string') ? JSON.parse(text) : text;
      if (!obj || !Array.isArray(obj.members)) throw new Error('스텟 백업 파일 형식이 아니에요.');
      state = migrate(obj);
      return touch('import');
    },
    resetToSeed: function () {
      state = seed();
      return touch('reset');
    },

    /* --- 다른 탭/창과 동기화 --- */
    subscribe: function (fn) {
      listeners.push(fn);
      return function () {
        listeners = listeners.filter(function (f) { return f !== fn; });
      };
    }
  };

  if (global.addEventListener) {
    global.addEventListener('storage', function (e) {
      if (e.key !== KEY) return;
      state = load();
      notify('storage');
    });
  }

  global.EnmoStats = API;

})(typeof window !== 'undefined' ? window : this);

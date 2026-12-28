/******************************************************
 * Sheets Sync — Fixed Target Spreadsheet (by ID)
 * - Start/End 은 항상 "HH:mm" 텍스트로 저장/반환
 * - 부분 업데이트(merge) 저장
 * - 헤더 이름 가변(대소문자/공백/특수문자)에도 안전
 * - Amount 저장 수정 (2026-02-19)
 * - 출고 예정 대시보드 (getShipSchedule) 추가 (2026-05-28)
 * - ★ 2026-12-28 v66(기준 v65): 읽기 보안 1단계 — 측정이 화면이 새로 붙이는 로그인 토큰 '_at'(주소 뒤 값)도 읽음. 그 밖은 v65 와 같음(아직 막지 않음).
 * - ★ 2026-12-23 v65(기준 v64): 읽기 보안 0단계 — '측정만'. 웹 요청(doGet·doPost)마다 로그인 토큰이 있었는지(없음·유효·무효)를
 *     요청 종류별로 셈. 화면 동작·응답은 전혀 바뀌지 않음(토큰 없는 요청도 예전처럼 처리). 트리거·편집기 실행은 세지 않음.
 *     보기: 편집기에서 showReadAuth() 실행. 지우기: resetReadAuth(). 끄기: 스크립트 속성 READ_AUTH=off. 그 밖은 v64 와 같음.
 * - ★ 2026-12-22 v64(기준 v63): 피킹 Start/End 기록 보호(현장 12-22 IN00505833 — Start 가 튕겨 다시 누르면서 처음 시각이 덮어써짐).
 *     upsertJob 에서만: ① 이미 Start 된 오더에 Start 를 또 누르면 처음 Start 시각·피커 유지 ② 이미 Complete 된 오더에 Complete 를 또 누르면 처음 End 시각 유지
 *     ③ 상태가 뒤로 가는 저장(started→claimed/ready, completed→started 등)은 상태만 무시(Release: claimed→ready + 피커 비우기는 예전대로 허용)
 *     ④ 응답에 저장 후 그 줄의 상태·피커·시각(job)을 함께 돌려줌(화면이 서버 값으로 바로 맞춤). Edit(시각 직접 수정)은 예전과 같이 시각을 바꿈.
 *     끄기: 스크립트 속성 JOB_GUARD_OFF=1 (예전과 100% 같음). 그 밖은 v63 과 같음.
 * - ★ 2026-12-21 v63(기준 v62): 측정만(7-3) — 저장마다 '문서 잠금을 기다린 시간'과 '잠금을 쥐고 있던 시간'을 요청 종류별·시간대별로 셈.
 *     잠금을 얻는 곳(LockService 문서 잠금)을 _docLock_() 로 바꿈 — 똑같이 잠그고 풀되 시간만 잼(응답·시트·잠금 순서 그대로).
 *     1분 트리거(ScanStore·FirestoreSync 등)가 잠금을 쥔 시간도 함수 이름별로 셈. 버전 올림(캐시 비움) 횟수도 함께.
 *     보기: 편집기에서 showSaveTiming(). 비상: 스크립트 속성 RQT_OFF=1 → 재지 않음(잠금은 원래 그대로).
 *     짝: BatchPicking v72 · FirestoreSync v8z6 · ScanStore v10c (각 파일은 Code 가 옛 버전이어도 예전처럼 동작).
 * - ★ 2026-12-17 v62(기준 v61): 진단만 — TV 직접 조회(getUnfulfilledSkuAlerts·getSlotProgress)가 어느 배치를 묻는지 캐시에 셈(showDirectCallerBatches). 응답·시트 변화 없음.
 * - ★ 2026-12-11 v61(기준 v60): 5단계 5-B1b — ① 새 요청 publishPickersMirror 연결(BatchPicking v66). ② 요청 수 집계(시간대별·요청 종류별, 대략값):
 *     doGet·doPost 마다 캐시에 +1, 시간이 바뀌면 지난 1시간 합계를 기록(최근 72시간 보관). 편집기에서 showRequestStats() 로 확인. 시트는 건드리지 않음.
 * - ★ 2026-12-07 v60(기준 v59): 5단계 5-A 짝 — fbToken(50분마다)이 로그인 세션을 6시간 연장(화면을 쓰는 동안 세션이 끊기지 않게). 그 밖은 v59 와 같음.
 * - ★ 2026-12-03 v59(기준 v58): B단계 '화면 직접 저장' 1단계(서버 준비, ScanStore v10·BatchPicking v61 과 짝). 스위치가 꺼져 있으면 화면 동작은 v58 과 같음.
 *     ① 화면 직접 저장이 켜져 있으면 로그인 성공 응답에 Firebase 로그인 토큰(fbToken·fbUid·fbExp)을 함께 줌(꺼져 있으면 v58 과 같음, 발급 실패해도 로그인은 성공)
 *     ② fbToken — 로그인 세션으로 토큰 다시 받기(이미 로그인된 기기·50분마다 갱신). Users 시트에서 활성 계정인지 매번 다시 확인
 *     ③ scanNotify 요청 연결(BatchPicking v61)
 * - ★ 2026-12-02 v58(기준 v57): 매출 요약(getRevenueSummary, index 화면 카드) 계산 가볍게 — 결과(합계·건수·날짜별·피커별)는 v57 과 똑같음.
 *     ① Jobs 시트는 필요한 칸(Amount·Ship Date·Status·Picker가 있는 구간)만 읽기(예전: 모든 칸)
 *     ② 보관 파일(Archive_Jobs)은 줄 수·칸 수가 그대로면 30분 동안 '완료 오더 목록'을 다시 쓰고 시트를 다시 읽지 않음
 *        (보관으로 줄이 옮겨지면 줄 수가 바뀌어 바로 다시 읽음). 더하는 순서(Jobs 먼저 → 보관)는 예전과 같아 소수점까지 같은 값.
 *        보관 파일 안의 값을 손으로 고친 경우(줄 수 그대로)만 최대 30분 늦게 반영.
 *     12-02 기록: getRevenueSummary 5.2~10.6초 하루 약 30번(index 화면 열 때마다·30분마다).
 * - ★ 2026-12-01 v57(기준 v56): 검수 결과 쓰기(saveInspection) 시트 호출 줄이기 — 결과·순서는 같음.
 *     ① Jobs 머리글 3칸(Inspection·Inspector·Insp. End) 확인은 6시간에 한 번(예전: 저장마다 3번 읽기)
 *     ② 검수자 이름이 있으면 Inspector·Insp. End 두 칸을 한 번에 씀(예전 2번). 12-01 03 완료 순간 검수결과쓰기 9~11.6초 대응.
 * - ★ 2026-11-25 v56(기준 v55): 작업자 목록(listJobs_textSafe_) 속도 — 필요한 칸(21칸)만 읽기, 읽는 사이 줄이 바뀌면 똑똑한 읽기 한 번 더(곧장 전체 X),
 *     단계별 시간 기록([listJobsTiming], 10초↑). upsertJob 새 줄의 버전 표시를 removeAll 한 번으로(_bumpVersionFast_). 결과는 v55 와 같음.
 * - ★ 2026-11-24 v55(기준 v54): 새 인보이스 저장 속도 — '줄 구조 번호'(jobsRowVer)로 인보이스→줄 목록이 확실히 최신이면
 *     인보이스 열 전체 읽기 생략(저장 시간 기록의 줄:new+). 조금이라도 다르면 예전 방식. 기존 인보이스 저장은 그대로.
 * - ★ 2026-11-24 v54(기준 v53): sales 사본 가볍게 + 반영 빠르게 — ① 오늘 목록 저장본에 날짜 태그(저장본 유지 60초는 그대로)
 *     ② sales 사본 계산은 저장본을 읽지 않고 항상 새로 계산 ③ 요약 목록은 최근 500건만 화면용으로 만듦(결과 동일)
 *     ④ 영업 담당자 표 읽기를 _salesRepRead_ 로 분리 + 바뀜 확인(_salesRepRefresh_) ⑤ 시트 손수정 → salesOnHumanEdit_(FirestoreSync v8w)
 *     ⑥ 구간 측정 추가(ov_rep·ov_put·td_start) ⑦ onEdit 시간→ISO 자동 변환을 Jobs 시트에만(다른 시트 손수정 사고 방지)
 *     되돌리기: 스크립트 속성 salesMirrorClassic=on
 * - ★ 2026-11-18 v51: batch.html Step 04 '전체 일괄 처리(관리자)' 요청 연결(op=bulkFillStandaloneRound1)
 * - ★ 2026-11-18 v50: batch.html Step 04 '처음부터 다시(관리자)' 요청 연결(op=resetStandaloneRound1)
 * - ★ 2026-11-18 v49: 작업자 저장(upsertJob)이 문서 잠금을 잡는 동안의 시트 읽기 7번 → 3번(기존 줄), 줄 위치 캐시 유지
 ******************************************************/

// 🔴 여기 당신 스프레드시트 ID
const SS_ID = '1geexPrgsbSJc0mEX5OCuvpBFvnyGKxRuMPT3knBbses';
const SALES_SHEET_ID   = '14lH9SQzTLj8MR7UbxMfkoTDDlzhPoE8CqHV3IpK450I';
const SALES_SHEET_NAME = 'WMS Invoice and Issue';
const SALES_TIMEZONE   = 'America/Los_Angeles';

// ---- Sheet names
const JOBS_SHEET     = 'Jobs';
const SETTINGS_SHEET = 'Settings';

/* ===================== ★ 2026-11-04 빠른 날짜 글자 변환(fmtDate_) =====================
 * [왜] 작업 시간에 1분 동기화·workerJobs 미러·sales 미러가 3~10분씩 걸리던 원인을 측정으로 확정함(ReadProbe v3, 11/4 15:15~16:15):
 *   Jobs 목록 계산의 "행마다 시간→글자 변환"(Utilities.formatDate / Session.getScriptTimeZone, 한 번에 약 1만 800번 서비스 호출)이
 *   한가할 땐 4~6초, 바쁠 땐 같은 호출이 100배 느려져 최대 464초. 시트 읽기·메모·디멘션은 같은 순간에도 1~4초.
 * [어떻게] 같은 결과 글자를 서비스 호출 없이 JavaScript 로 직접 만듦(이 스크립트의 JS 시계는 스크립트 시간대로 동작).
 *   - 실행마다 처음 한 번: 겨울·여름·지금·1899-12-30(시간만 든 칸) 4개 시각을 Utilities.formatDate 결과와 글자 하나까지 비교 → 하나라도 다르면 이 실행은 전부 예전 방식.
 *   - 시간대가 스크립트 시간대와 다르거나, 패턴에 yyyy yy MM dd HH mm ss 와 '글자' 말고 다른 기호(h, a, E, z …)가 있거나,
 *     값이 올바른 날짜가 아니면 → 예전과 똑같이 Utilities.formatDate 를 그대로 부름(결과·오류 모두 예전과 동일).
 *   - 비상 스위치: 스크립트 속성 FAST_DATE_OFF = 1 → 전부 예전 방식.
 * [주의] 이 블록은 Code.gs 와 BatchPicking.gs 에 글자 하나까지 똑같이 들어 있음(한 파일만 교체돼도 멈추지 않게). 고칠 땐 두 곳 모두 똑같이.
 * ================================================================================ */
var __SCRIPT_TZ_MEMO = null, __FD_STATE = null, __FD_PAT = {};
function scriptTz_() {
  if (__SCRIPT_TZ_MEMO == null) __SCRIPT_TZ_MEMO = Session.getScriptTimeZone();
  return __SCRIPT_TZ_MEMO;
}
function _fdCompile_(p) {
  if (!__FD_PAT) __FD_PAT = {};
  if (Object.prototype.hasOwnProperty.call(__FD_PAT, p)) return __FD_PAT[p];
  const parts = [];
  let i = 0, ok = true;
  while (i < p.length) {
    const ch = p.charAt(i);
    if (ch === "'") {
      if (p.charAt(i + 1) === "'") { parts.push("'"); i += 2; continue; }
      const j = p.indexOf("'", i + 1);
      if (j < 0) { ok = false; break; }
      let lit = p.substring(i + 1, j);
      // 'it''s' 처럼 따옴표 안의 '' 는 따옴표 하나
      let k = j;
      while (p.charAt(k + 1) === "'") { const j2 = p.indexOf("'", k + 2); if (j2 < 0) { ok = false; break; } lit += "'" + p.substring(k + 2, j2); k = j2; }
      if (!ok) break;
      parts.push(lit); i = k + 1; continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      let j = i; while (j < p.length && p.charAt(j) === ch) j++;
      const tok = p.substring(i, j);
      if (['yyyy', 'yy', 'MM', 'dd', 'HH', 'mm', 'ss'].indexOf(tok) < 0) { ok = false; break; }
      parts.push({ t: tok }); i = j; continue;
    }
    parts.push(ch); i++;
  }
  __FD_PAT[p] = ok ? parts : null;
  return __FD_PAT[p];
}
function _fdRender_(parts, d) {
  const p2 = function (n) { return n < 10 ? '0' + n : String(n); };
  let s = '';
  for (let i = 0; i < parts.length; i++) {
    const x = parts[i];
    if (typeof x === 'string') { s += x; continue; }
    switch (x.t) {
      case 'yyyy': { const y = d.getFullYear(); s += (y >= 0 && y < 1000) ? ('000' + y).slice(-4) : String(y); break; }
      case 'yy': s += p2(((d.getFullYear() % 100) + 100) % 100); break;
      case 'MM': s += p2(d.getMonth() + 1); break;
      case 'dd': s += p2(d.getDate()); break;
      case 'HH': s += p2(d.getHours()); break;
      case 'mm': s += p2(d.getMinutes()); break;
      case 'ss': s += p2(d.getSeconds()); break;
    }
  }
  return s;
}
function _fdReady_() {
  if (__FD_STATE) return __FD_STATE.ok;
  let ok = false, why = '';
  try {
    if (String(PropertiesService.getScriptProperties().getProperty('FAST_DATE_OFF') || '') === '1') { why = 'off'; }
    else {
      const tz = scriptTz_(), P = "yyyy-MM-dd'T'HH:mm:ss", parts = _fdCompile_(P);
      const probes = [Date.UTC(2026, 0, 15, 20, 5, 7), Date.UTC(2026, 6, 15, 20, 5, 7), Date.now(), Date.UTC(1899, 11, 30, 17, 0, 0)]; // 1899-12-30 = 시트의 '시간만' 칸 날짜(옛 지방시 차이 확인)
      ok = !!parts && probes.every(function (ms) { const d = new Date(ms); return _fdRender_(parts, d) === Utilities.formatDate(d, tz, P); });
      if (!ok) why = 'mismatch';
    }
  } catch (e) { ok = false; why = 'err'; }
  __FD_STATE = { ok: ok, why: why };
  return ok;
}
function fmtDate_(d, tz, pattern) {
  if (typeof pattern === 'string' && Object.prototype.toString.call(d) === '[object Date]' && !isNaN(d.getTime()) &&
      tz === scriptTz_() && _fdReady_()) {
    const parts = _fdCompile_(pattern);
    if (parts) return _fdRender_(parts, d);
  }
  return Utilities.formatDate(d, tz, pattern);
}
/* 편집기에서 ▶ 실행: 빠른 변환이 켜졌는지 + 실제 Jobs 날짜로 예전 방식과 글자 비교(읽기만) */
function checkFastDate() {
  const out = [];
  const ready = _fdReady_();
  out.push('빠른 날짜 변환: ' + (ready ? '✅ 켜짐' : '⏸ 꺼짐(' + (__FD_STATE && __FD_STATE.why) + ') — 예전 방식으로 동작(정상)') + ' · 스크립트 시간대 ' + scriptTz_());
  const pats = ['yyyy-MM-dd', 'yyyy-MM-dd HH:mm:ss', 'HH:mm', "yyyy-MM-dd'T'HH:mm:ss", 'MM-dd HH:mm', 'yyyyMMdd', 'HHmm', 'MM-dd HH'];
  let n = 0, bad = 0; const badEx = [];
  const t0 = Date.now();
  try {
    const sh = SHEET_(); const lr = sh.getLastRow(), lc = sh.getLastColumn();
    const rows = lr >= 2 ? sh.getRange(2, 1, Math.min(lr - 1, 1500), lc).getValues() : [];
    const tz = scriptTz_();
    rows.forEach(function (r) { r.forEach(function (v) {
      if (Object.prototype.toString.call(v) !== '[object Date]' || isNaN(v)) return;
      pats.forEach(function (p) { n++; const a = fmtDate_(v, tz, p), b = Utilities.formatDate(v, tz, p); if (a !== b) { bad++; if (badEx.length < 5) badEx.push(p + ' ' + a + ' ≠ ' + b); } });
    }); });
  } catch (e) { out.push('비교 중 오류: ' + e); }
  out.push('Jobs 실제 날짜 ' + n + '건 비교 → ' + (bad ? '❌ 다름 ' + bad + '건: ' + badEx.join(' / ') : '✅ 전부 같음') + ' (' + Math.round((Date.now() - t0) / 100) / 10 + 's)');
  const text = out.join('\n'); Logger.log(text); return text;
}

// === Version Channel Utils ===
const PROP = PropertiesService.getScriptProperties();

function _nowVer_() {
  try { if (__RQ__) __RQ__.b++; } catch (eRq) { /* ★ v63 측정 — 버전 올림 횟수 */ }
  return String(Date.now());
}

function getVersion_() {
  let v = PROP.getProperty('jobsVersion');
  if (!v) {
    v = _nowVer_();
    PROP.setProperty('jobsVersion', v);
  }
  return v;
}

/* ★ 2026-11-24 v55 — '줄 구조 번호'(jobsRowVer): Jobs 에 앱이 줄을 추가·삭제하거나(upsertJob — Jobs 에 줄을 추가하는 유일한 앱 경로)
 *   사람이 Jobs 를 손으로 고치거나 줄을 넣고 지우면 바뀜. (bumpVersion_ 본문은 BatchPicking bumpVersionScan_ 빠른 경로가 읽으므로 건드리지 않음)
 *   인보이스→줄 번호 목록(getJobsInvoiceRowIndex_)에 '만들기 시작할 때의 번호'를 적어두고, 새 인보이스 저장 때 번호가 같으면
 *   그 목록을 믿고 인보이스 열 전체 읽기를 생략(upsertJob). 값이 바뀐 것만 같은 저장(_bumpVersionRowsSame_·Lite)은 안 바꿈. */
function _jobsRowVer_() { try { return String(PROP.getProperty('jobsRowVer') || ''); } catch (e) { return ''; } }
function _jobsRowVerBump_() { try { const v = _nowVer_() + '.' + Math.floor(Math.random() * 1e6); PROP.setProperty('jobsRowVer', v); return v; } catch (e) { return ''; } }
function bumpVersion_() {
  PROP.setProperty('jobsVersion', _nowVer_());
  __JOBS_BLOCK = null; __HDR_ROW = null; // ★ 저장 후에는 메모해 둔 Jobs 블록을 버림
  // ★ 2026-07-14 신규: 데이터가 실제로 바뀌면 listJobs 캐시를 즉시 지워서,
  //   다음 조회부터는(캐시 만료 8초를 기다리지 않고) 곧바로 최신 데이터를 읽음
  // ★ 2026-09-25 수정 — 아래 캐시들이 전부(또는 이미) 청크 캐시(_cacheGetChunked_/
  //   _cachePutChunked_)로 바뀌면서, 무효화 대상도 실제로 쓰이는 "메타" 키로
  //   맞춰야 함. 청크 캐시는 baseKey 자체엔 아무 값도 안 쓰고 baseKey+'_meta'와
  //   baseKey+'_c0..N'에만 씀 — 예전처럼 baseKey를 그대로 지우면 애초에 존재한
  //   적 없는 키를 지우는 셈이라 실제로는 아무 효과가 없다(무효화가 조용히
  //   무력화됨). 이번에 점검하다가 jobsInvRowIdx_v1/bcInvRowIdx_v1 두 곳이 이미
  //   이 상태(청크로 바뀐 뒤 무효화만 예전 키로 남아있던 것)였던 걸 발견해서
  //   같이 고침 — 그동안 즉시반영이 아니라 최대 45초 TTL에만 의존하고 있었음.
  try { CacheService.getScriptCache().remove('listJobs_cache_v1_meta'); } catch (e) {}
  // ★ 2026-07-28 신규 — 영업 공유 페이지(sales.html) 캐시도 같이 비움.
  //   디멘션 저장/검수/패킹존이동 등 거의 모든 쓰기 작업이 이 함수를 거치므로,
  //   여기서 같이 지워주면 "방금 저장했는데 목록에 안 보임" 문제 없이
  //   짧은 캐시(속도용)와 즉시반영(정확성)을 둘 다 챙길 수 있음.
  try { CacheService.getScriptCache().remove('salesOverview_cache_v1_meta'); } catch (e) {}
  try { CacheService.getScriptCache().remove('salesToday_cache_v1_meta'); } catch (e) {}
  // ★ 2026-09-03 신규 — 위 인보이스→행번호 인덱스 캐시도 같이 지움. 새 행이
  //   추가되거나 삭제되면(행 번호가 밀림) 즉시 무효화해야 정확함.
  try { CacheService.getScriptCache().remove('jobsInvRowIdx_v1_meta'); } catch (e) {}
  // ★ 2026-09-03 신규 — BatchCustomers 인보이스→행번호 인덱스 캐시도 같이 지움
  //   (getBatchCustomersInvoiceRowIndex_, BatchPicking.gs). 단독오더 등록·삭제처럼
  //   BatchCustomers에 행이 추가·삭제되는 모든 경로가 결국 이 함수를 거치므로,
  //   여기서 같이 지워주면 별도로 신경 쓸 곳 없이 항상 정확함.
  try { CacheService.getScriptCache().remove('bcInvRowIdx_v1_meta'); } catch (e) {}
  // ★ 2026-09-03 신규 — Dimensions/DimLinks 캐시(BatchPicking.gs)도 같이 지움.
  //   디멘션 저장·그룹 연결/해제처럼 이 데이터가 바뀌는 모든 경로가 결국
  //   이 함수를 거치므로, 여기서 같이 지워주면 항상 정확함.
  try { CacheService.getScriptCache().remove('allDimsRows_v1_meta'); } catch (e) {}
  try { CacheService.getScriptCache().remove('dimLinksMap_v1_meta'); } catch (e) {}
  // ★ 2026-08-25 신규(안전 확인) — getOpenBatches("다른 배치" 목록) 캐시를 6초→20초로
  //   늘리면서(속도 개선), 방금 2차 검증을 끝냈는데도 목록엔 최대 20초간 예전
  //   숫자("검증 대기 N건")가 보일 위험이 새로 생겼음. 데이터가 실제로 바뀌는
  //   모든 쓰기 작업이 이 함수(bumpVersion_)를 거치므로, 여기서 같이 지워서
  //   "속도는 빠르게, 정확도는 항상 최신"을 둘 다 보장함.
  try { CacheService.getScriptCache().remove('openBatches_v1_meta'); } catch (e) {}
}

/* ★ 2026-10-04 신규(속도 — Sales Confirm 저장 15초 문제) — bumpVersion_()의
 *   "경량" 버전. bumpVersion_()는 캐시 키 10개를 하나씩 지우고, 그중엔
 *   "인보이스→행번호 인덱스", "Dimensions 전체 행", "DimLinks", "BatchCustomers
 *   인덱스"처럼 다시 만들려면 시트를 통째로 읽어야 하는 무거운 캐시도 포함돼
 *   있음. 그런데 Sales Confirm / 결제확인(PaymentStatus) 저장은 "기존 행의 셀
 *   몇 개 값만 바꾸는" 작업이라 행 번호도, 디멘션도, 배치 데이터도 전혀 안
 *   바뀜 → 그 무거운 캐시들을 지울 이유가 없음(지우면 저장할 때마다 모든
 *   직원의 다음 조회가 전체 시트를 다시 읽게 되어 전체가 느려짐).
 *   값이 바뀌면 영향받는 3개(listJobs/salesOverview/salesToday 목록 캐시)만
 *   한 번의 removeAll로 지움. 행이 추가/삭제/이동되는 작업에는 절대 쓰지 말 것
 *   (그런 곳은 기존 bumpVersion_() 그대로). */
function bumpVersionLite_() {
  PROP.setProperty('jobsVersion', _nowVer_());
  __JOBS_BLOCK = null; __HDR_ROW = null;
  try {
    CacheService.getScriptCache().removeAll([
      'listJobs_cache_v1_meta',
      'salesOverview_cache_v1_meta',
      'salesToday_cache_v1_meta'
    ]);
  } catch (e) { /* 캐시 정리 실패해도 저장 자체는 성공 — 캐시는 짧은 TTL로 곧 만료됨 */ }
}

// === Header map cache ===
let __HDR_CACHE = null;

function headerMapCached_() {
  const sh = SHEET_();
  if (__JOBS_BLOCK_ON && __HDR_CACHE) return __HDR_CACHE.map; // ★ 블록 모드(읽기 전용 계산): 시그니처 확인 호출 생략
  const sig = sh.getSheetId() + ':' + sh.getMaxColumns();
  if (__HDR_CACHE && (__HDR_CACHE.sig === sig)) return __HDR_CACHE.map;

  const header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const norm = normalizeHeaderName_;
  const m = {};
  header.forEach((h, i) => { m[norm(String(h))] = i + 1; });
  __HDR_CACHE = { sig, map: m };
  return m;
}

/* ================= Auth (로그인/세션) ================
 * ★ 2026-10-02 신규 — 외부에서 링크만 있으면 누구나 보이던 문제를 막기 위한
 *   1단계 접속 제한. 직원마다 아이디+비밀번호를 발급하고, 로그인 성공 시
 *   세션 토큰을 CacheService에 보관(최대 6시간 — GAS CacheService 자체 한도).
 *   "Users" 시트에서 직접 직원 계정을 관리(새 직원 행 추가, Active 열로
 *   비활성화). 비밀번호는 평문으로 저장되므로, 이 스프레드시트의 공유 권한을
 *   반드시 제한된 인원에게만 열어두어야 함(Jobs 시트 등 기존 운영 데이터와
 *   동일한 보호 수준).
 *   1단계는 "화면 진입 시 로그인 게이트"까지만 — op별 서버 차단(세션 토큰
 *   없으면 API 자체 거부)은 2단계에서 별도로 추가 예정.
 */
const USERS_SHEET = 'Users';
const SESSION_TTL_SEC = 21600; // 6시간 — CacheService 최대 유효시간

function usersSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(USERS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(USERS_SHEET);
    sh.getRange(1, 1, 1, 9).setValues([['ID', 'Name', 'Department', 'Password', 'Active', 'CreatedAt', 'LastLoginAt', 'MustChangePassword', 'WorkerName']]);
    sh.getRange(1, 1, 1, 9).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else {
    // ★ 2026-10-02 신규 — 기존에 생성된 Users 시트에 누락된 열을 마이그레이션으로 추가
    if (sh.getLastColumn() < 8) {
      sh.getRange(1, 8).setValue('MustChangePassword');
      sh.getRange(1, 8).setFontWeight('bold');
    }
    if (sh.getLastColumn() < 9) {
      sh.getRange(1, 9).setValue('WorkerName');
      sh.getRange(1, 9).setFontWeight('bold');
    }
  }
  return sh;
}

// Active 열은 비워두면 기본적으로 "활성"으로 취급 — 명시적으로 N/FALSE/0/아니오/비활성을
// 적어야만 로그인을 막음. 체크박스(TRUE/FALSE)든 텍스트든 모두 안전하게 동작.
function isUserActive_(v) {
  const s = String(v == null ? '' : v).trim().toUpperCase();
  return s !== 'N' && s !== 'FALSE' && s !== '0' && s !== '아니오' && s !== '비활성';
}

// MustChangePassword 열은 비워두면 기본적으로 "변경 불필요"로 취급 — 명시적으로
// Y/TRUE/1/예를 적어야만 로그인 직후 강제 비밀번호 변경 화면을 띄움.
// (신규 직원에게 임시 비밀번호를 줄 때 관리자가 이 열에 Y를 적어두면 됨)
function isMustChangePassword_(v) {
  const s = String(v == null ? '' : v).trim().toUpperCase();
  return s === 'Y' || s === 'TRUE' || s === '1' || s === '예';
}

function login_(data) {
  const id = String((data && data.id) || '').trim();
  const password = String((data && data.password) || '');
  if (!id || !password) return { ok: false, error: '아이디와 비밀번호를 입력하세요' };

  const sh = usersSheet_();
  const last = sh.getLastRow();
  if (last < 2) return { ok: false, error: '등록된 사용자가 없습니다. 관리자에게 계정 생성을 요청하세요.' };

  const rows = sh.getRange(2, 1, last - 1, 9).getValues();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowId = String(r[0] || '').trim();
    // ★ 2026-10-02 수정 — ID는 대소문자 정확히 일치해야 로그인 허용(요청에 따라
    //   대소문자 무시 매칭에서 변경). Password는 원래부터 대소문자 구분(변경 없음).
    if (!rowId || rowId !== id) continue;

    if (!isUserActive_(r[4])) return { ok: false, error: '비활성화된 계정입니다. 관리자에게 문의하세요.' };

    const rowPw = String(r[3] || '');
    if (rowPw !== password) return { ok: false, error: '아이디 또는 비밀번호가 올바르지 않습니다.' };

    const mustChangePassword = isMustChangePassword_(r[7]);
    const workerName = String(r[8] || '').trim(); // ★ 2026-10-02 신규 — batch.html 전용: 이 계정에 연결된 피킹 작업자 이름(없으면 '')
    const token = Utilities.getUuid();
    const userInfo = { id: rowId, name: String(r[1] || rowId), dept: String(r[2] || ''), mustChangePassword: mustChangePassword, workerName: workerName };
    CacheService.getScriptCache().put('session_' + token, JSON.stringify(userInfo), SESSION_TTL_SEC);

    try { sh.getRange(i + 2, 7).setValue(nowLocal_()); } catch (eLog) { /* best-effort, 로그인 자체는 성공 처리 */ }

    const _out = { ok: true, token: token, name: userInfo.name, dept: userInfo.dept, ttlSec: SESSION_TTL_SEC, mustChangePassword: mustChangePassword, workerName: workerName };
    try { const _fb = (typeof ssFbLoginOn_ === 'function' && ssFbLoginOn_() && typeof ssFbIssue_ === 'function') ? ssFbIssue_(rowId) : null; if (_fb) Object.assign(_out, _fb); } catch (eFb) { /* 무시 — 화면은 서버 저장으로 동작 */ } // ★ v59 — 직접 저장이 켜져 있을 때만
    return _out;
  }
  return { ok: false, error: '아이디 또는 비밀번호가 올바르지 않습니다.' };
}

// ★ 2026-10-02 신규 — 자율 변경(⚙ Account 메뉴)/강제 변경(최초 로그인) 공통 처리.
// 두 경우 모두 "현재 비밀번호"를 입력받아 확인 후 변경(최초 로그인 시에도 방금
// 입력한 임시 비밀번호를 다시 입력하게 해서 로직을 하나로 단순화).
function changePassword_(data) {
  const token = String((data && data.token) || '').trim();
  const currentPassword = String((data && data.currentPassword) || '');
  const newPassword = String((data && data.newPassword) || '');
  // ★ 2026-10-02 수정 — 비밀번호 규칙: 4~6자, 영문 대/소문자 + 숫자만 허용(특수문자 불가).
  //   대소문자는 서로 다른 문자로 구분됨(로그인 비교와 동일하게 대소문자 구분).
  if (!newPassword || newPassword.length < 4 || newPassword.length > 6) {
    return { ok: false, error: '새 비밀번호는 4~6자여야 합니다.' };
  }
  if (!/^[A-Za-z0-9]+$/.test(newPassword)) {
    return { ok: false, error: '새 비밀번호는 영문과 숫자만 사용할 수 있습니다.' };
  }

  const info = validateSession_(token);
  if (!info) return { ok: false, error: 'session expired' };

  const sh = usersSheet_();
  const last = sh.getLastRow();
  if (last < 2) return { ok: false, error: '등록된 사용자가 없습니다.' };

  const rows = sh.getRange(2, 1, last - 1, 8).getValues();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowId = String(r[0] || '').trim();
    if (!rowId || rowId !== String(info.id || '')) continue;

    const rowPw = String(r[3] || '');
    if (rowPw !== currentPassword) return { ok: false, error: '현재 비밀번호가 올바르지 않습니다.' };

    sh.getRange(i + 2, 4).setValue(newPassword);
    sh.getRange(i + 2, 8).setValue(''); // MustChangePassword 해제

    // 세션 캐시도 갱신(이후 whoAmI 등에서 mustChangePassword=false로 보이도록)
    try {
      info.mustChangePassword = false;
      CacheService.getScriptCache().put('session_' + token, JSON.stringify(info), SESSION_TTL_SEC);
    } catch (eCache) { /* best-effort */ }

    return { ok: true };
  }
  return { ok: false, error: '계정을 찾을 수 없습니다.' };
}

// ★ 2026-10-02 신규 — Account 메뉴에서 소속(Department) 변경. 필수 아님(빈 값 허용),
// 비밀번호 확인 없이 토큰(로그인 상태)만 있으면 변경 가능 — 민감정보가 아니므로.
function updateDepartment_(data) {
  const token = String((data && data.token) || '').trim();
  const department = String((data && data.department) || '').trim();

  const info = validateSession_(token);
  if (!info) return { ok: false, error: 'session expired' };

  const sh = usersSheet_();
  const last = sh.getLastRow();
  if (last < 2) return { ok: false, error: '등록된 사용자가 없습니다.' };

  const rows = sh.getRange(2, 1, last - 1, 8).getValues();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowId = String(r[0] || '').trim();
    if (!rowId || rowId !== String(info.id || '')) continue;

    sh.getRange(i + 2, 3).setValue(department); // Department = C열

    try {
      info.dept = department;
      CacheService.getScriptCache().put('session_' + token, JSON.stringify(info), SESSION_TTL_SEC);
    } catch (eCache) { /* best-effort */ }

    return { ok: true, department: department };
  }
  return { ok: false, error: '계정을 찾을 수 없습니다.' };
}

// ★ 2026-10-02 신규 — batch.html 전용. 이 계정을 피킹 작업자 명단의 한 이름과 영구
// 연결함(한 작업자 = 기기 1대 = 계정 1개 전제). 한 번 연결되면 다음 로그인부터는
// login_()이 workerName을 돌려줘서 batch.html이 "이름 선택" 화면을 건너뜀.
function linkWorkerName_(data) {
  const token = String((data && data.token) || '').trim();
  const workerName = String((data && data.workerName) || '').trim();
  if (!workerName) return { ok: false, error: '작업자 이름이 필요합니다.' };

  const info = validateSession_(token);
  if (!info) return { ok: false, error: 'session expired' };

  const sh = usersSheet_();
  const last = sh.getLastRow();
  if (last < 2) return { ok: false, error: '등록된 사용자가 없습니다.' };

  const rows = sh.getRange(2, 1, last - 1, 9).getValues();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowId = String(r[0] || '').trim();
    if (!rowId || rowId !== String(info.id || '')) continue;

    sh.getRange(i + 2, 9).setValue(workerName); // WorkerName = I열

    try {
      info.workerName = workerName;
      CacheService.getScriptCache().put('session_' + token, JSON.stringify(info), SESSION_TTL_SEC);
    } catch (eCache) { /* best-effort */ }

    return { ok: true, workerName: workerName };
  }
  return { ok: false, error: '계정을 찾을 수 없습니다.' };
}

function validateSession_(token) {
  token = String(token || '').trim();
  if (!token) return null;
  const raw = CacheService.getScriptCache().get('session_' + token);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

// ★ v59 — 로그인 세션으로 Firebase 토큰 다시 받기. 계정이 비활성화됐으면 세션도 끊고 거절(직접 저장 권한은 최대 65분 안에 끝남)
function fbToken_(data) {
  const token = String((data && data.token) || '').trim();
  const info = validateSession_(token);
  if (!info) return { ok: false, error: 'session expired' };
  try {
    const sh = usersSheet_();
    const last = sh.getLastRow();
    const rows = last >= 2 ? sh.getRange(2, 1, last - 1, 5).getValues() : [];
    const r = rows.find(x => String(x[0] || '').trim() === String(info.id || ''));
    if (!r || !isUserActive_(r[4])) {
      try { CacheService.getScriptCache().remove('session_' + token); } catch (e) { /* 무시 */ }
      return { ok: false, error: 'session expired' };
    }
  } catch (eU) { return { ok: false, error: 'server_busy', detail: 'users_read_failed' }; }
  // ★ 2026-12-07 v60 — 화면이 켜져 쓰이는 동안(50분마다 이 호출) 로그인 세션을 6시간 연장(예전: 로그인 후 6시간이면 무조건 끝남 →
  //   오후에 Firebase 로그인 갱신이 끊겨 직접 저장·현황판 빠른 반영이 예전 방식으로 떨어질 수 있었음). 비활성 계정은 위에서 이미 끊김.
  try { CacheService.getScriptCache().put('session_' + token, JSON.stringify(info), SESSION_TTL_SEC); } catch (eS) { /* 연장 실패해도 토큰 발급은 진행 */ }
  const fb = (typeof ssFbIssue_ === 'function') ? ssFbIssue_(String(info.id || '')) : null;
  if (!fb) return { ok: false, error: 'fb_token_failed' };
  return Object.assign({ ok: true }, fb);
}

function logout_(data) {
  const token = String((data && data.token) || '').trim();
  if (token) { try { CacheService.getScriptCache().remove('session_' + token); } catch (e) {} }
  return { ok: true };
}

function whoAmI_(data) {
  const info = validateSession_(data && data.token);
  if (!info) return { ok: false, error: 'session expired' };
  return { ok: true, name: info.name, dept: info.dept, id: info.id, mustChangePassword: !!info.mustChangePassword };
}

/* ================= HTTP Entrypoints ================ */
/* ★ 2026-10-27 안정화 — 요청 진입점 보호막(doGet/doPost 공통).
 *  1) 처리되지 않은 예외(예: LockService "Lock timeout")가 나면 Apps Script가 JSON이 아닌 HTML 오류 페이지를 돌려주고,
 *     브라우저는 그걸 "TypeError: Failed to fetch"로만 보여줘서 원인 구분도, 올바른 재시도도 못 했음.
 *     이제 항상 JSON({ok:false,error:'server_busy'|메시지})으로 응답.
 *  2) JSONP 콜백 이름을 전역(__cb__)에 두어 json_()가 실제로 읽을 수 있게 함. 예전엔 doGet 안의 지역 변수라
 *     json_()가 못 봐서 JSONP 응답이 항상 일반 JSON으로 나가 대체 요청이 늘 실패했음.
 *  3) 5초 넘게 걸린 요청은 어떤 op가 느렸는지 스크립트 속성(reqSlowLog, 최근 40건 → v46: 최대 150건·시작~끝 시각)에 기록 — showReqSlowLog() 실행으로 확인. */
var __cb__ = '';
function _errJson_(err) {
  const msg = String(err && err.message || err);
  const busy = /lock|too many|timed out|timeout|simultaneous|Service invoked/i.test(msg);
  return { ok: false, error: busy ? 'server_busy' : msg, detail: busy ? msg.slice(0, 160) : undefined };
}
function _noteSlowReq_(kind, op, ms) {
  try {
    if (ms < 5000) return;
    const pr = PropertiesService.getScriptProperties();
    const arr = String(pr.getProperty('reqSlowLog') || '').split('\n').filter(Boolean);
    // ★ 2026-11-13 v46 — 시작 시각도 같이(시트가 막힌 구간에 어떤 요청이 언제부터 돌았는지 맞춰 보기 위해), 최대 150건·8KB(예전 40건 — 바쁜 아침엔 20분도 안 돼 밀려났음)
    const _tz = scriptTz_(), _end = new Date();
    arr.push(fmtDate_(new Date(_end.getTime() - ms), _tz, 'MM-dd HH:mm:ss') + '~' + fmtDate_(_end, _tz, 'HH:mm:ss') + ' ' + kind + ' ' + op + ' ' + Math.round(ms / 100) / 10 + 's');
    let _keep = arr.slice(-150);
    while (_keep.length > 1 && _keep.join('\n').length > 8000) _keep = _keep.slice(Math.ceil(_keep.length / 10)); // 속성 한 칸 한도(9KB) 안으로 — 오래된 것부터 버림
    pr.setProperty('reqSlowLog', _keep.join('\n'));
  } catch (e) { /* 기록 실패는 무시 */ }
}
function showReqSlowLog() {
  const v = String(PropertiesService.getScriptProperties().getProperty('reqSlowLog') || '(5초 넘게 걸린 요청 기록 없음)');
  Logger.log(v);
  return v;
}
/* ★ 2026-11-19 v52 — 작업자 저장(upsertJob) 단계별 시간 기록(기록만 — 동작은 그대로).
 *   11-19 오전 upsertJob 8~12초(최대 18초). 어느 단계가 시간을 쓰는지 확인하기 위함.
 *   3초 넘게 걸린 저장만 스크립트 속성 'upsertTimingLog'(최근 60건·8KB)에 남김 → showUpsertTiming() 실행으로 확인.
 *   숫자는 '요청 시작부터 누적 초':
 *     lock=문서 잠금을 얻은 시점(이 값이 크면 = 다른 저장·스캔이 잠금을 쥐고 있어 기다린 시간)
 *     hdr=헤더 지도 · find=그 인보이스 줄 찾기(idx=인덱스로 바로 / scan=인보이스 열 전체 훑기 / new=새 줄)
 *     write=시트에 쓰기 · bump=캐시 비우기 · unlock=잠금 풀린 시점(= 잠금 안에 있던 시간 = unlock-lock)
 *     mirror=작업자 화면 사본 처리 끝(v53부터 '바뀜' 표시만 — 사본:표시 / 되돌리면 사본:즉시) · end=응답 직전 */
/* ★ 2026-11-19 v53 — 작업자 저장 직후 '작업자 목록 사본(workerJobs)' 다시 만들기를 응답 전에 하지 않음.
 *   측정: 저장 12.0초 중 8.0초가 사본 다시 만들기(Jobs 전체 읽기 + Firestore 쓰기). 이제 '바뀜' 표시만 남기고(속성 1번 쓰기)
 *   1분 전용 트리거(syncWorkerJobsMirrorTick, FirestoreSync v8v)가 다음 회차에 바로 다시 만듦 → 다른 기기 반영 보통 15~75초, 최대 약 2분.
 *   저장한 작업자 화면은 그대로(작업자 앱이 자기 화면을 즉시 바꾸고 9초 뒤·15~20초마다 직접 조회).
 *   되돌리기(재배포 없이): 스크립트 속성 wjWriteThrough = on → 예전처럼 저장 직후 바로 다시 만듦.
 *   FirestoreSync 가 옛 버전(표시 함수 없음)이면 자동으로 예전 방식. */
function _wjAfterSave_() {
  let wt = '';
  try { wt = String(PROP.getProperty('wjWriteThrough') || '').trim().toLowerCase(); } catch (e) { wt = ''; }
  if (wt === 'on' || typeof markWorkerJobsMirrorStale_ !== 'function') {
    try { syncWorkerJobsMirror_(); } catch (eMir) { /* best-effort, 무시 */ }
    _ujtNote_('사본', '즉시');
    return;
  }
  markWorkerJobsMirrorStale_();
  _ujtNote_('사본', '표시');
}
var __UJT__ = null;
function _ujtStart_(via) { __UJT__ = { t0: Date.now(), via: via, m: [] }; }
function _ujtMark_(k) { try { if (__UJT__) __UJT__.m.push(k + '=' + ((Date.now() - __UJT__.t0) / 1000).toFixed(1)); } catch (e) { /* 무시 */ } }
function _ujtNote_(k, v) { try { if (__UJT__) __UJT__.m.push(k + ':' + v); } catch (e) { /* 무시 */ } }
function _ujtEnd_(inv, force) {
  const T = __UJT__; __UJT__ = null;
  if (!T) return;
  try {
    const ms = Date.now() - T.t0;
    if (ms < 3000 && !force) return;
    const pr = PropertiesService.getScriptProperties();
    const arr = String(pr.getProperty('upsertTimingLog') || '').split('\n').filter(Boolean);
    arr.push(fmtDate_(new Date(T.t0), scriptTz_(), 'MM-dd HH:mm:ss') + ' ' + T.via + ' ' + (String(inv || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 14) || '-') + ' 총' + (ms / 1000).toFixed(1) + 's | ' + T.m.join(' '));
    let keep = arr.slice(-60);
    while (keep.length > 1 && keep.join('\n').length > 7000) keep = keep.slice(Math.ceil(keep.length / 10)); // 한글 몇 글자(3바이트) 감안해 7000자
    pr.setProperty('upsertTimingLog', keep.join('\n'));
  } catch (e) { /* 기록 실패는 무시 */ }
}
function showUpsertTiming() {
  const raw = String(PropertiesService.getScriptProperties().getProperty('upsertTimingLog') || '');
  if (!raw) { Logger.log('(3초 넘게 걸린 작업자 저장 기록 없음 — 배포 뒤 저장이 몇 건 쌓이면 다시 실행)'); return ''; }
  const lines = raw.split('\n').filter(Boolean);
  // 요약: 단계별 평균(초) — 잠금 대기 / 잠금 안 / 사본 다시 만들기
  const num = (l, k) => { const m = l.match(new RegExp('(?:^| )' + k + '=([0-9.]+)')); return m ? Number(m[1]) : null; };
  let n = 0, sw = 0, si = 0, sm = 0, st = 0;
  lines.forEach(l => {
    const lk = num(l, 'lock'), ul = num(l, 'unlock'), mg = num(l, 'merge'), mr = num(l, 'mirror'), tt = (l.match(/총([0-9.]+)s/) || [])[1];
    if (lk == null || ul == null || tt == null) return;
    n++; sw += lk; si += (ul - lk); sm += (mr != null && mg != null ? mr - mg : 0); st += Number(tt);
  });
  const f = x => (n ? (x / n).toFixed(1) : '-');
  const fails = lines.filter(l => /잠금대기실패/.test(l)).length;
  const head = '=== 작업자 저장(upsertJob) 3초 넘은 ' + lines.length + '건(잠금 대기 초과 실패 ' + fails + '건) · 평균(' + n + '건 기준, 초): 총 ' + f(st) + ' = 잠금 대기 ' + f(sw) + ' + 잠금 안(읽기·쓰기) ' + f(si) + ' + 작업자 사본 다시 만들기 ' + f(sm) + ' + 기타 ===';
  const v = head + '\n' + lines.join('\n');
  Logger.log(v);
  return v;
}

/* ★ 2026-12-21 v63 — 측정(7-3): 문서 잠금 대기·보유 시간, 버전 올림 횟수를 요청 종류별·시간대별로.
 *   _docLock_() 는 LockService.getDocumentLock() 과 똑같은 잠금을 돌려주는 얇은 껍데기 — waitLock/tryLock/releaseLock/hasLock 그대로 넘기고 시간만 잼.
 *   기록은 캐시('rqt_시간', 6시간)에만, 시간이 바뀌면 지난 1시간 요약 한 줄을 속성 reqTimeHist 에(최근 약 24시간·8KB). 실패해도 무시(요청 결과 영향 없음).
 *   요청이 아닌 실행(1분 트리거 등)은 잠금을 다 풀 때 맨 바깥 함수 이름으로 기록(앞에 '⏱').
 *   비상: 스크립트 속성 RQT_OFF=1 → 껍데기 없이 원래 잠금 그대로, 기록 안 함. */
var __RQ__ = null;
var __RQT_OFF__ = null;
function _rqtOff_() {
  if (__RQT_OFF__ === null) { try { __RQT_OFF__ = (PropertiesService.getScriptProperties().getProperty('RQT_OFF') === '1'); } catch (e) { __RQT_OFF__ = false; } }
  return __RQT_OFF__;
}
function _rqBegin_(kind, op) { __RQ__ = { k: kind, op: String(op || '') || '?', w: 0, n: 0, f: 0, t: 0, h: 0, d: 0, at: 0, b: 0, trig: false }; }
function _rqTrigName_() {
  let _lim = null;
  try {
    try { _lim = Error.stackTraceLimit; Error.stackTraceLimit = 60; } catch (eL) { _lim = null; } // 깊은 호출에서도 맨 바깥(트리거) 함수까지 보이게
    const names = String(new Error().stack || '').split('\n').map(function (x) { const m = x.match(/at\s+([A-Za-z0-9_$.]+)\s*\(([^():\/]+):\d+:\d+\)/); return m ? m[1].split('.').pop() : ''; }) // 스크립트 파일 안의 함수만(예: at flushX (ScanStore:12:3))
      .filter(function (x) { return x && x !== '_rqTrigName_' && x !== '_rqCtx_' && x !== '_docLock_' && x !== 'waitLock' && x !== 'tryLock'; });
    return names.length ? names[names.length - 1] : 'trigger';
  } catch (e) { return 'trigger'; }
  finally { try { if (_lim !== null) Error.stackTraceLimit = _lim; } catch (eL2) { /* 무시 */ } }
}
function _rqCtx_() {
  if (!__RQ__) { _rqBegin_('TRIG', _rqTrigName_()); __RQ__.trig = true; }
  return __RQ__;
}
function _docLock_() {
  const l = LockService.getDocumentLock();
  if (_rqtOff_()) return l;
  let got = false;
  const onGot = function (t0) {
    try { const r = _rqCtx_(); r.w += Date.now() - t0; r.n++; if (r.d === 0) r.at = Date.now(); r.d++; } catch (e) { /* 무시 */ }
    got = true;
  };
  return {
    waitLock: function (ms) {
      const t0 = Date.now();
      try { const v = l.waitLock(ms); onGot(t0); return v; }
      catch (e) { try { const r = _rqCtx_(); r.w += Date.now() - t0; r.f++; } catch (e2) { /* 무시 */ } throw e; }
    },
    tryLock: function (ms) {
      const t0 = Date.now();
      const v = l.tryLock(ms);
      if (v) onGot(t0); else { try { const r = _rqCtx_(); r.w += Date.now() - t0; r.t++; } catch (e2) { /* 무시 */ } }
      return v;
    },
    releaseLock: function () {
      const v = l.releaseLock();
      if (got) {
        got = false;
        try {
          const r = __RQ__;
          if (r && r.d > 0) { r.d--; if (r.d === 0 && r.at) { r.h += Date.now() - r.at; r.at = 0; if (r.trig) { _rqtNote_(r, 0); __RQ__ = null; } } }
        } catch (e) { /* 무시 */ }
      }
      return v;
    },
    hasLock: function () { return l.hasLock(); }
  };
}
// 요청이 끝날 때(doGet/doPost finally) 또는 트리거가 잠금을 다 풀 때 1번: 캐시에 [건수, 총ms, 최대ms, 잠금대기ms, 대기초과, 잠금보유ms, 버전올림, tryLock 못잡음]
function _rqtNote_(r, ms) {
  try {
    if (!r) return;
    if (!r.trig && !r.n && !r.b && !r.t && !r.f && ms < 3000) return; // 잠금도 안 쓰고 3초 안에 끝난 조회는 기록 안 함(설정 읽기도 안 함 — 평소 비용 0)
    if (_rqtOff_()) return;
    if (r.at) { r.h += Date.now() - r.at; r.at = 0; } // 응답 때까지 안 풀린 잠금(실행이 끝나면 풀림)
    const c = CacheService.getScriptCache();
    const h = _reqHourKey_();
    const k = 'rqt_' + h;
    let o = {}; try { o = JSON.parse(c.get(k) || '{}') || {}; } catch (eP) { o = {}; }
    const key = (r.trig ? '⏱' : (r.k + ':')) + String(r.op).slice(0, 40);
    if (!(key in o) && Object.keys(o).length >= 90) return; // 크기 제한
    const a = o[key] || [0, 0, 0, 0, 0, 0, 0, 0];
    const tot = r.trig ? r.h : ms;
    a[0]++; a[1] += tot; a[2] = Math.max(a[2], tot); a[3] += r.w; a[4] += r.f; a[5] += r.h; a[6] += r.b; a[7] += r.t;
    o[key] = a;
    c.put(k, JSON.stringify(o), 21600);
    if (!r.trig) _rqtArchive_(c, h); // 트리거 안에서는 요약을 남기지 않음(그 실행이 쥔 스크립트 잠금을 건드리지 않게)
  } catch (e) { /* 무시 */ }
}
function _rqtFmtHour_(h, o, top) {
  const ks = Object.keys(o || {}).sort(function (x, y) { return (o[y][1] || 0) - (o[x][1] || 0); });
  let lockAll = 0; ks.forEach(function (k) { lockAll += (o[k][5] || 0); });
  const parts = ks.slice(0, top).map(function (k) { const a = o[k]; return k + ' ' + a[0] + '건 총' + Math.round(a[1] / 1000) + 's 대기' + Math.round(a[3] / 1000) + 's 보유' + Math.round(a[5] / 1000) + 's' + (a[4] ? ' 초과' + a[4] : ''); });
  return h + ' | 잠금 보유 합계 ' + Math.round(lockAll / 1000) + 's | ' + parts.join(' ; ');
}
function _rqtArchive_(c, h) {
  try {
    const lastH = c.get('rqt_last');
    if (lastH === h) return;
    if (!lastH) { c.put('rqt_last', h, 21600); return; }
    const lock = LockService.getScriptLock();
    if (lock.hasLock()) return; // 이미 이 실행이 쥔 잠금이면 손대지 않음(풀어 버리지 않게)
    if (!lock.tryLock(0)) return;
    try {
      const pr = PropertiesService.getScriptProperties();
      const arr = String(pr.getProperty('reqTimeHist') || '').split('\n').filter(Boolean);
      if (!arr.some(function (l) { return l.indexOf(lastH + ' ') === 0; })) {
        let o = {}; try { o = JSON.parse(c.get('rqt_' + lastH) || '{}') || {}; } catch (eP) { o = {}; }
        arr.push(_rqtFmtHour_(lastH, o, 5));
        let txt = arr.slice(-48).join('\n');
        while (txt.length > 8000) { const i = txt.indexOf('\n'); if (i < 0) { txt = txt.slice(-8000); break; } txt = txt.slice(i + 1); }
        pr.setProperty('reqTimeHist', txt);
      }
      c.put('rqt_last', h, 21600);
    } finally { lock.releaseLock(); }
  } catch (e) { /* 무시 */ }
}
/** 편집기에서 실행: 저장이 왜 느린지 — 요청 종류별 '잠금 대기'·'잠금 보유' 시간(최근 6시간 자세히 + 지난 기록 요약). */
function showSaveTiming() {
  const c = CacheService.getScriptCache();
  const L = ['=== 저장 시간 측정 (Code v63) — 단위: 초 ===',
    '읽는 법: 대기=문서 잠금을 기다린 시간(다른 저장이 쥐고 있어서), 보유=잠금을 쥐고 있던 시간(이 동안 다른 저장은 모두 기다림), 초과=잠금 대기 시간 초과로 실패, 버전=캐시 비움 횟수',
    '         ⏱ 로 시작하는 줄 = 요청이 아닌 실행(1분 트리거 등)이 잠금을 쥔 시간 — 이 줄의 \'건\' 은 잠금을 잡았다 푼 횟수',
    '         (바쁜 시간엔 동시에 끝난 요청끼리 기록이 겹쳐 건수가 조금 적게 나올 수 있음 — 비율·큰 값 위주로 보기)'];
  const hist = String(PropertiesService.getScriptProperties().getProperty('reqTimeHist') || '').split('\n').filter(Boolean);
  if (hist.length) { L.push('--- 지난 시간 요약(잠금 보유가 큰 순서는 아님 · 총시간 큰 5개) ---'); hist.forEach(function (l) { L.push(l); }); }
  for (let i = 5; i >= 0; i--) {
    const h = _reqHourKey_(new Date(Date.now() - i * 3600000));
    let o = {}; try { o = JSON.parse(c.get('rqt_' + h) || '{}') || {}; } catch (eP) { o = {}; }
    const ks = Object.keys(o);
    if (!ks.length) continue;
    let lockAll = 0; ks.forEach(function (k) { lockAll += (o[k][5] || 0); });
    L.push('--- ' + h + (i === 0 ? ' (진행 중)' : '') + ' · 잠금 보유 합계 ' + (lockAll / 1000).toFixed(0) + 's (3600s 중) — 잠금 보유 큰 순서 ---');
    ks.sort(function (x, y) { return (o[y][5] - o[x][5]) || (o[y][1] - o[x][1]); }).slice(0, 25).forEach(function (k) {
      const a = o[k], n = a[0] || 1;
      L.push('  ' + k + ' : ' + a[0] + '건 | 평균 ' + (a[1] / n / 1000).toFixed(1) + ' 최대 ' + (a[2] / 1000).toFixed(1) +
        ' | 대기 평균 ' + (a[3] / n / 1000).toFixed(1) + ' | 보유 합계 ' + (a[5] / 1000).toFixed(0) + ' 평균 ' + (a[5] / n / 1000).toFixed(1) +
        (a[4] ? ' | 초과 ' + a[4] : '') + (a[7] ? ' | 못잡음 ' + a[7] : '') + (a[6] ? ' | 버전 ' + a[6] : ''));
    });
  }
  if (L.length <= 3 + (hist.length ? hist.length + 1 : 0)) L.push('(아직 기록 없음 — 배포 후 저장이 몇 건 쌓이면 다시 실행)');
  Logger.log(L.join('\n'));
  return L.join('\n');
}
function doGet(e) {
  const t0 = Date.now();
  const op = (e && e.parameter && e.parameter.op || '').toString();
  __cb__ = String(((e && e.parameter) || {}).callback || '');
  _rqBegin_('GET', op); // ★ v63 측정
  let _out = null;
  try {
    _out = doGet_core_(e);
    return _out;
  } catch (err) {
    _out = json_(_errJson_(err));
    return _out;
  } finally {
    const _ms = Date.now() - t0;
    _noteSlowReq_('GET', op + (_ms >= 5000 ? _slowReqTag_(_out) : ''), _ms);
    _reqCount_('GET', op); // ★ v61 — 요청 수 집계(대략)
    _authNote_('GET', op, e); // ★ v65 — 읽기 보안 0단계(측정만)
    try { const _r = __RQ__; __RQ__ = null; _rqtNote_(_r, _ms); } catch (eRq) { /* ★ v63 측정 */ }
    if (op === 'getUnfulfilledSkuAlerts' || op === 'getSlotProgress') _reqCountBatch_(op, ((e && e.parameter) || {}).batchId); // ★ v62 — 진단: TV 직접 조회가 어느 배치를 묻는지
  }
}
/* ★ 2026-12-17 v62 — 진단(7-1 후속): 사본을 두고도 TV가 서버에 직접 묻는 화면 찾기.
 *   getUnfulfilledSkuAlerts·getSlotProgress 요청만, 응답이 나간 뒤 캐시에 '시간|요청|배치' 별로 +1(6시간 보관). 시트·속성에 쓰지 않음, 응답 내용 그대로.
 *   보기: showDirectCallerBatches (열린 배치=서버가 사본을 쓰는 배치인지 함께 표시). 실패는 무시. */
function _reqCountBatch_(op, batchId) {
  try {
    const c = CacheService.getScriptCache();
    const k = 'rqb_' + _reqHourKey_();
    let o = {}; try { o = JSON.parse(c.get(k) || '{}') || {}; } catch (eP) { o = {}; }
    const key = String(op) + '@' + (String(batchId || '').slice(0, 40) || '(없음)');
    if (!(key in o) && Object.keys(o).length >= 60) return; // 크기 제한
    o[key] = (o[key] || 0) + 1;
    c.put(k, JSON.stringify(o), 21600);
  } catch (e) { /* 무시 */ }
}
/** 편집기에서 실행: 최근 6시간, TV 직접 조회(미배분 알림·슬롯 진행)가 어느 배치를 몇 번 물었는지 */
function showDirectCallerBatches() {
  const c = CacheService.getScriptCache();
  let open = {};
  try { (getOpenBatches().batches || []).forEach(function (b) { open[b.batchId] = true; }); } catch (e) { /* 무시 */ }
  const lines = ['=== TV 직접 조회 — 배치별 (최근 6시간) · [열림]=서버가 사본을 쓰는 배치 ==='];
  for (let i = 5; i >= 0; i--) {
    const h = _reqHourKey_(new Date(Date.now() - i * 3600000));
    let o = {}; try { o = JSON.parse(c.get('rqb_' + h) || '{}') || {}; } catch (eP) { o = {}; }
    const ks = Object.keys(o).sort(function (a, b) { return o[b] - o[a]; });
    lines.push(h + (ks.length ? '' : ' (기록 없음)'));
    ks.forEach(function (k) { const b = k.split('@')[1]; lines.push('   ' + k + ' = ' + o[k] + (open[b] ? ' [열림]' : ' [열린 배치 아님]')); });
  }
  Logger.log(lines.join('\n'));
  return lines.join('\n');
}
/* ★ 2026-12-11 v61 — 요청 수 집계(5-B 효과 측정용). 응답이 나간 뒤 finally 에서 캐시에 +1 만 함(실패해도 무시, 요청 결과에 영향 없음).
 *   동시에 들어온 요청끼리 덮어쓸 수 있어 '대략값'(조금 적게 셀 수 있음). 시간이 바뀌면 지난 1시간 합계를 스크립트 속성 'reqHist' 에 한 줄로 남김(최근 72줄). */
function _reqHourKey_(d) { return Utilities.formatDate(d || new Date(), Session.getScriptTimeZone() || 'America/Los_Angeles', 'yyyy-MM-dd HH'); }
/* ===================== ★ 2026-12-23 v65 — 읽기 보안 0단계: 로그인 토큰 측정(기록만) =====================
 * 요청마다 토큰 상태를 셈: none(토큰 없음) · ok(유효한 로그인 세션) · bad(토큰은 있는데 세션이 없음·만료).
 * 시간별로 캐시에 모으고, 시간이 바뀌면 지난 시간 것을 스크립트 속성(readAuthAgg)에 누적. 응답 내용·처리는 건드리지 않음.
 * 실패해도 요청에는 영향 없음(모두 try). 끄기: READ_AUTH=off */
function _authMode_() {
  try {
    const c = CacheService.getScriptCache();
    let m = c.get('readAuthMode');
    if (m == null) { m = String(PropertiesService.getScriptProperties().getProperty('READ_AUTH') || 'log'); c.put('readAuthMode', m, 60); }
    return m;
  } catch (e) { return 'log'; }
}
function _authTok_(kind, e) {
  try {
    const p = (e && e.parameter) || {};
    if (p._at) return String(p._at); // ★ v66 — 1단계: batch·sales·Records 가 모든 요청 주소 뒤에 붙이는 로그인 토큰(처리 함수들은 이 값을 읽지 않음)
    if (p.token) return String(p.token);
    const pick = function (str) { if (!str) return ''; const m = String(str).match(/"token"\s*:\s*"([^"]{1,300})"/); return m ? m[1] : ''; };
    let t = pick(p.data);
    if (!t && kind === 'POST' && e && e.postData && e.postData.contents && /^\s*\{/.test(String(e.postData.contents).slice(0, 20))) t = pick(e.postData.contents); // JSON 본문만(폼 본문은 위 data 로 이미 봄)
    return t;
  } catch (eT) { return ''; }
}
function _authNote_(kind, op, e) {
  try {
    if (_authMode_() === 'off') return;
    let o2 = String(op || '');
    if (!o2 && kind === 'POST' && e && e.postData && e.postData.contents) { const m = String(e.postData.contents).match(/"op"\s*:\s*"([A-Za-z0-9_]{1,60})"/); if (m) o2 = m[1]; }
    const tok = _authTok_(kind, e);
    const st = !tok ? 0 : (validateSession_(tok) ? 1 : 2); // 0 none · 1 ok · 2 bad
    const c = CacheService.getScriptCache();
    const h = _reqHourKey_();
    const k = 'rqa_' + h;
    let o = {}; try { o = JSON.parse(c.get(k) || '{}') || {}; } catch (eP) { o = {}; }
    let key = kind + ':' + (String(o2 || '?').replace(/[^A-Za-z0-9_]/g, '').slice(0, 60) || '?');
    if (!o[key] && Object.keys(o).length >= 300) key = kind + ':(기타)'; // 이상한 요청이 많아도 캐시 한 칸(100KB)을 넘지 않게
    const v = o[key] || [0, 0, 0]; v[st]++; o[key] = v;
    c.put(k, JSON.stringify(o), 21600);
    const lastH = c.get('rqa_last');
    if (lastH !== h) { if (!lastH || _authArchiveHour_(c, lastH)) c.put('rqa_last', h, 21600); }
  } catch (eA) { /* 측정 실패는 무시 */ }
}
function _authArchiveHour_(c, h) {
  try {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(0)) return false; // 기다리지 않음 — 다음 요청이 다시 시도
    try {
      const pr = PropertiesService.getScriptProperties();
      const hrs = String(pr.getProperty('readAuthHrs') || '').split(',').filter(Boolean);
      if (hrs.indexOf(h) >= 0) return true; // 이미 더함
      let agg = {}; try { agg = JSON.parse(pr.getProperty('readAuthAgg') || '{}') || {}; } catch (eA) { agg = {}; }
      let o = {}; try { o = JSON.parse(c.get('rqa_' + h) || '{}') || {}; } catch (eP) { o = {}; }
      Object.keys(o).forEach(function (k) { const a = agg[k] || [0, 0, 0]; for (let i = 0; i < 3; i++) a[i] += Number(o[k][i]) || 0; agg[k] = a; });
      hrs.push(h);
      let js = JSON.stringify(agg);
      if (js.length > 8500) { // 속성 한 칸 9KB 한도 — 횟수가 적은 종류부터 덜어냄(처음 보는 이상한 요청이 많을 때만)
        const ks = Object.keys(agg).sort(function (a, b) { return (agg[a][0] + agg[a][1] + agg[a][2]) - (agg[b][0] + agg[b][1] + agg[b][2]); });
        while (js.length > 8500 && ks.length) { delete agg[ks.shift()]; js = JSON.stringify(agg); }
      }
      pr.setProperties({ readAuthAgg: js, readAuthHrs: hrs.slice(-200).join(',') });
      return true;
    } finally { lock.releaseLock(); }
  } catch (e) { return false; }
}
/** 편집기에서 실행 — 요청 종류별 토큰 상태. '없음'이 있는 줄 = 아직 로그인 없이 부르는 화면이 있다는 뜻(3단계 전에 고칠 곳). */
function showReadAuth() {
  const c = CacheService.getScriptCache();
  const pr = PropertiesService.getScriptProperties();
  let agg = {}; try { agg = JSON.parse(pr.getProperty('readAuthAgg') || '{}') || {}; } catch (eA) { agg = {}; }
  const hrs = String(pr.getProperty('readAuthHrs') || '').split(',').filter(Boolean);
  const all = JSON.parse(JSON.stringify(agg));
  const lastH = c.get('rqa_last');
  const nowH = _reqHourKey_();
  (lastH && lastH !== nowH ? [lastH, nowH] : [nowH]).forEach(function (h) { // 아직 누적되지 않은 시간(현재 시간 등)도 더해 보여 줌(같은 시간은 한 번만)
    if (!h || hrs.indexOf(h) >= 0) return;
    let o = {}; try { o = JSON.parse(c.get('rqa_' + h) || '{}') || {}; } catch (eP) { o = {}; }
    Object.keys(o).forEach(function (k) { const a = all[k] || [0, 0, 0]; for (let i = 0; i < 3; i++) a[i] += Number(o[k][i]) || 0; all[k] = a; });
  });
  const rows = Object.keys(all).map(function (k) { return [k].concat(all[k]); }).sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0]); });
  const lines = ['=== 읽기 보안 0단계 — 로그인 토큰 측정 (Code v66) ===', '기간: ' + (hrs[0] || '(지금 시간부터)') + ' ~ 지금 · 누적된 시간 ' + hrs.length + '개 · 모드 READ_AUTH=' + _authMode_(),
    '읽는 법: 없음=토큰 없이 부름(잠그면 막힐 요청) · 유효=로그인 세션 있음 · 무효=토큰은 있는데 세션 만료·없음', '요청 종류 | 없음 | 유효 | 무효'];
  rows.forEach(function (r) { lines.push(r[0] + ' | ' + r[1] + ' | ' + r[2] + ' | ' + r[3]); });
  Logger.log(lines.join('\n'));
  return lines.length;
}
/** 편집기에서 실행 — 측정 기록을 모두 지움(다시 처음부터 셀 때) */
function resetReadAuth() {
  const pr = PropertiesService.getScriptProperties();
  pr.deleteProperty('readAuthAgg'); pr.deleteProperty('readAuthHrs');
  try { CacheService.getScriptCache().remove('rqa_last'); } catch (e) {}
  Logger.log('읽기 보안 측정 기록을 지웠습니다.');
}
function _reqCount_(kind, op) {
  try {
    const c = CacheService.getScriptCache();
    const h = _reqHourKey_();
    const k = 'rqc_' + h;
    let o = {};
    try { o = JSON.parse(c.get(k) || '{}') || {}; } catch (eP) { o = {}; }
    const key = String(kind) + ':' + (String(op || '') || '?');
    o[key] = (o[key] || 0) + 1;
    c.put(k, JSON.stringify(o), 21600);
    const lastH = c.get('rqc_last');
    if (lastH !== h) {
      if (!lastH || _reqArchiveHour_(c, lastH)) c.put('rqc_last', h, 21600); // ★ 남기기에 성공했을 때만 넘어감(실패하면 다음 요청이 다시 시도 — 리뷰 N2)
    }
  } catch (e) { /* 집계 실패는 무시 */ }
}
function _reqSummary_(o) {
  let g = 0, p = 0; const per = [];
  Object.keys(o || {}).forEach(k => { const n = Number(o[k]) || 0; if (k.indexOf('GET:') === 0) g += n; else p += n; per.push([k, n]); });
  per.sort((a, b) => b[1] - a[1]);
  return { get: g, post: p, top: per.slice(0, 6).map(x => x[0] + '=' + x[1]).join(' ') };
}
function _reqArchiveHour_(c, h) {
  try {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(0)) return false; // 기다리지 않음(요청 응답을 늦추지 않게 — 리뷰 L4). 못 잡으면 다음 요청이 남김
    try {
      const pr = PropertiesService.getScriptProperties();
      const arr = String(pr.getProperty('reqHist') || '').split('\n').filter(Boolean);
      if (arr.some(l => l.indexOf(h + ' ') === 0)) return true; // 이미 남김
      let o = {}; try { o = JSON.parse(c.get('rqc_' + h) || '{}') || {}; } catch (eP) { o = {}; }
      const s = _reqSummary_(o);
      arr.push(h + ' GET ' + s.get + ' / POST ' + s.post + ' | ' + s.top);
      let txt = arr.slice(-72).join('\n');
      while (txt.length > 8000) { const i = txt.indexOf('\n'); if (i < 0) { txt = txt.slice(-8000); break; } txt = txt.slice(i + 1); } // 속성 한 칸 9KB 한도(리뷰 L3)
      pr.setProperty('reqHist', txt);
      return true;
    } finally { lock.releaseLock(); }
  } catch (e) { return false; }
}
/** 편집기에서 실행: 시간대별 요청 수(대략). 지난 시간들은 기록(최근 72시간), 지금 시간은 진행 중 값. */
function showRequestStats() {
  const c = CacheService.getScriptCache();
  const lines = ['=== 시간대별 Apps Script 요청 수 (대략값 · 5-B 효과 측정용) ==='];
  const hist = String(PropertiesService.getScriptProperties().getProperty('reqHist') || '').split('\n').filter(Boolean);
  if (!hist.length) lines.push('(아직 지난 시간 기록 없음 — v61 배포 후 1시간이 지나면 생김)');
  hist.forEach(l => lines.push(l));
  const h = _reqHourKey_();
  let o = {}; try { o = JSON.parse(c.get('rqc_' + h) || '{}') || {}; } catch (eP) { o = {}; }
  const s = _reqSummary_(o);
  lines.push('--- 지금 시간(진행 중) ' + h + ' GET ' + s.get + ' / POST ' + s.post + ' | ' + s.top);
  Logger.log(lines.join('\n'));
  return lines.join('\n');
}
/* ★ 2026-11-13 v47 — 느린 요청(5초 이상)이 실패로 끝났는지 표시. 잠금 대기 초과(다른 저장이 문서 잠금을 오래 쥠)는 '⛔잠금대기실패', 그 밖의 실패는 '⚠실패'.
 *   5초 미만 요청은 확인하지 않음(평소 비용 0). 응답 앞부분 400자만 봄. */
function _slowReqTag_(out) {
  try {
    if (!out || typeof out.getContent !== 'function') return '';
    const c = String(out.getContent() || '').slice(0, 400);
    const _fail = /^\s*(?:[\w$.]+\(\s*)?\{\s*"ok"\s*:\s*false/.test(c); // 응답 맨 앞의 ok:false 만(JSONP 감싸기 허용) — 목록 안의 항목별 ok:false 는 제외
    if (_fail && /server_busy|Lock timeout|잠금/i.test(c)) return ' ⛔잠금대기실패';
    if (_fail) return ' ⚠실패';
  } catch (e) { /* 무시 */ }
  return '';
}
function doGet_core_(e) {
  const op = (e && e.parameter && e.parameter.op || '').toString();
  __cb__ = (e.parameter || {}).callback || '';

  if (op === 'ping') {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, pong: true, ts: Date.now() }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (op === 'ver') {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, ver: getVersion_() }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (op === 'listJobs') {
    // ★ 2026-07-14 신규 — 총량피킹/기존 웹/모바일 앱 세 시스템이 같은 스프레드시트를
    //   공유하다보니, 여러 기기가 거의 동시에 새로고침할 때 매번 시트를 처음부터
    //   다시 읽어서 요청이 몰리면 응답이 느려지고(때로 1분 이상) 타임아웃까지
    //   발생했음. 8초짜리 짧은 캐시를 둬서, 그 사이 들어온 요청들은 시트를 다시
    //   안 읽고 캐시된 값을 즉시 돌려줌. 실제로 데이터가 바뀌면(upsertJob/delete/
    //   saveInspection 등) bumpVersion_()이 이 캐시를 바로 지우므로, 최대 8초의
    //   "약간 오래된 데이터"만 감수하면 되고 그 안에서도 본인이 직접 바꾼 내용은
    //   즉시 반영됨(자기 자신의 쓰기 → 캐시 삭제 → 자신의 다음 조회는 새 데이터).
    const cache = CacheService.getScriptCache();
    const cacheKey = 'listJobs_cache_v1';
    // ★ 2026-11-13 v46(속도 — 로드맵 6-4) — index.html 이 켜진 데스크톱 약 7대가 각자 30초마다 이 목록을 부름 → 캐시가 8초라
    //   1분에 여러 번 Jobs 시트 전체(약 3,600줄 × 53열)를 다시 읽어 시트를 막았음(11-13 아침 다른 저장이 몇 분씩 밀린 원인 중 하나).
    //   sales 목록과 같은 방식으로 바꿈: 캐시에 '읽기 시작 시점의 데이터 버전'을 붙여 두고, 지금 버전과 같을 때만 씀(최대 60초).
    //   Jobs 를 바꾸는 저장(upsert·검수·삭제·보관·디멘션·패킹 이동 등)은 모두 버전을 바꾸므로 그 즉시 새로 읽음(예전과 같은 즉시 반영).
    //   저장 직전에 읽기 시작한 계산이 캐시를 늦게 써도, 버전이 달라 무시됨(옛 값으로 되돌아가지 않음).
    let out;
    let cached = _cacheGetChunked_(cache, cacheKey); // ★ 2026-09-25 신규 — 95000자류 가드 버그 일괄 수정(청크 캐시). Jobs가 늘어나 payload가 100KB를 넘어도 이제 항상 정상 캐싱됨
    const _ljParse = function (raw) {
      if (!raw) return null;
      const bar = raw.indexOf('|');
      if (bar <= 0 || raw.substring(0, bar) !== String(getVersion_())) return null; // 다른 버전(그 사이 저장이 있었음) 또는 예전 형식 → 새로 읽음
      try { return JSON.parse(raw.substring(bar + 1)); } catch (e) { return null; }
    };
    out = _ljParse(cached);
    // ★ 2026-10-27 안정화(실측: listJobs 9~34초) — 캐시가 비는 순간 여러 기기가 동시에 Jobs 시트 전체를 각자 다시 읽던 것을,
    //   먼저 계산 중인 요청이 있으면(표식 _calc, 최대 40초) 그 결과가 캐시에 올라올 때까지 기다렸다가 받도록 함(안전망: 시간 초과/실패 시 직접 계산).
    if (!out) {
      const _lk = cacheKey + '_calc';
      try {
        if (cache.get(_lk)) {
          const tEnd = Date.now() + 15000;
          while (Date.now() < tEnd && !out) {
            Utilities.sleep(500);
            out = _ljParse(_cacheGetChunked_(cache, cacheKey));
            if (!out && !cache.get(_lk)) break;
          }
        }
      } catch (eW) { /* 대기 실패 → 직접 계산 */ }
    }
    if (!out) {
      let _mine = false;
      try { cache.put(cacheKey + '_calc', '1', 40); _mine = true; } catch (eL) { /* 무시 */ }
      try {
        const _verAtStart = String(getVersion_()); // 읽기 '전' 버전 — 읽는 중에 저장이 있으면 이 캐시는 쓰이지 않음
        out = listJobs_textSafe_();
        out.pickers = getPickers_();
        out.pickerColors = getPickerColors_();
        out.ver = getVersion_();
        // 저장 직후 10초 안(버전은 바뀌었지만 그 저장의 시트 쓰기가 아직 다 반영 안 됐을 수 있는 짧은 순간)에 읽은 값은 예전처럼 8초만 보관 — 혹시 옛 줄을 읽었어도 60초 동안 남지 않게
        const _verAge = Date.now() - (Number(_verAtStart) || 0);
        const _ttl = (_verAge >= 0 && _verAge < 10000) ? 8 : 60;
        try { _cachePutChunked_(cache, cacheKey, _verAtStart + '|' + JSON.stringify(out), _ttl); } catch (e) { /* 캐시 실패해도 정상 응답은 계속 진행 */ }
      } finally {
        if (_mine) { try { cache.remove(cacheKey + '_calc'); } catch (eR) { /* 무시 */ } }
      }
    }
    return json_(out);
  }

  if (op === 'getSettings') return json_({ pickers: getPickers_(), pickerColors: getPickerColors_() });

  if (op === 'getRevenueSummary') {
    return json_(getRevenueSummary());
  }

  // iOS JSONP용 GET 방식 저장 지원
  if (op === 'upsertJob') {
    _ujtStart_('GET');
    const data = JSON.parse((e.parameter || {}).data || '{}');
    try { upsertJob_(data); }
    catch (eUj) { _ujtMark_('throw'); _ujtNote_('결과', /lock|timeout|timed out/i.test(String(eUj && eUj.message || eUj)) ? '잠금대기실패' : '오류'); _ujtEnd_(data && data.invoice, true); throw eUj; }
    _ujtMark_('merge');
    _wjAfterSave_(); // ★ v53 — 사본은 1분 트리거가(표시만 남김). 되돌리기: 스크립트 속성 wjWriteThrough=on
    _ujtMark_('mirror');
    _ujtEnd_(data && data.invoice);
    return json_({ ok: true });
  }

  // GET 방식 deleteJob (file:// CORS 우회용)
  if (op === 'deleteJob') {
    const invoice = (e.parameter || {}).invoice || '';
    // ★ 2026-08-10 신규 — 서버측 보관 규칙 검증.
    //   자동보관은 브라우저가 판단해서 지시하는 구조라, 몇일 지난 index.html을
    //   캐시로 물고 있는 PC가 자정에 예전 규칙으로 실행해버리는 사고가 실제로
    //   발생했음(8/7 검수분이 8/8 새벽에 전부 보관됨).
    //   이제 서버가 직접 규칙을 확인하고, 미달이면 거부한다.
    //   매니저 수동 삭제만 force=1로 예외 허용.
    const force = String((e.parameter || {}).force || '') === '1';
    if (!invoice) return json_({ ok: false, error: 'invoice required' });
    if (!force) {
      const chk = jobArchiveCheck_(invoice);
      if (!chk.eligible) {
        Logger.log('deleteJob 거부: ' + invoice + ' — ' + chk.reason);
        return json_({ ok: false, blocked: true, error: '보관 기준 미달: ' + chk.reason });
      }
    }
    deleteJob_(invoice);
    try { syncWorkerJobsMirror_(); } catch (eMir) { /* best-effort, 무시 */ } // ★ 2026-09-25 신규
    return json_({ ok: true });
  }
  // ★ 2026-08-10 신규 — 규칙을 어기고 보관된 오더 복구
  if (op === 'restoreWronglyArchived') {
    const q = e.parameter || {};
    return json_(restoreWronglyArchived(q.from || '', q.to || ''));
  }

  if (op === 'pullFromSales') {
    const dateFrom = (e.parameter || {}).dateFrom || '';
    const dateTo = (e.parameter || {}).dateTo || '';
    const result = pullFromSalesSheet(dateFrom, dateTo);
    return json_(result);
  }

  // 영업시트 K열 "Print?" = "Yes" 마킹
  if (op === 'markSalesPrinted') {
    const invoice = (e.parameter || {}).invoice || '';
    if (!invoice) return json_({ ok: false, error: 'invoice required' });
    const result = markSalesPrinted(invoice);
    return json_(result);
  }

  // CMS 데이터 저장 (GET)
  if (op === 'receiveCmsData') {
    const dataParam = (e.parameter || {}).data || '';
    const result = receiveCmsData(dataParam);
    return json_(result);
  }

  // 저장된 CMS 데이터 확인
  if (op === 'getCmsData') {
    const cmsData = getCmsData();
    return json_({ ok: true, data: cmsData, count: Object.keys(cmsData).length });
  }

  // CMS 상태 조회 (count + timestamp 함께 반환)
  if (op === 'getCmsStatus') {
    const result = getCmsStatus();
    return json_(result);
  }

  // 저장된 CMS 데이터 삭제
  if (op === 'clearCmsData') {
    clearCmsData();
    return json_({ ok: true, message: 'CMS data cleared' });
  }

  // ★ 출고 예정 대시보드 (신규 추가)
  if (op === 'getShipSchedule') {
    return json_(getShipSchedule());
  }

  // ★ 작업자별 일일 KPI (신규 추가)
  if (op === 'getWorkerKPI') {
    var kpiDate = (e.parameter || {}).date || '';
    return json_(getWorkerKPI(kpiDate));
  }

  // ★★★ 총량피킹 (신규 추가) ★★★
  if (op === 'getBatch') {
    return json_(getBatch((e.parameter || {}).batchId || ''));
  }
  if (op === 'getBatchKPI') {
    return json_(getBatchKPI((e.parameter || {}).batchId || ''));
  }
  if (op === 'getSlotProgress') {
    return json_(getSlotProgress((e.parameter || {}).batchId || ''));
  }
  // ★ 2026-07-24 신규 — 이슈 등록 팝업에서 "어떤 SKU가 부족한지" 보여주기 위한 조회
  if (op === 'getInvoiceItemStatus') {
    const p = e.parameter || {};
    return json_(getInvoiceItemStatus(p.batchId || '', p.invoice || ''));
  }
  // ★ 2026-09-01 신규 — 04 단독 1차 검수: 이 인보이스의 현재 활성 이슈 전체 조회(취소용)
  if (op === 'getInvoiceIssues') {
    const p2 = e.parameter || {};
    return json_(getInvoiceIssues(p2.batchId || '', p2.invoice || ''));
  }
  // ★ 2026-07-24 신규 — 스캔/이슈 액션 없이도, 특정 인보이스의 fulfillment
  //   대시보드 Inspection을 지금 당장 강제로 다시 계산해서 씀. 배포 직후 예전에
  //   저장된 오래된 값을 새 액션 없이 바로 고치고 싶을 때 씀(1회성 유틸리티).
  if (op === 'forceSyncInspection') {
    const p = e.parameter || {};
    try {
      // ★ 2026-07-24 재수정 — 그냥 비워서 넘기면, 직전에 이미 잘못 박힌 값
      //   (예: "(수동 재동기화)")이 "기존값 보존" 로직 때문에 그대로 남는 문제가
      //   있었음. 그래서 "지금 활성 이슈 중 가장 최근 것을 등록한 실제 작업자"를
      //   직접 찾아서 그 이름으로 정확히 복원함 — placeholder 대신 진짜 담당자.
      let realWorker = '';
      const il = issuelogSheet_();
      const ilLast = il.getLastRow();
      if (ilLast >= 2) {
        let latestTime = null;
        il.getRange(2, 1, ilLast - 1, 13).getValues().forEach(r => {
          if (String(r[0]) !== String(p.batchId)) return;
          if (String(r[7]) !== String(p.invoice)) return;
          if (r[12] === 'undone') return;
          const t = r[2] instanceof Date ? r[2].getTime() : 0;
          if (latestTime === null || t > latestTime) { latestTime = t; realWorker = String(r[3] || ''); }
        });
      }
      syncInspectionFromPicking_(p.batchId || '', p.invoice || '', realWorker, true);
      return json_({ ok: true, message: '재동기화 완료 (담당자: ' + (realWorker || '(찾지 못함, 기존값 유지)') + ')' });
    } catch (e2) {
      return json_({ ok: false, error: String(e2 && e2.message || e2) });
    }
  }
  // ★ 2026-07-09 신규 — 기기간 실시간 스캔 동기화용
  // ★ 2026-08-24 신규 — 오출고 방지: 패킹 검증 진행 상태 조회
  if (op === 'getPackScanState') {
    // ★ 2026-09-03 신규 — 단독 오더 1차/2차 스캔 기록 분리(Round). round를 안 보내면
    //   기존과 동일하게 2(총량 Pack Verify 기본값)로 취급되어 총량피킹은 영향 없음.
    return json_(getPackScanState((e.parameter||{}).batchId||'', (e.parameter||{}).invoice||'', (e.parameter||{}).round||''));
  }
  // ★ 2026-08-31 신규 — 단독 오더 목록 조회
  if (op === 'getStandaloneOrders') {
    return json_(getStandaloneOrders());
  }
  // ★ 2026-08-25 신규 — Scan & Sort 작업자 중복 선택 방지(다른 기기에서 쓰는 중인지 조회)
  if (op === 'getActiveScanWorkers') {
    return json_(getActiveScanWorkers({ batchId: (e.parameter||{}).batchId||'' }));
  }
  // ★ 2026-09-01 신규 — Workers 탭 실시간 근무 상태(배치 무관, 전역)
  if (op === 'getActiveWorkersGlobal') {
    return json_(getActiveWorkersGlobal());
  }
  if (op === 'getScanState') {
    return json_(getScanState((e.parameter || {}).batchId || ''));
  }
  // ★ 2026-08-19 신규(긴급, 요청 합치기) — getScanState + getActivePickers를
  //   한 번에 묶어서 반환. batch.html이 8초·10초마다 따로 부르던 걸 하나로
  //   합쳐서, 폴링 주기는 그대로 두고 실제 요청 개수만 줄이기 위함.
  if (op === 'getScanAndPickers') {
    return json_(getScanAndPickers((e.parameter || {}).batchId || ''));
  }
  // ★ 2026-07-10 신규 — 완료 처리 안 된 배치(날짜 무관) 전부 조회
  if (op === 'getOpenBatches') {
    return json_(getOpenBatches());
  }
  // ★ 2026-08-25 신규 — TV 현황판에서 "지난 배치" 전체(완료 여부 무관)를 조회
  if (op === 'getBatchHistoryList') {
    return json_(getBatchHistoryList({ days: (e.parameter||{}).days || 14 }));
  }
  // ★ 2026-07-14 신규 — 아직 안 비워진(패킹 대기중이거나 진행중인) 슬롯 전체 조회.
  //   새 배치 만들 때 이 슬롯 번호들을 피해서 자동배정하기 위함.
  if (op === 'getOccupiedSlots') {
    return json_(getOccupiedSlots());
  }
  // ★ 2026-07-16 신규 — 총량피킹 작업자 명단 서버 조회
  if (op === 'getBatchWorkers') {
    return json_(getBatchWorkers());
  }
  // ★ 2026-07-22 신규 — 지금 피킹 중인 작업자 목록(기기 간 중복 선택 방지용)
  if (op === 'getActivePickers') {
    return json_(getActivePickers((e.parameter || {}).batchId || ''));
  }
  // ★ 2026-07-23 신규 — 매니저가 지정한 "지금 활성 배치"를 모든 기기가 조회
  if (op === 'getActiveBatch') {
    return json_(getActiveBatch());
  }
  // ★ 2026-08-05 신규 — 미배분 경보: 배치 안에서 "다른 고객사에겐 스캔됐는데
  //   이 고객사만 완전히 빠진" 상품을 찾아 TV 현황판에 즉시 경보로 보여주기 위함.
  //   (BatchPicking.gs의 getUnfulfilledSkuAlerts 함수를 그대로 연결)
  if (op === 'getUnfulfilledSkuAlerts') {
    return json_(getUnfulfilledSkuAlerts((e.parameter || {}).batchId || ''));
  }

  // ★ 2026-07-28 신규 — 영업 공유: 오더 검수 상세 + 배송 디멘션 조회
  // ★ 2026-08-06 신규 — 디멘션 합치기 후보(같은 고객사 오더) 조회. 상세조회를
  //   느리게 만들지 않도록 무거운 계산을 이 별도 호출로 분리함.
  // ★ 2026-08-06 신규 — 바코드/SKU로 오더 찾기 (2번 화면 통합검색)
  // ★ 2026-08-06 신규 — 총량피킹 배치의 Jobs 상태를 수동으로 한 번에 맞춤
  if (op === 'syncBatchJobs') {
    return json_(syncBatchJobsAll((e.parameter || {}).batchId || ''));
  }
  if (op === 'getOrdersByItem') {
    return json_(getOrdersByItem((e.parameter || {}).q || ''));
  }
  if (op === 'getDimCandidates') {
    return json_(getDimCandidates((e.parameter || {}).invoice || ''));
  }
  if (op === 'getSalesInvoiceDetail') {
    return json_(getSalesInvoiceDetail((e.parameter || {}).invoice || ''));
  }
  // ★ 2026-07-28 신규 — 영업 공유: "오늘 완료된 오더" 목록 전용 경량 조회.
  //   listJobs는 전체 오더 + 이슈건마다 개별 getNote() 호출까지 있어서 느림.
  //   영업 페이지는 오늘 것 몇 건만 필요하므로, 서버에서 날짜 필터링 후
  //   최소 필드만 반환해서 훨씬 빠르게 함.
  if (op === 'getSalesTodayList') {
    return json_(getSalesTodayList());
  }
  // ★ 2026-07-28 신규 — 영업 공유: 시트 미리보기 화면 (검수 여부 무관 전체 목록)
  if (op === 'getSalesOverview') {
    return json_(getSalesOverview());
  }
  // ★ 2026-08-19 신규(긴급, 요청 합치기) — getSalesOverview + getSalesTodayList
  //   한 번에 반환. sales.html의 30초 자동동기화가 항상 이 둘을 같이 부르므로
  //   요청 개수를 절반으로 줄임.
  if (op === 'getSalesOverviewAndToday') {
    return json_(getSalesOverviewAndToday());
  }

  return json_({ ok: false, error: 'unknown op' });
}

// 스캔 저장의 재시도 안전장치 — 같은 reqId로 다시 오면 처음 결과를 그대로 돌려줌(5분). reqId 없는 옛 클라이언트는 예전과 동일.
function _withReqId_(data, fn) {
  const id = data && data.reqId ? String(data.reqId).slice(0, 64) : '';
  if (!id) return fn(data);
  const cache = CacheService.getScriptCache();
  const key = 'rq_' + id;
  try {
    const c = cache.get(key);
    if (c) { const r = JSON.parse(c); r.replayed = true; return r; }
  } catch (e) { /* 캐시 문제 시 그냥 처리 */ }
  const res = fn(data);
  try { if (res && res.ok) cache.put(key, JSON.stringify(res), 300); } catch (e) { /* 무시 */ }
  return res;
}
function doPost(e) {
  const t0 = Date.now();
  let op0 = '';
  try { op0 = String((e && e.parameter && e.parameter.op) || ''); } catch (e0) {}
  __cb__ = '';
  _rqBegin_('POST', op0); // ★ v63 측정(본문 op 는 아래에서 채움)
  let _out = null;
  try {
    _out = doPost_core_(e);
    return _out;
  } catch (err) {
    _out = json_(_errJson_(err));
    return _out;
  } finally {
    const _ms = Date.now() - t0;
    _noteSlowReq_('POST', op0 + (_ms >= 5000 ? _slowReqTag_(_out) : ''), _ms); // ★ v47 — 실패 표시
    _reqCount_('POST', op0); // ★ v61 — 요청 수 집계(대략)
    _authNote_('POST', op0, e); // ★ v65 — 읽기 보안 0단계(측정만)
    try { const _r = __RQ__; __RQ__ = null; _rqtNote_(_r, _ms); } catch (eRq) { /* ★ v63 측정 */ }
  }
}
function doPost_core_(e) {
  const ct = (e && e.postData && e.postData.type) || '';
  let op = '', data = {};

  if (ct.indexOf('application/json') >= 0) {
    try { data = JSON.parse(e.postData.contents || '{}'); } catch (_) { data = {}; }
    op = (data.op || '').toString();
  } else {
    op = (e && e.parameter && e.parameter.op || '').toString();
    if (e && e.parameter && typeof e.parameter.data === 'string') {
      try { data = JSON.parse(e.parameter.data); } catch (_) { data = {}; }
    } else {
      data = e && e.parameter ? e.parameter : {};
    }
  }
  try { if (__RQ__ && op && __RQ__.op !== op) __RQ__.op = op; } catch (eRq) { /* ★ v63 측정 — 본문 op */ }

  // ★★★ upsertJob: upsertJob_mergeText_ 함수로 통합 처리 ★★★
  if (op === 'upsertJob') {
    var payload = data;
    if (e && e.parameter && typeof e.parameter.data === 'string') {
      try { payload = JSON.parse(e.parameter.data); } catch (err) { payload = data; }
    }

    Logger.log('=== PAYLOAD DEBUG ===');
    Logger.log('invoice: ' + payload.invoice);
    Logger.log('amount: ' + payload.amount);
    Logger.log('amount type: ' + typeof payload.amount);
    Logger.log('Full payload: ' + JSON.stringify(payload));
    Logger.log('====================');

    // ★ v64 — 화면이 직접 보낸 상태(아래 자동 보정 전) — Start/Complete 버튼인지 Edit(시각 수정)인지 구분용. 시트에는 안 씀.
    try { payload.__cs = String(payload.status == null ? '' : payload.status).trim().toLowerCase(); } catch (eCs) { /* 무시 */ }
    // ★ Start/End 값에 따라 Status 보정
    if (payload.endTime || payload.endAtISO) {
      payload.status = 'completed';
    } else if (payload.startTime || payload.startAtISO) {
      if (!payload.status || String(payload.status).toLowerCase() === 'ready') {
        payload.status = 'started';
      }
    }

    _ujtStart_('POST');
    let result;
    try { result = upsertJob_mergeText_(payload); }
    catch (eUj) { _ujtMark_('throw'); _ujtNote_('결과', /lock|timeout|timed out/i.test(String(eUj && eUj.message || eUj)) ? '잠금대기실패' : '오류'); _ujtEnd_(payload && payload.invoice, true); throw eUj; } // ★ v52 — 잠금 대기 초과(15초)도 기록 후 예전과 똑같이 던짐
    _ujtMark_('merge');
    _wjAfterSave_(); // ★ v53 — 사본은 1분 트리거가(표시만 남김). 되돌리기: 스크립트 속성 wjWriteThrough=on
    _ujtMark_('mirror');
    const _ujVer = getVersion_();
    _ujtMark_('end');
    if (result && result.ok === false) _ujtNote_('결과', '실패');
    _ujtEnd_(payload && payload.invoice);
    return json_(Object.assign({}, result, { ver: _ujVer }));
  }

  if (op === 'deleteJob') {
    const invoice = data.invoice;
    if (!invoice) return json_({ ok: false, error: 'invoice required' });
    // ★ 2026-08-10 — GET 경로와 동일한 서버측 검증
    if (String(data.force || '') !== '1') {
      const chk = jobArchiveCheck_(invoice);
      if (!chk.eligible) return json_({ ok: false, blocked: true, error: '보관 기준 미달: ' + chk.reason });
    }
    setArchived_(invoice, true);
    try { syncWorkerJobsMirror_(); } catch (eMir) { /* best-effort, 무시 */ } // ★ 2026-09-25 신규
    return json_({ ok: true, softDeleted: true });
  }

  if (op === 'setSettings') {
    let pickers = data.pickers;
    if (!Array.isArray(pickers)) {
      pickers = String(pickers || '').split(',').map(s => s.trim()).filter(Boolean);
    }
    setPickers_(pickers || []);
    let pc = data.pickerColors;
    if (typeof pc === 'string') { try { pc = JSON.parse(pc); } catch (_) { pc = {}; } }
    if (!pc || typeof pc !== 'object') pc = {};
    setPickerColors_(pc);
    try { bumpVersionLite_(); } catch (eC) { /* ★ v46 — 작업자 명단·색 저장도 목록 캐시가 바로 새로 읽게(버전 갱신 + 목록 캐시 지움) */ }
    return json_({ ok: true });
  }

  if (op === 'setArchived') {
    const invoice = data.invoice, archived = parseBool_(data.archived);
    if (!invoice) return json_({ ok: false, error: 'invoice required' });
    setArchived_(invoice, archived);
    return json_({ ok: true });
  }

  if (op === 'lockJob') {
    const row = Number(e.parameter.rowIndex);
    const email = e.parameter.userEmail || '';
    lockJobRow_(row, email);
    return json_({ ok: true });
  }

  if (op === 'unlockJob') {
    const row = Number(e.parameter.rowIndex);
    unlockJobRow_(row);
    return json_({ ok: true });
  }

  if (op === 'saveInspection') {
    const _r = saveInspection(JSON.parse(e.parameter.data || '{}'));
    try { syncWorkerJobsMirror_(); } catch (eMir) { /* best-effort, 무시 */ } // ★ 2026-09-25 신규
    return _r;
  }

  // ★ 2026-07-14 신규 — 여러 건을 체크박스로 선택해서 한번에 PASS 처리할 때,
  //   건별로 따로따로 서버를 호출하면 19건에 19번 네트워크 왕복 + 19번 스크립트
  //   실행이 발생해서 느림(체감 30초 이상). 이 op은 배열로 한번에 받아서
  //   시트를 한 번만 열고 순서대로 기록 → 왕복 1번으로 끝남.
  if (op === 'saveInspectionBulk') {
    let list = [];
    try { list = JSON.parse(e.parameter.data || '[]'); } catch (err) { list = []; }
    const _r = saveInspectionBulk_(list);
    try { syncWorkerJobsMirror_(); } catch (eMir) { /* best-effort, 무시 */ } // ★ 2026-09-25 신규
    return json_(_r);
  }

  // ★ 2026-07-14 신규 — 여러 작업자가 정확히 같은 순간 완료 버튼을 눌러서 "다음
  //   오더"가 우연히 같은 걸로 겹치면, 그 오더를 동시에 여러 명이 열어버릴 수
  //   있었음(아직 아무도 검수 안 한 오더라 서버가 막을 근거가 없었음). 오더를
  //   열 때 "지금 내가 이거 검수 중" 도장을 찍어두고, 다른 사람이 같은 오더를
  //   열려고 하면 막아주는 선점(claim) 기능.
  // ★ 2026-09-25 신규 — claim/release도 이제 syncWorkerJobsMirror_로 즉시 미러에
  //   반영됨. 다른 작업자 화면이 "이 오더 지금 OOO님이 검수 중"을 최대 15~20초
  //   폴링을 기다리지 않고 몇 초 안에 보게 되어, 동시에 같은 오더를 여는 사고를
  //   지금보다 더 확실하게 막아줌.
  if (op === 'claimInspection') {
    const _r = claimInspection_(data);
    try { syncWorkerJobsMirror_(); } catch (eMir) { /* best-effort, 무시 */ }
    return json_(_r);
  }
  if (op === 'releaseInspectionClaim') {
    const _r = releaseInspectionClaim_(data);
    try { syncWorkerJobsMirror_(); } catch (eMir) { /* best-effort, 무시 */ }
    return json_(_r);
  }

  if (op === 'clearInspection') {
    const _r = clearInspection(JSON.parse(e.parameter.data || '{}'));
    try { syncWorkerJobsMirror_(); } catch (eMir) { /* best-effort, 무시 */ } // ★ 2026-09-25 신규
    return _r;
  }

  // CMS 데이터 저장 (POST - 북마크릿에서 호출)
  if (op === 'receiveCmsData') {
    const dataStr = (data.data !== undefined)
      ? (typeof data.data === 'string' ? data.data : JSON.stringify(data.data))
      : '';
    const result = receiveCmsData(dataStr);
    return json_(result);
  }

  // ★★★ 총량피킹 (신규 추가) ★★★
  if (op === 'createBatch')    return json_(createBatch(data));
  if (op === 'assignSlots')    return json_(assignSlots(data));
  if (op === 'logScan')        return json_(_withReqId_(data, logScan));
  if (op === 'scanNotify')     return json_(scanNotify(data)); // ★ v59 — 화면 직접 저장 뒤 알림(BatchPicking v61)
  if (op === 'undoScan')       return json_(undoScan(data));
  if (op === 'completeBatch')  return json_(completeBatch(data));
  // ★ 2026-09-03 신규 — 스캔 기록이 전혀 없는 배치만 안전하게 완전삭제
  if (op === 'deleteBatchIfEmpty') return json_(deleteBatchIfEmpty(data));
  if (op === 'logPickTiming')  return json_(logPickTiming(data));
  if (op === 'publishPickersMirror') return json_(publishPickersMirror(data)); // ★ v61 — 5-B1b '지금 피킹 중' 사본(BatchPicking v66)
  // ★ 2026-07-14 신규 — "패킹완료·슬롯비우기" 버튼
  if (op === 'clearSlot')      return json_(clearSlot(data));
  if (op === 'setPackingMoved') return json_(setPackingMoved(data)); // ★ 2026-07-23 신규: 패킹존 이동 체크(순수 표시용)
  if (op === 'logSlipPrint') return json_(logSlipPrint(data)); // ★ 2026-10-15 신규: 패킹슬립 최종 출력 시각 기록
  // ★ 2026-08-24 신규 — 오출고 방지: 패킹 검증 스캔 기록/취소
  if (op === 'logPackScan')   return json_(_withReqId_(data, logPackScan));
  // ★ 2026-09-08 신규 — 이미 스캔완료된 상품의 박스/팔렛 번호 사후 수정
  if (op === 'updatePackScanBoxPallet') return json_(updatePackScanBoxPallet(data));
  // ★ 2026-09-08 신규 — 한 SKU 수량을 여러 박스로 나눠 담은 경우 지원
  if (op === 'splitScannedItemBox') return json_(splitScannedItemBox(data));
  // ★ 2026-09-08 신규 — 박스(또는 팔렛) 하나에 담긴 상품 전체를 한 번에 이동
  if (op === 'moveBoxOrPallet') return json_(moveBoxOrPallet(data));
  // ★ 2026-10-08 신규 — 스캔 완료 후 박스/팔렛 배정 수정(주문 전체 화면): 한 SKU의 번호별 수량을 한 번에 재배정
  if (op === 'reassignPackScanBoxes') return json_(reassignPackScanBoxes(data));
  // ★ 2026-09-01 신규 — 관리자 강제확정 시 남은 수량을 실제로 채워서, 화면/슬립이 항상 일치하게 함
  if (op === 'forceCompletePackScan') return json_(forceCompletePackScan(data));
  if (op === 'undoPackScan')  return json_(undoPackScan(data));
  // ★ 2026-08-25 신규 — Scan & Sort 작업자 선택 하트비트(다른 기기 중복 선택 방지)
  if (op === 'pingScanWorker') return json_(pingScanWorker(data));
  // ★ 2026-09-01 신규 — Workers 탭 실시간 근무 상태(배치 무관, 전역) 하트비트
  if (op === 'pingWorkerPresenceBatch') return json_(pingWorkerPresenceBatch(data));
  // ★ 2026-08-31 신규 — 단독 오더 등록/삭제
  if (op === 'addStandaloneOrder')    return json_(addStandaloneOrder(data));
  if (op === 'removeStandaloneOrder') return json_(removeStandaloneOrder(data));
  // ★ 2026-09-03 신규 — 01-S 목록 일괄삭제
  if (op === 'removeStandaloneOrdersBulk') return json_(removeStandaloneOrdersBulk(data));
  // ★ 2026-07-16 신규 — EXP/NF/Damaged/OOS 등 고객사별 이슈 등록
  if (op === 'logIssue')       return json_(logIssue(data));
  if (op === 'issueAfterSync') return json_(issueAfterSync(data)); // ★ 2026-10-21 신규 — logIssue(defer) 후처리(백그라운드 호출)
  if (op === 'undoIssue')      return json_(undoIssue(data));
  if (op === 'editIssue')      return json_(editIssue(data)); // ★ 2026-07-22 신규
  // ★ 2026-07-16 신규 — 총량피킹 작업자 명단 서버 저장
  if (op === 'setBatchWorkers') return json_(setBatchWorkers(data));
  // ★ 2026-07-23 신규 — 매니저가 배치를 이어서/새로 시작하면 서버에 "활성 배치" 기록
  if (op === 'setActiveBatch')  return json_(setActiveBatch(data));
  if (op === 'clearActiveBatch') return json_(clearActiveBatch());

  // ★ 2026-07-28 신규 — 영업 공유: 패킹 작업자가 배송 디멘션(치수/무게) 저장
  if (op === 'saveDimensions') return json_(saveDimensions(data));
  // ★ 2026-08-06 신규 — 단독 오더(총량피킹 배치 없음)의 패킹존 이동 수동 표시
  if (op === 'setManualPackingMoved') return json_(setManualPackingMoved(data));
  if (op === 'setVerifySkip') return json_(setVerifySkip(data)); // ★ 2026-10-09 신규 — 2차 검증 통과(작업장 즉시 처리, 감사 기록 남김)
  // ★ 2026-08-31 신규 — Order Detail Lookup에서 검수완료 오더의 배송방법 수정
  if (op === 'updateOrderMethod') return json_(updateOrderMethod(data));
  // ★ 2026-09-02 신규 — PU 결제확인(Order Detail Lookup 전용)
  if (op === 'updatePaymentStatus') return json_(updatePaymentStatus(data));
  // ★ 2026-10-04 신규 — 저장 응답을 빨리 돌려주기 위해 분리한 "상세 미러 재계산" 후속 요청
  //   (updatePaymentStatus 참고). 실패해도 데이터엔 영향 없음(미러만 갱신) — 항상 ok.
  if (op === 'publishTodayPatch') return json_(publishTodayPatch_(data));
  if (op === 'syncInvoiceMirror') {
    try { syncSalesInvoiceDetailMirrorFast_(String((data && data.invoice) || '').trim()); } catch (eSm) { /* best-effort */ }
    return json_({ ok: true });
  }
  // ★ 2026-08-06 신규 — 디멘션 합산(대표 인보이스 + 포함 오더). BatchPicking.gs에 구현됨.
  if (op === 'linkDimensions')   return json_(linkDimensions(data));
  if (op === 'unlinkDimensions') return json_(unlinkDimensions(data));
  if (op === 'setDimPrimary')    return json_(setDimPrimary(data));
  // ★ 2026-10-02 신규 — Sales Lookup "Shipping Status" 탭: TK 팔렛 출고 확인 체크
  if (op === 'setShippedStatus') return json_(setShippedStatus(data));
  if (op === 'setBolNumber') return json_(setBolNumber(data));
  // ★ 2026-10-03 신규 — Sales Confirm(영업 컨펌) 체크
  if (op === 'setSalesConfirm') return json_(setSalesConfirm(data));
  // ★ 2026-11-10 신규 — sales.html 관리자 전용 '여러 오더 한 번에 처리'(Bulk Update). 오더 1건씩, 서버 규칙 그대로
  if (op === 'bulkWhoAmI') return json_(bulkWhoAmI_(data));
  if (op === 'bulkOrderAction') return json_(bulkOrderAction(data));
  // ★ 2026-11-18 v50 신규 — batch.html Step 04 '↺ 처음부터 다시(관리자)' — 단독 오더 1차 검수 스캔 전체 취소(BatchPicking.gs)
  if (op === 'resetStandaloneRound1') return json_(resetStandaloneRound1Web(data));
  // ★ 2026-11-18 v51 신규 — batch.html Step 04 '⚡ 전체 일괄 처리(관리자)' — 단독 오더 1차 검수 남은 수량 한 번에 기록(BatchPicking.gs)
  if (op === 'bulkFillStandaloneRound1') return json_(bulkFillStandaloneRound1Web(data));
  // ★ 2026-10-03 신규 — 'PU & TK' 전용 전체 박스 수량 입력
  if (op === 'setPuTkBoxQty') return json_(setPuTkBoxQty(data));

  // ★ 2026-10-02 신규 — 접속 제한(로그인) 1단계
  if (op === 'login') return json_(login_(data));
  if (op === 'logout') return json_(logout_(data));
  if (op === 'fbToken') return json_(fbToken_(data)); // ★ v59
  if (op === 'whoAmI') return json_(whoAmI_(data));
  if (op === 'changePassword') return json_(changePassword_(data));
  if (op === 'updateDepartment') return json_(updateDepartment_(data));
  if (op === 'linkWorkerName') return json_(linkWorkerName_(data));

  return json_({ ok: false, error: 'unknown op' });
}

/* ================= Sheet helpers =================== */
// ★ 2026-10-05 속도 — 실행(execution) 하나 안에서는 스프레드시트/Jobs 시트 객체를 한 번만 열고 재사용.
//   측정 결과: SHEET_() 한 번에 openById + 시트 찾기 + 헤더 점검(시트 호출 5~6회)이 약 1.3초였고, 목록 계산 한 번에
//   SHEET_()가 수십 번 불려서(보조표 6개 등) 서버가 바쁜 시간엔 30~90초까지 늘어났음. 이제 첫 호출만 열고 나머지는 즉시 반환.
//   (Apps Script는 실행마다 전역 변수가 새로 만들어지므로 다른 요청의 값이 섞이지 않음. 시트 객체는 항상 최신 값을 읽음.)
var __SS_MEMO = null, __JOBS_SH_MEMO = null;
function ss_() {
  if (!__SS_MEMO) __SS_MEMO = SpreadsheetApp.openById(SS_ID);
  return __SS_MEMO;
}
function SHEET_() {
  if (__JOBS_SH_MEMO) return __JOBS_SH_MEMO;
  const ss = ss_();
  let sh = ss.getSheetByName(JOBS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(JOBS_SHEET);
  }
  ensureJobsHeader_(sh);
  __JOBS_SH_MEMO = sh;
  return sh;
}
function sheet_(name) { const s = ss_().getSheetByName(name) || ss_().insertSheet(name); return s; }
function json_(obj) {
  const json = JSON.stringify(obj);
  if (typeof __cb__ !== 'undefined' && __cb__) {
    return ContentService.createTextOutput(__cb__ + '(' + json + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function lockJobRow_(rowIndex, userEmail) {
  const sh = SHEET_();
  const lastCol = sh.getLastColumn();
  const lockedByCol = lastCol - 1;
  const lockedAtCol = lastCol;
  sh.getRange(rowIndex, lockedByCol).setValue(userEmail || 'manager');
  sh.getRange(rowIndex, lockedAtCol).setValue(new Date());
}

function unlockJobRow_(rowIndex) {
  const sh = SHEET_();
  const lastCol = sh.getLastColumn();
  sh.getRange(rowIndex, lastCol - 1, 1, 2).clearContent();
}

function parseBool_(v) { if (v === true) return true; if (v === false) return false; const s = String(v || '').trim().toLowerCase(); return s === 'true' || s === '1' || s === 'y' || s === 'yes'; }
function toDate_(v) { if (v === '' || v == null) return ''; if (Object.prototype.toString.call(v) === '[object Date]') return v; const d = new Date(v); return isNaN(d.getTime()) ? '' : d; }
function num_(v) { const n = Number(v); return isNaN(n) ? '' : n; }
function ping_() { return { ok: true, ssId: SS_ID, sheets: ss_().getSheets().map(s => s.getName()) }; }

/* ============= Header & mapping (robust) ============ */
function normalizeHeaderName_(s) {
  return String(s || '')
    .replace(/\u00A0/g, ' ')
    .trim()
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ');
}

function ensureJobsHeader_(sh) {
  if (sh.getLastRow() === 0) {
    sh.appendRow([
      'Invoice', 'Amount', 'Ship Date', 'SKU Count', 'Total Qty', 'Trucking', 'Remarks',
      'Status', 'Picker', 'Start Time', 'End Time', 'Created At', 'archivedAt', 'archived'
    ]);
  }
  ensureISOColumns_(sh);
  ensureManualPackingCol_(sh); // ★ 2026-08-06 신규
}

function ensureISOColumns_(sh) {
  const lastCol = sh.getLastColumn();
  if (lastCol === 0) return;

  const headers = _hdrRow_(sh, lastCol);
  const hasStartISO = headers.some(h => String(h).trim().toLowerCase() === 'startatiso');
  const hasEndISO = headers.some(h => String(h).trim().toLowerCase() === 'endatiso');

  const add = [];
  if (!hasStartISO) add.push('StartAtISO');
  if (!hasEndISO) add.push('EndAtISO');

  if (add.length) {
    sh.insertColumnsAfter(lastCol, add.length);
    sh.getRange(1, lastCol + 1, 1, add.length).setValues([add]);
    __HDR_CACHE = null;
  }
}

/* ★ 2026-08-06 신규 — 단독(총량피킹을 거치지 않는) 오더용 "패킹존 이동" 수동 표시.
 * 총량피킹 오더는 TV 현황판에서 파랑으로 바뀌면 BatchCustomers 시트의 TakenOut
 * 컬럼에 자동 기록되지만, 단독 오더는 애초에 그 시트에 아예 기록이 안 남아서
 * "Moved to Packing"이 영원히 No로 고정되는 문제가 있었음. 출고 작업자가 직접
 * 표시할 수 있도록 Jobs 시트에 별도 컬럼(PackingMovedManual: 시각,
 * PackingMovedManualBy: 누가)을 추가함. */
function ensureManualPackingCol_(sh) {
  const lastCol = sh.getLastColumn();
  if (lastCol === 0) return;
  const headers = _hdrRow_(sh, lastCol);
  const hasFlag = headers.some(h => String(h).trim().toLowerCase() === 'packingmovedmanual');
  const hasBy = headers.some(h => String(h).trim().toLowerCase() === 'packingmovedmanualby');
  const add = [];
  if (!hasFlag) add.push('PackingMovedManual');
  if (!hasBy) add.push('PackingMovedManualBy');
  if (add.length) {
    const curLastCol = sh.getLastColumn();
    sh.insertColumnsAfter(curLastCol, add.length);
    sh.getRange(1, curLastCol + 1, 1, add.length).setValues([add]);
    __HDR_CACHE = null;
  }
}

/* ★ 2026-08-31 신규 — 영업팀이 처음엔 PU로 받았다가 나중에 UPS/TK로(또는 그
 * 반대로) 바뀌는 경우가 실제로 자주 있음. 예전엔 패킹 작업자가 매니저에게
 * 요청 → 매니저가 구글시트에서 직접 Trucking 컬럼을 고치는 번거로운 흐름이었음.
 * 이제 검수 완료된 오더에 한해 Order Detail Lookup 화면에서 패킹 작업자가
 * 직접 바로 고칠 수 있게 함. "누가/언제 바꿨는지"는 감사 추적용으로 남김
 * (PackingMovedManualBy와 같은 패턴). */
function ensureMethodChangeCol_(sh) {
  const lastCol = sh.getLastColumn();
  if (lastCol === 0) return;
  const headers = _hdrRow_(sh, lastCol);
  const hasAt = headers.some(h => String(h).trim().toLowerCase() === 'methodchangedat');
  const hasBy = headers.some(h => String(h).trim().toLowerCase() === 'methodchangedby');
  const hasOrig = headers.some(h => String(h).trim().toLowerCase() === 'originalmethod');
  const add = [];
  if (!hasAt) add.push('MethodChangedAt');
  if (!hasBy) add.push('MethodChangedBy');
  if (!hasOrig) add.push('OriginalMethod');
  if (add.length) {
    const curLastCol = sh.getLastColumn();
    sh.insertColumnsAfter(curLastCol, add.length);
    sh.getRange(1, curLastCol + 1, 1, add.length).setValues([add]);
    __HDR_CACHE = null;
  }
}

/* updateOrderMethod — ★ 2026-08-31 신규. Order Detail Lookup(Screen 2)에서만
 * 호출되는 걸 전제로 함(클라이언트에서 검수 완료된 오더에서만 수정 버튼을
 * 보여줌). 서버에서도 한 번 더 "검수가 완료된 오더인지"를 확인해서, 혹시
 * 다른 경로로 요청이 와도 검수 전 오더의 배송방법이 실수로 바뀌지 않게 막음.
 * 입력: { invoice, method('TK'|'UPS'|'PU'|'PU & TK'), by }
 * ★ 2026-10-03 수정(사용자 요청, 시뮬레이션 승인) — 'PU & TK' 신규 Method 추가.
 *   고객이 직접 픽업하지만 창고가 팔렛타이징(박스 포장)은 해줘야 하는 경우.
 *   TK로 넘어가지 않고 계속 PU/UPS와 같은 그룹(Order Detail Lookup)에 남으며,
 *   전체 치수(Dims) 대신 전체 박스 수량만 입력(setPuTkBoxQty 참고). */
function updateOrderMethod(data) {
  // ★ 2026-10-04 전면 경량화 — 예전 구현은 "함수 전체"를 문서 락 안에 넣고, 그 안에서
  //   오더 상세 전체를 다시 계산해 Firestore에 쓰는 무거운 작업(syncSalesInvoiceDetailMirror_)
  //   까지 했음 → 그동안 다른 모든 직원의 저장이 줄줄이 막힘(15명이 동시에 쓰면 서로를 대기).
  //   이제: 검증은 전부 락 밖에서(헤더 1번 + 행 1번), 락은 실제 쓰기 구간만, 낡은 상세 미러는
  //   "무효화"만 하고(빠름) 실제 재계산은 클라이언트가 이어서 보내는 syncInvoiceMirror가 처리
  //   (updatePaymentStatus와 동일한 구조). 값·검증 규칙·응답 형식은 그대로.
  const T0 = Date.now();
  const tm = {};
  const mark = function (k) { tm[k] = Date.now() - T0; };
  try {
    const invoice = String((data && data.invoice) || '').trim();
    const method = String((data && data.method) || '').trim().toUpperCase();
    const by = String((data && data.by) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };
    const allowed = ['TK', 'UPS', 'PU', 'PU & TK'];
    if (allowed.indexOf(method) === -1) return { ok: false, error: 'method는 TK/UPS/PU/PU & TK 중 하나여야 합니다' };

    const sh = SHEET_();
    mark('open');
    const norm = normalizeHeaderName_;
    let ctx = _readJobRowFast_(sh, invoice);
    if (ctx.error) return { ok: false, error: ctx.error };
    if (!ctx.hm[norm('MethodChangedAt')] || !ctx.hm[norm('MethodChangedBy')] || !ctx.hm[norm('OriginalMethod')]) {
      ensureMethodChangeCol_(sh); // 드문 경우: 감사 추적 컬럼 추가 후 다시 읽기
      ctx = _readJobRowFast_(sh, invoice);
      if (ctx.error) return { ok: false, error: ctx.error };
    }
    mark('row');

    const iInsp = ctx.hm[norm('Inspection')];
    if (iInsp) {
      const insp = String(ctx.rowVals[iInsp - 1] || '').trim();
      if (!insp) return { ok: false, error: '검수가 아직 완료되지 않은 오더는 배송방법을 변경할 수 없습니다.' };
    }

    const iTruck = ctx.hm[norm('Trucking')];
    if (!iTruck) return { ok: false, error: 'Trucking 컬럼을 찾지 못했습니다' };
    const oldMethod = String(ctx.rowVals[iTruck - 1] || '').trim();
    if (oldMethod === method) return { ok: true, method: method, unchanged: true, timing: tm };

    const iAt = ctx.hm[norm('MethodChangedAt')] || 0;
    const iBy = ctx.hm[norm('MethodChangedBy')] || 0;
    const iOrig = ctx.hm[norm('OriginalMethod')] || 0;
    // ★ 최초 원래 배송방법은 한 번만 기록(이미 있으면 그대로 유지) — 여러 번 바뀌어도
    //   "영업팀이 처음에 뭐라고 했었는지"를 계속 추적할 수 있게 함.
    const existingOrig = iOrig ? String(ctx.rowVals[iOrig - 1] || '').trim() : '';

    const lock = _docLock_();
    lock.waitLock(15000);
    mark('lock');
    try {
      sh.getRange(ctx.row, iTruck).setValue(method);
      _writeRowCells_(sh, ctx.row, [
        { col: iAt, value: nowLocal_() },
        { col: iBy, value: by },
        { col: iOrig, value: existingOrig ? existingOrig : oldMethod }
      ]);
      mark('write');
    } finally {
      lock.releaseLock();
    }

    bumpVersionLite_();
    // 낡은 상세 미러 무효화(빠름) — 실제 재계산/갱신은 클라이언트가 이어서 보내는 syncInvoiceMirror
    try { invalidateSalesInvoiceDetailMirror_(invoice); } catch (e) { /* best-effort */ }
    mark('total');
    return { ok: true, method: method, oldMethod: oldMethod, timing: tm };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ★ 2026-09-02 최종 수정 — "쓰기는 항상 성공하는데 읽기만 계속 예전 값을
 * 보여준다"는 패턴이 반복돼서, headerMapCached_()의 캐시(__HDR_CACHE)가 실행
 * 환경(Apps Script의 "웜 컨테이너" 재사용)에 따라 예전 상태로 고정돼 있을
 * 가능성을 의심함. 이 함수는 그 공유 캐시를 절대 안 믿고, 매번 시트 헤더
 * 행을 직접 새로 읽어서 정확한 컬럼 위치를 찾음 — PaymentStatus 관련 3개
 * 컬럼은 이제 전부 이 함수로만 위치를 찾음(읽기·쓰기 전부 동일 함수 사용 →
 * 서로 다른 곳을 보는 사고 자체가 구조적으로 불가능해짐). */
function getFreshColIndex_(sh, headerName) {
  const lastCol = sh.getLastColumn();
  if (lastCol === 0) return 0;
  const headers = _hdrRow_(sh, lastCol);
  const target = String(headerName).trim().toLowerCase();
  for (let c = 0; c < headers.length; c++) {
    if (String(headers[c]).trim().toLowerCase() === target) return c + 1;
  }
  return 0;
}

/* ★ 2026-09-02 신규(매니저 요청) — PU(직접 픽업) 결제확인 컬럼.
 * [배경] PU 오더는 결제가 끝나야만 물건을 내줄 수 있는데, 이 정보를 영업팀만
 * 알고 창고는 알 방법이 없어서 미납 상태로 픽업이 나가는 사고가 실제로 있었음.
 * [범위] Order Detail Lookup(개별 오더 검색 화면)에서만 표시·수정 가능 —
 * "Recently Completed" 목록은 METHOD 컬럼 폭이 PU/TK/UPS 세 글자에 딱 맞춰져
 * 있어서 배지를 더 넣으면 잘리거나 레이아웃이 깨짐(매니저 확인 사항) — 그래서
 * 목록 쪽은 전혀 안 건드림. */
// ★ 2026-09-03 소소한 성능수정 — 이미 헤더 행을 읽은 김에 3개 컬럼 위치를
// 바로 계산해서 반환함(updatePaymentStatus가 곧바로 이어서 getFreshColIndex_를
// 3번 또 부르며 헤더 행을 또 읽던 걸 없앰 — 헤더 행 읽기 4번→1번).
function ensurePaymentStatusCol_(sh, headersOpt) {
  // ★ 2026-10-04 — 호출부가 이미 헤더 행을 읽어둔 경우 그 값을 재사용(시트 호출 절약)
  let headers = headersOpt;
  if (!headers) {
    const lastCol = sh.getLastColumn();
    if (lastCol === 0) return { iStatus: 0, iAt: 0, iBy: 0 };
    headers = _hdrRow_(sh, lastCol);
  }
  let iStatus = 0, iAt = 0, iBy = 0;
  headers.forEach((h, i) => {
    const v = String(h).trim().toLowerCase();
    if (v === 'paymentstatus') iStatus = i + 1;
    else if (v === 'paymentstatusupdatedat') iAt = i + 1;
    else if (v === 'paymentstatusupdatedby') iBy = i + 1;
  });
  const add = [];
  if (!iStatus) add.push('PaymentStatus');
  if (!iAt) add.push('PaymentStatusUpdatedAt');
  if (!iBy) add.push('PaymentStatusUpdatedBy');
  if (add.length) {
    const curLastCol = sh.getLastColumn();
    sh.insertColumnsAfter(curLastCol, add.length);
    sh.getRange(1, curLastCol + 1, 1, add.length).setValues([add]);
    __HDR_CACHE = null;
    let nextCol = curLastCol + 1;
    add.forEach(name => {
      if (name === 'PaymentStatus') iStatus = nextCol;
      else if (name === 'PaymentStatusUpdatedAt') iAt = nextCol;
      else if (name === 'PaymentStatusUpdatedBy') iBy = nextCol;
      nextCol++;
    });
  }
  return { iStatus: iStatus, iAt: iAt, iBy: iBy };
}

/* updatePaymentStatus — Order Detail Lookup에서만 호출되는 걸 전제로 함
 * (클라이언트가 PU + 검수완료 + 패킹존 이동완료 조건을 만족할 때만 편집
 * 버튼을 보여줌). 서버에서도 이 세 조건을 그대로 다시 검증해서, 혹시
 * 다른 경로로 요청이 와도 이르거나 잘못된 시점에 실수로 입력되지 않게 막음.
 * 입력: { invoice, paid(true|false), by } */
function updatePaymentStatus(data) {
  // ★ 2026-10-04 전면 경량화(현장 보고 — "Order Detail의 Sales Confirm 저장 15초")
  //   저장 요청이 돌아오기 전에 하던 일 중 "무거운데 사용자가 기다릴 필요 없는"
  //   것들을 정리함. 값·검증 규칙·응답 형식은 그대로:
  //   1) 응답 전에 getSalesInvoiceDetail(오더 상세 전체 재계산 — 과거에 상세창이
  //      30초 걸렸던 바로 그 무거운 함수)을 돌려 Firestore에 쓰던 것 →
  //      응답 전에는 "낡은 미러 문서 무효화"(캐시 삭제 + 문서 1개 덮어쓰기)만 하고,
  //      실제 재계산·미러 갱신은 클라이언트가 응답을 받은 직후 별도 요청
  //      (op=syncInvoiceMirror)으로 이어서 처리. 사용자는 기다리지 않고, 다른 직원
  //      화면은 몇 초 안에 새 값을 받음. 그 사이 상세창을 새로 여는 사람은 무효화
  //      표시를 보고 서버 직접 조회로 폴백하므로 낡은 값을 볼 일이 없음(정확성 유지).
  //   2) 시트 호출 정리 — 헤더 1번 + 대상 행 1번(행 전체)만 읽고, 3개 컬럼이
  //      나란히 있으면 한 번에 씀. SpreadsheetApp.flush()는 제거(같은 실행 안의
  //      읽기는 항상 방금 쓴 값을 보고, 응답이 나갈 때 자동 커밋됨).
  //   3) bumpVersion_() → bumpVersionLite_() (행번호/디멘션 같은 무거운 캐시는
  //      이 작업으로 안 바뀌므로 지우지 않음 — 지우면 모든 직원의 다음 요청이 느려짐).
  //   4) 응답에 timing(구간별 ms) 포함 — 이후 느려지면 어느 구간인지 바로 확인.
  const T0 = Date.now();
  const tm = {};
  const mark = function (k) { tm[k] = Date.now() - T0; };
  try {
    const invoice = String((data && data.invoice) || '').trim();
    const paid = !!(data && data.paid);
    const by = String((data && data.by) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };

    const sh = SHEET_();
    mark('open');
    const norm = normalizeHeaderName_;
    const lastCol = sh.getLastColumn();
    let headers = _hdrRow_(sh, lastCol);
    let _payCols = ensurePaymentStatusCol_(sh, headers);
    let hdrLastCol = lastCol;
    if (sh.getLastColumn() !== lastCol) { // 컬럼이 새로 추가된 드문 경우 — 헤더 재확인
      hdrLastCol = sh.getLastColumn();
      headers = sh.getRange(1, 1, 1, hdrLastCol).getValues()[0];
    }
    let iInvoice = 0, iTruck = 0, iInsp = 0, iManualFlag = 0;
    headers.forEach(function (h, i) {
      const k = norm(String(h));
      if (k === norm('Invoice')) iInvoice = i + 1;
      else if (k === norm('Trucking')) iTruck = i + 1;
      else if (k === norm('Inspection')) iInsp = i + 1;
      else if (k === norm('PackingMovedManual')) iManualFlag = i + 1;
    });
    mark('header');

    let row = findRowByKey_('invoice', invoice);
    if (!row) return { ok: false, error: 'invoice not found' };
    let rowVals = sh.getRange(row, 1, 1, hdrLastCol).getValues()[0];
    if (iInvoice && String(rowVals[iInvoice - 1] || '').trim() !== invoice) {
      // 캐시 인덱스가 오래돼 행 번호가 틀어졌으면 버리고 전체 스캔으로 재확인(엉뚱한 행에 쓰는 사고 방지)
      try { CacheService.getScriptCache().remove('jobsInvRowIdx_v1_meta'); } catch (e) {}
      row = 0;
      const lastRow = sh.getLastRow();
      if (lastRow >= 2) {
        const invVals = sh.getRange(2, iInvoice, lastRow - 1, 1).getValues();
        for (let i = 0; i < invVals.length; i++) {
          if (String(invVals[i][0] || '').trim() === invoice) { row = i + 2; break; }
        }
      }
      if (!row) return { ok: false, error: 'invoice not found' };
      rowVals = sh.getRange(row, 1, 1, hdrLastCol).getValues()[0];
    }
    mark('row');

    const method = iTruck ? String(rowVals[iTruck - 1] || '').trim().toUpperCase() : '';
    // ★ 2026-10-03 수정 — "Payment Status"를 "Sales Confirm"으로 재활용하면서
    //   PU 전용이던 노출 범위를 PU/UPS로 넓힘(사용자 요청). 신규 Method 'PU & TK'도 포함.
    if (method !== 'PU' && method !== 'UPS' && method !== 'PU & TK') return { ok: false, error: 'PU/UPS/PU & TK 오더만 Sales Confirm을 관리합니다' };

    const insp = iInsp ? String(rowVals[iInsp - 1] || '').trim() : '';
    if (!insp) return { ok: false, error: '검수가 아직 완료되지 않은 오더는 결제 상태를 입력할 수 없습니다' };

    // 패킹존 이동 확인 — Jobs의 수동 표시(이미 읽은 행)를 먼저 보고, 없을 때만
    // BatchCustomers(캐시 인덱스)를 확인(기존 로직 그대로)
    let moved = __BULK_MP_ || (iManualFlag ? !!rowVals[iManualFlag - 1] : false); // ★ 2026-11-10 — 일괄 처리는 같은 실행에서 이미 확인함(시트 전체 재조회 생략)
    if (!moved) {
      try {
        const bc = bcustSheetSafe_();
        const _bcIdx = getBatchCustomersInvoiceRowIndex_();
        let bcRow = _bcIdx[invoice] || 0;
        if (!bcRow) {
          const bcLast = bc.getLastRow();
          if (bcLast >= 2) {
            const bcInvVals = bc.getRange(2, 2, bcLast - 1, 1).getValues();
            for (let i = bcInvVals.length - 1; i >= 0; i--) {
              if (String(bcInvVals[i][0]).trim() === invoice) { bcRow = i + 2; break; }
            }
          }
        }
        if (bcRow) moved = !!bc.getRange(bcRow, 12).getValue(); // L열: TakenOut
      } catch (e) { /* best-effort */ }
    }
    // ★ 2026-11-10 버그 수정 — 화면·출고·2차검증과 같은 기준(배치 기록 + 수동 표시 + 디멘션 저장 + 2차검증 통과)으로 이동 여부 판단.
    //   예전엔 배치 기록·수동 표시만 봐서, 디멘션으로 이동 완료된 UPS/PU 오더의 Sales Confirm 이 "패킹존 이동 미완료"로 거절되고
    //   화면이 CONFIRMED → 원래대로 되돌아갔음(11-09 IN00487297 등).
    if (!moved) { try { moved = !!_packStateForInvoice_(invoice, false, false).mp; } catch (eMv) { /* 아래에서 거절 */ } }
    if (!moved) return { ok: false, error: '패킹존 이동이 완료되지 않은 오더는 결제 상태를 입력할 수 없습니다' };
    // ★ 2026-10-07 — 이미 출고(Shipped)된 오더는 Sales Confirm을 해제할 수 없음(나간 오더). 출고를 먼저 취소(Undo)해야 함.
    if (!paid) {
      try {
        const shc = _scanShippedCols_(headers);
        if (shc.iShipped && rowVals[shc.iShipped - 1]) return { ok: false, error: 'This order is already marked shipped — undo the shipment first to change Sales Confirm.' };
      } catch (eSh) { /* 컬럼이 아직 없으면 출고된 적 없음 */ }
    }
    mark('checks');

    const iStatus = _payCols.iStatus;
    const iAt = _payCols.iAt;
    const iBy = _payCols.iBy;
    // ★ 컬럼을 못 찾으면 조용히 성공 처리하지 않고 명확한 오류(과거 "거짓 성공" 사고 방지)
    if (!iStatus) return { ok: false, error: 'PaymentStatus 컬럼을 찾지 못했습니다(서버 설정 오류) — 관리자에게 문의하세요' };

    const lock = _docLock_();
    lock.waitLock(15000);
    mark('lock');
    try {
      const statusVal = paid ? 'paid' : 'unpaid';
      const atVal = __BULK_AT_ || nowLocal_(); // ★ 2026-11-10 — 관리자 일괄 처리(bulkOrderAction)일 때만 실제 결제 확인일
      const colList = [iStatus, iAt, iBy].filter(Boolean);
      const minC = Math.min.apply(null, colList);
      const maxC = Math.max.apply(null, colList);
      if ((maxC - minC + 1) === colList.length) {
        // 3개(또는 있는 만큼)가 나란히 있음 → 한 번에 씀(사이에 다른 컬럼 없음이 보장됨)
        const arr = new Array(colList.length);
        arr[iStatus - minC] = statusVal;
        if (iAt) arr[iAt - minC] = atVal;
        if (iBy) arr[iBy - minC] = by;
        sh.getRange(row, minC, 1, colList.length).setValues([arr]);
      } else {
        sh.getRange(row, iStatus).setValue(statusVal);
        if (iAt) sh.getRange(row, iAt).setValue(atVal);
        if (iBy) sh.getRange(row, iBy).setValue(by);
      }
      bumpVersionLite_();
    } finally {
      lock.releaseLock();
    }
    mark('write');

    Logger.log('[PaymentStatus WRITE] invoice=%s row=%s col=%s wroteValue=%s sheetName=%s',
      invoice, row, iStatus, (paid ? 'paid' : 'unpaid'), sh.getName());

    // ★ 낡은 상세 미러 무효화(위 설명 1번) — 빠름(캐시 삭제 + 문서 1개). 실제 재계산/갱신은
    //   클라이언트가 이어서 보내는 syncInvoiceMirror 요청이 처리.
    try { invalidateSalesInvoiceDetailMirror_(invoice); } catch (e) { /* best-effort */ }
    mark('total');
    return { ok: true, paid: paid, timing: tm };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ★ 2026-10-03 신규(사용자 요청, 시뮬레이션 승인) — 'PU & TK' 전용 간편 입력.
 * PU & TK는 TK/UPS처럼 박스마다 가로·세로·높이를 입력하는 전체 Dims가 아니라,
 * "전체 박스 수량"만 숫자 하나로 관리한다(기존 Dims 테이블/합산(묶음) 로직과는
 * 완전히 별개의 가벼운 컬럼 3개로 처리 — PU & TK는 Shipping Status(TK) 탭으로
 * 넘어가지 않으므로 그 탭이 쓰는 dimsMap/묶음 기능과 엮을 필요가 없음). */
function _scanPuTkBoxQtyCols_(sh, headersOpt) {
  const r = { iQty: 0, iAt: 0, iBy: 0, iPal: 0 }; // ★ 2026-10-08 — iPal: 팔레트 수량 열(PuTkPalletQty)
  // ★ 2026-10-04 — 호출부가 이미 헤더 행을 읽어둔 경우 그대로 재사용(시트 호출 절약)
  let headers = headersOpt;
  if (!headers) {
    const lastCol = sh.getLastColumn();
    if (lastCol === 0) return r;
    headers = _hdrRow_(sh, lastCol);
  }
  // ★ 2026-10-02 긴급 수정 — 중복 컬럼이 있어도 항상 맨 처음(왼쪽) 컬럼을
  //   기준으로 삼도록 고정(ensureSalesConfirmCol_과 동일한 방어).
  headers.forEach((h, i) => {
    const v = String(h).trim().toLowerCase();
    if (v === 'putkboxqty' && !r.iQty) r.iQty = i + 1;
    else if (v === 'putkboxqtyat' && !r.iAt) r.iAt = i + 1;
    else if (v === 'putkboxqtyby' && !r.iBy) r.iBy = i + 1;
    else if (v === 'putkpalletqty' && !r.iPal) r.iPal = i + 1;
  });
  return r;
}

function ensurePuTkBoxQtyCol_(sh) {
  let cols = _scanPuTkBoxQtyCols_(sh);
  const add = [];
  if (!cols.iQty) add.push('PuTkBoxQty');
  if (!cols.iAt) add.push('PuTkBoxQtyAt');
  if (!cols.iBy) add.push('PuTkBoxQtyBy');
  if (!cols.iPal) add.push('PuTkPalletQty'); // ★ 2026-10-08
  if (add.length) {
    // ★ 2026-10-02 긴급 수정 — ensureSalesConfirmCol_과 동일한 이유로, 컬럼을
    //   새로 만드는 순간에만 짧게 락을 걸고 재확인(double-check)해서 중복 컬럼
    //   생성 경쟁 상태를 방지.
    const colLock = _docLock_();
    colLock.waitLock(15000);
    try {
      cols = _scanPuTkBoxQtyCols_(sh);
      const add2 = [];
      if (!cols.iQty) add2.push('PuTkBoxQty');
      if (!cols.iAt) add2.push('PuTkBoxQtyAt');
      if (!cols.iBy) add2.push('PuTkBoxQtyBy');
      if (!cols.iPal) add2.push('PuTkPalletQty'); // ★ 2026-10-08
      if (add2.length) {
        const curLastCol = sh.getLastColumn();
        sh.insertColumnsAfter(curLastCol, add2.length);
        sh.getRange(1, curLastCol + 1, 1, add2.length).setValues([add2]);
        __HDR_CACHE = null;
        let nextCol = curLastCol + 1;
        add2.forEach(name => {
          if (name === 'PuTkBoxQty') cols.iQty = nextCol;
          else if (name === 'PuTkBoxQtyAt') cols.iAt = nextCol;
          else if (name === 'PuTkBoxQtyBy') cols.iBy = nextCol;
          else if (name === 'PuTkPalletQty') cols.iPal = nextCol;
          nextCol++;
        });
      }
    } catch (insertErr) {
      // ★ 2026-10-02 긴급 수정 — 시트 셀 한도 초과 시 전체 기능이 먹통되는 사고
      // 방지(ensureSalesConfirmCol_과 동일한 방어 패턴). 컬럼을 못 넣으면
      // 0(사용 불가)으로 남기고 조용히 넘어감.
      Logger.log('ensurePuTkBoxQtyCol_: column insert skipped (sheet likely at cell limit): ' + insertErr);
    } finally {
      colLock.releaseLock();
    }
  }
  return cols;
}

/* 입력: { invoice, qty(정수, 0 이상), pallets(정수, 0 이상 — 생략하면 기존 팔레트 값 유지), by }
 * ★ 2026-10-08 개편(사용자 요청) — 박스 수량에 더해 팔레트 수량도 저장(열: PuTkPalletQty). 화면은 Boxes/Pallets 두 칸 + Save 버튼.
 *   팔레트 열을 못 만드는 경우(시트 셀 한도 등)에는 아무것도 저장하지 않고 안내 오류를 돌려줌(박스만 저장되는 어중간한 상태 방지).
 *   팔레트가 0이거나 생략된 경우엔 열이 없어도 박스는 정상 저장. */
function setPuTkBoxQty(data) {
  // ★ 2026-10-04 경량화 — 헤더 1번 + 행 1번, 3개 컬럼 한 번에 쓰기, bumpVersionLite_, 낡은 상세
  //   미러는 무효화만(재계산은 클라이언트가 이어서 보내는 syncInvoiceMirror). 값/검증/응답 형식 그대로.
  const T0 = Date.now();
  const tm = {};
  const mark = function (k) { tm[k] = Date.now() - T0; };
  try {
    const invoice = String((data && data.invoice) || '').trim();
    let qty = Number((data && data.qty));
    const by = String((data && data.by) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };
    if (!isFinite(qty) || qty < 0) return { ok: false, error: 'qty는 0 이상의 숫자여야 합니다' };
    qty = Math.round(qty);
    // ★ 2026-10-08 — 팔레트 수량(선택). 생략(undefined/null/'')이면 기존 값 유지.
    const palletsProvided = !(data && (data.pallets === undefined || data.pallets === null || data.pallets === ''));
    let pallets = palletsProvided ? Number(data.pallets) : 0;
    if (palletsProvided) {
      if (!isFinite(pallets) || pallets < 0) return { ok: false, error: 'pallets는 0 이상의 숫자여야 합니다' };
      pallets = Math.round(pallets);
    }
    if (qty > 9999 || pallets > 9999) return { ok: false, error: '수량이 너무 큽니다 (최대 9999)' };

    const sh = SHEET_();
    mark('open');
    const norm = normalizeHeaderName_;
    let ctx = _readJobRowFast_(sh, invoice);
    if (ctx.error) return { ok: false, error: ctx.error };
    let cols = _scanPuTkBoxQtyCols_(sh, ctx.headers);
    if (!cols.iQty || !cols.iAt || !cols.iBy || (palletsProvided && pallets > 0 && !cols.iPal)) {
      cols = ensurePuTkBoxQtyCol_(sh); // 드문 경우: 락 보호 컬럼 추가 후 다시 읽기
      ctx = _readJobRowFast_(sh, invoice);
      if (ctx.error) return { ok: false, error: ctx.error };
      cols = _scanPuTkBoxQtyCols_(sh, ctx.headers);
    }
    if (!cols.iQty) return { ok: false, error: 'PuTkBoxQty column unavailable (server setup) — please contact the administrator' };
    if (palletsProvided && pallets > 0 && !cols.iPal) return { ok: false, error: 'Pallet quantity is not available yet (the sheet could not add the Pallets column) — nothing was saved. Please contact the administrator.' };
    mark('row');

    const iTruck = ctx.hm[norm('Trucking')];
    const method = iTruck ? String(ctx.rowVals[iTruck - 1] || '').trim().toUpperCase() : '';
    if (method !== 'PU & TK') {
      return { ok: false, error: 'PU & TK 오더만 박스 수량을 관리합니다' };
    }

    const lock = _docLock_();
    lock.waitLock(15000);
    mark('lock');
    let atRaw = '';
    try {
      atRaw = nowLocal_();
      const cells = [
        { col: cols.iQty, value: qty, int: true },
        { col: cols.iAt, value: atRaw, text: true }, // 텍스트 서식 고정(날짜 문자열 자동 변환 방지)
        { col: cols.iBy, value: by }
      ];
      if (palletsProvided && cols.iPal) cells.push({ col: cols.iPal, value: pallets, int: true }); // ★ 2026-10-08
      _writeRowCells_(sh, ctx.row, cells);
      mark('write');
    } finally {
      lock.releaseLock();
    }

    bumpVersionLite_();
    try { invalidateSalesInvoiceDetailMirror_(invoice); } catch (eMirror) { /* best-effort */ }
    mark('total');
    // 응답의 pallets: 이번에 저장했으면 그 값, 생략했으면 시트에 있던 기존 값(화면이 정확히 표시하도록)
    const palOut = palletsProvided ? pallets : (cols.iPal ? _puTkScalar_(ctx.rowVals[cols.iPal - 1]) : 0);
    return { ok: true, invoice: invoice, qty: qty, pallets: palOut, qtyAt: fmtShortTs_(atRaw), qtyBy: by, timing: tm };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

// ★ 2026-10-08 — 목록(getSalesOverview / getSalesTodayList)에 PU & TK의 박스·팔레트 수량을 얹기 위한 도우미.
function _isPuTkMethod_(v) { return String(v == null ? '' : v).trim().toUpperCase() === 'PU & TK'; }
// ★ 2026-10-23 긴급 수정 — 박스/팔레트 칸이 날짜 서식(예: 40 → 2/8/1900)으로 저장된 행은 getValues()가
//   Date를 돌려줘서 Number(Date)가 음수가 되고 0으로 잘려, 목록 DIMS가 "Not Entered"로 보였음.
//   Date면 시트 일련번호(1899-12-30 기준 일수)로 되돌려 읽음. 숫자/문자열은 기존과 동일.
function _puTkScalar_(v) {
  try {
    if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v)) {
      const ymd = fmtDate_(v, scriptTz_(), 'yyyy-MM-dd').split('-');
      const days = Math.round((Date.UTC(+ymd[0], +ymd[1] - 1, +ymd[2]) - Date.UTC(1899, 11, 30)) / 86400000);
      return Math.max(0, days);
    }
  } catch (e) { /* 아래 기본 처리 */ }
  return Math.max(0, Math.round(Number(v) || 0));
}
function _puTkNum_(vals, i) { return vals ? _puTkScalar_(vals[i][0]) : 0; }

function headerMap_() {
  const sh = SHEET_();
  ensureJobsHeader_(sh);
  const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const m = {};
  hdr.forEach((name, i) => m[normalizeHeaderName_(name)] = i + 1);
  return m;
}

/* ★ 2026-09-03 신규(획기적 속도 개선) — Jobs 시트에서 인보이스로 행을 찾을
 * 때마다 매번 인보이스 컬럼 전체를 처음부터 끝까지 훑고 있었음. 이 세션에서
 * 오랫동안 테스트가 누적되면서 Jobs 시트가 커질수록 이게 점점 느려짐 —
 * "상세창 열기 30초, 저장 15초" 지연의 핵심 원인. 인보이스→행번호 매핑을
 * 짧게(30초) 캐싱해서, 같은 시간대에 반복 조회할 때는 전체를 다시 안 훑고
 * 즉시 찾음. 캐시 용량 제한(100KB) 때문에, 매핑이 너무 커지면(초대형 시트)
 * 캐싱을 조용히 건너뛰고 원래 방식(느리지만 항상 정확함)으로 자동 대체됨 —
 * 크래시 위험 없음. 저장(쓰기)이 한 번이라도 일어나면 bumpVersion_()이 이
 * 캐시도 같이 지워서, 방금 새로 추가된 행을 30초씩 못 찾는 사고도 없음. */
function getJobsInvoiceRowIndex_() {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'jobsInvRowIdx_v1';
  // ★ 2026-09-24 수정(핵심) — 예전엔 "너무 크면(95000자 넘으면) 캐싱을 조용히
  //   건너뛴다"였는데, 정확히 이게 위 주석에서 말한 "상세창 열기 30초 지연의
  //   핵심 원인" 그 자체가 되어버렸음: Jobs 시트가 지금처럼 커진 상태에서는
  //   인보이스→행번호 인덱스(idx) JSON이 실제로 95000자를 거의 항상 넘어서,
  //   이 캐시가 사실상 "한 번도 저장된 적 없는" 상태로 계속 있었음 — 그래서
  //   상세창을 열 때마다(캐시 미스) Jobs 시트 인보이스 컬럼 전체를 매번 처음부터
  //   다시 훑고 있었던 것. board.html/batch.html에서 이미 검증된 청크 저장/조회
  //   (_cacheGetChunked_/_cachePutChunked_, BatchPicking.gs)로 바꿔서 크기 제한
  //   없이 항상 캐싱되게 함.
  const cached = _cacheGetChunked_(cache, cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* 캐시 손상 시 새로 만듦 */ }
  }
  const rowVerAtStart = _jobsRowVer_(); // ★ v55 — 열을 읽기 '전에' 번호를 확보(읽는 도중 줄이 추가되면 번호가 달라져 이 목록은 믿지 않게 됨)
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const invCol = hdr[normalizeHeaderName_('invoice')];
  const idx = {};
  if (invCol) {
    const last = sh.getLastRow();
    if (rowVerAtStart) { idx['__rowVer__'] = rowVerAtStart; idx['__last__'] = last; } // ★ v55 — 번호가 없으면(첫 배포 직후) 기록 안 함 → 믿지 않음
    if (last >= 2) {
      const vals = sh.getRange(2, invCol, last - 1, 1).getValues();
      let _dup = false;
      const _seenRaw = {};
      for (let i = 0; i < vals.length; i++) {
        const inv = String(vals[i][0]).trim();
        if (inv) {
          const _raw = String(vals[i][0]); // 중복 판정은 upsertJob 의 전체 훑기와 같은 기준(글자 그대로 같음)
          if (_seenRaw[_raw]) _dup = true;
          _seenRaw[_raw] = 1;
          idx[inv] = i + 2;
        }
      }
      // ★ 2026-11-18 v49 — 같은 인보이스가 두 줄 이상이면 표시(인보이스가 될 수 없는 키). upsertJob 은 이 표시가 있으면
      //   인덱스를 쓰지 않고 예전처럼 열 전체를 훑어 '첫 줄 갱신 + 나머지 삭제'를 함. 다른 사용처는 인보이스로만 찾으므로 영향 없음.
      if (_dup) idx['__skHasDup__'] = 1;
    }
  }
  try {
    const payload = JSON.stringify(idx);
    _cachePutChunked_(cache, cacheKey, payload, 45); // ★ 2026-09-03 30초→45초 (TTL 그대로, 저장 방식만 청크로)
  } catch (e) { /* 캐시 저장 실패해도 계산 결과는 그대로 반환 */ }
  return idx;
}

function findRowByKey_(keyName, keyValue) {
  const target = String(keyValue);
  // ★ 2026-09-03 신규 — invoice 조회는 위 캐시 인덱스를 먼저 확인(훨씬 빠름).
  //   인덱스에 없으면(방금 막 추가된 행 등 캐시가 아직 못 따라간 경우) 아래
  //   원래 방식(전체 스캔)으로 안전하게 한 번 더 확인 — 못 찾는 사고는 없음.
  if (normalizeHeaderName_(keyName) === normalizeHeaderName_('invoice')) {
    const idx = getJobsInvoiceRowIndex_();
    if (idx[target]) return idx[target];
  }
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const key = normalizeHeaderName_(keyName);
  const col = hdr[key];
  if (!col) return 0;

  const last = sh.getLastRow();
  if (last < 2) return 0;

  const vals = sh.getRange(2, col, last - 1, 1).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]) === target) return 2 + i;
  }
  return 0;
}

/* ============= Time I/O: always HH:mm text =========== */
function toHHmm_(v) {
  if (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)) return v;
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v)) {
    return fmtDate_(v, scriptTz_(), 'HH:mm');
  }
  if (v != null) {
    const s = String(v);
    const m = s.match(/^(\d{1,2}):(\d{2})/);
    if (m) {
      const H = ('0' + m[1]).slice(-2), M = ('0' + m[2]).slice(-2);
      return H + ':' + M;
    }
  }
  return '';
}

/* ========= API: upsert (merge + store HH:mm text) ===== */
/* ★ 2026-12-22 v64 — 피킹 진행 기록 보호. 잠금 안에서 읽은 그 줄(rowVals) 기준으로, 들어온 저장(job)에서 '기록을 망가뜨리는 값'만 지움.
 *   ① 상태가 뒤로 가는 저장: 상태 무시(화면이 직접 보낸 상태였으면 피커도 무시). 예외 = Release(claimed→ready + 피커 '__CLEAR__').
 *   ② Start 버튼(화면이 'started' 를 보냄)인데 이미 시작/완료 + Start 시각 있음: Start 시각·ISO·피커 유지.
 *   ③ Complete 버튼(화면이 'completed' 를 보냄)인데 이미 완료 + End 시각 있음: End 시각·ISO 유지.
 *   Edit(시각 직접 수정 — 화면이 상태를 안 보냄)은 시각을 예전처럼 바꿈(②③ 해당 없음). 모르는 상태 값이면 아무것도 안 함.
 *   반환: 지운 것이 있으면 {status, startTime, endTime}(서버에 남은 값), 없으면 null. 끄기: JOB_GUARD_OFF=1 */
function _jobGuard_(job, rowVals, hdr) {
  try {
    if (PropertiesService.getScriptProperties().getProperty('JOB_GUARD_OFF') === '1') return null;
    const norm = normalizeHeaderName_;
    const RK = { '': 0, 'ready': 0, 'claimed': 1, 'started': 2, 'completed': 3 };
    const cell = function (name) {
      const c = hdr[norm(name)]; if (!c) return '';
      const v = rowVals[c - 1];
      if (v instanceof Date) return ('0' + v.getHours()).slice(-2) + ':' + ('0' + v.getMinutes()).slice(-2); // 시트가 시각 서식이면 HH:mm 로
      return String(v == null ? '' : v).trim();
    };
    const curS = cell('Status').toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(RK, curS)) return null;
    const curR = RK[curS];
    const cs = String(job.__cs || '').toLowerCase();
    const incS = String(job.status == null ? '' : job.status).trim().toLowerCase();
    let hit = false;
    if (incS && Object.prototype.hasOwnProperty.call(RK, incS) && RK[incS] < curR) {
      const isRelease = curR === 1 && RK[incS] === 0 && String(job.picker == null ? '' : job.picker).trim() === '__CLEAR__';
      if (!isRelease) { delete job.status; if (cs) delete job.picker; hit = true; }
    }
    if (cs === 'started' && curR >= 2 && cell('Start Time')) {
      ['startTime', 'startAtISO', 'picker'].forEach(function (k) { if (k in job) { delete job[k]; hit = true; } });
    }
    if (cs === 'completed' && curR === 3 && cell('End Time')) {
      ['endTime', 'endAtISO'].forEach(function (k) { if (k in job) { delete job[k]; hit = true; } });
    }
    if (!hit) return null;
    try { Logger.log('[jobGuard] ' + job.invoice + ' 현재=' + curS + ' 요청=' + incS + '(' + cs + ') → 기록 유지'); } catch (eL) { /* 무시 */ }
    return { status: curS, startTime: cell('Start Time'), endTime: cell('End Time') };
  } catch (e) { return null; }
}

function upsertJob_mergeText_(job) {
  if (!job || !job.invoice) return { ok: false, error: 'invoice required' };

  const lock = _docLock_();
  lock.waitLock(15000);
  _ujtMark_('lock'); // ★ v52 — 시간 기록(기록만)

  try {
    const sh = SHEET_();
    const hdr = headerMapCached_();
    _ujtMark_('hdr');
    const norm = normalizeHeaderName_;
    const cInv = hdr[norm('Invoice')];

    if (!cInv) return { ok: false, error: 'Invoice column not found' };

    // ★ 2026-11-18 v49(속도 — 잠금 잡는 시간 줄이기) — 이 함수는 문서 잠금(스캔 저장·패킹 등과 같은 잠금)을 잡은 채로 돎.
    //   예전: 시트 호출 7번(헤더 2 + 마지막 줄 + 인보이스 열 전체 + 마지막 열 + 그 줄 + 헤더 다시) → 붐비는 시간 저장 1건 10~15초.
    //   이제: ① 열 개수 = 방금 읽은 헤더 폭(같은 값 — 헤더를 getLastColumn 폭으로 읽음) ② 인보이스 위치는 캐시된 인덱스로 찾고
    //   그 줄을 읽어 '인보이스가 정확히 같은지' 확인되면 바로 사용(아니면 예전처럼 열 전체 훑기) ③ 날짜 칸 서식은 헤더 지도로 찾음.
    //   → 기존 줄 저장은 시트 읽기 3번(헤더 2 + 그 줄). 새 인보이스·인덱스 불일치는 예전과 똑같은 방식.
    let lastCol = 0;
    Object.keys(hdr).forEach(function (k) { if (hdr[k] > lastCol) lastCol = hdr[k]; });
    const target = String(job.invoice);

    let rowIdx = 0;
    let rowVals = null;
    let viaIndex = false;
    const dups = [];
    let idxStale = false;
    let idxTrustNew = 0; // ★ v55 — 새 인보이스로 확정된 경우 새 줄 번호(0 = 확정 못 함 → 예전처럼 열 전체 읽기)
    let idxKeep = null;  // ★ v55 — 확정에 쓴 목록(새 줄을 더해 다시 저장 → 다음 새 인보이스도 빠르게)
    try {
      const _idx = getJobsInvoiceRowIndex_();
      const _cand = _idx['__skHasDup__'] ? 0 : (Number(_idx[target.trim()]) || 0); // 중복 줄이 있으면 예전 방식(정리 포함)
      if (_cand >= 2) {
        const _rv = sh.getRange(_cand, 1, 1, lastCol).getValues()[0];
        if (String(_rv[cInv - 1] || '') === target) { rowIdx = _cand; rowVals = _rv; viaIndex = true; }
        else idxStale = true; // 인덱스가 가리킨 줄의 인보이스가 다름 = 줄이 밀림(손으로 정렬·삭제 등)
      }
      // ★ 2026-11-24 v55(속도 — 새 인보이스 저장 3~6초) — 목록에 이 인보이스가 아예 없고, 목록이 '확실히 최신'이면
      //   인보이스 열 전체(약 5천 줄)를 다시 읽지 않고 바로 새 줄로 확정.
      //   확실히 최신 = 목록을 만들기 시작한 시점의 줄 구조 번호가 지금과 같고(그 뒤 줄 추가·삭제·Jobs 손수정 없음)
      //                + 목록에 적힌 마지막 줄이 지금 시트의 마지막 줄과 같음(번호를 안 바꾸는 삭제까지 대비).
      //   하나라도 다르거나 목록이 예전 형식이면 예전과 똑같이 열 전체를 읽음.
      if (!viaIndex && !idxStale && !Object.prototype.hasOwnProperty.call(_idx, target.trim()) && target.trim() && _idx['__rowVer__']) {
        const _lastNow = sh.getLastRow();
        if (_idx['__rowVer__'] === _jobsRowVer_() && Number(_idx['__last__']) === _lastNow && _lastNow >= 1) { idxTrustNew = _lastNow + 1; idxKeep = _idx; }
      }
    } catch (eIdx) {
      idxTrustNew = 0;
      rowIdx = 0; rowVals = null; viaIndex = false;
      idxStale = true; // 인덱스가 시트 밖(줄 수보다 큰 번호 — 보관 정리로 줄이 줄어든 뒤 등)을 가리키면 읽기 오류 → 낡은 것으로 보고 지움
    }
    if (idxStale) { try { CacheService.getScriptCache().remove('jobsInvRowIdx_v1_meta'); } catch (eRm) { /* 무시 */ } } // 낡은 인덱스를 다른 화면이 계속 쓰지 않게 즉시 지움

    let isNewRow = false;
    if (!viaIndex && idxTrustNew >= 2) {
      rowIdx = idxTrustNew;
      isNewRow = true;
      ensureSheetRoom_(sh, rowIdx);
      rowVals = new Array(lastCol).fill('');
    } else if (!viaIndex) {
      const last = sh.getLastRow();
      if (last >= 2 && cInv >= 1) {
        const colVals = sh.getRange(2, cInv, last - 1, 1).getValues().map(r => String(r[0] || ''));
        for (let i = 0; i < colVals.length; i++) {
          if (colVals[i] === target) {
            if (!rowIdx) rowIdx = 2 + i;
            else dups.push(2 + i);
          }
        }
      }
      if (rowIdx) {
        rowVals = sh.getRange(rowIdx, 1, 1, lastCol).getValues()[0];
      } else {
        rowIdx = last + 1;
        isNewRow = true;
        ensureSheetRoom_(sh, rowIdx); // ★ 2026-08-12 신규 — 시트 행 부족 시 자동으로 미리 늘려둠 (BatchPicking.gs에 정의, 같은 프로젝트라 호출 가능)
        rowVals = new Array(lastCol).fill('');
      }
    }

    _ujtMark_('find'); _ujtNote_('줄', viaIndex ? 'idx' : (isNewRow ? (idxTrustNew >= 2 ? 'new+' : 'new') : 'scan')); // ★ v55 — new+ = 열 전체 읽기 생략
    const _kept = (!isNewRow) ? _jobGuard_(job, rowVals, hdr) : null; // ★ v64 — Start/End 기록 보호(잠금 안에서 방금 읽은 줄 기준)
    const setByName = (name, val) => {
      const c = hdr[norm(name)];
      if (!c) return;
      if (val === undefined || val === null) return;
      if (String(val).trim() === '__CLEAR__') { rowVals[c - 1] = ''; return; }
      if (val === '') return;
      rowVals[c - 1] = val;
    };

    const cInvoiceCol = hdr[norm('Invoice')];
    if (cInvoiceCol) rowVals[cInvoiceCol - 1] = String(job.invoice);

    if (job.amount !== undefined && job.amount !== null && job.amount !== '') {
      const cAmt = hdr[norm('Amount')];
      if (cAmt) {
        const numAmt = parseFloat(String(job.amount).replace(/,/g, ''));
        rowVals[cAmt - 1] = isNaN(numAmt) ? job.amount : numAmt;
        Logger.log('★ Amount saved: ' + rowVals[cAmt - 1]);
      }
    }

    const S = s => (s == null ? '' : String(s).trim());
    setByName('Ship Date', S(job.shipDate));
    setByName('SKU Count', S(job.skuCount));
    setByName('Total Qty', S(job.totalQty));
    setByName('Trucking', S(job.trucking));
    setByName('Remarks', S(job.remarks));
    setByName('Status', S(job.status));
    setByName('Picker', S(job.picker));
    setByName('archived', S(job.archived));
    setByName('archivedAt', S(job.archivedAt));

    const toHHMM = v => {
      const s = S(v);
      if (/^\d{1,2}:\d{2}$/.test(s)) {
        const [h, m] = s.split(':');
        return String(h).padStart(2, '0') + ':' + m;
      }
      const d = new Date(s);
      if (!isNaN(d)) {
        return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      }
      return s;
    };

    if (job.startTime !== undefined) setByName('Start Time', toHHMM(job.startTime));
    if (job.endTime !== undefined) setByName('End Time', toHHMM(job.endTime));
    if (job.startAtISO !== undefined) setByName('StartAtISO', utcToLocalISO_(S(job.startAtISO)));
    if (job.endAtISO !== undefined)   setByName('EndAtISO',   utcToLocalISO_(S(job.endAtISO)));

    const cCreated = hdr[norm('Created At')];
    if (cCreated && (!rowVals[cCreated - 1] || S(rowVals[cCreated - 1]) === '')) {
      rowVals[cCreated - 1] = nowLocal_();
    }

    const cMonth = hdr[norm('Month')];
    if (cMonth && job.shipDate) {
      try {
        const d = new Date(job.shipDate);
        if (!isNaN(d)) {
          const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
          rowVals[cMonth-1] = monthNames[d.getMonth()] + ' ' + d.getFullYear();
        }
      } catch(e) {}
    }

    const cProcMin = hdr[norm('Processing Minutes')];
    if (cProcMin) {
      const sISO = job.startAtISO || rowVals[(hdr[norm('StartAtISO')] || 1) - 1];
      const eISO = job.endAtISO   || rowVals[(hdr[norm('EndAtISO')]   || 1) - 1];
      if (sISO && eISO) {
        const hours = calcWorkHours(String(sISO), String(eISO));
        if (hours > 0) rowVals[cProcMin-1] = Math.round(hours * 60);
      }
    }

    // ★ v49 — 헤더를 다시 읽지 않고 헤더 지도로 날짜(ISO) 칸을 찾음(같은 칸 — 헤더 이름 'StartAtISO'·'EndAtISO')
    [hdr[norm('StartAtISO')], hdr[norm('EndAtISO')]].forEach(function (c) {
      if (c && c <= lastCol) sh.getRange(rowIdx, c).setNumberFormat('@');
    });

    sh.getRange(rowIdx, 1, 1, lastCol).setValues([rowVals]);

    const cAmtFmt = hdr[norm('Amount')];
    if (cAmtFmt) sh.getRange(rowIdx, cAmtFmt).setNumberFormat('#,##0.00');

    if (dups.length) {
      dups.sort((a, b) => b - a).forEach(r => {
        if (r !== rowIdx && r >= 2 && r <= sh.getLastRow()) {
          sh.deleteRow(r);
        }
      });
    }
    _ujtMark_('write');

    // ★ v49 — 기존 줄 값만 바뀐 경우(줄 추가·삭제 없음)엔 '인보이스→줄 번호' 인덱스 등 줄 위치 캐시를 지우지 않음
    //   (지우면 다음 저장마다 인보이스 열 전체를 다시 읽어야 함). 목록·sales·열린 배치 캐시는 예전처럼 즉시 지움.
    //   새 줄 추가·중복 줄 삭제가 있으면 예전처럼 전부 지움(bumpVersion_).
    let _rvNew = '';
    if (isNewRow || dups.length || idxStale) { // ★ 줄이 밀린 걸 발견했으면 예전처럼 전부 지움 + ★ v55 줄 구조 번호 변경
      _bumpVersionFast_(); // ★ v56 — bumpVersion_ 과 같은 일(같은 캐시 전부 지움)을 캐시 호출 1번으로
      // ★ v55(검토 반영) — 확정에 쓴 목록을 다시 저장하려면, 확인한 뒤 지금까지 줄 구조 번호가 그대로여야 함(그 사이 사람이 Jobs 를 고쳤으면 버림).
      //   다시 저장할 땐 새 줄을 먼저 시트에 확정(flush)한 뒤 번호를 바꿈 → 새 번호를 본 다른 실행은 반드시 새 줄도 봄.
      const _keepOk = !!(idxKeep && isNewRow && rowIdx === idxTrustNew && !dups.length && _jobsRowVer_() === idxKeep['__rowVer__']);
      if (_keepOk) { try { SpreadsheetApp.flush(); } catch (eFl) { /* 무시 */ } }
      _rvNew = _jobsRowVerBump_();
      if (!_keepOk) idxKeep = null;
    }
    else _bumpVersionRowsSame_();
    // ★ v55 — 확실히 최신이던 목록에 방금 추가한 새 줄 하나만 더해 다시 저장(새 줄 번호와 함께) → 바로 다음 새 인보이스도 열 전체 읽기 없이 저장.
    //   (bumpVersion_ 가 목록을 지운 직후, 아직 잠금을 쥔 채로 — 다른 저장이 끼어들 수 없음.) 실패하면 그냥 다음에 새로 만듦.
    if (idxKeep && isNewRow && rowIdx === idxTrustNew && !dups.length) {
      try {
        const rv = _rvNew;
        if (rv) {
          idxKeep[target.trim()] = rowIdx;
          idxKeep['__rowVer__'] = rv; idxKeep['__last__'] = rowIdx;
          _cachePutChunked_(CacheService.getScriptCache(), 'jobsInvRowIdx_v1', JSON.stringify(idxKeep), 45);
        }
      } catch (eKeep) { /* 무시 */ }
    }
    _ujtMark_('bump');
    const _out = { ok: true, row: rowIdx };
    try { // ★ v64 — 저장 후 그 줄의 진행 칸(글자일 때만)
      const _j = {};
      [['status', 'Status'], ['picker', 'Picker'], ['startTime', 'Start Time'], ['endTime', 'End Time'], ['startAtISO', 'StartAtISO'], ['endAtISO', 'EndAtISO']].forEach(function (p) {
        const c = hdr[norm(p[1])]; if (!c) return;
        const v = rowVals[c - 1];
        if (typeof v === 'string') _j[p[0]] = v.trim(); else if (v === '' || v == null) _j[p[0]] = '';
      });
      _out.job = _j;
      if (_kept) _out.kept = _kept;
    } catch (eOut) { /* 무시 */ }
    return _out;

  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
    _ujtMark_('unlock');
  }
}

/* ★ 2026-11-25 v56 — bumpVersion_ 과 '완전히 같은 결과'(버전 + 같은 캐시 키 전부 지움)를 캐시 호출 1번(removeAll)으로.
 *   지울 키 목록은 BatchPicking 의 _bumpVersionKeys_ 가 bumpVersion_ 코드에서 읽은 것(bumpVersionScan_ 과 같은 방식) — 인보이스 목록 키도 포함(지움).
 *   목록을 못 읽거나(함수 없음·형식 변경) 실패하면 bumpVersion_ 그대로(정확성 우선). */
function _bumpVersionFast_() {
  const keys = (typeof _bumpVersionKeys_ === 'function') ? _bumpVersionKeys_() : null;
  if (!keys || !keys.length) return bumpVersion_();
  PROP.setProperty('jobsVersion', _nowVer_());
  __JOBS_BLOCK = null; __HDR_ROW = null;
  try { CacheService.getScriptCache().removeAll(keys); }
  catch (e) { bumpVersion_(); }
}

/* ★ 2026-11-18 v49 — bumpVersion_() 중 '줄 위치·디멘션·BatchCustomers' 캐시는 그대로 두는 버전.
 *   기존 Jobs 줄의 값만 바꾸고 줄을 추가·삭제·이동하지 않는 저장(upsertJob 기존 줄)에서만 사용.
 *   bumpVersionLite_ 보다 열린 배치 목록 캐시(openBatches)까지 지움 — upsertJob 이 예전에 지우던 것과 같게(안전). */
function _bumpVersionRowsSame_() {
  PROP.setProperty('jobsVersion', _nowVer_());
  __JOBS_BLOCK = null; __HDR_ROW = null;
  try {
    CacheService.getScriptCache().removeAll([
      'listJobs_cache_v1_meta',
      'salesOverview_cache_v1_meta',
      'salesToday_cache_v1_meta',
      'openBatches_v1_meta'
    ]);
  } catch (e) { /* 캐시 정리 실패해도 저장 자체는 성공 — 캐시는 짧은 TTL로 곧 만료됨 */ }
}

/* ======= listJobs: always return HH:mm string ======== */
// ★ v48 — '보관됨' 판정(예전 목록 필터와 완전히 같은 규칙: true·1·y·yes, 대소문자·공백 무시. 체크박스 true 도 'true')
function _ljIsArchived_(v) {
  const t = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  return t === 'true' || t === '1' || t === 'y' || t === 'yes';
}
function listJobs_textSafe_() {
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return { ok: true, jobs: [] };

  const norm = normalizeHeaderName_;
  const iInv = hdr[norm('Invoice')];
  const iAmount = hdr[norm('Amount')];
  const iShip = hdr[norm('Ship Date')];
  const iSku = hdr[norm('SKU Count')];
  const iTotal = hdr[norm('Total Qty')];
  const iTruck = hdr[norm('Trucking')];
  const iRemarks = hdr[norm('Remarks')];
  const iStatus = hdr[norm('Status')];
  const iPicker = hdr[norm('Picker')];
  const iStart = hdr[norm('Start Time')] || hdr[norm('Start')];
  const iEnd = hdr[norm('End Time')] || hdr[norm('End')];
  const iStartISO = hdr[norm('StartAtISO')];
  const iEndISO = hdr[norm('EndAtISO')];
  const iCreated = hdr[norm('Created At')];
  const iArchAt = hdr[norm('archivedAt')];
  const iArch = hdr[norm('archived')];
  const iMonth = hdr[norm('Month')];
  const iProcMin = hdr[norm('Processing Minutes')];
  const iInsp = hdr[norm('Inspection')];
  const iInspector = hdr[norm('Inspector')];
  const iInspEnd   = hdr[norm('Insp. End')];
  const lastCol = sh.getLastColumn();
  // ★ 2026-11-25 v56(속도 — 11-25 11:08 작업자 앱 사본 158초 중 목록 계산 140초) — 세 가지:
  //   ① 필요한 칸만 읽음: 이 목록이 쓰는 칸(아래 i* 21개) 중 가장 오른쪽 칸까지만(지금 시트 기준 53칸 → 21칸).
  //      칸 위치는 제목 줄로 정해지므로 칸이 추가·이동돼도 맞게 따라감. 결과 값은 예전과 같음(안 쓰던 칸만 안 읽음).
  //   ② 읽는 사이 줄이 바뀌면(바쁜 시간 새 인보이스 추가 등) 예전엔 곧장 Jobs 전체(약 5천 줄)를 다시 읽었음 →
  //      이제 '보관 칸 → 보관 안 된 첫 줄부터' 읽기를 한 번 더 시도하고, 그래도 또 바뀌면 그때 예전처럼 전체.
  //   ③ 단계별 시간 기록(10초 넘으면 로그 [listJobsTiming]).
  const _ljT0 = Date.now(), _ljP = []; const _ljM = k => _ljP.push(k + '=' + ((Date.now() - _ljT0) / 1000).toFixed(1));
  const _ljUsed = [iInv, iAmount, iShip, iSku, iTotal, iTruck, iRemarks, iStatus, iPicker, iStart, iEnd, iStartISO, iEndISO,
                   iCreated, iArchAt, iArch, iMonth, iProcMin, iInsp, iInspector, iInspEnd].filter(c => c);
  const readCols = _ljUsed.length ? Math.min(lastCol, Math.max.apply(null, _ljUsed)) : lastCol;
  let startRow = 2, rows = [], _ljDone = false;
  // ★ v48(로드맵 6-3) — 맨 위부터 이어지는 '보관된 줄'은 건너뛰고 보관 안 된 첫 줄부터만 읽음(결과는 같음 — 건너뛴 줄은 원래도 버리던 줄).
  //   안전장치: 읽는 사이 줄이 늘거나 줄거나 밀리면(인보이스 순서로 확인) 그 읽기는 버림. 보관·인보이스 칸이 없거나 읽기 실패하면 전체 읽기.
  for (let _att = 0; !_ljDone && _att < 2 && iArch && iInv; _att++) {
    try {
      const lr0 = _att === 0 ? lastRow : sh.getLastRow();
      if (lr0 < 2) { startRow = 2; rows = []; _ljDone = true; break; }
      const archCol = sh.getRange(2, iArch, lr0 - 1, 1).getValues();
      let k = 0;
      while (k < archCol.length && _ljIsArchived_(archCol[k][0])) k++;
      const invCol = k > 0 ? sh.getRange(2, iInv, lr0 - 1, 1).getValues() : null; // '줄이 밀렸는지' 확인용(인보이스 칸 하나)
      _ljM('arch' + _att + '(' + k + ')');
      const sr = 2 + k;
      const rr = sr <= lr0 ? sh.getRange(sr, 1, lr0 - sr + 1, readCols).getValues() : [];
      _ljM('rows' + _att + '(' + rr.length + ')');
      if (sr === 2) { startRow = 2; rows = rr; _ljDone = true; break; } // 처음부터 읽음 → 확인 불필요(예전과 같음)
      let lr2 = -1;
      try { lr2 = sh.getLastRow(); } catch (eLr) { lr2 = -1; }
      // 줄이 밀렸는지: 마지막 줄 번호가 같아도(정렬·같은 수의 삭제+추가) 읽은 줄들의 인보이스가 처음 읽은 순서와 하나라도 다르면 밀린 것
      let moved = !invCol;
      for (let q = 0; !moved && q < rr.length; q++) {
        const a = invCol[sr - 2 + q];
        if (!a || String(a[0]) !== String(rr[q][iInv - 1])) moved = true;
      }
      if (lr2 === lr0 && !moved) { startRow = sr; rows = rr; _ljDone = true; }
      else _ljM('changed' + _att);
    } catch (eArch) { _ljM('err' + _att); break; }
  }
  if (!_ljDone) { // 두 번 연속 바뀜·보관/인보이스 칸 없음·읽기 실패 → 예전처럼 지금 마지막 줄까지 전체(필요한 칸만)
    let lrNow = lastRow;
    try { lrNow = sh.getLastRow(); } catch (eLr2) { lrNow = lastRow; }
    startRow = 2;
    rows = lrNow >= 2 ? sh.getRange(2, 1, lrNow - 1, readCols).getValues() : [];
    _ljM('full(' + rows.length + ')');
  }

  // ★ 2026-08-06 신규(매니저 요청) — 메인 대시보드(index.html)의 자동보관 규칙을
  //   "검수 다음날 무조건 삭제"에서 "디멘션 저장 시각 기준 영업일 2일 후"로
  //   바꾸기 위해, 각 인보이스의 디멘션 저장 여부·시각을 같이 내려줌.
  const dimsMap = buildDimsExistsMap_();
  _ljM('dims');

  const tz = scriptTz_();
  const jobs = rows.map((r, i) => ({
    _rowIndex: i + startRow, // ★ v48 — 읽기 시작 줄 기준(예전엔 항상 2) / ★ 2026-07-29 신규: 원본 시트 행 번호를 미리 저장해둠(아래 메모 읽기용)
    invoice: iInv ? r[iInv - 1] : '',
    amount: iAmount ? r[iAmount - 1] : '',
    shipDate: iShip ? r[iShip - 1] : '',
    skuCount: iSku ? r[iSku - 1] : '',
    totalQty: iTotal ? r[iTotal - 1] : '',
    trucking: iTruck ? r[iTruck - 1] : '',
    remarks: iRemarks ? r[iRemarks - 1] : '',
    status: iStatus ? r[iStatus - 1] : '',
    picker: iPicker ? r[iPicker - 1] : '',
    startTime: iStart ? toHHmm_(r[iStart - 1]) : '',
    endTime: iEnd ? toHHmm_(r[iEnd - 1]) : '',
    startAtISO: iStartISO ? r[iStartISO - 1] : '',
    endAtISO: iEndISO ? r[iEndISO - 1] : '',
    // ★ 2026-08-31 버그 수정 — getSalesOverview와 같은 이유로 명시적으로 정규화.
    //   예전엔 원본 값(Date 객체일 수도, 문자열일 수도 있음)을 그대로 내려보내서
    //   JSON 직렬화 방식에 우연히 기대는 구조였음. Date 객체면 반드시 같은
    //   형식('yyyy-MM-dd HH:mm:ss')으로 통일해서, 이후 어디서든 이 값으로
    //   정렬/비교해도 항상 안전하게 함.
    createdAt: iCreated
      ? (r[iCreated - 1] instanceof Date ? fmtDate_(r[iCreated - 1], tz, 'yyyy-MM-dd HH:mm:ss') : String(r[iCreated - 1] || ''))
      : '',
    archivedAt: iArchAt ? r[iArchAt - 1] : '',
    archived: iArch ? r[iArch - 1] : '',
    month: iMonth ? r[iMonth - 1] : '',
    processingMinutes: iProcMin ? r[iProcMin - 1] : '',
    inspection: iInsp ? r[iInsp - 1] : '',
    inspector:   iInspector ? String(r[iInspector - 1] || '') : '',
    inspEnd:     iInspEnd   ? formatInspEnd_(r[iInspEnd - 1]) : '',
    inspectionNote: '',
    dimsCount: (dimsMap[String(iInv ? r[iInv - 1] : '').trim()] || {}).count || 0,
    dimsEnteredAt: (dimsMap[String(iInv ? r[iInv - 1] : '').trim()] || {}).enteredAt || '',
  }));

  // ★ 2026-07-29 성능 개선 — 예전엔 "이미 보관 처리(archived)돼서 화면에 안 보일
  //   행"까지도 이슈 메모(getNote, 행마다 개별 API 호출이라 느림)를 전부 읽은
  //   뒤에야 걸러냈음. Jobs 시트가 수천 행까지 쌓인 상태라, 캐시가 만료된 직후
  //   첫 조회(cold load)마다 이 불필요한 메모 읽기가 누적되어 "fetchData timed
  //   out"까지 발생하는 원인이 됐음. 필터링을 먼저 해서, 실제로 화면에 보일
  //   행에 대해서만 메모를 읽도록 순서를 바꿈 — 결과는 완전히 동일하고 속도만 개선됨.
  const cleaned = jobs.filter(j => !_ljIsArchived_(j.archived)); // ★ v48 — 같은 판정을 함수로(건너뛰기 판정과 반드시 같게)

  // ★ 2026-10-05 속도 개선 — 이슈(ISSUES) 행마다 getNote()를 개별 호출하던 것(행 수 × API 1회, 동기화가
  //   몰리는 시간대엔 호출당 0.5~수 초 → 한 사이클 수백 초의 주원인)을, 검수 열 전체 메모를
  //   getNotes() "한 번"으로 읽어 행 번호로 찾아 쓰도록 변경. 결과 값은 완전히 동일.
  //   (한 번 읽기가 실패하면 예전 방식(행별 읽기)으로 자동 대체 — 안전망)
  let notesCol = null;
  const needNotes = iInsp && cleaned.some(j => String(j.inspection || '').indexOf('ISSUES') >= 0);
  if (needNotes) {
    try { notesCol = rows.length ? sh.getRange(startRow, iInsp, rows.length, 1).getNotes() : []; } catch (eNotes) { notesCol = null; } // ★ v48 — 읽은 줄 범위만
  }
  cleaned.forEach(job => {
    if (String(job.inspection || '').indexOf('ISSUES') >= 0) {
      try {
        if (notesCol) job.inspectionNote = (notesCol[job._rowIndex - startRow] && notesCol[job._rowIndex - startRow][0]) || '';
        else job.inspectionNote = sh.getRange(job._rowIndex, iInsp).getNote() || '';
      } catch(e) { job.inspectionNote = ''; }
    }
    delete job._rowIndex; // 내부용 필드라 응답에는 안 실어 보냄
  });
  _ljM('notes' + (needNotes ? '' : '-'));
  try { if (Date.now() - _ljT0 > 10000) Logger.log('[listJobsTiming] ' + batchNow_() + ' cols=' + readCols + '/' + lastCol + ' ' + _ljP.join(' ') + ' jobs=' + cleaned.length); } catch (eLg) { /* 무시 */ }

  return { ok: true, jobs: cleaned };
}

/* ================== Settings ======================== */
function getPickers_() {
  const sh = sheet_(SETTINGS_SHEET);
  if (sh.getLastRow() === 0) {
    sh.appendRow(['Key', 'Value']);
    sh.appendRow(['pickers', 'Ryan,Jane,Henry,Nicole']);
  }
  const last = sh.getLastRow();
  const vals = sh.getRange(1, 1, last, 2).getValues();
  let value = 'Ryan,Jane,Henry,Nicole';
  for (let i = 0; i < vals.length; i++) {
    if (vals[i][0] === 'pickers') { value = String(vals[i][1] || value); break; }
  }
  return value.split(',').map(s => s.trim()).filter(Boolean);
}

function setPickers_(arr) {
  const sh = sheet_(SETTINGS_SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(['Key', 'Value']);
  const last = sh.getLastRow();
  const vals = sh.getRange(1, 1, last, 2).getValues();
  let row = -1;
  for (let i = 0; i < vals.length; i++) {
    if (vals[i][0] === 'pickers') { row = i + 1; break; }
  }
  const value = (arr || []).join(',');
  if (row > -1) sh.getRange(row, 2).setValue(value);
  else sh.appendRow(['pickers', value]);
}

function getPickerColors_() {
  const sh = sheet_(SETTINGS_SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(['Key', 'Value']);
  const last = sh.getLastRow();
  const vals = sh.getRange(1, 1, last, 2).getValues();
  let raw = '';
  for (let i = 0; i < vals.length; i++) {
    if (vals[i][0] === 'pickerColors') { raw = String(vals[i][1] || ''); break; }
  }
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (_) { return {}; }
}

function setPickerColors_(obj) {
  const sh = sheet_(SETTINGS_SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(['Key', 'Value']);
  const last = sh.getLastRow();
  const vals = sh.getRange(1, 1, last, 2).getValues();
  let row = -1;
  for (let i = 0; i < vals.length; i++) {
    if (vals[i][0] === 'pickerColors') { row = i + 1; break; }
  }
  const json = JSON.stringify(obj || {});
  if (row > -1) sh.getRange(row, 2).setValue(json);
  else sh.appendRow(['pickerColors', json]);
}

function setArchived_(invoice, archived) {
  const lock = _docLock_();
  lock.waitLock(15000);
  try {
    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;

    const row = findRowByKey_('invoice', invoice);
    if (!row) return { ok: false, error: 'invoice not found' };

    const cArc = hdr[norm('archived')];
    const cArcAt = hdr[norm('archivedAt')];

    if (cArc) sh.getRange(row, cArc).setValue(archived ? 'TRUE' : '');
    if (cArcAt) sh.getRange(row, cArcAt).setValue(archived ? nowLocal_() : '');

    bumpVersion_();
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/* ★ 2026-08-06 신규 — 단독 오더(총량피킹 배치에 없는 오더)의 "패킹존 이동"을
 * 출고 작업자가 직접 표시. sales.html 2번 화면의 수동 버튼이 이걸 호출함.
 * 안전장치: 확인 팝업(confirm)을 거쳐야만 호출되도록 클라이언트에서 강제하고,
 * "실수로 눌렀을 때 되돌리기"도 이 함수로 그대로 처리(moved:false로 다시 호출).
 * 입력: { invoice, moved: true|false, by }
 * ============================================================ */
function setManualPackingMoved(data) {
  // ★ 2026-10-05 경량화(현장 보고 — "Moved to Packing 저장이 오래 걸리고, 팝업을 닫아도 목록에 한참 뒤에 반영")
  //   원인: (1) 락을 함수 전체에 잡고 있었고(그동안 다른 직원 저장이 줄줄이 대기), (2) 셀을 따로따로 쓰고,
  //   (3) 무거운 캐시 10개를 지우는 bumpVersion_ 을 호출하고, (4) 응답 전에 "상세 미러 전체 재계산"
  //   (syncSalesInvoiceDetailMirror_)을 끝까지 기다렸음. 이제 행 1개만 읽고, 락은 실제 쓰기 순간에만 잡고,
  //   캐시는 경량 무효화, 상세 미러는 즉시 "무효 표시"만 하고(재계산은 클라이언트가 응답 후 따로 요청).
  //   응답에는 이 오더의 "실제 이동/단계 상태"(배치 기록 포함)를 담아 화면이 정확히 맞추게 함.
  const T0 = Date.now();
  const tm = {};
  const mark = function (k) { tm[k] = Date.now() - T0; };
  try {
    const invoice = String((data && data.invoice) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };
    const moved = !!(data && data.moved);
    const by = String((data && data.by) || '').trim();

    const sh = SHEET_();
    mark('open');
    let ctx = _readJobRowFast_(sh, invoice);
    if (ctx.error) return { ok: false, error: ctx.error };
    const scan = function (headers) {
      let f = 0, b = 0;
      headers.forEach(function (h, i) {
        const v = String(h).trim().toLowerCase();
        if (v === 'packingmovedmanual' && !f) f = i + 1;
        else if (v === 'packingmovedmanualby' && !b) b = i + 1;
      });
      return { f: f, b: b };
    };
    let cols = scan(ctx.headers);
    if (!cols.f || !cols.b) {
      ensureManualPackingCol_(sh); // 드문 경우: 컬럼이 아직 없음 → 기존 방식으로 추가 후 다시 읽기
      ctx = _readJobRowFast_(sh, invoice);
      if (ctx.error) return { ok: false, error: ctx.error };
      cols = scan(ctx.headers);
    }
    if (!cols.f) return { ok: false, error: 'PackingMovedManual column unavailable (server setup) — please contact the administrator' };
    mark('row');

    let skipNow = false;
    const lock = _docLock_();
    lock.waitLock(15000);
    mark('lock');
    try {
      // ★ 2026-10-09 — 이동 표시를 되돌리면 "2차 검증 통과" 기록도 같이 지움(이동이 전제이므로). 컬럼이 없으면 건너뜀.
      const _sk = _verifySkipCols_(ctx.headers);
      const _wr = [
        { col: cols.f, value: moved ? nowLocal_() : '' },
        { col: cols.b, value: moved ? by : '' }
      ];
      if (!moved && _sk.f && _sk.b && _sk.r) {
        _wr.push({ col: _sk.f, value: '', text: true }, { col: _sk.b, value: '' }, { col: _sk.r, value: '' });
      }
      skipNow = moved && !!(_sk.f && ctx.rowVals[_sk.f - 1]);
      _writeRowCells_(sh, ctx.row, _wr);
      mark('write');
    } finally {
      lock.releaseLock();
    }

    bumpVersionLite_(); // 값만 바뀌는 쓰기 — 목록 캐시만 즉시 무효화
    const st = _packStateForInvoice_(invoice, moved, skipNow);
    // ★ 상세 미러는 "무효화 후 전체 재계산(9~18초, 서버 부하 큼)" 대신 기존 문서의 해당 필드만 바로 고쳐 씀(~0.5초).
    //   실패하면 예전처럼 무효화(다음 조회 때 새로 계산)로 대체.
    let mirrorPatched = false;
    try { mirrorPatched = _patchDetailMirrorMoved_(invoice, st, moved, moved ? by : ''); } catch (ePm) { mirrorPatched = false; }
    if (!mirrorPatched) { try { invalidateSalesInvoiceDetailMirror_(invoice); } catch (eInv) { /* best-effort */ } }
    mark('total');
    return { ok: true, moved: moved, movedToPacking: st.mp, packStage: st.stage, mirrorPatched: mirrorPatched, timing: tm };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ★ 2026-10-05 신규 — 인보이스 1건의 "패킹존 이동 상태"를 buildMovedToPackingMap_/buildPackStageMap_와
 * 똑같은 규칙으로 계산(BatchCustomers의 K/L/M 컬럼 + Jobs 수동 표시). 디멘션 저장에 의한 승격은
 * 화면(목록/상세)이 dimsCount로 따로 합침. 반환: { mp: 이동완료 여부, stage: none|moved|taken|verified } */
/* =====================================================================
 * ★ 2026-10-09 신규(현장 요청) — "2차 검증 통과"(Skip 2nd verification)
 * 단독 오더인데 작업자가 인보이스(PDF)를 올리지 않아 2차 검수 화면에 오더가 없는 경우처럼,
 * 2차 검증을 실제로 할 수 없을 때 작업장에서 바로 다음 단계(디멘션 → Sales Confirm)로 넘길 수 있게 함.
 * 안전장치: 패킹존 이동(Moved to Packing)이 먼저 되어 있어야 하고, 사유를 반드시 적어야 하며,
 * 누가/언제/왜를 Jobs 시트(VerifySkipped / VerifySkippedBy / VerifySkipReason)에 남김.
 * 화면에는 일반 검증 완료와 구분되는 "⚠ Verification skipped" 로 표시. 되돌리기(skip:false) 가능.
 * 입력: { invoice, skip: true|false, by, reason }
 * ===================================================================== */
function ensureVerifySkipCol_(sh) {
  const lastCol = sh.getLastColumn();
  if (lastCol === 0) return;
  const headers = _hdrRow_(sh, lastCol);
  const has = function (n) { return headers.some(function (h) { return String(h).trim().toLowerCase() === n; }); };
  const add = [];
  if (!has('verifyskipped')) add.push('VerifySkipped');
  if (!has('verifyskippedby')) add.push('VerifySkippedBy');
  if (!has('verifyskipreason')) add.push('VerifySkipReason');
  if (add.length) {
    const curLastCol = sh.getLastColumn();
    sh.insertColumnsAfter(curLastCol, add.length);
    sh.getRange(1, curLastCol + 1, 1, add.length).setValues([add]);
    __HDR_CACHE = null;
  }
}
function _verifySkipCols_(headers) {
  let f = 0, b = 0, r = 0;
  (headers || []).forEach(function (h, i) {
    const v = String(h).trim().toLowerCase();
    if (v === 'verifyskipped' && !f) f = i + 1;
    else if (v === 'verifyskippedby' && !b) b = i + 1;
    else if (v === 'verifyskipreason' && !r) r = i + 1;
  });
  return { f: f, b: b, r: r };
}
// {invoice: {at, by}} — 2차 검증 통과 처리된 오더(컬럼이 아직 없으면 빈 객체). 한 번의 실행 안에서는 한 번만 읽음.
let __SKIP_MEMO = null;
function buildVerifySkipMap_() {
  if (__SKIP_MEMO) return __SKIP_MEMO;
  const map = {};
  try {
    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const iInv = hdr[norm('Invoice')];
    const iF = hdr[norm('VerifySkipped')];
    const iB = hdr[norm('VerifySkippedBy')];
    const lastRow = sh.getLastRow();
    if (iInv && iF && lastRow >= 2) {
      const invVals = _jobsCol_(sh, iInv, lastRow - 1);
      const fVals = _jobsCol_(sh, iF, lastRow - 1);
      const bVals = iB ? _jobsCol_(sh, iB, lastRow - 1) : null;
      for (let i = 0; i < invVals.length; i++) {
        const inv = String(invVals[i][0] || '').trim();
        if (!inv || !fVals[i][0]) continue;
        map[inv] = { at: String(fVals[i][0]), by: bVals ? String(bVals[i][0] || '') : '' };
      }
    }
  } catch (e) { /* best-effort — 실패하면 "통과 없음"으로 취급(안전한 쪽) */ }
  __SKIP_MEMO = map;
  return map;
}
function setVerifySkip(data) {
  try {
    __SKIP_MEMO = null;
    const invoice = String((data && data.invoice) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };
    const skip = !!(data && data.skip);
    const by = String((data && data.by) || '').trim();
    const reason = String((data && data.reason) || '').trim().replace(/\s+/g, ' ').slice(0, 200);
    if (skip && !by) return { ok: false, error: 'name required' };
    if (skip && reason.length < 3) return { ok: false, error: 'reason required' };

    const sh = SHEET_();
    let ctx = _readJobRowFast_(sh, invoice);
    if (ctx.error) return { ok: false, error: ctx.error };
    let cols = _verifySkipCols_(ctx.headers);

    let iManual = 0;
    ctx.headers.forEach(function (h, i) { if (!iManual && String(h).trim().toLowerCase() === 'packingmovedmanual') iManual = i + 1; });
    const manualOn = !!(iManual && ctx.rowVals[iManual - 1]);
    const alreadySkipped = !!(cols.f && ctx.rowVals[cols.f - 1]);
    if (skip) {
      const st0 = _packStateForInvoice_(invoice, manualOn, false);
      if (!st0.mp) return { ok: false, error: 'Mark as Moved to Packing first' };
      if (st0.stage === 'verified' && !alreadySkipped) {
        return { ok: true, unchanged: true, skip: false, movedToPacking: true, packStage: 'verified' }; // 이미 정상 검증됨 — 통과 처리 불필요(컬럼도 만들지 않음)
      }
    } else if (!alreadySkipped) {
      const st1 = _packStateForInvoice_(invoice, manualOn, false);
      return { ok: true, unchanged: true, skip: false, movedToPacking: st1.mp, packStage: st1.stage }; // 되돌릴 통과 기록이 없음
    }

    // 실제로 써야 할 때만 컬럼을 만듦(시트가 용량 한계에 가까우므로 불필요한 컬럼 추가 방지)
    if (!cols.f || !cols.b || !cols.r) {
      const lk0 = _docLock_();
      lk0.waitLock(15000);
      try { ensureVerifySkipCol_(sh); }
      catch (eCol) {
        return { ok: false, error: 'Could not add the record columns (the spreadsheet may be at its size limit). Ask the administrator to add these 3 headers at the end of the Jobs sheet: VerifySkipped, VerifySkippedBy, VerifySkipReason' };
      }
      finally { lk0.releaseLock(); }
      ctx = _readJobRowFast_(sh, invoice);
      if (ctx.error) return { ok: false, error: ctx.error };
      cols = _verifySkipCols_(ctx.headers);
    }
    if (!cols.f || !cols.b || !cols.r) return { ok: false, error: 'VerifySkip columns unavailable (server setup)' };

    const skippedAt = skip ? nowLocal_() : '';
    const lock = _docLock_();
    lock.waitLock(15000);
    try {
      _writeRowCells_(sh, ctx.row, [
        { col: cols.f, value: skippedAt, text: true },
        { col: cols.b, value: skip ? by : '', text: true },     // 글자 그대로 저장(=, + 로 시작해도 수식으로 해석되지 않게)
        { col: cols.r, value: skip ? reason : '', text: true }
      ]);
    } finally {
      lock.releaseLock();
    }
    __SKIP_MEMO = null;
    bumpVersionLite_();
    const st = _packStateForInvoice_(invoice, manualOn, skip);
    try { invalidateSalesInvoiceDetailMirror_(invoice); } catch (eInv) { /* best-effort */ }
    return { ok: true, skip: skip, movedToPacking: st.mp, packStage: st.stage, skippedAt: skippedAt, skippedBy: skip ? by : '', skippedReason: skip ? reason : '' };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function _packStateForInvoice_(invoice, manualOn, skipOn) {
  let mp = false, stage = 'none';
  try {
    const bc = bcustSheetSafe_();
    const last = bc.getLastRow();
    if (last >= 2) {
      const rows = bc.getRange(2, 2, last - 1, 12).getValues(); // B~M (idx0=B 인보이스, 9=K, 10=L, 11=M)
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0] || '').trim() !== invoice) continue; // 마지막(최신) 일치 행이 최종 — 기존 맵과 동일
        mp = !!rows[i][10];
        stage = rows[i][11] ? 'verified' : (rows[i][10] ? 'taken' : (rows[i][9] ? 'moved' : 'none'));
      }
    }
  } catch (e) { /* best-effort — 실패 시 수동 표시만 반영 */ }
  if (manualOn) {
    mp = true;
    if (stage !== 'verified') stage = 'taken';
  }
  // ★ 2026-10-23 긴급 수정 — sales.html 목록/상세는 "디멘션이 저장된 오더"를 Moved to Packing(taken)으로 표시하는데
  //   (getSalesOverview의 packStage), 이 함수는 BatchCustomers/수동표시만 봐서 같은 오더를 "이동 안 됨"으로 판정했음.
  //   그래서 화면엔 Moved인데 ⏭ Skip 2nd verification이 "Mark as Moved to Packing first"로 거절되던 불일치. 화면과 동일 기준으로 통일.
  if (!mp && _invoiceHasDims_(invoice)) {
    mp = true;
    if (stage === 'none' || stage === 'moved') stage = 'taken';
  }
  if (skipOn) { mp = true; stage = 'verified'; } // ★ 2026-10-09 — 2차 검증 통과 처리됨
  return { mp: mp, stage: stage };
}

// ★ 2026-10-23 — 디멘션이 저장된 오더인지(대표/연결 오더 포함). 화면(getSalesOverview)과 같은 buildDimsExistsMap_ 기준. 실패하면 false(안전).
function _invoiceHasDims_(invoice) {
  try { const d = buildDimsExistsMap_()[String(invoice || '').trim()]; return !!(d && d.count > 0); } catch (e) { return false; }
}
// ★ 2026-10-23 — 단독 오더의 "패킹존 이동"이 BatchCustomers(L)가 아니라 영업 화면 쪽 신호(수동 표시 또는 디멘션 저장)로만 기록된 경우를 인정.
function _movedBySalesSignals_(invoice) {
  try {
    const sh = SHEET_();
    const ctx = _readJobRowFast_(sh, invoice);
    if (ctx && !ctx.error) {
      let iManual = 0;
      ctx.headers.forEach(function (h, i) { if (!iManual && String(h).trim().toLowerCase() === 'packingmovedmanual') iManual = i + 1; });
      if (iManual && ctx.rowVals[iManual - 1]) return true;
    }
  } catch (e) { /* 아래 디멘션 확인으로 */ }
  return _invoiceHasDims_(invoice);
}

/* ★ 2026-08-06 긴급 신규 — 일회성 복구 함수. 자동보관 규칙이 "검수 다음날
 * 무조건 삭제"였던 예전 버그 때문에, 규칙을 고치기 전에 이미 잘못 archived=TRUE
 * 처리된 주문들이 있음(디멘션 저장 전이거나 영업일 2일이 아직 안 지났는데도
 * 삭제된 것들). 지금 archived=TRUE인 행 전부를 "새 규칙"으로 다시 판정해서,
 * 새 규칙으로는 아직 보관 대상이 아닌 것들을 원상복구(archived 비움)함.
 * Apps Script 에디터에서 딱 한 번 실행하면 됨 — 실행 후 다시 실행해도 안전함
 * (이미 정상인 것들은 그대로 둠, 새 규칙으로 정말 보관 대상인 것만 그대로 유지).
 * ============================================================ */
function repairPrematurelyArchivedJobs() {
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const norm = normalizeHeaderName_;
  const lastRow = sh.getLastRow();
  if (lastRow < 2) { Logger.log('Jobs 시트에 데이터 없음'); return { ok: true, restored: 0 }; }

  const iInv = hdr[norm('Invoice')];
  const iArch = hdr[norm('archived')];
  const iArchAt = hdr[norm('archivedAt')];
  const iTruck = hdr[norm('Trucking')];
  const iInsp = hdr[norm('Inspection')];
  const iInspEnd = hdr[norm('Insp. End')];
  const iEndISO = hdr[norm('EndAtISO')];

  const dimsMap = buildDimsExistsMap_(); // BatchPicking.gs에 정의된 함수 재사용

  function needsDims(trucking) { const t = String(trucking || '').toUpperCase(); return t === 'TRUCKING' || t === 'TK' || t === 'UPS'; }
  function businessDaysSince(dateStr) {
    if (!dateStr) return -1;
    const s = String(dateStr).slice(0, 10);
    const trigger = new Date(s + 'T00:00:00');
    if (isNaN(trigger.getTime())) return -1;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let count = 0;
    const d = new Date(trigger.getTime());
    while (d.getTime() < today.getTime()) {
      d.setDate(d.getDate() + 1);
      const dow = d.getDay();
      if (dow !== 0 && dow !== 6) count++;
    }
    return count;
  }
  function isInspected(insp) { const v = String(insp || '').trim(); return v.indexOf('PASS') >= 0 || v.indexOf('ISSUES') >= 0; }
  function toDateStr(v) {
    if (!v) return '';
    if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v)) return fmtDate_(v, scriptTz_(), 'yyyy-MM-dd');
    return String(v).slice(0, 10);
  }

  const lastCol = sh.getLastColumn();
  const rows = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();
  let restored = 0;
  const restoredInvoices = [];

  rows.forEach((r, i) => {
    const archVal = String(r[iArch - 1] || '').trim().toLowerCase();
    const isArchived = archVal === 'true' || archVal === '1' || archVal === 'y' || archVal === 'yes';
    if (!isArchived) return;

    const invoice = String(r[iInv - 1] || '').trim();
    if (!invoice) return;
    const trucking = r[iTruck - 1];
    const insp = r[iInsp - 1];
    if (!isInspected(insp)) return; // 검수 안 된 게 archived면 애초에 이상 케이스라 손대지 않음

    // ★ 2026-08-06 긴급 수정 — Dimensions 시트는 입력 2일 후 자동삭제되는 별도
    //   정리 기능이 있어서, 몇 주 전에 정상적으로 디멘션 입력하고 정상 보관된
    //   "오래된" 주문은 지금 시점엔 Dimensions 시트에 기록이 이미 자연스럽게
    //   없음 — 이걸 "디멘션 미입력"으로 오판해서 몇 달치 주문을 통째로 복구
    //   시켜버리는 사고가 실제로 발생했음(1,905건). 그래서 이 복구 함수는
    //   "검수완료일이 최근 N일 이내인 것"만 대상으로 하도록 안전장치를 추가함 —
    //   그보다 오래된 건 애초에 디멘션 기록 유무를 신뢰할 수 없으므로 손대지 않음.
    const RECENT_GUARD_DAYS = 4;
    const inspTrigger = toDateStr(r[iInspEnd - 1]) || toDateStr(r[iEndISO - 1]);
    if (!inspTrigger) return; // 검수완료일을 못 찾으면 안전하게 건드리지 않음
    const inspAgeMs = new Date() - new Date(inspTrigger + 'T00:00:00');
    if (inspAgeMs > RECENT_GUARD_DAYS * 86400000) return; // 최근이 아니면 절대 손대지 않음

    let eligible;
    if (needsDims(trucking)) {
      const dims = dimsMap[invoice];
      if (!dims || !dims.count) eligible = false; // 디멘션 저장 전 — 절대 보관 대상 아님
      else eligible = businessDaysSince(dims.enteredAt) >= 2;
    } else {
      const trigger = toDateStr(r[iInspEnd - 1]) || toDateStr(r[iEndISO - 1]);
      eligible = businessDaysSince(trigger) >= 2;
    }

    if (!eligible) {
      sh.getRange(i + 2, iArch).setValue('');
      if (iArchAt) sh.getRange(i + 2, iArchAt).setValue('');
      restored++;
      restoredInvoices.push(invoice);
    }
  });

  if (restored > 0) bumpVersion_();
  Logger.log('=== 복구 결과 ===');
  Logger.log('복구된(보관 해제된) 주문: ' + restored + '건');
  Logger.log(JSON.stringify(restoredInvoices, null, 2));
  return { ok: true, restored: restored, invoices: restoredInvoices };
}

/* ★★★ 2026-08-06 긴급 신규 — 되돌리기(사고 수습) 함수 ★★★
 * repairPrematurelyArchivedJobs()의 버그로 인해 몇 달치 오래된 주문
 * 1,905건이 실수로 "보관 해제(복구)"되어버린 사고를 바로잡음.
 * 지금 archived=FALSE(안 보관됨) 상태인 주문 중, 검수완료일이 오늘로부터
 * RECENT_KEEP_DAYS(4일)보다 오래된 것들은 전부 다시 archived=TRUE로 되돌림.
 * 최근 것(진짜 필요해서 복구해야 했던 것들)은 그대로 안 건드리고 남겨둠.
 * Apps Script 에디터에서 지금 바로 한 번 실행하면 됨.
 * ============================================================ */
function undoOverRestoredJobs() {
  const RECENT_KEEP_DAYS = 4; // 이 안쪽(최근)은 그대로 두고, 이보다 오래된 것만 다시 보관 처리

  const sh = SHEET_();
  const hdr = headerMapCached_();
  const norm = normalizeHeaderName_;
  const lastRow = sh.getLastRow();
  if (lastRow < 2) { Logger.log('Jobs 시트에 데이터 없음'); return { ok: true, reArchived: 0 }; }

  const iInv = hdr[norm('Invoice')];
  const iArch = hdr[norm('archived')];
  const iArchAt = hdr[norm('archivedAt')];
  const iInsp = hdr[norm('Inspection')];
  const iInspEnd = hdr[norm('Insp. End')];
  const iEndISO = hdr[norm('EndAtISO')];

  function isInspected(insp) { const v = String(insp || '').trim(); return v.indexOf('PASS') >= 0 || v.indexOf('ISSUES') >= 0; }
  function toDateStr(v) {
    if (!v) return '';
    if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v)) return fmtDate_(v, scriptTz_(), 'yyyy-MM-dd');
    return String(v).slice(0, 10);
  }

  const lastCol = sh.getLastColumn();
  const rows = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();
  let reArchived = 0;
  const list = [];
  const cutoffMs = RECENT_KEEP_DAYS * 86400000;
  const nowMs = new Date().getTime();

  rows.forEach((r, i) => {
    const archVal = String(r[iArch - 1] || '').trim().toLowerCase();
    const isArchived = archVal === 'true' || archVal === '1' || archVal === 'y' || archVal === 'yes';
    if (isArchived) return; // 이미 보관중이면 손대지 않음(정상)

    const insp = r[iInsp - 1];
    if (!isInspected(insp)) return; // 검수 안 된 활성 주문은 원래 안 보관 대상이므로 안 건드림

    const trigger = toDateStr(r[iInspEnd - 1]) || toDateStr(r[iEndISO - 1]);
    if (!trigger) return; // 날짜를 못 찾으면 안전하게 건드리지 않음

    const ageMs = nowMs - new Date(trigger + 'T00:00:00').getTime();
    if (ageMs > cutoffMs) {
      // 오래된 주문인데 지금 보관 안 된 상태 = 잘못 복구된 것 → 다시 보관 처리
      sh.getRange(i + 2, iArch).setValue('TRUE');
      if (iArchAt) sh.getRange(i + 2, iArchAt).setValue(nowLocal_());
      reArchived++;
      list.push(String(r[iInv - 1] || ''));
    }
  });

  if (reArchived > 0) bumpVersion_();
  Logger.log('=== 되돌리기 결과 ===');
  Logger.log('다시 보관 처리된 주문(오래된 것들, 원상복구): ' + reArchived + '건');
  Logger.log('최근 ' + RECENT_KEEP_DAYS + '일 이내 주문은 그대로 유지됨(정상)');
  return { ok: true, reArchived: reArchived, sample: list.slice(0, 100) };
}


function applyInvoiceTextFormat_(sh, lastRow) { if (lastRow < 2) return; sh.getRange(2, 1, lastRow - 1, 1).setNumberFormat('@'); }

function nowLocal_() {
  const tz = scriptTz_();
  return fmtDate_(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
}

/* ★ 2026-10-02 긴급 수정(현장 버그 리포트) — "Confirmed by David · Fri Oct 02
 * 2026 21:07:56 GMT-0700 (Pacific Daylight Time)"처럼 화면에 지나치게 긴
 * 날짜가 뜨는 사고. 원인: setValue()에 'yyyy-MM-dd HH:mm:ss' 문자열을 썼는데
 * 구글시트가 "날짜처럼 생긴 문자열"을 자동으로 실제 Date 셀로 바꿔버림 → 나중에
 * getValue()가 Date 객체를 돌려주고, 그걸 String()으로 감싸면 JS의 기본
 * Date.toString() 형식(요일/월 이름/타임존까지 포함한 긴 영문)이 그대로 찍힘.
 * 짧고 사람이 읽기 좋은 "MM/dd h:mm a" 형식으로 통일해서 반환하는 공용 함수 —
 * 값이 Date 객체든 문자열이든 전부 안전하게 처리함(기존에 이미 Date로 굳어진
 * 셀도 이 함수를 거치면 올바르게 표시됨 — 데이터 이전 작업 불필요). */
function fmtShortTs_(v) {
  try {
    if (!v) return '';
    let d = null;
    if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v)) {
      d = v;
    } else {
      const s = String(v).trim();
      if (!s) return '';
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
      if (m) {
        d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
      } else {
        const parsed = new Date(s);
        if (!isNaN(parsed)) d = parsed;
      }
    }
    if (!d || isNaN(d.getTime())) return String(v);
    return fmtDate_(d, scriptTz_(), 'MM/dd h:mm a');
  } catch (e) {
    return String(v || '');
  }
}

function toLocalDateTimeString_(v) {
  const d = toDate_(v);
  if (!d) return '';
  const tz = scriptTz_();
  return fmtDate_(d, tz, 'yyyy-MM-dd HH:mm:ss');
}

function enforceTextFormat_() {
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const startCol = hdr[normalizeHeaderName_('Start Time')] || hdr[normalizeHeaderName_('Start')];
  const endCol = hdr[normalizeHeaderName_('End Time')] || hdr[normalizeHeaderName_('End')];
  if (startCol) sh.getRange(2, startCol, Math.max(0, sh.getLastRow() - 1), 1).setNumberFormat('@');
  if (endCol) sh.getRange(2, endCol, Math.max(0, sh.getLastRow() - 1), 1).setNumberFormat('@');
}

function resetTimeColumnsToTextOnce_() {
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const tz = scriptTz_();
  const norm = normalizeHeaderName_;

  const startCol = hdr[norm('Start Time')] || hdr[norm('Start')];
  const endCol = hdr[norm('End Time')] || hdr[norm('End')];
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return;

  const toHH = (v) => {
    if (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v)) {
      const m = v.match(/^(\d{1,2}):(\d{2})$/);
      return ('0' + m[1]).slice(-2) + ':' + m[2];
    }
    if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v)) {
      return fmtDate_(v, tz, 'HH:mm');
    }
    const s = String(v || '');
    const m = s.match(/(\d{1,2}):(\d{2})/);
    return m ? (('0' + m[1]).slice(-2) + ':' + m[2]) : '';
  };

  if (startCol) {
    const r = sh.getRange(2, startCol, lastRow - 1, 1);
    const vv = r.getValues().map(row => [toHH(row[0])]);
    r.setNumberFormat('@');
    r.setValues(vv);
  }
  if (endCol) {
    const r = sh.getRange(2, endCol, lastRow - 1, 1);
    const vv = r.getValues().map(row => [toHH(row[0])]);
    r.setNumberFormat('@');
    r.setValues(vv);
  }
}

/* ★★★ 업무 시간 계산 ★★★ */
function calcWorkHours(startISO, endISO) {
  if (!startISO || !endISO) return 0;

  const parseAny = (iso) => {
    const s = String(iso).trim();
    const m = s.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
    if (m && !s.endsWith('Z') && s.indexOf('+') < 0) {
      return new Date(+m[1], +m[2]-1, +m[3], +m[4], +m[5], +m[6]);
    }
    return new Date(s);
  };

  const start = parseAny(startISO);
  const end   = parseAny(endISO);
  if (isNaN(start) || isNaN(end) || end <= start) return 0;

  const SEGMENTS = [
    { startH: 8, startM: 30, endH: 12, endM: 0 },
    { startH: 13, startM: 0, endH: 17, endM: 30 }
  ];

  let totalMs = 0;
  let currentDay = new Date(start);
  currentDay.setHours(0, 0, 0, 0);
  const endDay = new Date(end);
  endDay.setHours(0, 0, 0, 0);

  let safety = 0;
  while (currentDay <= endDay && safety < 60) {
    safety++;
    // ★ 2026-09-18 세션B 신규 — 예전엔 토·일과 공휴일도 전부 포함해서 계산하고 있었음
    //   (sk-worker의 calcWorkingMins에서 발견된 것과 완전히 동일한 유형의 버그).
    //   이 값은 Jobs 시트의 Processing Minutes 컬럼에 실제로 저장되므로, sk-worker의
    //   화면표시용 버그보다 영향 범위가 큼. 아래 isHoliday_()는 이미 이 파일에 있는
    //   11개 공휴일 판정 함수(jobArchiveCheck_ 등이 쓰는 것과 동일)를 그대로 재사용 —
    //   BatchPicking.gs의 calcWorkMinutes_와 결과가 항상 일치하도록 통일.
    const dow = currentDay.getDay();
    if (dow !== 0 && dow !== 6 && !isHoliday_(currentDay)) {
      for (const seg of SEGMENTS) {
        const segStart = new Date(currentDay);
        segStart.setHours(seg.startH, seg.startM, 0, 0);
        const segEnd = new Date(currentDay);
        segEnd.setHours(seg.endH, seg.endM, 0, 0);
        const overlapStart = start > segStart ? start : segStart;
        const overlapEnd = end < segEnd ? end : segEnd;
        if (overlapEnd > overlapStart) {
          totalMs += overlapEnd - overlapStart;
        }
      }
    }
    currentDay.setDate(currentDay.getDate() + 1);
  }

  return Math.round((totalMs / 3600000) * 10) / 10;
}

function fixISOTimesToLocal_() {
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const norm = normalizeHeaderName_;
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return;

  const cStartISO = hdr[norm('StartAtISO')];
  const cEndISO   = hdr[norm('EndAtISO')];
  const tz = scriptTz_();

  const lastCol = sh.getLastColumn();
  const rows = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();

  rows.forEach((row, i) => {
    let changed = false;

    [cStartISO, cEndISO].forEach(col => {
      if (!col) return;
      const val = row[col - 1];
      if (!val) return;
      const s = String(val).trim();

      if (s.endsWith('Z') || s.endsWith('.000Z')) {
        const d = new Date(s);
        if (!isNaN(d)) {
          const local = fmtDate_(d, tz, "yyyy-MM-dd'T'HH:mm:ss");
          row[col - 1] = local;
          changed = true;
          Logger.log(`Row ${i+2} col ${col}: ${s} → ${local}`);
        }
      }
    });

    if (changed) {
      sh.getRange(i + 2, 1, 1, lastCol).setValues([row]);
    }
  });

  Logger.log('✅ 완료');
}

function fixISOColumnFormat() {
  const sh = SHEET_();
  const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  hdr.forEach(function(h, i) {
    const name = String(h).trim().toLowerCase().replace(/\s/g, '');
    if (name === 'startatiso' || name === 'endatiso') {
      sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1)
        .setNumberFormat('@STRING@');
      Logger.log('✅ 텍스트 포맷 설정: 컬럼 ' + (i + 1));
    }
  });
}

function deleteJob_(invoice) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Jobs') || ss.getSheets()[0];
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const archivedAtCol = headers.indexOf('archivedAt');
  const archivedCol   = headers.indexOf('archived');

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === String(invoice).trim()) {
      const now = new Date();
      if (archivedAtCol >= 0) sheet.getRange(i+1, archivedAtCol+1).setValue(now);
      if (archivedCol   >= 0) sheet.getRange(i+1, archivedCol+1).setValue(true);
      break;
    }
  }
  // ★ 2026-10-19 버그 수정(삭제 직후 새로고침하면 삭제한 인보이스가 다시 보였다가 30초쯤 뒤 사라지던 현상) —
  //   upsertJob/setArchived_ 등 다른 쓰기는 끝에 bumpVersion_()을 불러 listJobs 8초 캐시·메모해 둔 Jobs 블록·버전을
  //   즉시 무효화하는데, 이 함수만 빠져 있었음. 그래서 삭제 직후의 listJobs/미러가 삭제 전 데이터를 그대로 돌려줬음.
  try { SpreadsheetApp.flush(); } catch (eFl) {}
  try { bumpVersion_(); } catch (eBv) {}
}

function utcToLocalISO_(isoStr) {
  if (!isoStr) return isoStr;
  const s = String(isoStr).trim();
  if (!s.endsWith('Z') && !s.includes('.000Z') && !s.includes('+00')) return s;
  try {
    const d = new Date(s);
    if (isNaN(d)) return s;
    const tz = scriptTz_();
    return fmtDate_(d, tz, "yyyy-MM-dd'T'HH:mm:ss");
  } catch(e) { return s; }
}

/* =====================================================
 * Processing Minutes 자동 보완
 * ===================================================== */
function fillMissingProcessingMinutes() {
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const norm = normalizeHeaderName_;

  const cStartISO = hdr[norm('StartAtISO')];
  const cEndISO   = hdr[norm('EndAtISO')];
  const cProcMin  = hdr[norm('Processing Minutes')];

  if (!cStartISO || !cEndISO || !cProcMin) {
    Logger.log('❌ 컬럼 못 찾음: ' + JSON.stringify({cStartISO, cEndISO, cProcMin}));
    return;
  }

  const lastRow = sh.getLastRow();
  if (lastRow < 2) return;

  const rows = sh.getRange(2, 1, lastRow - 1, sh.getLastColumn()).getValues();
  var fixedCount = 0;

  rows.forEach(function(row, i) {
    var startVal = row[cStartISO - 1];
    var endVal   = row[cEndISO   - 1];
    var procMin  = row[cProcMin  - 1];

    var isEmpty = (!procMin && procMin !== 0) || procMin === 0 || procMin === '';
    if (!isEmpty) return;
    if (!startVal || !endVal) return;

    var startISO = (startVal instanceof Date)
      ? fmtDate_(startVal, scriptTz_(), "yyyy-MM-dd'T'HH:mm:ss")
      : String(startVal).trim();
    var endISO = (endVal instanceof Date)
      ? fmtDate_(endVal, scriptTz_(), "yyyy-MM-dd'T'HH:mm:ss")
      : String(endVal).trim();

    if (!startISO || !endISO) return;

    var hours = calcWorkHours(startISO, endISO);
    var minutes = Math.round(hours * 60);

    if (minutes === 0) {
      var startMs = new Date(startISO).getTime();
      var endMs   = new Date(endISO).getTime();
      if (endMs > startMs) {
        minutes = Math.round((endMs - startMs) / 60000);
        if (minutes < 1) minutes = 1;
      }
    }

    if (minutes > 0) {
      sh.getRange(2 + i, cProcMin).setValue(minutes);
      fixedCount++;
      Logger.log('Row ' + (2+i) + ': ' + minutes + '분');
    }
  });

  Logger.log('✅ 완료: ' + fixedCount + '개 행 Processing Minutes 자동 채우기');

  if (fixedCount > 0) {
    SpreadsheetApp.getActiveSpreadsheet().toast(
      fixedCount + '개 행의 Processing Minutes가 자동으로 채워졌습니다.',
      '✅ 자동 업데이트',
      5
    );
  }
}

// ★ 2026-09-28 신규(속도 개선, 사장님 신고: "슬롯 처음 클릭하면 30~60초, 그 다음엔
//   2~3초") — 진단 로그로 원인을 확인함: 실제 계산 시간(_buildBatchAggregates_ 등)은
//   캐시 히트든 미스든 항상 1초 미만이었는데, "클라이언트 왕복" 시간은 최대 60초까지
//   나왔음 — 즉 느려진 건 "계산"이 아니라 "시작"이었음.
//   원인: Apps Script Web App(doGet, board.html/batch.html이 fetch()로 두드리는
//   그 URL)은 한동안 요청이 없으면 컨테이너가 내려가고, 다음 요청이 올 때 이
//   프로젝트 전체(Code.gs+BatchPicking.gs 등 합쳐서 수십만 자)를 처음부터 다시
//   불러오고 파싱하는 "콜드 스타트"가 일어남 — 이게 바로 "처음 한 번만 오래 걸리고
//   그 다음엔 빨라진다"는 증상과 정확히 일치함.
//   이미 1분마다 도는 syncToFirestore 트리거가 있지만, 그건 "트리거 실행 경로"만
//   따뜻하게 유지할 뿐 board.html/batch.html이 실제로 두드리는 "Web App 요청 경로"는
//   완전히 별개라 계속 식어 있었음. 그래서 이 Web App 자기 자신의 URL을 5분마다
//   가볍게 한 번씩 두드려서(op=ping — 시트도 안 읽고 계산도 없이 즉시 응답) 그
//   요청 경로를 계속 따뜻하게 유지하는 전용 트리거를 새로 추가함.
function pingSelfToStayWarm_() {
  try {
    const url = ScriptApp.getService().getUrl();
    if (!url) return;
    UrlFetchApp.fetch(url + '?op=ping&_warm=1&_ts=' + Date.now(), { muteHttpExceptions: true });
  } catch (e) {
    // 예열 실패는 그냥 다음 5분 주기에 다시 시도하면 되므로 조용히 넘어감(치명적이지 않음)
    Logger.log('pingSelfToStayWarm_ 실패(무시 가능): ' + String(e && e.message || e));
  }
}

// ★ 이 함수를 Apps Script 편집기에서 딱 한 번만 수동으로 실행(▶ 버튼)하면 설치됨.
//   (setupFillTrigger 등 기존 트리거들과 완전히 동일한 설치 방식)
function setupKeepWarmTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'pingSelfToStayWarm_') {
      ScriptApp.deleteTrigger(t);
    }
  });

  ScriptApp.newTrigger('pingSelfToStayWarm_')
    .timeBased()
    .everyMinutes(5)
    .create();

  Logger.log('✅ Web App 예열(warm-up) 트리거 설정 완료 — 5분마다 자동으로 깨워둠');
  SpreadsheetApp.getActiveSpreadsheet().toast(
    '5분마다 Web App을 미리 깨워둬서, 오랜만에 슬롯을 클릭했을 때 첫 로딩이 느린 문제를 줄입니다.',
    '✅ 예열 트리거 설정 완료',
    5
  );
}

function setupFillTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'fillMissingProcessingMinutes') {
      ScriptApp.deleteTrigger(t);
    }
  });

  ScriptApp.newTrigger('fillMissingProcessingMinutes')
    .timeBased()
    .everyMinutes(10)
    .create();

  Logger.log('✅ 트리거 설정 완료 - 10분마다 자동 실행');
  SpreadsheetApp.getActiveSpreadsheet().toast(
    '10분마다 Processing Minutes를 자동으로 채웁니다.',
    '✅ 트리거 설정 완료',
    5
  );
}

function removeFillTrigger() {
  var count = 0;
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'fillMissingProcessingMinutes') {
      ScriptApp.deleteTrigger(t);
      count++;
    }
  });
  Logger.log('트리거 ' + count + '개 제거됨');
}

function debugProcessingMinutes() {
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const norm = normalizeHeaderName_;

  const cStartISO = hdr[norm('StartAtISO')];
  const cEndISO   = hdr[norm('EndAtISO')];
  const cProcMin  = hdr[norm('Processing Minutes')];

  Logger.log('StartAtISO 열: ' + cStartISO);
  Logger.log('EndAtISO 열: ' + cEndISO);
  Logger.log('Processing Minutes 열: ' + cProcMin);

  const rows = sh.getRange(2, 1, Math.min(10, sh.getLastRow()-1), sh.getLastColumn()).getValues();
  rows.forEach(function(row, i) {
    Logger.log('Row ' + (i+2) +
      ' | start: [' + row[cStartISO-1] + '] (' + typeof row[cStartISO-1] + ')' +
      ' | end: [' + row[cEndISO-1] + '] (' + typeof row[cEndISO-1] + ')' +
      ' | procMin: [' + row[cProcMin-1] + '] (' + typeof row[cProcMin-1] + ')');
  });
}

function scanEmptyProcMin() {
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const norm = normalizeHeaderName_;

  const cStartISO = hdr[norm('StartAtISO')];
  const cEndISO   = hdr[norm('EndAtISO')];
  const cProcMin  = hdr[norm('Processing Minutes')];
  const cInv      = hdr[norm('Invoice')];

  const lastRow = sh.getLastRow();
  const rows = sh.getRange(2, 1, lastRow - 1, sh.getLastColumn()).getValues();

  var found = 0;
  rows.forEach(function(row, i) {
    var procMin  = row[cProcMin - 1];
    var startVal = row[cStartISO - 1];
    var endVal   = row[cEndISO - 1];
    var invoice  = row[cInv - 1];

    var isEmpty = (procMin === '' || procMin === null || procMin === undefined);

    if (isEmpty && startVal && endVal) {
      found++;
      var startISO = (startVal instanceof Date)
        ? fmtDate_(startVal, scriptTz_(), "yyyy-MM-dd'T'HH:mm:ss")
        : String(startVal);
      var endISO = (endVal instanceof Date)
        ? fmtDate_(endVal, scriptTz_(), "yyyy-MM-dd'T'HH:mm:ss")
        : String(endVal);
      var hours = calcWorkHours(startISO, endISO);
      Logger.log('Row '+(i+2)+' | '+invoice+' | '+startISO+' ~ '+endISO+' | hours='+hours+' | minutes='+Math.round(hours*60));
    }
  });
  Logger.log('총 빈칸+ISO있는 행: ' + found + '개');
}

function onEdit(e) {
  try {
    var sheet = e.range.getSheet();
    var row   = e.range.getRow();
    var col   = e.range.getColumn();

    // ★ 2026-11-24 v54 — sales 화면에 쓰이는 시트(Jobs·BatchCustomers·Dimensions·DimLinks)를 사람이 고치면
    //   저장본을 즉시 무효로 하고 sales 사본에 '사람 수정' 표시 → 다음 1분 주기에 바로 다시 계산(예전: 최대 2.5분).
    //   제목 줄 수정도 포함. 처리는 FirestoreSync v8w salesOnHumanEdit_(없으면 아래 v47 동작만).
    try { if (sheet.getName() === JOBS_SHEET) _jobsRowVerBump_(); } catch (eRv) { /* 무시 */ } // ★ v55 — Jobs 손수정 → 줄 구조 번호 변경(새 인보이스 빠른 저장이 낡은 목록을 믿지 않게)
    try { if (typeof salesOnHumanEdit_ === 'function') salesOnHumanEdit_(sheet.getName(), row, col); } catch (eSh) { /* 무시 */ }
    if (row <= 1) return;
    // ★ 2026-11-13 v47 — 사람이 Jobs 시트를 직접 고치면(onEdit 은 사람의 편집에만 옴) 데이터 버전을 바꿔
    //   목록(listJobs)·매출 요약·sales 캐시가 바로 새로 읽게 함(v46·v47 에서 캐시를 길게 쓰므로 보완).
    try { if (sheet.getName() === JOBS_SHEET && typeof salesOnHumanEdit_ !== 'function') bumpVersionLite_(); } catch (eBv) { /* 무시 */ }

    // ★ 2026-11-24 v54 — 아래 시간→ISO 자동 변환은 Jobs 시트 전용(10·11열 = Start/End Time).
    //   예전엔 시트 확인이 없어 BatchCustomers 를 손으로 고쳐도(10열 Cleared·11열 MovedToPacking) 12·13열(TakenOut·PackVerified)을
    //   지우거나 시각을 써넣는 사고가 날 수 있었음(독립 검토에서 발견). Jobs 시트 동작은 예전과 같음.
    if (sheet.getName() !== JOBS_SHEET) return;
    var isStartTime = (col === 10);
    var isEndTime   = (col === 11);
    if (!isStartTime && !isEndTime) return;

    var timeValue = e.range.getValue();

    if (timeValue === '' || timeValue === null) {
      if (isStartTime) sheet.getRange(row, 12).setValue('');
      if (isEndTime)   sheet.getRange(row, 13).setValue('');
      return;
    }

    var shipDateCell = sheet.getRange(row, 3).getValue();
    var baseDate;
    if (shipDateCell && shipDateCell !== '') {
      baseDate = new Date(shipDateCell);
      if (isNaN(baseDate.getTime())) baseDate = new Date();
    } else {
      baseDate = new Date();
    }

    var hours, minutes;
    if (timeValue instanceof Date) {
      hours   = timeValue.getHours();
      minutes = timeValue.getMinutes();
    } else {
      var timeStr = String(timeValue).trim();
      var parts   = timeStr.split(':');
      if (parts.length < 2) return;
      hours   = parseInt(parts[0], 10);
      minutes = parseInt(parts[1], 10);
      if (isNaN(hours) || isNaN(minutes)) return;
    }

    var y  = baseDate.getFullYear();
    var mo = String(baseDate.getMonth() + 1).padStart(2, '0');
    var d  = String(baseDate.getDate()).padStart(2, '0');
    var hh = String(hours).padStart(2, '0');
    var mm = String(minutes).padStart(2, '0');

    var isoString = y + '-' + mo + '-' + d + 'T' + hh + ':' + mm + ':00';

    if (isStartTime) {
      sheet.getRange(row, 12).setValue(isoString);
    } else {
      sheet.getRange(row, 13).setValue(isoString);
    }

  } catch(err) {
    console.error('onEdit AutoISO error:', err);
  }
}

/* =====================================================
 * ★ INSPECTION 기능
 * ===================================================== */
// ★ v40 — saveInspection 단계별 시간 표시(BatchPicking.gs의 _pmMark_ 재사용: 완료 버튼 저장 중일 때만 기록, 그 밖엔 아무 일 없음)
function _saveInspMark_(k) { try { if (typeof _pmMark_ === 'function') _pmMark_(k); } catch (e) { /* 무시 */ } }
function saveInspection(data) {
  try {
    var ss      = SpreadsheetApp.openById(SS_ID);
    var sheet   = ss.getSheetByName(JOBS_SHEET);
    var lastRow = sheet.getLastRow();
    var tz      = scriptTz_();

    function fmtTime(isoStr) {
      if (!isoStr) return fmtDate_(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
      try {
        return fmtDate_(new Date(isoStr), tz, 'yyyy-MM-dd HH:mm:ss');
      } catch(e) { return String(isoStr); }
    }

    // ★ 2026-11-10 속도 — 완료 버튼 검수 저장(_syncInspCore_)이 방금 Jobs 인보이스 열 전체를 읽어서 "정확히 1줄"임을 확인한 경우,
    //   그 줄 번호를 알려줌(__INSP_ROW_HINT_). 그 줄의 인보이스 칸을 1칸만 다시 읽어 같으면 열 전체(약 3천 줄)를 또 읽지 않음.
    //   칸이 다르거나(줄이 밀림) 힌트가 없으면 예전과 똑같이 열 전체에서 찾음. 웹 화면 요청(doPost)에서는 힌트가 생기지 않음.
    var invoiceCol = null;
    var targetRows = [];
    var _rh = (typeof __INSP_ROW_HINT_ !== 'undefined') ? __INSP_ROW_HINT_ : null;
    if (_rh && String(_rh.inv).trim() === String(data.invoice).trim() && Number(_rh.row) >= 2 && Number(_rh.row) <= lastRow) {
      try { if (String(sheet.getRange(Number(_rh.row), 1).getValue()).trim() === String(data.invoice).trim()) targetRows = [Number(_rh.row)]; } catch (eRh) { targetRows = []; }
    }
    if (!targetRows.length) {
      invoiceCol = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < invoiceCol.length; i++) {
        if (String(invoiceCol[i][0]).trim() === String(data.invoice).trim()) {
          targetRows.push(i + 2);
        }
      }
    }
    _saveInspMark_('s.find'); // ★ v40 측정(완료 버튼 저장 중일 때만 기록, 동작 동일)
    // ★ 2026-09-10 버그 수정(현장 발견) — 정확히 일치하는 인보이스가 없으면
    //   분할 주문(예: 원래 IN00473862 하나가 부분출고 등의 이유로 Jobs 시트에
    //   IN00473862_1, IN00473862_2 두 줄로 나뉘어 있는 경우)일 수 있음. 이런
    //   경우 총량피킹/단독오더 쪽은 분할 전의 "원래 인보이스 번호"만 알고
    //   있어서, 정확히 일치하는 행을 못 찾아 검수 결과가 Jobs 시트에 아예
    //   반영이 안 되는(=조용히 실패하는) 사고로 이어졌음. "인보이스_"로
    //   시작하는 행들을 찾아서 반영하되(아래 참고), 예전처럼 전부에 "똑같은
    //   내용"을 그대로 복사하지는 않음 — 그러면 이슈 건수가 분할 개수만큼
    //   부풀려 보여서(예: 78건이 _1/_2에 각각 찍혀 영업팀이 156건으로 착각)
    //   실제 출고/청구 판단에 혼동을 줄 수 있음(2026-09-10 현장 발견).
    var isSplitFallback = false;
    if (targetRows.length === 0 && invoiceCol) {
      var prefix = String(data.invoice).trim() + '_';
      for (var i = 0; i < invoiceCol.length; i++) {
        if (String(invoiceCol[i][0]).trim().indexOf(prefix) === 0) {
          targetRows.push(i + 2);
        }
      }
      if (targetRows.length > 0) isSplitFallback = true;
    }
    if (targetRows.length === 0) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: 'Invoice not found: ' + data.invoice })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    // ★ 2026-09-10 신규 — 분할 주문(_1, _2, ...) 여러 줄에 걸쳐 반영해야 하는
    //   경우, "대표(primary)" 한 줄에만 실제 검수결과(PASS/ISSUES + 상세내역)를
    //   쓰고, 나머지 줄에는 "🔗 대표인보이스" 라는 가벼운 참조 표시만 남김.
    //   대표는 분할번호(_뒤의 숫자)가 가장 작은 줄로 고정 — 항상 같은 줄이
    //   대표가 되도록 결정적으로 정함. 숫자를 못 뽑는 경우(형식이 다른 극히
    //   드문 케이스)엔 시트에 먼저 나오는 줄을 그대로 대표로 씀.
    var primaryRow = targetRows[0];
    var primaryInvoiceText = String(data.invoice).trim();
    if (isSplitFallback && targetRows.length > 1) {
      var rowsWithSuffix = targetRows.map(function(r){
        var invText = String(invoiceCol[r - 2][0]).trim();
        var m = invText.match(/_(\d+)$/);
        return { row: r, invText: invText, suffixNum: m ? parseInt(m[1], 10) : 999999 };
      });
      rowsWithSuffix.sort(function(a, b){ return a.suffixNum - b.suffixNum; });
      primaryRow = rowsWithSuffix[0].row;
      primaryInvoiceText = rowsWithSuffix[0].invText;
    }

    var inspEndAt  = fmtTime(data.inspEndAt || data.inspectedAt);
    var inspector  = String(data.inspector || '').trim();

    // ★ v57 — 머리글 3칸 확인은 6시간에 한 번(확인·채움 방식은 예전과 같음 — 머리글은 표시용)
    var _hdrOk = false;
    try { _hdrOk = CacheService.getScriptCache().get('jobsInspHdrOk_v1') === '1'; } catch (eHc) { _hdrOk = false; }
    if (!_hdrOk) {
      var sH = sheet.getRange(1, 19);
      if (!sH.getValue()) { sH.setValue('Inspection'); sH.setFontWeight('bold'); }
      var tH = sheet.getRange(1, 20);
      if (!tH.getValue()) { tH.setValue('Inspector'); tH.setFontWeight('bold'); }
      var uH = sheet.getRange(1, 21);
      if (!uH.getValue()) { uH.setValue('Insp. End'); uH.setFontWeight('bold'); }
      try { CacheService.getScriptCache().put('jobsInspHdrOk_v1', '1', 21600); } catch (eHp) { /* 무시 — 다음에 다시 확인할 뿐 */ }
    }

    targetRows.forEach(function(targetRow) {
      var cell = sheet.getRange(targetRow, 19);
      var isSecondarySplit = isSplitFallback && targetRows.length > 1 && targetRow !== primaryRow;
      var shouldBePassNow = data.pass && (!data.issues || data.issues.length === 0);

      // ★ 2026-09-10 신규(문구 개선) — 분할 주문 중 대표가 아닌 줄:
      //   - 결과가 PASS(이슈 없음)면 헷갈릴 게 없으므로 그냥 다른 줄과 똑같이
      //     "✓ PASS"를 씀 (예전처럼 자연스럽게 중복 표시돼도 무해함)
      //   - 결과가 ISSUES면 실제 상세내역은 대표 줄에만 쓰고, 여기엔
      //     "🔗 대표인보이스" 참조만 남겨서 이슈 건수가 이중으로 안 보이게 함
      //     (sales.html classifyInsp()가 이 표시를 'linked' 상태로 인식)
      if (isSecondarySplit && !shouldBePassNow) {
        cell.setValue('🔗 ' + primaryInvoiceText);
        cell.setBackground(null);
        cell.setFontColor(null);
        cell.setFontWeight('normal');
        cell.setNote('이 분할 주문의 실제 검수결과/이슈는 ' + primaryInvoiceText + ' 줄에 기록되어 있습니다(같은 배송 건이라 한 곳에만 기록).');
        if (inspector) sheet.getRange(targetRow, 20).setValue(inspector);
        sheet.getRange(targetRow, 21).setValue(inspEndAt);
        return;
      }

      if (shouldBePassNow) {
        cell.setValue('✓ PASS');
        cell.setBackground('#0d2e1a');
        cell.setFontColor('#10b981');
        cell.setFontWeight('bold');
        cell.setNote(
          '✓ PASS\n'
          + 'Completed: ' + inspEndAt
          + (inspector ? '\nInspector: ' + inspector : '')
        );
      } else {
        var issueCount = data.issues ? data.issues.length : 0;
        cell.setValue('⚠ ISSUES(' + issueCount + ')');
        cell.setBackground('#2e0d0d');
        cell.setFontColor('#ef4444');
        cell.setFontWeight('bold');
        var noteLines = ['=== Inspection Issues ==='];
        if (data.issues && data.issues.length > 0) {
          data.issues.forEach(function(issue) {
            noteLines.push(issue.type + ': Barcode ' + issue.barcode + ' x ' + issue.qty + ' pcs');
          });
        }
        if (data.memo && data.memo.trim() !== '') {
          noteLines.push('');
          noteLines.push('Note: ' + data.memo);
        }
        noteLines.push('');
        noteLines.push('Completed: ' + inspEndAt);
        if (inspector) noteLines.push('Inspector: ' + inspector);
        if (isSplitFallback && targetRows.length > 1) {
          noteLines.push('');
          noteLines.push('(분할 주문 전체(' + targetRows.length + '건)의 대표 기록입니다.)');
        }
        cell.setNote(noteLines.join('\n'));
      }

      if (inspector) {
        sheet.getRange(targetRow, 20, 1, 2).setValues([[inspector, inspEndAt]]); // ★ v57 — Inspector·Insp. End 한 번에(값은 예전과 같음)
      } else {
        var existing = sheet.getRange(targetRow, 20).getValue();
        if (!existing) sheet.getRange(targetRow, 20).setValue('(Unknown)');
        sheet.getRange(targetRow, 21).setValue(inspEndAt);
      }
    });
    _saveInspMark_('s.write');

    bumpVersion_();
    _saveInspMark_('s.bump');
    // ★ 세션A 신규 — targetRows에 실제로 쓰여진 모든 인보이스(분할된 경우
    //   대표+멤버 전부 포함)의 상세조회 미러를 갱신. 멤버 행은 위에서 방금
    //   "🔗 대표인보이스" 참조로 바꿔썼을 수 있으므로 반드시 같이 갱신해야
    //   상세조회 화면이 실제 시트 상태와 어긋나지 않음. 예전엔 이 함수가
    //   salesInvDetail 캐시/미러를 전혀 안 건드려서, 검수를 해도 상세조회
    //   결과가 최대 30초간 예전 값(pending 등)으로 보일 수 있었던 잠복 버그가
    //   있었음 — 여기서 같이 고침.
    try {
      var touchedInvoices = targetRows.map(function (r) { return invoiceCol ? String(invoiceCol[r - 2][0]).trim() : String(data.invoice).trim(); });
      // ★ v40 — 완료 버튼(새 화면)에서 온 저장이면 사본은 응답 뒤로: '다시 만들 것' 표시(상세 캐시 즉시 무효화) + 목록에 담아
      //   화면이 응답 직후 syncInvoiceMirror(빠른 방식)로 바로 다시 만듦. 그 요청이 실패해도 1분 주기 동기화가 표시된 것을 채움.
      //   그 밖의 모든 경로(__INSP_ML_ 없음)는 예전 그대로 여기서 바로 계산. (BatchPicking.gs __INSP_ML_ 참고)
      var _ml = (typeof __INSP_ML_ !== 'undefined' && Array.isArray(__INSP_ML_) && typeof _markInvMirrorDirty_ === 'function'
        && (typeof _inspMlOn_ !== 'function' || _inspMlOn_())) ? __INSP_ML_ : null; // ★ v57 — 비상 끄기(INSP_ML_OFF=1)를 여기서 확인(03 스캔은 완료 순간에만 읽음)
      // 검토 반영 — '다시 만들 것' 목록은 다른 저장과 겹치면 서로 지울 수 있어 짧게 잠금 안에서 표시. 잠금을 3초 안에 못 잡으면 예전처럼 바로 계산.
      var _mlLock = null;
      if (_ml) { try { _mlLock = _docLock_(); if (!_mlLock.tryLock(3000)) { _mlLock = null; _ml = null; } } catch (eL) { _mlLock = null; _ml = null; } }
      if (_ml) {
        try { touchedInvoices.forEach(function (inv) { _markInvMirrorDirty_(inv); _ml.push(inv); }); }
        finally { try { _mlLock.releaseLock(); } catch (eR) { /* 무시 */ } }
        _saveInspMark_('s.mirrorL');
      } else {
        syncSalesInvoiceDetailMirror_(touchedInvoices);
        _saveInspMark_('s.mirror');
      }
    } catch (eMirror) { /* best-effort */ }
    // ★ 세션D 신규 — 분할 주문(split) 그룹을 Firestore groups 컬렉션에
    //   이중쓰기. isSplitFallback이 감지된(=인보이스_1, _2... 형태로 여러 줄에
    //   걸쳐 있는) 경우에만 써서, 분할이 아닌 평범한 검수는 전혀 영향 없음.
    //   구글시트(Jobs 시트의 "🔗 대표인보이스" 참조)는 그대로 유일한 진짜
    //   데이터이고, 이건 그 옆에 사본을 하나 더 만들 뿐 — best-effort.
    if (isSplitFallback && targetRows.length > 1) {
      try {
        var groupId = 'split_' + String(data.invoice).trim();
        writeGroupDoc_(groupId, {
          type: 'split',
          baseInvoice: String(data.invoice).trim(),
          primary: primaryInvoiceText,
          members: touchedInvoices,
          updatedAt: batchNow_(),
        });
      } catch (eGroup) { /* best-effort */ }
    }
    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, invoice: data.invoice, rows: targetRows })
    ).setMimeType(ContentService.MimeType.JSON);

  } catch (e) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: e.message })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

/* ===================== cleanupDuplicateSplitInspections (★ 2026-09-10 신규) =====================
 * 목적: saveInspection()의 분할주문(_1,_2...) 프리픽스 매칭 버그가 예전에 써놓은
 * "중복 검수결과"(같은 배송인데 여러 분할 줄에 똑같은 PASS/ISSUES 내용이 그대로
 * 복사돼있는 것)를 찾아서, 대표(가장 작은 분할번호) 한 줄만 남기고 나머지는
 * "🔗 대표인보이스" 참조로 정리함. saveInspection()이 이제 새로 검수되는 건은
 * 이렇게 안 만들지만, 이미 예전에 잘못 찍힌 기존 데이터는 이 함수로 한 번
 * 정리해야 함.
 *
 * ⚠ 반드시 DRY_RUN=true(기본값)로 먼저 실행해서 실행 로그에 찍히는 "바뀔 목록"을
 * 확인한 뒤에, 문제없다고 판단되면 DRY_RUN=false로 바꿔서 다시 실행하세요.
 *
 * 판정 기준(보수적으로 — 진짜 서로 다른 분할 결과는 절대 안 건드림):
 * - 같은 "기본 인보이스"(맨 뒤 _숫자를 뗀 부분) 아래 2줄 이상
 * - 그 줄들의 Inspection 텍스트가 전부 완전히 동일하고, 비어있지 않고,
 *   아직 🔗로 시작하지 않은 경우만 — "우연히 둘 다 PASS"인 경우도 걸릴 수는
 *   있지만, PASS끼리는 어차피 내용 차이가 없어 정리해도 안전함. ISSUES는
 *   메모(상세내역)까지 완전히 똑같아야만 대상으로 잡음(부분출고 등으로 실제
 *   다른 이슈인데 우연히 같은 건수인 경우까지 잘못 건드리지 않기 위함).
 *
 * 사용법: Apps Script 편집기에서 DRY_RUN 값을 확인 후 cleanupDuplicateSplitInspections
 *         함수 선택 → ▶ 실행 → 실행 로그(보기 → 실행 기록) 확인.
 * ================================================================================ */
function cleanupDuplicateSplitInspections() {
  const DRY_RUN = false; // ★ 2026-09-10 재수정 — PASS/ISSUES 구분 로직으로 바뀌어서 다시 미리보기부터. 확인 후 false로.

  const sh = SHEET_();
  const lastRow = sh.getLastRow();
  if (lastRow < 2) { Logger.log('Jobs 시트에 데이터 없음'); return { ok: true, groups: 0 }; }

  const invVals = sh.getRange(2, 1, lastRow - 1, 1).getValues();
  const inspVals = sh.getRange(2, 19, lastRow - 1, 1).getValues();
  const noteRange = sh.getRange(2, 19, lastRow - 1, 1);

  // 기본 인보이스별로 그룹핑
  const groups = {}; // base -> [{row, invText, suffixNum, insp}]
  for (let i = 0; i < invVals.length; i++) {
    const invText = String(invVals[i][0] || '').trim();
    const m = invText.match(/^(.*)_(\d+)$/);
    if (!m) continue; // 분할 인보이스가 아니면 대상 아님
    const base = m[1];
    if (!groups[base]) groups[base] = [];
    groups[base].push({ row: i + 2, invText: invText, suffixNum: parseInt(m[2], 10), insp: String(inspVals[i][0] || '').trim() });
  }

  const plan = []; // 실제로 바꿀 목록 (이슈가 있는 중복 그룹만 — PASS 중복은 그대로 둬도 무해함)
  Object.keys(groups).forEach(base => {
    const rows = groups[base];
    if (rows.length < 2) return;
    const nonEmpty = rows.filter(r => r.insp && r.insp.indexOf('🔗') !== 0);
    if (nonEmpty.length < 2) return;
    const firstInsp = nonEmpty[0].insp;
    const allSame = nonEmpty.every(r => r.insp === firstInsp);
    if (!allSame) return; // 서로 다르면(=진짜 각자 다른 결과) 절대 안 건드림
    // ★ 2026-09-10 문구 개선 — PASS끼리 중복인 경우는 헷갈릴 게 없으므로
    //   그대로 둠(정리 대상 아님). ISSUES 중복만 대표+참조로 정리함.
    if (firstInsp.indexOf('ISSUES') < 0) return;
    nonEmpty.sort((a, b) => a.suffixNum - b.suffixNum);
    const primary = nonEmpty[0];
    nonEmpty.slice(1).forEach(r => {
      plan.push({ base: base, row: r.row, invText: r.invText, oldInsp: r.insp, newInsp: '🔗 ' + primary.invText, primaryInvText: primary.invText });
    });
  });

  // ★ 2026-09-10 신규 — 복구 패스: 지난번 실행(문구 개선 전)에서 PASS끼리
  //   중복이던 줄까지 실수로 "🔗 대표인보이스"로 바꿔놨을 수 있음. 그 대표가
  //   지금 "✓ PASS"라면(=원래도 이슈가 없었다면), 굳이 참조로 남겨둘 필요가
  //   없으므로 다시 "✓ PASS"로 되돌림.
  const revertPlan = [];
  for (let i = 0; i < invVals.length; i++) {
    const insp = String(inspVals[i][0] || '').trim();
    if (insp.indexOf('🔗') !== 0) continue;
    const primaryInvText = insp.replace('🔗', '').trim();
    let primaryInsp = '';
    for (let j = 0; j < invVals.length; j++) {
      if (String(invVals[j][0]).trim() === primaryInvText) { primaryInsp = String(inspVals[j][0] || '').trim(); break; }
    }
    if (primaryInsp === '✓ PASS') {
      revertPlan.push({ row: i + 2, invText: String(invVals[i][0]).trim(), oldInsp: insp, newInsp: '✓ PASS' });
    }
  }

  Logger.log('=== 분할주문 중복 검수결과 정리 계획 (DRY_RUN=' + DRY_RUN + ') ===');
  Logger.log('바뀔 줄 수(ISSUES → 🔗 참조): ' + plan.length);
  Logger.log(JSON.stringify(plan, null, 2));
  Logger.log('복구할 줄 수(잘못 🔗로 바뀐 PASS → ✓ PASS 되돌림): ' + revertPlan.length);
  Logger.log(JSON.stringify(revertPlan, null, 2));

  if (!DRY_RUN && (plan.length > 0 || revertPlan.length > 0)) {
    plan.forEach(p => {
      const cell = sh.getRange(p.row, 19);
      cell.setValue(p.newInsp);
      cell.setBackground(null);
      cell.setFontColor(null);
      cell.setFontWeight('normal');
      cell.setNote('이 분할 주문의 실제 검수결과/이슈는 ' + p.primaryInvText + ' 줄에 기록되어 있습니다(같은 배송 건이라 한 곳에만 기록). — 2026-09-10 일괄정리로 수정됨');
    });
    revertPlan.forEach(p => {
      const cell = sh.getRange(p.row, 19);
      cell.setValue('✓ PASS');
      cell.setBackground('#0d2e1a');
      cell.setFontColor('#10b981');
      cell.setFontWeight('bold');
      cell.setNote('✓ PASS\n(이전 일괄정리에서 실수로 참조표시로 바뀌었던 것을 되돌림 — 2026-09-10)');
    });
    bumpVersion_();
    Logger.log('✅ 실제로 ' + plan.length + '줄 정리 + ' + revertPlan.length + '줄 복구를 완료했습니다.');
  } else if (DRY_RUN) {
    Logger.log('⚠ DRY_RUN=true — 아직 아무것도 안 바꿨습니다. 위 목록 확인 후 DRY_RUN=false로 바꿔서 다시 실행하세요.');
  }

  return { ok: true, groups: Object.keys(groups).length, changed: DRY_RUN ? 0 : plan.length, reverted: DRY_RUN ? 0 : revertPlan.length, plan: plan, revertPlan: revertPlan };
}

// ★ 2026-07-14 신규 — 체크박스로 선택한 여러 건을 한번에 처리하는 벌크 버전.
//   saveInspection()과 저장 로직은 동일하되, 시트를 한 번만 열고 인보이스
//   위치도 한 번만 스캔해서, 건별로 따로 호출할 때보다 훨씬 빠름.
function saveInspectionBulk_(dataList) {
  const lock = _docLock_();
  lock.waitLock(20000);
  try {
    if (!Array.isArray(dataList) || !dataList.length) return { ok: false, error: 'empty list' };

    var ss      = SpreadsheetApp.openById(SS_ID);
    var sheet   = ss.getSheetByName(JOBS_SHEET);
    var lastRow = sheet.getLastRow();
    var tz      = scriptTz_();

    function fmtTime(isoStr) {
      if (!isoStr) return fmtDate_(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
      try { return fmtDate_(new Date(isoStr), tz, 'yyyy-MM-dd HH:mm:ss'); }
      catch (e) { return String(isoStr); }
    }

    // 인보이스 → 행번호 매핑을 딱 한 번만 만들어서 재사용
    var invoiceCol = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var rowMap = {};
    for (var i = 0; i < invoiceCol.length; i++) {
      rowMap[String(invoiceCol[i][0]).trim()] = i + 2;
    }

    var results = [];
    dataList.forEach(function(data) {
      var targetRow = rowMap[String(data.invoice || '').trim()];
      if (!targetRow) { results.push({ invoice: data.invoice, ok: false, error: 'not found' }); return; }

      var inspEndAt = fmtTime(data.inspEndAt || data.inspectedAt);
      var inspector = String(data.inspector || '').trim();
      var cell = sheet.getRange(targetRow, 19);

      if (data.pass && (!data.issues || data.issues.length === 0)) {
        cell.setValue('✓ PASS');
        cell.setBackground('#0d2e1a');
        cell.setFontColor('#10b981');
        cell.setFontWeight('bold');
        cell.setNote('✓ PASS\nCompleted: ' + inspEndAt + (inspector ? '\nInspector: ' + inspector : ''));
      } else {
        var issueCount = data.issues ? data.issues.length : 0;
        cell.setValue('⚠ ISSUES(' + issueCount + ')');
        cell.setBackground('#2e0d0d');
        cell.setFontColor('#ef4444');
        cell.setFontWeight('bold');
        var noteLines = ['=== Inspection Issues ==='];
        if (data.issues && data.issues.length > 0) {
          data.issues.forEach(function(issue) {
            noteLines.push(issue.type + ': Barcode ' + issue.barcode + ' x ' + issue.qty + ' pcs');
          });
        }
        if (data.memo && data.memo.trim() !== '') { noteLines.push(''); noteLines.push('Note: ' + data.memo); }
        noteLines.push(''); noteLines.push('Completed: ' + inspEndAt);
        if (inspector) noteLines.push('Inspector: ' + inspector);
        cell.setNote(noteLines.join('\n'));
      }

      if (inspector) {
        sheet.getRange(targetRow, 20).setValue(inspector);
      } else {
        var existing = sheet.getRange(targetRow, 20).getValue();
        if (!existing) sheet.getRange(targetRow, 20).setValue('(Unknown)');
      }
      sheet.getRange(targetRow, 21).setValue(inspEndAt);
      results.push({ invoice: data.invoice, ok: true, row: targetRow });
    });

    var sH = sheet.getRange(1, 19); if (!sH.getValue()) { sH.setValue('Inspection'); sH.setFontWeight('bold'); }
    var tH = sheet.getRange(1, 20); if (!tH.getValue()) { tH.setValue('Inspector'); tH.setFontWeight('bold'); }
    var uH = sheet.getRange(1, 21); if (!uH.getValue()) { uH.setValue('Insp. End'); uH.setFontWeight('bold'); }

    bumpVersion_();
    // ★ 세션A 신규 — 일괄 PASS 처리로 실제 바뀐(ok:true) 인보이스들만 상세조회
    //   미러를 갱신. 예전엔 이 함수가 salesInvDetail 캐시/미러를 전혀 안
    //   건드려서, 일괄 PASS 후에도 상세조회를 열면 최대 30초간 예전 값
    //   (Pending 등)이 보일 수 있었던 잠복 버그를 여기서 같이 고침.
    try {
      var okInvoices = results.filter(function (r) { return r.ok; }).map(function (r) { return r.invoice; });
      if (okInvoices.length) syncSalesInvoiceDetailMirror_(okInvoices);
    } catch (eMirror) { /* best-effort */ }
    return { ok: true, results: results };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

// ★ 2026-07-14 신규 — 오더 선점(claim) 기능. CacheService를 씀(3분 후 자동 만료라
//   작업자가 앱을 닫고 안 돌아와도 그 오더가 영원히 잠기지 않음).
function claimInspection_(data) {
  const lock = _docLock_();
  lock.waitLock(10000);
  try {
    const invoice = String(data.invoice || '').trim();
    const worker = String(data.worker || '').trim();
    if (!invoice || !worker) return { ok: false, error: 'invoice, worker required' };

    const cache = CacheService.getScriptCache();
    const key = 'insp_claim_' + invoice;
    const existingRaw = cache.get(key);
    if (existingRaw) {
      let existing;
      try { existing = JSON.parse(existingRaw); } catch (e) { existing = null; }
      if (existing && existing.worker && existing.worker !== worker) {
        // 이미 다른 사람이 선점 중 — 거부
        return { ok: false, claimedBy: existing.worker, claimedAt: existing.at };
      }
    }
    // 선점 성공 (또는 본인이 이미 선점한 걸 갱신) — 3분(180초) 후 자동 만료
    cache.put(key, JSON.stringify({ worker: worker, at: new Date().toISOString() }), 180);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

function releaseInspectionClaim_(data) {
  try {
    const invoice = String(data.invoice || '').trim();
    if (!invoice) return { ok: false };
    CacheService.getScriptCache().remove('insp_claim_' + invoice);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function clearInspection(data) {
  try {
    var ss    = SpreadsheetApp.openById(SS_ID);
    var sheet = ss.getSheetByName(JOBS_SHEET);
    var lastRow = sheet.getLastRow();
    var invoiceCol = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var targetRow = -1;
    for (var i = 0; i < invoiceCol.length; i++) {
      if (String(invoiceCol[i][0]).trim() === String(data.invoice).trim()) {
        targetRow = i + 2;
        break;
      }
    }
    if (targetRow === -1) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: 'Invoice not found' })
      ).setMimeType(ContentService.MimeType.JSON);
    }
    var cell = sheet.getRange(targetRow, 19);
    cell.clearContent();
    cell.clearNote();
    cell.setBackground(null);
    cell.setFontColor(null);
    cell.setFontWeight('normal');
    try { SpreadsheetApp.flush(); bumpVersionLite_(); } catch (eB) { /* ★ v46 — 검수 지우기도 목록·sales 캐시가 바로 새로 읽게(예전엔 버전을 안 바꿔 최대 8초 → v46 캐시 60초가 되기 전에 보완) */ }
    return ContentService.createTextOutput(
      JSON.stringify({ ok: true })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch(e) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: e.message })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function formatInspEnd_(val) {
  if (!val) return '';
  var tz = scriptTz_();
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val)) {
    return fmtDate_(val, tz, 'yyyy-MM-dd HH:mm:ss');
  }
  return String(val).trim();
}

/* =====================================================
 * ★ Sales Sheet — Pull & Mark
 * ===================================================== */
/* ★ 2026-10-05 신규 — 영업 시트의 SHIPPING METHOD 값을 우리 쪽 Method 값으로 변환.
 *   영업 시트에 'PICKUP&TK' 같은 복합 값이 생겼는데 예전 변환은 정확히 일치하는 값만 알아봐서 전부 'Other'가 됐음.
 *   이제 공백·기호·대소문자를 무시하고 판정: PICK UP/PU 와 TRUCKING/TK 가 함께 있으면 'PU & TK'(우리 쪽 정식 값).
 *   반환: 'TK' | 'PU' | 'UPS' | 'FedEx' | 'PU & TK' | 'Other' | ''(빈 값). */
function normalizeSalesShipMethod_(raw) {
  const t = String(raw == null ? '' : raw).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!t) return '';
  const hasPU = t.indexOf('PICKUP') >= 0 || t.indexOf('PU') === 0;
  const hasTK = t.indexOf('TRUCK') >= 0 || t.indexOf('TK') >= 0;
  if (hasPU && hasTK) return 'PU & TK';
  if (t === 'TRUCKING' || t === 'TK' || t === 'TRUCK') return 'TK';
  if (t === 'PICKUP' || t === 'PU') return 'PU';
  if (t === 'UPS') return 'UPS';
  if (t === 'FEDEX') return 'FedEx';
  return 'Other';
}

/* =====================================================================
 * ★★★ 2026-10-08 신규 — Sales Rep(영업 담당자) 조회 ★★★
 *
 * [왜] 영업팀이 "내 인보이스만 골라서 Sales Confirm" 하고 싶어 함(영업 직원 요청).
 *      담당자 이름은 영업 구글시트의 "Sales" 열에 있지만 웹에는 안 내려오고 있었음.
 * [방식] Jobs 시트에 열을 추가하지 않음(구글 시트 셀 한도 여유가 적음). 대신 영업시트의
 *      "Invoice#" + "Sales" 두 열만 읽어 {인보이스: "담당자"} 맵을 만들고(5분 캐시),
 *      목록(getSalesOverview / getSalesTodayList)을 만들 때 얹어서 내려줌.
 *      → 영업이 시트에서 담당자를 바꾸면 최대 5분 뒤 웹에 자동 반영, 과거 인보이스도 자동으로 채워짐.
 * [안전] 읽기 실패/열 없음이면 null → 목록에 salesRep 필드를 아예 안 붙임
 *      (sales.html은 필드가 없으면 Sales Rep 선택칸을 숨김 = 기존과 동일하게 동작).
 *      Pull Sales Sheet를 실행하면 이 캐시도 같이 비워 최신값을 바로 반영.
 * ===================================================================== */
const SALES_REP_CACHE_KEY_ = 'salesRepMap_v1';
const SALES_REP_CACHE_TTL_ = 300; // 5분

function normalizeSalesRep_(raw) {
  // "Nagyeong, Hyein" / "Nagyeong;Hyein" / 줄바꿈 → "Nagyeong, Hyein" (공백 정리, 대소문자 무시 중복 제거)
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  const seen = {}, out = [];
  s.split(/[,;\r\n\/]+/).forEach(function (p) {
    const n = String(p || '').replace(/\s+/g, ' ').trim();
    if (!n) return;
    const k = n.toLowerCase();
    if (seen[k]) return;
    seen[k] = 1; out.push(n);
  });
  return out.join(', ');
}

// 반환: { 'IN00482551': 'Samuel Han', ... } 또는 null(읽을 수 없음 → 기능 숨김)
function getSalesRepMap_() {
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get(SALES_REP_CACHE_KEY_ + '_none')) return null;
    const cachedRaw = _cacheGetChunked_(cache, SALES_REP_CACHE_KEY_);
    if (cachedRaw) { try { return JSON.parse(cachedRaw); } catch (e) { /* 새로 조회 */ } }
    const r = _salesRepRead_();
    if (!r.ok) return null;
    _salesRepStore_(cache, r);
    return r.map;
  } catch (e) {
    try { Logger.log('getSalesRepMap_ failed: ' + String(e)); } catch (e2) {}
    return null;
  }
}
/* ★ 2026-11-24 v54 — 영업 시트에서 담당자 표를 읽는 부분만 따로 뺌(읽는 칸·규칙은 v53 getSalesRepMap_ 와 100% 같음).
 *   반환: { ok:true, map:{...}|null, ttl } — map=null 이면 '담당자 열 없음'(예전처럼 2분 동안 다시 안 읽음). 읽기 실패: { ok:false } */
function _salesRepRead_() {
  try {
    const ss = SpreadsheetApp.openById(SALES_SHEET_ID);
    const sheet = ss.getSheetByName(SALES_SHEET_NAME) || ss.getSheets()[0];
    if (!sheet) return { ok: true, map: null };
    const lastRow = sheet.getLastRow(), lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return { ok: true, map: null };

    // 헤더 행 찾기(pullFromSalesSheet와 같은 방식: 앞 5행 안에서 Invoice 열이 있는 행)
    const top = sheet.getRange(1, 1, Math.min(5, lastRow), lastCol).getValues();
    const norm = function (v) { return String(v || '').toLowerCase().replace(/\s+/g, '').replace(/[?]/g, ''); };
    let hRow = -1, colInv = -1, colRep = -1;
    for (let r = 0; r < top.length && hRow < 0; r++) {
      for (let c = 0; c < top[r].length; c++) {
        const h = norm(top[r][c]);
        if (h === 'invoice#' || h === 'invoice') { hRow = r; colInv = c; break; }
      }
    }
    if (hRow < 0) return { ok: true, map: null };
    const repNames = ['sales', 'salesrep', 'salesperson', 'salesrepresentative', 'rep'];
    for (let c = 0; c < top[hRow].length; c++) {
      if (repNames.indexOf(norm(top[hRow][c])) >= 0) { colRep = c; break; }
    }
    if (colRep < 0) return { ok: true, map: null };

    const n = lastRow - (hRow + 1);
    if (n < 1) return { ok: true, map: {} };
    // 필요한 두 열만 읽음(전체 시트를 읽지 않아 빠름)
    const invVals = sheet.getRange(hRow + 2, colInv + 1, n, 1).getDisplayValues();
    const repVals = sheet.getRange(hRow + 2, colRep + 1, n, 1).getDisplayValues();
    const map = {};
    for (let i = 0; i < n; i++) {
      const inv = String(invVals[i][0] || '').trim().toUpperCase();
      if (!inv || inv.length < 3) continue;
      const rep = normalizeSalesRep_(repVals[i][0]);
      // 같은 인보이스가 여러 줄이면 값이 있는 쪽을 우선(빈 줄이 기존 값을 덮지 않게)
      if (rep || !(inv in map)) map[inv] = rep;
    }
    return { ok: true, map: map };
  } catch (e) {
    try { Logger.log('_salesRepRead_ failed: ' + String(e)); } catch (e2) {}
    return { ok: false };
  }
}
function _salesRepStore_(cache, r) {
  try {
    if (r.map === null) { cache.put(SALES_REP_CACHE_KEY_ + '_none', '1', 120); return; }
    cache.remove(SALES_REP_CACHE_KEY_ + '_none');
    _cachePutChunked_(cache, SALES_REP_CACHE_KEY_, JSON.stringify(r.map), SALES_REP_CACHE_TTL_);
  } catch (e) { /* 캐시 실패해도 정상 진행 */ }
}
/* ★ 2026-11-24 v54 — sales 사본 1분 주기에서 영업 시트 담당자 표를 확인(50초에 1번만). 바뀌었으면 true.
 *   바뀌었을 때만 sales 사본을 다시 계산하므로, 담당자 변경이 최대 약 1~2분 안에 화면에 반영됨(예전: 저장본 5분 + 계산 간격 2.5분).
 *   읽기 실패·첫 확인은 false(아무것도 바꾸지 않음). 비교는 인보이스 순서와 무관한 지문(정렬 후 MD5). */
function _salesRepRefresh_(everySec) {
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get('salesRepChk_v1')) return false;
    cache.put('salesRepChk_v1', '1', Math.max(30, Number(everySec) || 50));
    const r = _salesRepRead_();
    if (!r.ok) return false;
    _salesRepStore_(cache, r);
    let body = 'null';
    if (r.map !== null) body = Object.keys(r.map).sort().map(function (k) { return k + '=' + r.map[k]; }).join('\n');
    const h = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, body, Utilities.Charset.UTF_8).map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
    const pr = PropertiesService.getScriptProperties();
    const prev = pr.getProperty('salesRepHash');
    if (prev === h) return false;
    pr.setProperty('salesRepHash', h);
    if (!prev) return false;
    try { bumpVersionLite_(); } catch (eRm) { /* 무시 */ } // 담당자가 바뀌면 목록 저장본도 버전째 무효(드문 일)
    return true;
  } catch (e) { return false; }
}
function clearSalesRepCache_() {
  try {
    const c = CacheService.getScriptCache();
    c.remove(SALES_REP_CACHE_KEY_ + '_meta');
    c.remove(SALES_REP_CACHE_KEY_ + '_none');
  } catch (e) {}
}
function salesRepOf_(repMap, invoice) {
  return repMap ? (repMap[String(invoice || '').trim().toUpperCase()] || '') : undefined;
}

function pullFromSalesSheet(dateFrom, dateTo) {
  try {
    const today = new Date();
    const todayStr = fmtDate_(today, SALES_TIMEZONE, 'yyyy-MM-dd');

    let fromStr = String(dateFrom || '').trim();
    let toStr = String(dateTo || '').trim();

    if (!fromStr) fromStr = todayStr;
    if (!toStr) toStr = todayStr;

    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!datePattern.test(fromStr) || !datePattern.test(toStr)) {
      return { ok: false, error: 'Invalid date format. Use yyyy-MM-dd', invoices: [] };
    }

    if (fromStr > toStr) {
      const tmp = fromStr;
      fromStr = toStr;
      toStr = tmp;
    }

    const fromDate = new Date(fromStr + 'T00:00:00');
    const toDate = new Date(toStr + 'T00:00:00');
    const diffDays = Math.round((toDate - fromDate) / (1000 * 60 * 60 * 24));
    if (diffDays > 14) {
      return {
        ok: false,
        error: 'Date range too wide (max 14 days). Selected: ' + (diffDays + 1) + ' days',
        invoices: []
      };
    }

    Logger.log('Date range: ' + fromStr + ' ~ ' + toStr + ' (' + (diffDays + 1) + ' days)');
    clearSalesRepCache_(); // ★ 2026-10-08 — Pull 때 담당자 캐시도 같이 갱신

    const ss = SpreadsheetApp.openById(SALES_SHEET_ID);
    const sheet = ss.getSheetByName(SALES_SHEET_NAME) || ss.getSheets()[0];

    if (!sheet) {
      return { ok: false, error: 'Sales sheet not found', invoices: [] };
    }

    const data = sheet.getDataRange().getValues();
    if (data.length < 3) {
      return { ok: true, invoices: [], message: 'No data found' };
    }

    let headerRowIdx = -1;
    let headers = null;

    for (let i = 0; i < Math.min(5, data.length); i++) {
      const row = data[i];
      const hasInvoice = row.some(cell => {
        const s = String(cell || '').trim().toLowerCase();
        return s === 'invoice#' || s === 'invoice #' || s === 'invoice';
      });
      if (hasInvoice) {
        headerRowIdx = i;
        headers = row;
        break;
      }
    }

    if (headerRowIdx === -1) {
      return { ok: false, error: 'Header row not found', invoices: [] };
    }

    const findCol = (names) => {
      for (const name of names) {
        const target = name.toLowerCase().replace(/\s+/g, '').replace(/[?]/g, '');
        for (let c = 0; c < headers.length; c++) {
          const h = String(headers[c] || '').toLowerCase().replace(/\s+/g, '').replace(/[?]/g, '');
          if (h === target) return c;
        }
      }
      return -1;
    };

    // ★ 2026-08-20 긴급 수정 — 실제 영업시트를 확인해보니 이 칸의 헤더 이름이
    //   "Date"가 아니라 "TAWA"로 되어 있었음(영업팀 내부 명칭으로 추정, 값 자체는
    //   인보이스 등록일이 정상적으로 들어있음 — 예: 08/13/2026). 정확히 "Date"만
    //   찾다 보니 못 찾고 계속 "Date column not found"로 실패했던 것.
    //   'TAWA'를 추가하고, 혹시 또 이름이 바뀔 경우를 대비해 흔한 이름들도 같이 인식.
    const colDate         = findCol(['TAWA', 'Date', 'Entry Date', 'Created', 'Order Date']);
    const colInvoice     = findCol(['Invoice#', 'Invoice #', 'Invoice']);
    const colCustomer    = findCol(['Customer Name', 'CustomerName', 'Customer']);
    const colShipDate    = findCol(['Ship out Date', 'ShipoutDate', 'Ship Date', 'ShipDate']);
    const colShipMethod  = findCol(['SHIPPING METHOD', 'ShippingMethod', 'Shipping', 'Method']);
    const colAmount      = findCol(['INVOICE AMOUNT', 'InvoiceAmount', 'Amount']);
    const colPrint       = findCol(['Print?', 'Print', 'Printed']);
    const colIssue       = findCol(['Issue?', 'Issue']);
    const colSalesRep    = findCol(['Sales', 'Sales Rep', 'Salesperson', 'Sales Person']); // ★ 2026-10-08

    if (colInvoice === -1) {
      return { ok: false, error: 'Invoice column not found', invoices: [] };
    }
    if (colDate === -1) {
      return { ok: false, error: 'Date column not found', invoices: [] };
    }

    const existingInvoices = new Set();
    try {
      const jobsSS = SpreadsheetApp.openById(SS_ID);
      const jobsSheet = jobsSS.getSheetByName(JOBS_SHEET);

      if (jobsSheet && jobsSheet.getLastRow() >= 2) {
        const jobsHeaders = jobsSheet.getRange(1, 1, 1, jobsSheet.getLastColumn()).getValues()[0];

        let jobsInvoiceCol = -1;
        let jobsArchivedCol = -1;
        for (let c = 0; c < jobsHeaders.length; c++) {
          const h = String(jobsHeaders[c] || '').toLowerCase().trim();
          if (h === 'invoice') jobsInvoiceCol = c;
          if (h === 'archived') jobsArchivedCol = c;
        }

        if (jobsInvoiceCol >= 0) {
          const jobsData = jobsSheet.getRange(
            2, 1, jobsSheet.getLastRow() - 1, jobsSheet.getLastColumn()
          ).getValues();

          jobsData.forEach(row => {
            const inv = String(row[jobsInvoiceCol] || '').trim().toUpperCase();
            if (!inv) return;

            if (jobsArchivedCol >= 0) {
              const archVal = String(row[jobsArchivedCol] || '').trim().toLowerCase();
              if (archVal === 'true' || archVal === '1' || archVal === 'y' || archVal === 'yes') {
                return;
              }
            }

            existingInvoices.add(inv);
          });
        }
      }
    } catch (e) {
      Logger.log('Warning: Could not read warehouse invoices: ' + String(e));
    }

    const cmsData = getCmsData();
    const cmsTimestamp = getCmsDataTimestamp();
    const cmsCount = Object.keys(cmsData).length;

    const invoices = [];
    const startRow = headerRowIdx + 1;
    let stats = {
      total: 0, outOfRange: 0, alreadyInWarehouse: 0,
      issueYes: 0, printYes: 0, added: 0, cmsMatched: 0
    };

    for (let i = startRow; i < data.length; i++) {
      const row = data[i];

      const invoiceRaw = String(row[colInvoice] || '').trim();
      if (!invoiceRaw || invoiceRaw.length < 3) continue;
      if (invoiceRaw.toLowerCase() === 'invoice#') continue;
      if (invoiceRaw.toLowerCase() === 'invoice') continue;

      stats.total++;

      const dateVal = row[colDate];
      if (!dateVal) { stats.outOfRange++; continue; }

      let rowDateStr = '';
      if (dateVal instanceof Date) {
        rowDateStr = fmtDate_(dateVal, SALES_TIMEZONE, 'yyyy-MM-dd');
      } else {
        const parsed = new Date(dateVal);
        if (!isNaN(parsed.getTime())) {
          rowDateStr = fmtDate_(parsed, SALES_TIMEZONE, 'yyyy-MM-dd');
        }
      }

      if (rowDateStr < fromStr || rowDateStr > toStr) {
        stats.outOfRange++;
        continue;
      }

      if (colIssue >= 0) {
        const issueVal = String(row[colIssue] || '').trim().toLowerCase();
        if (issueVal === 'yes' || issueVal === 'y' || issueVal === 'true') {
          stats.issueYes++;
          continue;
        }
      }

      if (colPrint >= 0) {
        const printVal = String(row[colPrint] || '').trim().toLowerCase();
        if (printVal === 'yes' || printVal === 'y' || printVal === 'true') {
          stats.printYes++;
          continue;
        }
      }

      const invoiceNormalized = invoiceRaw.toUpperCase();
      if (existingInvoices.has(invoiceNormalized)) {
        stats.alreadyInWarehouse++;
        continue;
      }

      let shipDateStr = '';
      if (colShipDate >= 0) {
        const shipVal = row[colShipDate];
        if (shipVal instanceof Date) {
          shipDateStr = fmtDate_(shipVal, SALES_TIMEZONE, 'yyyy-MM-dd');
        } else if (shipVal) {
          const parsed = new Date(shipVal);
          if (!isNaN(parsed.getTime())) {
            shipDateStr = fmtDate_(parsed, SALES_TIMEZONE, 'yyyy-MM-dd');
          }
        }
      }

      let trucking = '';
      if (colShipMethod >= 0) {
        trucking = normalizeSalesShipMethod_(row[colShipMethod]);
      }

      let amount = 0;
      if (colAmount >= 0) {
        const amtVal = row[colAmount];
        if (amtVal !== '' && !isNaN(Number(amtVal))) {
          amount = Number(amtVal);
        }
      }

      const customer = (colCustomer >= 0)
        ? String(row[colCustomer] || '').trim()
        : '';

      let skuCount = '';
      let totalQty = '';
      const cmsMatch = cmsData[invoiceNormalized] || cmsData[invoiceRaw];
      if (cmsMatch) {
        skuCount = cmsMatch.item || '';
        totalQty = cmsMatch.qty || '';
        stats.cmsMatched++;
      }

      invoices.push({
        invoice:   invoiceRaw,
        amount:    amount,
        shipDate:  shipDateStr,
        trucking:  trucking,
        remarks:   customer,
        salesDate: rowDateStr,
        skuCount:  skuCount,
        totalQty:  totalQty,
        fromCms:   !!cmsMatch,
        salesRep:  (colSalesRep >= 0) ? normalizeSalesRep_(row[colSalesRep]) : '', // ★ 2026-10-08
        row:       i + 1
      });
      stats.added++;
    }

    Logger.log('=== STATS ===');
    Logger.log('Date range: ' + fromStr + ' ~ ' + toStr);
    Logger.log('Total: ' + stats.total + ', Added: ' + stats.added);
    Logger.log('  - Out of range: ' + stats.outOfRange);
    Logger.log('  - Already in warehouse: ' + stats.alreadyInWarehouse);
    Logger.log('  - Issue?=Yes: ' + stats.issueYes);
    Logger.log('  - Print?=Yes: ' + stats.printYes);
    Logger.log('  → CMS matched: ' + stats.cmsMatched + ' / ' + stats.added);

    const invoiceCounts = {};
    invoices.forEach(inv => {
      invoiceCounts[inv.invoice] = (invoiceCounts[inv.invoice] || 0) + 1;
    });
    invoices.forEach(inv => {
      inv.isDuplicate = invoiceCounts[inv.invoice] > 1;
    });

    return {
      ok: true,
      invoices: invoices,
      count: invoices.length,
      cmsDataAvailable: cmsCount > 0,
      cmsTimestamp: cmsTimestamp,
      cmsMatched: stats.cmsMatched,
      dateFrom: fromStr,
      dateTo: toStr
    };

  } catch (err) {
    return { ok: false, error: String(err), invoices: [] };
  }
}

function testPullFromSales() {
  const result = pullFromSalesSheet();
  Logger.log('========== TEST RESULT ==========');
  Logger.log('Success: ' + result.ok);
  Logger.log('Count: ' + (result.count || 0));
  if (result.error) Logger.log('Error: ' + result.error);
  Logger.log('--- Invoices ---');
  (result.invoices || []).forEach((inv, i) => {
    const dupFlag = inv.isDuplicate ? ' ⚠ DUPLICATE' : '';
    Logger.log((i+1) + '. [Row ' + inv.row + '] ' + inv.invoice + dupFlag +
               ' | ' + inv.remarks + ' | ' +
               inv.trucking + ' | $' + inv.amount + ' | Ship: ' + inv.shipDate);
  });
}

function markSalesPrinted(invoice) {
  try {
    if (!invoice) return { ok: false, error: 'invoice required' };

    const invoiceTrimmed = String(invoice).trim();
    if (!invoiceTrimmed) return { ok: false, error: 'empty invoice' };

    const ss = SpreadsheetApp.openById(SALES_SHEET_ID);
    const sheet = ss.getSheetByName(SALES_SHEET_NAME) || ss.getSheets()[0];
    if (!sheet) return { ok: false, error: 'Sales sheet not found' };

    const data = sheet.getDataRange().getValues();
    if (data.length < 3) return { ok: false, error: 'No data in sales sheet' };

    let headerRowIdx = -1;
    let headers = null;
    for (let i = 0; i < Math.min(5, data.length); i++) {
      const row = data[i];
      const hasInvoice = row.some(cell => {
        const s = String(cell || '').trim().toLowerCase();
        return s === 'invoice#' || s === 'invoice #' || s === 'invoice';
      });
      if (hasInvoice) {
        headerRowIdx = i;
        headers = row;
        break;
      }
    }
    if (headerRowIdx === -1) return { ok: false, error: 'Header row not found' };

    const findCol = (names) => {
      for (const name of names) {
        const target = name.toLowerCase().replace(/\s+/g, '').replace(/[?]/g, '');
        for (let c = 0; c < headers.length; c++) {
          const h = String(headers[c] || '').toLowerCase().replace(/\s+/g, '').replace(/[?]/g, '');
          if (h === target) return c;
        }
      }
      return -1;
    };

    const colInvoice = findCol(['Invoice#', 'Invoice #', 'Invoice']);
    const colPrint   = findCol(['Print?', 'Print', 'Printed']);

    if (colInvoice === -1) return { ok: false, error: 'Invoice column not found' };
    if (colPrint === -1)   return { ok: false, error: 'Print? column not found' };

    const targetUpper = invoiceTrimmed.toUpperCase();
    let targetRow = -1;

    for (let i = headerRowIdx + 1; i < data.length; i++) {
      const cellVal = String(data[i][colInvoice] || '').trim().toUpperCase();
      if (cellVal === targetUpper) {
        targetRow = i + 1;
        break;
      }
    }

    if (targetRow === -1) {
      return { ok: false, error: 'Invoice not found in sales sheet: ' + invoice };
    }

    sheet.getRange(targetRow, colPrint + 1).setValue('Yes');

    Logger.log('✓ Marked Print?=Yes for ' + invoice + ' at row ' + targetRow);
    return { ok: true, row: targetRow, invoice: invoice };

  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function testMarkSalesPrinted() {
  const invoice = 'IN00431766';
  const result = markSalesPrinted(invoice);
  Logger.log('========== TEST RESULT ==========');
  Logger.log('Success: ' + result.ok);
  if (result.ok) {
    Logger.log('Marked row: ' + result.row);
    Logger.log('Invoice: ' + result.invoice);
  } else {
    Logger.log('Error: ' + result.error);
  }
}

/* =====================================================
 * ★ CMS 데이터 저장/조회
 * ===================================================== */
/* ★ 2026-11-04 CMS 저장 방식 개선(v2)
 * [왜] ① 예전엔 동기화할 때마다 목록을 통째로 덮어써서, 출고지시 목록에서 빠진(피킹 시작된) 인보이스의 Item/수량이 사라졌음.
 *      ② 스크립트 속성 한 칸(최대 9KB, 약 200건)에 저장해서 건수가 많으면 저장 자체가 실패했음.
 * [어떻게] 받은 목록을 기존 데이터에 "합침"(같은 인보이스는 새 값으로) · 마지막으로 본 지 CMS_KEEP_DAYS_ 일 지난 것만 정리 ·
 *      여러 칸(각 8,000자 이하)에 나눠 저장. 칸들은 새 세대 번호로 먼저 다 쓴 뒤 안내표(cms_invoice_meta)를 바꾸고 옛 칸을 지움
 *      → 읽는 쪽은 언제 읽어도 한 세대 전체를 읽음(섞이지 않음).
 *      읽는 쪽(getCmsData/getCmsDataTimestamp/getCmsStatus)의 결과 모양은 예전과 같음({인보이스: {item, qty, …}}).
 *      예전 한 칸 저장(cms_invoice_data)도 처음 한 번 그대로 읽어서 합침. */
var CMS_KEEP_DAYS_ = 14;
var CMS_CHUNK_CHARS_ = 8000;
var CMS_MAX_CHARS_ = 300000;

function _cmsReadAll_() {
  const props = PropertiesService.getScriptProperties();
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const metaRaw = props.getProperty('cms_invoice_meta');
      if (metaRaw) {
        const meta = JSON.parse(metaRaw);
        let s = '';
        for (let i = 0; i < meta.n; i++) {
          const part = props.getProperty('cms_invoice_data_' + meta.gen + '_' + i);
          if (part == null) throw new Error('chunk missing');
          s += part;
        }
        return { map: JSON.parse(s || '{}'), ts: Number(meta.ts) || 0, meta: meta };
      }
      const legacy = props.getProperty('cms_invoice_data');
      return { map: legacy ? JSON.parse(legacy) : {}, ts: Number(props.getProperty('cms_invoice_timestamp') || 0), meta: null };
    } catch (e) {
      if (attempt === 1) return { map: {}, ts: 0, meta: null };
      Utilities.sleep(300); // 쓰는 중이던 순간이면 한 번 더
    }
  }
  return { map: {}, ts: 0, meta: null };
}

function _cmsWriteAll_(map, ts, oldMeta) {
  const props = PropertiesService.getScriptProperties();
  const s = JSON.stringify(map);
  const gen = String(ts);
  const chunks = {};
  let n = 0;
  for (let i = 0; i < s.length; i += CMS_CHUNK_CHARS_) { chunks['cms_invoice_data_' + gen + '_' + n] = s.substring(i, i + CMS_CHUNK_CHARS_); n++; }
  if (n === 0) { chunks['cms_invoice_data_' + gen + '_0'] = '{}'; n = 1; }
  props.setProperties(chunks); // 새 세대 칸들 먼저
  props.setProperty('cms_invoice_meta', JSON.stringify({ gen: gen, n: n, ts: ts, count: Object.keys(map).length, chars: s.length }));
  // 옛 세대 칸 + 예전 한 칸 저장 정리
  try {
    const keep = 'cms_invoice_data_' + gen + '_';
    props.getKeys().forEach(function (k) { if (k.indexOf('cms_invoice_data_') === 0 && k.indexOf(keep) !== 0) props.deleteProperty(k); }); // 옛 세대·중간에 끊긴 칸 모두
    if (props.getProperty('cms_invoice_data') != null) props.deleteProperty('cms_invoice_data');
    if (props.getProperty('cms_invoice_timestamp') != null) props.deleteProperty('cms_invoice_timestamp');
  } catch (eDel) { /* 정리 실패는 다음 저장 때 다시 */ }
  return s.length;
}

function receiveCmsData(dataStr) {
  let lock = null;
  try {
    if (!dataStr) return { ok: false, error: 'No data provided' };

    let invoiceMap = {};
    try {
      invoiceMap = JSON.parse(dataStr);
    } catch (e) {
      return { ok: false, error: 'Invalid JSON: ' + e.message };
    }

    if (typeof invoiceMap !== 'object' || invoiceMap === null || Array.isArray(invoiceMap)) {
      return { ok: false, error: 'Data must be an object' };
    }

    const count = Object.keys(invoiceMap).length;
    if (count === 0) {
      return { ok: false, error: 'Empty invoice map' };
    }

    lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) return { ok: false, error: '다른 저장이 진행 중 — 잠시 뒤 다시 눌러 주세요' };

    const now = Date.now();
    const cur = _cmsReadAll_();
    const merged = cur.map || {};
    // 받은 값으로 덮어쓰기(같은 인보이스는 최신 CMS 값), 마지막으로 본 시각 t 기록
    Object.keys(invoiceMap).forEach(function (k) {
      const inv = String(k || '').trim().toUpperCase();
      if (!inv) return;
      const v = invoiceMap[k] || {};
      merged[inv] = { item: v.item, qty: v.qty, t: now };
    });
    // 오래된 것 정리(마지막으로 본 지 CMS_KEEP_DAYS_ 일 넘은 것). t 가 없는 예전 데이터는 이번 시각으로 시작
    const cutoff = now - CMS_KEEP_DAYS_ * 86400000;
    Object.keys(merged).forEach(function (k) {
      const e = merged[k];
      if (!e || typeof e !== 'object') { delete merged[k]; return; }
      if (!e.t) e.t = cur.ts || now;
      if (e.t < cutoff) delete merged[k];
    });
    // 너무 커지면 오래된 것부터 정리
    let keys = Object.keys(merged);
    if (JSON.stringify(merged).length > CMS_MAX_CHARS_) {
      keys.sort(function (a, b) { return (merged[a].t || 0) - (merged[b].t || 0); });
      while (keys.length && JSON.stringify(merged).length > CMS_MAX_CHARS_) delete merged[keys.shift()];
    }

    const chars = _cmsWriteAll_(merged, now, cur.meta);
    const total = Object.keys(merged).length;
    const sizeKB = (chars / 1024).toFixed(2);
    Logger.log('✓ Stored CMS data: received ' + count + ', total ' + total + ' invoices, ' + sizeKB + ' KB');

    return {
      ok: true,
      count: count,
      total: total,
      sizeKB: sizeKB,
      timestamp: now,
      message: count + ' invoices received, ' + total + ' kept'
    };

  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    try { if (lock) lock.releaseLock(); } catch (eL) { /* 무시 */ }
  }
}

function getCmsData() {
  try {
    return _cmsReadAll_().map || {};
  } catch (e) {
    return {};
  }
}

function getCmsDataTimestamp() {
  try {
    return _cmsReadAll_().ts || 0;
  } catch (e) {
    return 0;
  }
}

function clearCmsData() {
  try {
    const props = PropertiesService.getScriptProperties();
    props.getKeys().forEach(function (k) { if (k.indexOf('cms_invoice_data_') === 0) props.deleteProperty(k); }); // 모든 세대 칸
    props.deleteProperty('cms_invoice_meta');
    props.deleteProperty('cms_invoice_data');
    props.deleteProperty('cms_invoice_timestamp');
    return true;
  } catch (e) {
    return false;
  }
}

function testGetCmsData() {
  const data = getCmsData();
  const timestamp = getCmsDataTimestamp();
  const count = Object.keys(data).length;

  Logger.log('========== CMS DATA STATUS ==========');
  Logger.log('Count: ' + count);
  Logger.log('Last update: ' + (timestamp ? new Date(timestamp).toISOString() : 'Never'));

  if (count > 0) {
    Logger.log('--- Sample (first 5) ---');
    let i = 0;
    for (const inv in data) {
      if (i++ >= 5) break;
      Logger.log(inv + ' → item: ' + data[inv].item + ', qty: ' + data[inv].qty);
    }
  }
}

function getCmsStatus() {
  try {
    const _cur = _cmsReadAll_(); // ★ 2026-11-04 한 번만 읽음
    const cmsData = _cur.map || {};
    const timestamp = _cur.ts || 0;
    const count = Object.keys(cmsData).length;

    return {
      ok: true,
      count: count,
      timestamp: timestamp,
      hasData: count > 0,
      ageMinutes: timestamp > 0 ? Math.floor((Date.now() - timestamp) / 60000) : -1
    };
  } catch (err) {
    return {
      ok: false,
      error: String(err),
      count: 0,
      timestamp: 0,
      hasData: false
    };
  }
}

/* =====================================================
 * ★ Revenue Summary
 * ===================================================== */
function getRevenueSummary() {
  try {
    // ★ 2026-08-19 신규(긴급) — index.html 로드 시마다(+30분마다 자동) 부르는데,
    //   여러 매니저가 거의 동시에 페이지를 열면 한꺼번에 몰릴 수 있어서 30초
    //   캐시로 완화(어차피 30분 주기라 30초 정도는 지연으로 느낄 수준이 아님).
    const _cache = CacheService.getScriptCache();
    const _cacheKey = 'revenueSummary_v1';
    const _cached = _cacheGetChunked_(_cache, _cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
    // ★ 2026-11-13 v47(속도 — 로드맵 6-4) — 예전엔 30초마다 Jobs 시트 + 보관 파일 Jobs 전체를 다시 읽었음(한 번에 7~10초, 매니저 화면을 열 때마다).
    //   이제 listJobs 와 같은 방식: 캐시에 '읽기 시작 시점의 데이터 버전'을 붙여 두고, 버전이 같으면 최대 10분 재사용.
    //   금액·상태·출고일·피커를 바꾸는 저장은 모두 버전을 바꾸므로 바로 새로 계산. 저장 직후 10초 안에 읽은 값은 30초만 보관(예전과 같음).
    //   (형식: 버전|만든시각|내용) 만든 지 30초 안이면 버전이 달라도 씀 — 예전(30초 캐시)과 같은 최소 보관(바쁠 때 매 요청 재계산 방지).
    if (_cached) {
      const _p = _cached.split('|', 2);
      const _b2 = _p.length === 2 ? _p[0].length + 1 + _p[1].length : -1;
      const _age = Date.now() - (Number(_p[1]) || 0);
      if (_b2 > 0 && _cached.charAt(_b2) === '|' && (_p[0] === String(getVersion_()) || (_age >= 0 && _age < 30000))) {
        try { return JSON.parse(_cached.substring(_b2 + 1)); } catch (eP) { /* 새로 계산 */ }
      }
    }
    const _verAtStart = String(getVersion_());

    const tz = scriptTz_();
    const summary = {};

    // ★ 2026-09-04 긴급 버그 수정 — 이 함수가 지금까지 "살아있는" Jobs 시트만
    //   읽고 있었음. archiveOldJobs가 검수완료 후 30일 지난 오더를 Archive_Jobs로
    //   옮기면(정상 동작 — 이번 주에 관련 버그를 고쳐서 이제서야 제대로 작동함),
    //   그 오더의 매출이 월별 통계에서 통째로 사라지는 심각한 문제가 있었음
    //   (실제로 AUG 2026 매출이 하루 사이 $4,052,114.31 → $3,543,600.23로 줄어든
    //   것으로 확인됨). 보관(Archive) 여부와 무관하게 매출 통계는 항상 정확해야
    //   하므로, Archive_Jobs도 같이 훑어서 합산하도록 수정. 시트마다 헤더 위치가
    //   다를 수 있어(예: 예전 아카이브엔 나중에 추가된 컬럼이 없을 수 있음) 매번
    //   그 시트 자신의 헤더를 다시 읽어서 컬럼 인덱스를 찾음.
    // ★ v58 — 줄마다 [금액, 출고일 문자열, 피커] 만 뽑음(걸러내는 조건·날짜 변환은 v57 과 한 글자도 다르지 않음). 합산은 아래 addRows_ 에서 같은 순서로.
    function extractRevenueRows_(sh) {
      const out = [];
      if (!sh) return out;
      const lastRow = sh.getLastRow();
      if (lastRow < 2) return out;
      const lastCol = sh.getLastColumn();
      const norm = normalizeHeaderName_;
      const headerRow = _hdrRow_(sh, lastCol);
      const localHdr = {};
      headerRow.forEach((h, i) => { localHdr[norm(String(h || ''))] = i + 1; });

      const iAmount = localHdr[norm('Amount')];
      const iShip   = localHdr[norm('Ship Date')];
      const iStatus = localHdr[norm('Status')];
      const iPicker = localHdr[norm('Picker')];
      if (!iAmount || !iShip || !iStatus) return out; // 필요한 컬럼이 없는 시트는 안전하게 건너뜀

      // ★ v58 — 필요한 칸이 있는 구간만 읽기(예전: 1번 칸 ~ 마지막 칸 전부). 값·순서는 같음.
      const cols = [iAmount, iShip, iStatus].concat(iPicker ? [iPicker] : []);
      const c0 = Math.min.apply(null, cols), c1 = Math.max.apply(null, cols);
      const rows = sh.getRange(2, c0, lastRow - 1, c1 - c0 + 1).getValues();
      const oA = iAmount - c0, oS = iShip - c0, oT = iStatus - c0, oP = iPicker ? iPicker - c0 : -1;
      rows.forEach(function(r) {
        const status = String(r[oT] || '').trim().toLowerCase();
        if (status !== 'completed') return;

        const amount = parseFloat(r[oA]) || 0;
        if (amount <= 0) return;

        const shipVal = r[oS];
        if (!shipVal) return;

        let shipDateStr = '';
        if (Object.prototype.toString.call(shipVal) === '[object Date]' && !isNaN(shipVal)) {
          shipDateStr = fmtDate_(shipVal, tz, 'yyyy-MM-dd');
        } else {
          const s = String(shipVal).trim();
          if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
            shipDateStr = s.slice(0, 10);
          } else {
            const d = new Date(s);
            if (!isNaN(d.getTime())) {
              shipDateStr = fmtDate_(d, tz, 'yyyy-MM-dd');
            }
          }
        }
        if (!shipDateStr) return;

        const picker   = String((oP >= 0 ? r[oP] : '') || '').trim() || 'Unknown';
        out.push([amount, shipDateStr, picker]);
      });
      return out;
    }
    function addRows_(list) {
      list.forEach(function(x) {
        const amount = x[0], shipDateStr = x[1], picker = x[2];
        const monthKey = shipDateStr.slice(0, 7);

        if (!summary[monthKey]) {
          summary[monthKey] = { amount: 0, count: 0, byDate: {}, byPicker: {} };
        }
        const m = summary[monthKey];
        m.amount += amount;
        m.count++;

        if (!m.byDate[shipDateStr]) m.byDate[shipDateStr] = { amount: 0, count: 0 };
        m.byDate[shipDateStr].amount += amount;
        m.byDate[shipDateStr].count++;

        if (!m.byPicker[picker]) m.byPicker[picker] = { amount: 0, count: 0 };
        m.byPicker[picker].amount += amount;
        m.byPicker[picker].count++;
      });
    }

    addRows_(extractRevenueRows_(SHEET_()));
    // 보관 파일 — 못 열면 예전처럼 오류 응답(합계가 조용히 줄지 않게, ArchiveStore.gs)
    const _arcSh = (typeof arcSheet_ === 'function' ? arcSheet_(ARCHIVE_PREFIX + JOBS_SHEET) : _arcMainOrThrow_(ss_(), ARCHIVE_PREFIX + JOBS_SHEET)); // ★ 2026-11-03 — 보관용 파일 전환 시 그쪽
    // ★ v58 — 보관 파일의 '완료 오더 목록'은 줄 수·칸 수·시간대가 같으면 30분 동안 다시 씀(보관으로 줄이 옮겨지면 줄 수가 바뀌어 바로 다시 읽음)
    let _arcRows = null, _arcSig = '';
    try {
      if (_arcSh) {
        let _fid = ''; try { _fid = String(_arcSh.getParent().getId()); } catch (eFid) { _fid = ''; }
        _arcSig = 'v1|' + _fid + '|' + _arcSh.getSheetName() + '|' + _arcSh.getLastRow() + '|' + _arcSh.getLastColumn() + '|' + tz; // 보관 파일이 바뀌면(다른 파일) 바로 다시 읽음
        const _ac = _cacheGetChunked_(CacheService.getScriptCache(), 'revArcRows_v1');
        if (_ac && _ac.indexOf(_arcSig + '\n') === 0) {
          const _parsed = JSON.parse(_ac.substring(_arcSig.length + 1));
          if (Array.isArray(_parsed)) _arcRows = _parsed;
        }
      }
    } catch (eArcC) { _arcRows = null; }
    if (!_arcRows) {
      _arcRows = extractRevenueRows_(_arcSh);
      // 금액이 무한대 같은 이상한 값이면(JSON 으로 저장하면 값이 바뀜) 저장하지 않음 — 다음에도 시트에서 읽어 예전과 같은 합계
      try { if (_arcSig && _arcRows.every(function (x) { return isFinite(x[0]); })) _cachePutChunked_(CacheService.getScriptCache(), 'revArcRows_v1', _arcSig + '\n' + JSON.stringify(_arcRows), 1800); } catch (eArcP) { /* 저장 실패 — 다음에 다시 읽을 뿐 */ }
    }
    addRows_(_arcRows);

    Object.keys(summary).forEach(function(k) {
      summary[k].amount = Math.round(summary[k].amount * 100) / 100;
      Object.keys(summary[k].byDate).forEach(function(d) {
        summary[k].byDate[d].amount = Math.round(summary[k].byDate[d].amount * 100) / 100;
      });
      Object.keys(summary[k].byPicker).forEach(function(p) {
        summary[k].byPicker[p].amount = Math.round(summary[k].byPicker[p].amount * 100) / 100;
      });
    });

    const _result = { ok: true, summary: summary };
    try {
      const _payload = _verAtStart + '|' + Date.now() + '|' + JSON.stringify(_result); // ★ v47 — 버전·만든 시각을 앞에
      const _verAge = Date.now() - (Number(_verAtStart) || 0);
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, (_verAge >= 0 && _verAge < 10000) ? 30 : 600); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시)
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    return _result;

  } catch(e) {
    return { ok: false, error: String(e), summary: {} };
  }
}

function testRevenueSummary() {
  var result = getRevenueSummary();
  Logger.log(JSON.stringify(result));
}

/* =====================================================
 * ★★★ 출고 예정 대시보드 — getShipSchedule (신규 추가)
 *
 * 기준:
 *   - 창고 Jobs 시트 (SS_ID)
 *   - startTime 없는 것 = 미피킹
 *   - archived != true
 *   - status != 'completed'
 *
 * 영업일 계산:
 *   - 주말(토/일) 스킵
 *   - 미국 연방 공휴일 스킵
 *
 * 반환 예시:
 * {
 *   ok: true,
 *   schedule: {
 *     overdue: { count:3, amount:5200, byTruck:{UPS:{count:2,amount:3000},...}, byPicker:{...} },
 *     today:   { count:15, amount:25430, byTruck:{...}, byPicker:{...} },
 *     d1:      { count:23, amount:42180, byTruck:{...}, byPicker:{...} },
 *     d2:      { count:8,  amount:15290, byTruck:{...}, byPicker:{...} }
 *   },
 *   dates: { today:'2026-05-28', d1:'2026-05-29', d2:'2026-06-01' },
 *   asOf: '2026-05-28 09:39:11'
 * }
 * ===================================================== */
function getShipSchedule() {
  try {
    // ★ 2026-08-19 신규(긴급) — index.html이 5분마다 자동 조회 + 페이지 로드
    //   시 즉시 1회 조회하는데, 여러 매니저가 거의 동시에 페이지를 열면
    //   한꺼번에 몰릴 수 있어서 60초 캐시로 완화(5분 주기 대비 충분히 짧음).
    var _cache = CacheService.getScriptCache();
    var _cacheKey = 'shipSchedule_v1';
    var _cached = _cacheGetChunked_(_cache, _cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
    if (_cached) return JSON.parse(_cached);

    var tz = scriptTz_(); // America/Los_Angeles

    // ── 미국 연방 공휴일 2025-2027 ──────────────────────────
    var HOLIDAYS = {
      '2025-01-01':1,'2025-01-20':1,'2025-02-17':1,'2025-05-26':1,
      '2025-06-19':1,'2025-07-04':1,'2025-09-01':1,'2025-10-13':1,
      '2025-11-11':1,'2025-11-27':1,'2025-12-25':1,
      '2026-01-01':1,'2026-01-19':1,'2026-02-16':1,'2026-05-25':1,
      '2026-06-19':1,'2026-07-03':1,'2026-09-07':1,'2026-10-12':1,
      '2026-11-11':1,'2026-11-26':1,'2026-12-25':1,
      '2027-01-01':1,'2027-01-18':1,'2027-02-15':1,'2027-05-31':1,
      '2027-06-18':1,'2027-07-05':1,'2027-09-06':1,'2027-10-11':1,
      '2027-11-11':1,'2027-11-25':1,'2027-12-24':1
    };

    function fmtDate(d) {
      return fmtDate_(d, tz, 'yyyy-MM-dd');
    }

    function isBizDay(s) {
      var d = new Date(s + 'T12:00:00');
      return d.getDay() !== 0 && d.getDay() !== 6 && !HOLIDAYS[s];
    }

    // N번째 영업일 계산 (주말+공휴일 스킵)
    function addBizDays(baseStr, n) {
      var d = new Date(baseStr + 'T12:00:00');
      var count = 0;
      while (count < n) {
        d.setDate(d.getDate() + 1);
        if (isBizDay(fmtDate(d))) count++;
      }
      return fmtDate(d);
    }

    // ── 오늘 날짜 (LA 기준) ─────────────────────────────────
    var today = fmtDate(new Date());
    var d1    = addBizDays(today, 1);   // 내일 (다음 영업일)
    var d2    = addBizDays(today, 2);   // 모레 (다다음 영업일)

    Logger.log('[ShipSchedule] today=' + today + ', d1=' + d1 + ', d2=' + d2);

    // ── 창고 Jobs 시트 읽기 ─────────────────────────────────
    var sh      = SHEET_();
    var hdr     = headerMapCached_();
    var norm    = normalizeHeaderName_;
    var lastRow = sh.getLastRow();

    // 빈 버킷 생성 헬퍼
    function emptyBucket() {
      return { count: 0, amount: 0, byTruck: {}, byPicker: {} };
    }

    var buckets = {
      overdue:    emptyBucket(),
      today:      emptyBucket(),
      d1:         emptyBucket(),
      d2:         emptyBucket(),
      later:      emptyBucket(),
      inprogress: emptyBucket()
    };

    if (lastRow < 2) {
      return {
        ok: true,
        schedule: buckets,
        dates: { today: today, d1: d1, d2: d2 },
        asOf: fmtDate_(new Date(), tz, 'yyyy-MM-dd HH:mm:ss')
      };
    }

    // ── 컬럼 인덱스 찾기 ────────────────────────────────────
    var iInvoice = hdr[norm('Invoice')];
    var iAmount = hdr[norm('Amount')];
    var iShip   = hdr[norm('Ship Date')];
    var iTruck  = hdr[norm('Trucking')];
    var iPicker = hdr[norm('Picker')];
    var iStart  = hdr[norm('Start Time')] || hdr[norm('Start')];
    var iStartISO = hdr[norm('StartAtISO')];
    var iArch   = hdr[norm('archived')];
    var iStatus = hdr[norm('Status')];

    var lastCol = sh.getLastColumn();
    var rows    = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();

    var processed = 0, skipped = 0;

    rows.forEach(function(r) {
      // 아카이브된 것 제외
      var arch = String(r[(iArch || 1) - 1] || '').toLowerCase().trim();
      if (arch === 'true' || arch === '1' || arch === 'y' || arch === 'yes') {
        skipped++; return;
      }

      // 완료된 것은 무조건 제외 (카드에 표시 안 함)
      var status = iStatus ? String(r[iStatus - 1] || '').toLowerCase().trim() : '';
      if (status === 'completed') { skipped++; return; }

      var amount = parseFloat(r[(iAmount || 1) - 1]) || 0;
      var truck  = String(r[(iTruck  || 1) - 1] || '').trim() || 'Other';
      var picker = String(r[(iPicker || 1) - 1] || '').trim() || '미배정';
      // ★ 인보이스 끝 4자리 (작업자가 들고 있는 종이 식별용)
      // 분할 오더(IN00444397_01)는 "본체 끝4자리 + 접미사" → "4397_01" 로 표시
      var invFull = iInvoice ? String(r[iInvoice - 1] || '').trim() : '';
      var inv4 = '';
      if (invFull) {
        var usIdx = invFull.indexOf('_');
        if (usIdx >= 0) {
          var base = invFull.slice(0, usIdx);
          var suffix = invFull.slice(usIdx); // "_01" 포함
          inv4 = base.slice(-4) + suffix;
        } else {
          inv4 = invFull.slice(-4);
        }
      }

      // 버킷에 합산하는 헬퍼 (startISO: 진행중 작업의 시작 시각, 경과시간 계산용)
      function addToBucket(bucketName, startISO) {
        var b = buckets[bucketName];
        b.count++;
        b.amount += amount;
        if (!b.byTruck[truck])  b.byTruck[truck]  = { count: 0, amount: 0 };
        b.byTruck[truck].count++;
        b.byTruck[truck].amount += amount;
        if (!b.byPicker[picker]) b.byPicker[picker] = { count: 0, amount: 0, oldestStart: '', trucks: {}, invoices: [] };
        b.byPicker[picker].count++;
        b.byPicker[picker].amount += amount;
        // ★ 작업자별 Trucking 종류 집계 (이 사람이 UPS/PU 중 무엇을 잡았는지)
        if (!b.byPicker[picker].trucks[truck]) b.byPicker[picker].trucks[truck] = 0;
        b.byPicker[picker].trucks[truck]++;
        // ★ 작업자별 인보이스 끝 4자리 목록 (어떤 오더를 들고 있는지)
        if (inv4 && b.byPicker[picker].invoices.indexOf(inv4) < 0) {
          b.byPicker[picker].invoices.push(inv4);
        }
        // ★ 작업자별 가장 오래된 시작 시각 추적 (가장 오래 잡고 있는 작업 = 병목 신호)
        if (startISO) {
          var cur = b.byPicker[picker].oldestStart;
          if (!cur || startISO < cur) b.byPicker[picker].oldestStart = startISO;
        }
        processed++;
      }

      // ★ Start Time 있음 = 현재 진행 중 (날짜 무관)
      var startVal = iStart ? String(r[iStart - 1] || '').trim() : '';
      if (startVal) {
        // 경과시간 계산용 ISO 시각 (StartAtISO 우선, 없으면 오늘+Start Time 조합)
        var startISO = '';
        if (iStartISO) {
          var isoRaw = r[iStartISO - 1];
          if (isoRaw instanceof Date && !isNaN(isoRaw)) {
            startISO = fmtDate_(isoRaw, tz, "yyyy-MM-dd'T'HH:mm:ss");
          } else {
            startISO = String(isoRaw || '').trim();
          }
        }
        // StartAtISO가 없으면 오늘 날짜 + Start Time(HH:mm) 으로 추정
        if (!startISO && /^\d{1,2}:\d{2}/.test(startVal)) {
          startISO = today + 'T' + startVal.slice(0,5) + ':00';
        }
        addToBucket('inprogress', startISO);
        return;
      }

      // ★ Start Time 없음 = 미피킹 → Ship Date 기준 날짜 버킷
      var shipRaw = iShip ? r[iShip - 1] : null;
      if (!shipRaw) { skipped++; return; }

      var shipStr = '';
      if (Object.prototype.toString.call(shipRaw) === '[object Date]' && !isNaN(shipRaw)) {
        shipStr = fmtDate(shipRaw);
      } else {
        var s = String(shipRaw).trim().split('T')[0];
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) shipStr = s.slice(0, 10);
      }
      if (!shipStr) { skipped++; return; }

      var bucket = null;
      if      (shipStr < today)       bucket = 'overdue';
      else if (shipStr === today)      bucket = 'today';
      else if (shipStr === d1)         bucket = 'd1';
      else if (shipStr === d2)         bucket = 'd2';
      else                             bucket = 'later'; // d2 이후(범위 밖) → Later 버킷

      if (!bucket) { skipped++; return; }

      addToBucket(bucket, '');
    });

    Logger.log('[ShipSchedule] processed=' + processed + ', skipped=' + skipped);
    Logger.log('[ShipSchedule] overdue=' + buckets.overdue.count
      + ' today=' + buckets.today.count
      + ' d1='    + buckets.d1.count
      + ' d2='    + buckets.d2.count
      + ' later=' + buckets.later.count
      + ' inprogress=' + buckets.inprogress.count);

    // ── 금액 소수점 2자리 반올림 ────────────────────────────
    ['overdue','today','d1','d2','later','inprogress'].forEach(function(key) {
      var b = buckets[key];
      b.amount = Math.round(b.amount * 100) / 100;
      Object.keys(b.byTruck).forEach(function(k) {
        b.byTruck[k].amount = Math.round(b.byTruck[k].amount * 100) / 100;
      });
      Object.keys(b.byPicker).forEach(function(k) {
        b.byPicker[k].amount = Math.round(b.byPicker[k].amount * 100) / 100;
      });
    });

    var _result = {
      ok: true,
      schedule: buckets,
      dates: { today: today, d1: d1, d2: d2 },
      asOf: fmtDate_(new Date(), tz, 'yyyy-MM-dd HH:mm:ss')
    };
    try {
      var _payload = JSON.stringify(_result);
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, 60); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시)
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    return _result;

  } catch(e) {
    Logger.log('[ShipSchedule] ERROR: ' + String(e));
    return {
      ok: false,
      error: String(e),
      schedule: {},
      dates: {}
    };
  }
}

/**
 * 테스트 함수 — GAS 에디터에서 직접 실행해서 결과 확인
 * 실행 방법: 함수 선택 드롭다운 → testShipSchedule → ▶ 실행
 */
function testShipSchedule() {
  var result = getShipSchedule();
  Logger.log('========== ShipSchedule TEST ==========');
  Logger.log('ok: ' + result.ok);
  if (!result.ok) { Logger.log('ERROR: ' + result.error); return; }
  Logger.log('Dates: today=' + result.dates.today
    + ', d1=' + result.dates.d1
    + ', d2=' + result.dates.d2);
  Logger.log('asOf: ' + result.asOf);
  Logger.log('--- Overdue (지연) ---');
  Logger.log('  count=' + result.schedule.overdue.count + ', amount=$' + result.schedule.overdue.amount);
  Logger.log('  byTruck: ' + JSON.stringify(result.schedule.overdue.byTruck));
  Logger.log('--- Today (오늘) ---');
  Logger.log('  count=' + result.schedule.today.count + ', amount=$' + result.schedule.today.amount);
  Logger.log('  byTruck: ' + JSON.stringify(result.schedule.today.byTruck));
  Logger.log('  byPicker: ' + JSON.stringify(result.schedule.today.byPicker));
  Logger.log('--- D1 (내일) ---');
  Logger.log('  count=' + result.schedule.d1.count + ', amount=$' + result.schedule.d1.amount);
  Logger.log('--- D2 (모레) ---');
  Logger.log('  count=' + result.schedule.d2.count + ', amount=$' + result.schedule.d2.amount);
  Logger.log('--- In Progress (진행중) ---');
  Logger.log('  count=' + result.schedule.inprogress.count + ', amount=$' + result.schedule.inprogress.amount);
  Logger.log('  byPicker: ' + JSON.stringify(result.schedule.inprogress.byPicker));
  Logger.log('=======================================');
}

/* =====================================================
 * ★★★ 작업자별 일일 KPI — getWorkerKPI (신규 추가)
 *
 * 기준: 창고 Jobs 시트
 *   - status === 'completed' 인 오더만 (그날 완료한 작업)
 *   - 완료일(EndAtISO 우선, 없으면 endTime의 날짜)이 지정 날짜와 같은 것
 *   - dateStr 미지정 시 오늘(LA) 기준
 *
 * 반환:
 * {
 *   ok: true,
 *   date: '2026-06-08',
 *   workers: [
 *     { picker, jobs, sku, qty, amount, avgMinutes, totalMinutes,
 *       inspPass, inspIssues, inspPending }
 *   ],
 *   totals: { jobs, sku, qty, amount, inspPass, inspIssues, inspPending },
 *   asOf: 'yyyy-MM-dd HH:mm:ss'
 * }
 * ===================================================== */
function getWorkerKPI(dateStr) {
  try {
    var tz = scriptTz_();
    var targetDate = String(dateStr || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      targetDate = fmtDate_(new Date(), tz, 'yyyy-MM-dd');
    }

    var sh   = SHEET_();
    var hdr  = headerMapCached_();
    var norm = normalizeHeaderName_;
    var lastRow = sh.getLastRow();

    var empty = {
      ok: true, date: targetDate, workers: [],
      totals: { jobs:0, sku:0, qty:0, amount:0, inspPass:0, inspIssues:0, inspPending:0 },
      asOf: fmtDate_(new Date(), tz, 'yyyy-MM-dd HH:mm:ss')
    };
    if (lastRow < 2) return empty;

    var iPicker  = hdr[norm('Picker')];
    var iAmount  = hdr[norm('Amount')];
    var iSku     = hdr[norm('SKU Count')];
    var iQty     = hdr[norm('Total Qty')];
    var iStatus  = hdr[norm('Status')];
    var iEndISO  = hdr[norm('EndAtISO')];
    var iEnd     = hdr[norm('End Time')] || hdr[norm('End')];
    var iProcMin = hdr[norm('Processing Minutes')];
    var iInsp    = hdr[norm('Inspection')];
    var iArch    = hdr[norm('archived')];

    var lastCol = sh.getLastColumn();
    var rows = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();

    // 완료일 추출: EndAtISO(앞 10자리) 우선, 없으면 패스(날짜 불명)
    function completedDateOf(r) {
      if (iEndISO) {
        var v = r[iEndISO - 1];
        if (v instanceof Date && !isNaN(v)) return fmtDate_(v, tz, 'yyyy-MM-dd');
        var s = String(v || '').trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
      }
      return '';
    }

    var map = {}; // picker -> kpi
    function bucket(p) {
      if (!map[p]) map[p] = { picker:p, jobs:0, sku:0, qty:0, amount:0,
        totalMinutes:0, _minCount:0, inspPass:0, inspIssues:0, inspPending:0 };
      return map[p];
    }

    rows.forEach(function(r) {
      // 완료된 것만
      var status = iStatus ? String(r[iStatus - 1] || '').toLowerCase().trim() : '';
      if (status !== 'completed') return;

      // 완료일이 지정 날짜와 같은 것만
      var cd = completedDateOf(r);
      if (cd !== targetDate) return;

      var picker = String(r[(iPicker || 1) - 1] || '').trim() || '(Unknown)';
      var b = bucket(picker);

      b.jobs++;
      b.sku    += parseInt(r[(iSku || 1) - 1], 10) || 0;
      b.qty    += parseInt(r[(iQty || 1) - 1], 10) || 0;
      b.amount += parseFloat(r[(iAmount || 1) - 1]) || 0;

      // 처리시간 (Processing Minutes, 0/빈값 제외)
      if (iProcMin) {
        var pm = parseFloat(r[iProcMin - 1]);
        if (!isNaN(pm) && pm > 0) { b.totalMinutes += pm; b._minCount++; }
      }

      // 검수 결과
      var insp = iInsp ? String(r[iInsp - 1] || '').trim() : '';
      if (insp.indexOf('PASS') >= 0)        b.inspPass++;
      else if (insp.indexOf('ISSUES') >= 0) b.inspIssues++;
      else                                  b.inspPending++;
    });

    var workers = [];
    var totals = { jobs:0, sku:0, qty:0, amount:0, inspPass:0, inspIssues:0, inspPending:0 };
    Object.keys(map).forEach(function(p) {
      var b = map[p];
      var avg = b._minCount > 0 ? Math.round(b.totalMinutes / b._minCount) : 0;
      workers.push({
        picker: b.picker,
        jobs: b.jobs,
        sku: b.sku,
        qty: b.qty,
        amount: Math.round(b.amount * 100) / 100,
        avgMinutes: avg,
        totalMinutes: Math.round(b.totalMinutes),
        inspPass: b.inspPass,
        inspIssues: b.inspIssues,
        inspPending: b.inspPending
      });
      totals.jobs += b.jobs; totals.sku += b.sku; totals.qty += b.qty;
      totals.amount += b.amount;
      totals.inspPass += b.inspPass; totals.inspIssues += b.inspIssues; totals.inspPending += b.inspPending;
    });
    totals.amount = Math.round(totals.amount * 100) / 100;

    // 완료 건수 내림차순 정렬
    workers.sort(function(a, z) { return z.jobs - a.jobs; });

    return {
      ok: true,
      date: targetDate,
      workers: workers,
      totals: totals,
      asOf: fmtDate_(new Date(), tz, 'yyyy-MM-dd HH:mm:ss')
    };

  } catch(e) {
    return { ok: false, error: String(e), workers: [], totals: {} };
  }
}

/* ---------------------------------------------------------------------
 * buildMovedToPackingMap_() — BatchCustomers 시트를 한 번만 읽어서
 * {invoice: movedToPacking(boolean)} 맵으로 만듦. 여러 인보이스를
 * 한꺼번에 조회할 때(오늘 목록, 시트 미리보기) 인보이스마다 따로
 * 시트를 뒤지지 않도록 공통 재사용.
 * ------------------------------------------------------------------- */
function buildMovedToPackingMap_() {
  const map = {};
  try {
    const bc = bcustSheetSafe_();
    const last = bc.getLastRow();
    if (last >= 2) {
      // ★ 2026-08-05 수정(매니저 요청) — 예전엔 K컬럼(MovedToPacking, TV 카드가
      //   핑크로 바뀌는 순간 = "패킹존 이동 필요"로 표시된 시각)을 기준으로 영업
      //   공유 페이지의 "Moved" 상태를 판단했음. 그런데 실제로는 검수팀이 핑크로
      //   바꿔서 "가지고 가라"고 표시해도, 출고팀이 실제로 가져가지 않으면 아직
      //   이동한 게 아님 — 진짜 이동 완료 시점은 TV 카드가 파랑으로 바뀌는 순간
      //   (L컬럼, TakenOut)임. 그래서 이제 L컬럼을 기준으로 판단하도록 변경.
      //   12번째 컬럼(L)까지 읽어야 하므로 범위를 11→12로 확장.
      bc.getRange(2, 1, last - 1, 12).getValues().forEach(r => {
        const inv = String(r[1] || '').trim();
        if (!inv) return;
        map[inv] = !!r[11]; // r[11] = L컬럼(TakenOut) — 나중 행(더 최근 배치)이 앞선 값을 덮어씀 = 최신 상태 유지
      });
    }
  } catch (e) { /* best-effort */ }

  // ★ 2026-08-06 신규 — 단독 오더(총량피킹 배치가 아예 없는 오더)는 위 BatchCustomers
  //   경로로는 절대 true가 될 수 없어서, Jobs 시트의 수동 표시(PackingMovedManual)도
  //   같이 OR로 합쳐줌. 이미 배치 기반으로 true인 건 안 건드림(덮어쓰지 않음).
  try {
    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const iInv = hdr[norm('Invoice')];
    const iManual = hdr[norm('PackingMovedManual')];
    const lastRow = sh.getLastRow();
    if (iInv && iManual && lastRow >= 2) {
      const invVals = _jobsCol_(sh, iInv, lastRow - 1);
      const manualVals = _jobsCol_(sh, iManual, lastRow - 1);
      for (let i = 0; i < invVals.length; i++) {
        const inv = String(invVals[i][0] || '').trim();
        if (!inv) continue;
        if (manualVals[i][0]) map[inv] = true; // 이미 true였으면 그대로, false/미기록이었으면 true로 승격
      }
    }
  } catch (e) { /* best-effort */ }

  return map;
}

/* ---------------------------------------------------------------------
 * ensureShippedCol_() — ★ 2026-10-02 신규(영업↔출고 소통 개선: TK 출고 확인)
 * Jobs 시트에 Shipped/ShippedAt/ShippedBy 컬럼을 추가한다(없으면 자동 생성 —
 * ensurePaymentStatusCol_/ensureManualPackingCol_와 완전히 동일한 패턴).
 *
 * 왜 필요한가 — 출고팀이 TK(트럭킹) 디멘션을 올려두면, 영업팀은 그 값으로
 * 트럭킹 담당자에게 배차를 요청한다. 그런데 "실제로 이 팔렛이 트럭에
 * 실려 나갔는지"는 그동안 아무 데도 기록되지 않아서, 영업/출고 양쪽 다
 * 매번 서로에게 전화·카톡으로 확인해야 했다. 이 컬럼은 배차 담당자가
 * 직접 체크하는 단일 진실(single source of truth)을 만든다.
 * ------------------------------------------------------------------- */
function ensureShippedCol_(sh) {
  const lastCol = sh.getLastColumn();
  if (lastCol === 0) return { iShipped: 0, iAt: 0, iBy: 0 };
  const headers = _hdrRow_(sh, lastCol);
  let iShipped = 0, iAt = 0, iBy = 0;
  headers.forEach((h, i) => {
    const v = String(h).trim().toLowerCase();
    if (v === 'shipped') iShipped = i + 1;
    else if (v === 'shippedat') iAt = i + 1;
    else if (v === 'shippedby') iBy = i + 1;
  });
  const add = [];
  if (!iShipped) add.push('Shipped');
  if (!iAt) add.push('ShippedAt');
  if (!iBy) add.push('ShippedBy');
  if (add.length) {
    const curLastCol = sh.getLastColumn();
    sh.insertColumnsAfter(curLastCol, add.length);
    sh.getRange(1, curLastCol + 1, 1, add.length).setValues([add]);
    __HDR_CACHE = null;
    let nextCol = curLastCol + 1;
    add.forEach(name => {
      if (name === 'Shipped') iShipped = nextCol;
      else if (name === 'ShippedAt') iAt = nextCol;
      else if (name === 'ShippedBy') iBy = nextCol;
      nextCol++;
    });
  }
  return { iShipped: iShipped, iAt: iAt, iBy: iBy };
}

/* ---------------------------------------------------------------------
 * buildShippedMap_() — Jobs 시트를 한 번만 읽어서
 * {invoice: {shipped, shippedAt, shippedBy}} 맵으로 만듦. getSalesTodayList/
 * getSalesOverview가 TK 출고 상태를 붙일 때 재사용한다
 * (buildMovedToPackingMap_와 동일한 "한 번 읽고 재사용" 원칙 — 인보이스마다
 * 따로 시트를 뒤지지 않음).
 * ------------------------------------------------------------------- */
function buildShippedMap_() {
  const map = {};
  try {
    const sh = SHEET_();
    const cols = ensureShippedCol_(sh);
    if (!cols.iShipped) return map;
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return map;
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const iInv = hdr[norm('Invoice')];
    if (!iInv) return map;
    const n = lastRow - 1;
    const invVals = _jobsCol_(sh, iInv, n);
    const shippedVals = _jobsCol_(sh, cols.iShipped, n);
    const atVals = cols.iAt ? _jobsCol_(sh, cols.iAt, n) : null;
    const byVals = cols.iBy ? _jobsCol_(sh, cols.iBy, n) : null;
    for (let i = 0; i < n; i++) {
      const inv = String(invVals[i][0] || '').trim();
      if (!inv) continue;
      map[inv] = {
        shipped: !!shippedVals[i][0],
        shippedAt: atVals ? _tsToIso_(atVals[i][0]) : '', // ★ 2026-10-04 — Date로 굳어진 옛 셀도 같은 형식으로(정렬 일관성)
        shippedBy: byVals ? String(byVals[i][0] || '') : ''
      };
    }
  } catch (e) { /* best-effort — 실패해도 호출부는 shipped:false로 안전하게 처리됨 */ }
  return map;
}

/* ---------------------------------------------------------------------
 * setShippedStatus(data) — ★ 2026-10-02 신규. Sales Lookup "Shipping Status"
 * 탭에서 트럭킹 배차 담당자가 직접 체크. 로그인 불필요(Dims 입력·패킹존
 * 이동 표시와 동일한 원칙 — 창고 현장 공유 화면에서 바로 씀).
 *
 * 서버측 안전장치(클라이언트 UI 제약과 별개로 반드시 다시 검증 —
 * updateOrderMethod/updatePaymentStatus와 동일한 설계 원칙):
 *  1) method가 TK가 아니면 거부 — 이 기능은 트럭킹 팔렛 전용.
 *  2) 이 인보이스가 다른 인보이스에 디멘션이 묶여있는(LINKED) 경우 거부 —
 *     반드시 대표(PRIMARY) 인보이스에서만 체크해야 값이 두 군데서 갈리지
 *     않는다(디멘션 자체가 이미 이 원칙으로 설계돼 있음 — linkDimensions 등 참고).
 *
 * 속도/안정성 메모(2026-10-01 Firestore 동시실행 장애 직후 설계) — 이 기능은
 * 하루 몇 번 클릭하는 저빈도 작업이라 Firestore 미러를 추가하지 않는다.
 * 기존 bumpVersion_()의 60초 캐시 무효화만으로 충분히 빠르고(저장 직후
 * 다음 조회부터 즉시 반영), 불필요하게 1분 동기화 사이클의 무게를 늘리지
 * 않는다 — 안정성을 위해 일부러 가볍게 유지함.
 *
 * 입력: { invoice, shipped(true|false), by }
 * ------------------------------------------------------------------- */
function setShippedStatus(data) {
  // ★ 2026-10-04 경량화(Sales Confirm과 같은 방식) — 값·검증 규칙·응답 형식은 그대로.
  //   예전엔 (1) Dimensions 시트 전체(buildDimsExistsMap_), (2) Mark Shipped 때 Jobs 전체
  //   컬럼을 읽는 buildSalesConfirmMap_/buildBolMap_, (3) 셀별 개별 읽기·쓰기,
  //   (4) 무거운 캐시 10개를 지우는 bumpVersion_ 을 매번 했음. 이제 헤더 1번 + 이 행 1번만
  //   읽어서 Trucking/컨펌/BOL을 전부 이 행에서 확인하고, 묶음 판정은 30초 캐시 DimLinks 맵,
  //   쓰기는 락 안에서 한 번에, 캐시 무효화는 bumpVersionLite_(). 응답에 timing 포함.
  const T0 = Date.now();
  const tm = {};
  const mark = function (k) { tm[k] = Date.now() - T0; };
  __PROF = tm; __PROF_T0 = T0; // ★ 구간별 측정 켜기(결과는 반환값 timing 에 포함)
  try {
    const invoice = String((data && data.invoice) || '').trim();
    const shipped = !!(data && data.shipped);
    const by = String((data && data.by) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };

    const sh = SHEET_();
    mark('open');
    const norm = normalizeHeaderName_;
    let ctx = _readJobRowFast_(sh, invoice);
    if (ctx.error) return { ok: false, error: ctx.error };
    let cols = _scanShippedCols_(ctx.headers);
    if (!cols.iShipped || !cols.iAt || !cols.iBy) {
      // 드문 경우(컬럼이 아직 없음): 기존 컬럼 추가 로직 그대로 사용 후 다시 읽기
      ensureShippedCol_(sh);
      ctx = _readJobRowFast_(sh, invoice);
      if (ctx.error) return { ok: false, error: ctx.error };
      cols = _scanShippedCols_(ctx.headers);
    }
    if (!cols.iShipped) return { ok: false, error: 'Shipped column unavailable (server setup) — please contact the administrator' };
    mark('row');

    const iTruck = ctx.hm[norm('Trucking')];
    const method = iTruck ? String(ctx.rowVals[iTruck - 1] || '').trim().toUpperCase() : '';
    const isTkMethod = (method === 'TK' || method === 'TRUCKING');
    // ★ 2026-10-07 — PU / UPS / PU & TK 도 출고 체크 가능(Order Detail Lookup 팝업). 조건은 아래에서 방식별로 다름.
    if (!isTkMethod && !_isNonTkShipMethod_(method)) {
      return { ok: false, error: 'Shipping can be marked for TK, UPS, PU and PU & TK orders only — this invoice is ' + (method || 'unknown') };
    }

    // 이 인보이스가 다른(대표) 인보이스에 디멘션이 묶여있으면 거부 — 대표에서만 체크
    let linkedTo = '';
    try { linkedTo = (buildDimLinksMap_().childToPrimary || {})[invoice] || ''; } catch (eL) { linkedTo = ''; }
    if (linkedTo) {
      return { ok: false, error: 'Linked order — check shipping status on primary invoice ' + linkedTo };
    }
    mark('links');

    // ★ 2026-10-07 — PU/UPS/PU & TK: Moved to Packing + Sales Confirm(PaymentStatus=paid)이 있어야 출고 체크 가능. BOL#/트럭킹 비용은 불필요. Undo는 항상 허용.
    if (shipped && !isTkMethod) {
      let iPay = 0, iManual = 0;
      ctx.headers.forEach(function (h, i) {
        const v = String(h).trim().toLowerCase();
        if (v === 'paymentstatus' && !iPay) iPay = i + 1;
        else if (v === 'packingmovedmanual' && !iManual) iManual = i + 1;
      });
      const paidNow = iPay ? String(ctx.rowVals[iPay - 1] || '').trim().toLowerCase() === 'paid' : false;
      if (!paidNow) return { ok: false, error: 'Sales must confirm this order before it can be marked shipped.' };
      let movedNow = __BULK_MP_ || (iManual ? !!ctx.rowVals[iManual - 1] : false); // ★ 2026-11-10 — 일괄 처리는 이미 확인함
      if (!movedNow) { try { movedNow = !!_packStateForInvoice_(invoice, false).mp; } catch (eMv) { movedNow = false; } }
      if (!movedNow) { try { const dd = getDimensions_(invoice); movedNow = !!(dd && dd.dims && dd.dims.length > 0); } catch (eDm) { movedNow = false; } }
      if (!movedNow) return { ok: false, error: 'This order must be moved to Packing before it can be marked shipped.' };
    }

    // ★ Sales Confirm과 BOL#이 없으면 출고 체크 불가(화면 + 서버 이중 방어). Undo는 항상 허용.
    if (shipped && isTkMethod) {
      const sc = _scanSalesConfirmCols_(sh, ctx.headers);
      const confirmedNow = sc.iConfirmed ? !!ctx.rowVals[sc.iConfirmed - 1] : false;
      if (!confirmedNow) {
        return { ok: false, error: 'Sales must confirm this order before it can be marked shipped.' };
      }
      const iBol = _scanBolCol_(ctx.headers);
      const bolNow = iBol ? _bolText_(ctx.rowVals[iBol - 1]) : ''; // ★ 2026-11-03 — 날짜로 바뀐 BOL# 도 '입력됨'으로 봄(표시는 확인 필요)
      if (!bolNow) {
        return { ok: false, error: 'A BOL# must be entered before this order can be marked shipped.' };
      }
      // ★ 2026-10-05 — 트럭킹 비용도 저장되어 있어야 출고 가능(0 은 허용, 빈칸은 불가)
      const exc = _scanBolExtraCols_(ctx.headers);
      const costNow = exc.iCost ? _parseBolCost_(ctx.rowVals[exc.iCost - 1]) : null;
      if (costNow === null || isNaN(costNow)) {
        return { ok: false, error: 'The trucking cost must be saved before this order can be marked shipped.' };
      }
    }

    const lock = _docLock_();
    lock.waitLock(15000);
    mark('lock');
    let shippedAtOut = '';
    try {
      shippedAtOut = shipped ? (__BULK_AT_ || batchNow_()) : ''; // ★ 2026-11-10 — 관리자 일괄 처리일 때만 실제 출고일
      _writeRowCells_(sh, ctx.row, [
        { col: cols.iShipped, value: shipped },
        { col: cols.iAt, value: shippedAtOut, text: true }, // 텍스트 서식 고정 — Date로 자동 변환 방지(정렬 일관성)
        { col: cols.iBy, value: shipped ? by : '' }
      ]);
      mark('write');
    } finally {
      lock.releaseLock();
    }

    bumpVersionLite_(); // sales 목록 캐시만 무효화 — 다음 조회부터 바로 반영
    mark('bump');
    // ★ 2026-10-07 — PU/UPS/PU & TK는 상세 팝업에도 출고 정보가 보이므로 낡은 상세 미러를 무효화(클라이언트가 이어서 syncInvoiceMirror로 다시 채움)
    if (!isTkMethod) { try { invalidateSalesInvoiceDetailMirror_(invoice); } catch (eInv) { /* best-effort */ } }
    mark('total');
    _logSlowSave_('setShippedStatus', invoice, tm);
    return { ok: true, invoice: invoice, shipped: shipped, shippedAt: shippedAtOut, shippedBy: shipped ? by : '', timing: tm };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ---------------------------------------------------------------------
 * ensureBolCol_() — ★ 2026-10-02 신규(배차 담당자 요청: BOL 번호 기록)
 * Jobs 시트에 BOL 컬럼을 추가한다(없으면 자동 생성 — ensureShippedCol_와
 * 완전히 동일한 패턴, 그러나 Shipped와는 별개 컬럼/별개 op로 분리함 —
 * BOL은 출고 체크 전/후 아무 때나 독립적으로 입력·수정할 수 있어야 하기
 * 때문에 Shipped 쓰기 로직에 끼워넣지 않음).
 * ------------------------------------------------------------------- */
function ensureBolCol_(sh) {
  const lastCol = sh.getLastColumn();
  if (lastCol === 0) return { iBol: 0 };
  const headers = _hdrRow_(sh, lastCol);
  let iBol = 0;
  headers.forEach((h, i) => {
    const v = String(h).trim().toLowerCase();
    if (v === 'bol' || v === 'bolnumber') iBol = i + 1;
  });
  if (!iBol) {
    const curLastCol = sh.getLastColumn();
    sh.insertColumnsAfter(curLastCol, 1);
    sh.getRange(1, curLastCol + 1, 1, 1).setValues([['BOL']]);
    // ★ 2026-11-03 — 새 열은 옆 열(날짜 열)의 서식을 물려받아 숫자 BOL# 이 날짜로 바뀌었음 → 처음부터 텍스트 서식
    try { sh.getRange(2, curLastCol + 1, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('@'); } catch (eF) { /* 무시 */ }
    __HDR_CACHE = null;
    iBol = curLastCol + 1;
  }
  return { iBol: iBol };
}

/* ★ 2026-11-03 — BOL# 칸에 "날짜"가 들어간 경우(구글시트가 숫자 BOL# 을 날짜로 자동 변환 — BOL 열이 날짜 서식을 물려받음).
 *  예전엔 String(날짜) 그대로 내려가 화면에 "Wed Dec 31 1969 16:00:00 GMT-0800 (...)" 같은 긴 문장이 보였음.
 *  이제 화면에는 아래 표시만 보이고(입력은 된 것으로 취급 — 출고 체크 조건은 예전과 같음), repairBolDateCells 로 원래 번호를 되살림. */
var BOL_DATE_FLAG_ = '⚠ Check BOL#';
function _bolText_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return BOL_DATE_FLAG_;
  return String(v == null ? '' : v).trim();
}
/* 편집기에서 실행(한 번) — Jobs 시트 BOL# 열에서 날짜로 바뀐 칸을 찾아 원래 숫자로 되살리고, BOL# 열 전체를 텍스트 서식으로 고정.
 *  - 날짜 칸만 고침(글자로 된 BOL# 은 전혀 안 건드림). 원래 숫자(시트 일련번호)를 서식만 바꿔 정확히 읽어서 텍스트로 다시 씀.
 *  - 정수가 아니면(시각이 섞인 값) 자동으로 고치지 않고 목록만 보여줌 → 실제 BOL# 을 확인해서 직접 입력.
 *  - 고친 내용은 BolHistory 칸에 한 줄씩 남김. 실행 로그를 캡처해 주세요. */
function repairBolDateCells() {
  const out = [];
  const lock = _docLock_();
  if (!lock.tryLock(20000)) { Logger.log('잠금 대기 초과 — 잠시 뒤 다시 실행해 주세요'); return; }
  let fixed = 0, manual = 0;
  try {
    const sh = SHEET_();
    const cols = ensureBolCol_(sh);
    if (!cols.iBol) { Logger.log('BOL 열 없음'); return; }
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const iInv = hdr[norm('Invoice')];
    const iHist = hdr[norm('BolHistory')] || 0;
    const lastRow = sh.getLastRow();
    if (lastRow < 2 || !iInv) { Logger.log('데이터 없음'); return; }
    const n = lastRow - 1;
    const invVals = sh.getRange(2, iInv, n, 1).getValues();
    const bolRange = sh.getRange(2, cols.iBol, n, 1);
    const bolVals = bolRange.getValues();
    const bolShown = bolRange.getDisplayValues();
    const tz = scriptTz_();
    const stamp = fmtDate_(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
    const manualRows = {}; // 직접 확인할 줄 — 열 전체 텍스트 서식에서 제외(숫자가 그대로 보이지 않게)
    for (let i = 0; i < n; i++) {
      if (Object.prototype.toString.call(bolVals[i][0]) !== '[object Date]') continue;
      const row = i + 2;
      const inv = String(invVals[i][0] || '').trim();
      const cell = sh.getRange(row, cols.iBol);
      let origFmt = 'M/d/yyyy';
      try { origFmt = cell.getNumberFormat() || origFmt; } catch (eG) { /* 기본값 */ }
      cell.setNumberFormat('0.##########');
      SpreadsheetApp.flush();
      const num = cell.getValue();
      if (typeof num === 'number' && isFinite(num) && Math.floor(num) === num && num >= 0) {
        const text = String(num);
        cell.setNumberFormat('@');
        cell.setValue(text);
        if (iHist) {
          const hc = sh.getRange(row, iHist);
          const prev = String(hc.getValue() || '');
          hc.setValue((prev ? prev + '\n' : '') + stamp + ' repaired BOL# (sheet showed date ' + bolShown[i][0] + ') → ' + text);
        }
        out.push('✅ 행 ' + row + ' ' + inv + ' | 시트 표시 ' + bolShown[i][0] + ' → BOL# ' + text);
        fixed++;
      } else {
        try { cell.setNumberFormat(origFmt); } catch (eR) { /* 무시 */ } // 원래 서식으로 되돌림(값은 그대로 — 화면엔 '⚠ Check BOL#' 로 보임)
        manualRows[row] = true;
        out.push('⚠ 행 ' + row + ' ' + inv + ' | 시트 표시 ' + bolShown[i][0] + ' → 정수가 아님(' + num + ') — 실제 BOL# 을 확인해서 직접 입력해 주세요');
        manual++;
      }
    }
    // BOL# 열 전체를 텍스트 서식으로(앞으로 시트에 직접 입력해도 날짜로 안 바뀜) — 직접 확인할 줄만 빼고 구간별로
    try {
      const maxR = sh.getMaxRows();
      let start = 2;
      for (let r = 2; r <= maxR + 1; r++) {
        if (r === maxR + 1 || manualRows[r]) {
          if (r > start) sh.getRange(start, cols.iBol, r - start, 1).setNumberFormat('@');
          start = r + 1;
        }
      }
    } catch (eF) { out.push('BOL 열 텍스트 서식 지정 실패: ' + eF); }
    // PU&TK 박스·팔렛 수량 열도 날짜 서식을 물려받아 "2/8/1900"(=40) 처럼 보였음 → 숫자 서식으로(값은 그대로, 화면 계산은 이미 숫자로 읽고 있음)
    try {
      ['PuTkBoxQty', 'PuTkPalletQty'].forEach(function (h) { const c = hdr[norm(h)]; if (c) sh.getRange(2, c, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('0'); });
      out.push('PU&TK 박스·팔렛 수량 열: 숫자 서식으로 고정');
    } catch (eP) { out.push('PU&TK 수량 열 서식 지정 실패: ' + eP); }
    if (fixed) { try { bumpVersionLite_(); } catch (eB) { /* 무시 */ } }
  } finally { try { lock.releaseLock(); } catch (e) { /* 무시 */ } }
  out.unshift('=== BOL# 날짜 칸 복구: 고침 ' + fixed + '건 · 직접 확인 ' + manual + '건 (BOL# 열은 이제 텍스트 서식) ===');
  Logger.log(out.join('\n'));
  return out.join('\n');
}

/* ---------------------------------------------------------------------
 * ★ 2026-10-05 신규 — 트럭킹 비용(BOL 생성 후 나오는 금액). Jobs 시트에 BolCost / BolBy / BolAt
 * 컬럼을 자동 추가(없으면 생성 — ensureBolCol_와 동일한 패턴). 영업팀이 비용을 볼 수 있게 목록에 실려 감.
 * ------------------------------------------------------------------- */
function _scanBolExtraCols_(headers) {
  let iCost = 0, iBy = 0, iAt = 0, iHist = 0;
  headers.forEach(function (h, i) {
    const v = String(h).trim().toLowerCase();
    if (v === 'bolcost') iCost = i + 1;
    else if (v === 'bolby') iBy = i + 1;
    else if (v === 'bolat') iAt = i + 1;
    else if (v === 'bolhistory') iHist = i + 1; // ★ 2026-10-05 — 수정 이력(수정 기능에서만 사용, 선택 컬럼)
  });
  return { iCost: iCost, iBy: iBy, iAt: iAt, iHist: iHist };
}
function ensureBolExtraCols_(sh, needHist) {
  const lastCol = sh.getLastColumn();
  if (lastCol === 0) return _scanBolExtraCols_([]);
  let headers = _hdrRow_(sh, lastCol);
  let c = _scanBolExtraCols_(headers);
  if (c.iCost && c.iBy && c.iAt && (!needHist || c.iHist)) return c;
  // 컬럼 추가는 락 안에서 "다시 확인 후" 한 번만 — 동시에 두 요청이 처음 저장하더라도 컬럼이 중복 생성되지 않게 함
  const lock = _docLock_();
  lock.waitLock(15000);
  try {
    const lc = sh.getLastColumn();
    headers = sh.getRange(1, 1, 1, lc).getValues()[0];
    c = _scanBolExtraCols_(headers);
    const add = [];
    if (!c.iCost) add.push('BolCost');
    if (!c.iBy) add.push('BolBy');
    if (!c.iAt) add.push('BolAt');
    if (needHist && !c.iHist) add.push('BolHistory');
    if (add.length) {
      sh.insertColumnsAfter(lc, add.length);
      sh.getRange(1, lc + 1, 1, add.length).setValues([add]);
      __HDR_CACHE = null;
      let k = lc;
      add.forEach(function (name) {
        k++;
        if (name === 'BolCost') c.iCost = k; else if (name === 'BolBy') c.iBy = k; else if (name === 'BolAt') c.iAt = k; else c.iHist = k;
      });
    }
  } finally {
    lock.releaseLock();
  }
  return c;
}
/* 비용 값 정규화: '', null → null(미입력) / "$1,234.5" → 1234.5 / 잘못된 값 → NaN */
function _parseBolCost_(v) {
  if (v === null || v === undefined) return null;
  // ★ 2026-10-05 — 구글시트가 비용 셀을 "날짜 서식"으로 보관한 경우(새로 만든 컬럼이 옆 날짜 컬럼의 서식을 물려받음)
  //   숫자 1111111 이 날짜(4942-02-22)로 읽혀 비용이 비어 보이던 문제 — 날짜를 다시 일련번호(=원래 금액)로 환산해 복구.
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v)) return NaN;
    const serial = (Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds()) - Date.UTC(1899, 11, 30)) / 86400000;
    return Math.round(serial * 100) / 100;
  }
  const t = String(v).replace(/[$,\s]/g, '');
  if (t === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(parseFloat(t) * 100) / 100;
}
/* {invoice: {bol, cost, by, at}} — BOL / 비용을 Jobs 시트에서 한 번만 읽음(buildBolMap_ 대체). */
function buildBolInfoMap_() {
  const map = {};
  try {
    const sh = SHEET_();
    const cols = ensureBolCol_(sh);
    if (!cols.iBol) return map;
    let hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    // 속도: 비용 컬럼이 이미 있으면(캐시된 헤더로 확인) 헤더를 또 읽지 않음. 없을 때만 락 안에서 한 번 생성.
    if (!hdr[norm('BolCost')] || !hdr[norm('BolBy')] || !hdr[norm('BolAt')]) {
      ensureBolExtraCols_(sh);
      hdr = headerMapCached_();
    }
    const ex = { iCost: hdr[norm('BolCost')] || 0, iBy: hdr[norm('BolBy')] || 0, iAt: hdr[norm('BolAt')] || 0, iHist: hdr[norm('BolHistory')] || 0 };
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return map;
    const iInv = hdr[norm('Invoice')];
    if (!iInv) return map;
    const n = lastRow - 1;
    const invVals = _jobsCol_(sh, iInv, n);
    const bolVals = _jobsCol_(sh, cols.iBol, n);
    // 비용/입력자/시각은 서로 붙어 있는 컬럼이라 한 번에 읽음(시트 호출 3번 → 1번)
    let costVals = null, byVals = null, atVals = null, histVals = null;
    if (ex.iCost && ex.iBy && ex.iAt) {
      const cs = [ex.iCost, ex.iBy, ex.iAt]; if (ex.iHist) cs.push(ex.iHist);
      const minC = Math.min.apply(null, cs), maxC = Math.max.apply(null, cs);
      const blk = _jobsCols_(sh, minC, maxC, n);
      costVals = blk.map(function (r) { return [r[ex.iCost - minC]]; });
      byVals = blk.map(function (r) { return [r[ex.iBy - minC]]; });
      atVals = blk.map(function (r) { return [r[ex.iAt - minC]]; });
      if (ex.iHist) histVals = blk.map(function (r) { return [r[ex.iHist - minC]]; });
    }
    for (let i = 0; i < n; i++) {
      const inv = String(invVals[i][0] || '').trim();
      if (!inv) continue;
      const bol = _bolText_(bolVals[i][0]); // ★ 2026-11-03 — 시트가 날짜로 바꾼 BOL# 은 긴 날짜 문장 대신 '확인 필요'로
      let cost = costVals ? _parseBolCost_(costVals[i][0]) : null;
      if (cost !== null && isNaN(cost)) cost = null;
      if (!bol && cost === null) continue;
      map[inv] = {
        bol: bol,
        cost: cost,
        by: byVals ? String(byVals[i][0] || '') : '',
        at: atVals ? _tsToIso_(atVals[i][0]) : '',
        hist: histVals ? String(histVals[i][0] || '') : ''
      };
    }
  } catch (e) { /* best-effort — 실패해도 호출부는 빈 값으로 안전하게 처리됨 */ }
  return map;
}

/* ---------------------------------------------------------------------
 * buildBolMap_() — Jobs 시트를 한 번만 읽어서 {invoice: "BOL번호"} 맵으로
 * 만듦(buildShippedMap_와 동일한 "한 번 읽고 재사용" 원칙).
 * ------------------------------------------------------------------- */
function buildBolMap_() {
  const map = {};
  try {
    const sh = SHEET_();
    const cols = ensureBolCol_(sh);
    if (!cols.iBol) return map;
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return map;
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const iInv = hdr[norm('Invoice')];
    if (!iInv) return map;
    const n = lastRow - 1;
    const invVals = sh.getRange(2, iInv, n, 1).getValues();
    const bolVals = sh.getRange(2, cols.iBol, n, 1).getValues();
    for (let i = 0; i < n; i++) {
      const inv = String(invVals[i][0] || '').trim();
      if (!inv) continue;
      const bol = _bolText_(bolVals[i][0]); // ★ 2026-11-03
      if (bol) map[inv] = bol;
    }
  } catch (e) { /* best-effort — 실패해도 호출부는 bol:''로 안전하게 처리됨 */ }
  return map;
}

/* ---------------------------------------------------------------------
 * setBolNumber(data) — ★ 2026-10-02 신규. Sales Lookup "Shipping Status"
 * 탭의 Status 칸에서 배차 담당자가 BOL 번호를 직접 입력.
 *
 * setShippedStatus와 동일한 서버측 가드(시뮬레이션에서 확정된 설계):
 *  1) TK 전용.
 *  2) LINKED 인보이스는 거부 — 반드시 대표(PRIMARY)에만 기록해서, 같은
 *     팔렛의 BOL#이 인보이스마다 갈라지는 일이 없게 함(Shipped와 동일 원칙).
 * Shipped 여부와는 완전히 독립 — 출고 체크 전/후 아무 때나 입력·수정 가능.
 *
 * 입력: { invoice, bol, by }  (bol = '' 이면 지우기)
 * ------------------------------------------------------------------- */
function setBolNumber(data) {
  // ★ 2026-10-04 경량화 — setShippedStatus와 같은 방식(헤더 1번 + 행 1번, DimLinks 캐시 맵,
  //   bumpVersionLite_). 추가 정확성 수정: BOL 셀을 텍스트('@') 서식으로 저장 — 예전엔
  //   "00123" 같은 번호가 구글시트에서 숫자 123으로 바뀌어 앞의 0이 사라질 수 있었음.
  const T0 = Date.now();
  const tm = {};
  const mark = function (k) { tm[k] = Date.now() - T0; };
  __PROF = tm; __PROF_T0 = T0;
  try {
    const invoice = String((data && data.invoice) || '').trim();
    const bol = String((data && data.bol) || '').trim();
    const by = String((data && data.by) || '').trim();
    const wantEdit = !!(data && (data.edit === true || data.edit === '1' || data.edit === 1 || data.edit === 'true')); // ★ 저장된 값 수정(Edit 버튼)
    if (!invoice) return { ok: false, error: 'invoice required' };
    // ★ 2026-10-05 — 트럭킹 비용. BOL#과 비용은 항상 한 쌍으로 저장(둘 다 입력 / 둘 다 비움=지우기).
    const cost = _parseBolCost_(data && data.cost);
    if (cost !== null && isNaN(cost)) return { ok: false, error: 'Trucking cost must be a number (0 or more, up to 2 decimals).' };
    const clearing = false; // ★ 2026-10-05 — 저장 후에는 수정/삭제 불가 규칙(아래 참고)이라 "지우기"는 없음
    if (!bol) return { ok: false, error: 'Please enter a BOL#.' };
    if (cost === null) return { ok: false, error: 'Please enter the trucking cost (enter 0 if none).' };

    const sh = SHEET_();
    mark('open');
    const norm = normalizeHeaderName_;
    let ctx = _readJobRowFast_(sh, invoice);
    if (ctx.error) return { ok: false, error: ctx.error };
    let iBol = _scanBolCol_(ctx.headers);
    let ex = _scanBolExtraCols_(ctx.headers);
    if (!iBol || !ex.iCost || !ex.iBy || !ex.iAt || (wantEdit && !ex.iHist)) {
      ensureBolCol_(sh); // 드문 경우: 컬럼 추가 후 다시 읽기
      ensureBolExtraCols_(sh, wantEdit);
      ctx = _readJobRowFast_(sh, invoice);
      if (ctx.error) return { ok: false, error: ctx.error };
      iBol = _scanBolCol_(ctx.headers);
      ex = _scanBolExtraCols_(ctx.headers);
    }
    if (!iBol || !ex.iCost) return { ok: false, error: 'BOL column unavailable (server setup) — please contact the administrator' };
    mark('row');

    const iTruck = ctx.hm[norm('Trucking')];
    const method = iTruck ? String(ctx.rowVals[iTruck - 1] || '').trim().toUpperCase() : '';
    if (method !== 'TK' && method !== 'TRUCKING') {
      return { ok: false, error: 'TK orders only — this invoice is ' + (method || 'unknown') };
    }

    let linkedTo = '';
    try { linkedTo = (buildDimLinksMap_().childToPrimary || {})[invoice] || ''; } catch (eL) { linkedTo = ''; }
    if (linkedTo) {
      return { ok: false, error: 'Linked order — enter the BOL# on primary invoice ' + linkedTo };
    }
    mark('links');

    // ★ 2026-10-05 규칙(화면 + 서버 이중 방어): Sales Confirm 전에는 BOL#/비용 저장 불가,
    //   출고(Shipped) 후에는 잠김(수정하려면 먼저 Shipped Undo).
    const sc = _scanSalesConfirmCols_(sh, ctx.headers);
    const confirmedNow = sc.iConfirmed ? !!ctx.rowVals[sc.iConfirmed - 1] : false;
    if (!confirmedNow) {
      return { ok: false, error: 'Sales must confirm this order before BOL# and trucking cost can be entered.' };
    }
    const shc = _scanShippedCols_(ctx.headers);
    if (shc.iShipped && ctx.rowVals[shc.iShipped - 1]) {
      return { ok: false, error: 'This order is already shipped — BOL# and trucking cost are view only.' };
    }
    // ★ 2026-10-05 규칙: BOL#과 비용이 둘 다 저장된 뒤에는 수정 불가(보기 전용). BOL#만 있고 비용이 없는 옛 건은 비용 입력 가능.
    const existBol = _bolText_(ctx.rowVals[iBol - 1]); // ★ 2026-11-03
    const existCost = ex.iCost ? _parseBolCost_(ctx.rowVals[ex.iCost - 1]) : null;
    const wasComplete = !!(existBol && existCost !== null && !isNaN(existCost));
    if (wasComplete && !wantEdit) {
      return { ok: false, error: 'BOL# and trucking cost are already saved — press Edit to change them.' };
    }
    // ★ 2026-10-05 — Edit: 값이 그대로면 아무것도 쓰지 않음. 바뀌면 "이전 값 → 새 값 · 누가 · 언제"를 BolHistory 에 누적(최근 5건).
    const isEdit = wasComplete && wantEdit;
    const existHist = (isEdit && ex.iHist) ? String(ctx.rowVals[ex.iHist - 1] || '') : '';
    if (isEdit && existBol === bol && existCost === cost) {
      return { ok: true, unchanged: true, invoice: invoice, bol: existBol, cost: existCost, by: ex.iBy ? String(ctx.rowVals[ex.iBy - 1] || '') : '', at: ex.iAt ? _tsToIso_(ctx.rowVals[ex.iAt - 1]) : '', hist: existHist, timing: tm };
    }

    const lock = _docLock_();
    lock.waitLock(15000);
    mark('lock');
    const atOut = clearing ? '' : batchNow_();
    const byOut = clearing ? '' : by;
    let histOut = existHist;
    if (isEdit) {
      const prevBy = ex.iBy ? String(ctx.rowVals[ex.iBy - 1] || '') : '';
      const prevAt = ex.iAt ? _tsToIso_(ctx.rowVals[ex.iAt - 1]) : '';
      const line = atOut + ' ' + (by || '-') + ' edited: BOL# ' + existBol + ' → ' + bol + ' · $' + existCost.toFixed(2) + ' → $' + cost.toFixed(2) + ' (previously entered by ' + (prevBy || '-') + ' ' + prevAt + ')';
      histOut = (existHist ? existHist.split('\n').filter(Boolean) : []).concat([line]).slice(-5).join('\n');
    }
    try {
      // 속도: BOL 은 앞쪽 컬럼, 비용/입력자/시각은 서로 붙은 컬럼 → 시트 쓰기 2번(셀 4번 따로 쓰기보다 빠름)
      _writeRowCells_(sh, ctx.row, [{ col: iBol, value: bol, text: true }]); // 텍스트 서식 — "00123"의 앞자리 0 보존
      _writeRowCells_(sh, ctx.row, [
        { col: ex.iCost, value: cost === null ? '' : cost, num: true }, // 숫자 서식 강제
        { col: ex.iBy, value: byOut },
        { col: ex.iAt, value: atOut, text: true }
      ].concat(isEdit && ex.iHist ? [{ col: ex.iHist, value: histOut, text: true }] : []));
      mark('write');
    } finally {
      lock.releaseLock();
    }

    bumpVersionLite_();
    mark('bump');
    mark('total');
    _logSlowSave_('setBolNumber', invoice, tm);
    return { ok: true, invoice: invoice, bol: bol, cost: cost, by: byOut, at: atOut, hist: histOut, edited: isEdit, timing: tm };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ---------------------------------------------------------------------
 * ensureSalesConfirmCol_() / buildSalesConfirmMap_() / setSalesConfirm() —
 * ★ 2026-10-03 신규(시뮬레이션에서 확정). Sales Lookup "Shipping Status" 탭
 * 전용 "Sales Confirm" 체크 — 영업팀이 TK 팔렛 출고 전에 최종 확인하는 용도.
 * setShippedStatus/setBolNumber와 완전히 동일한 패턴(TK 전용 + LINKED는
 * PRIMARY에서만 기록)을 그대로 따름.
 *
 * 추가 규칙(시뮬레이션에서 확정):
 *  1) Mark Shipped는 Sales Confirm이 true여야만 가능 — setShippedStatus 쪽에
 *     이 검증을 추가함(아래).
 *  2) 이미 Shipped된 오더는 Sales Confirm을 되돌릴(취소할) 수 없음 — 나간
 *     화물의 컨펌 기록을 실수로 지우는 사고 방지.
 * ------------------------------------------------------------------- */
function _scanSalesConfirmCols_(sh, headersOpt) {
  const r = { iConfirmed: 0, iAt: 0, iBy: 0, iWasUndone: 0, iUndoneAt: 0, iUndoneBy: 0 };
  // ★ 2026-10-04 — 호출부가 이미 헤더 행을 읽어둔 경우(setSalesConfirm) 그 값을
  //   그대로 받아 쓰면 시트 호출 2번(getLastColumn + 헤더 읽기)을 아낄 수 있음.
  let headers = headersOpt;
  if (!headers) {
    const lastCol = sh.getLastColumn();
    if (lastCol === 0) return r;
    headers = _hdrRow_(sh, lastCol);
  }
  // ★ 2026-10-02 긴급 수정 — 아래 "중복 컬럼 방지 락"을 추가하기 전까지 실제로
  //   중복 컬럼이 생겼을 가능성에 대비해, 같은 이름이 여러 개 있으면 항상
  //   "맨 처음(왼쪽) 컬럼"을 기준으로 삼도록 고정(이미 값이 있으면 덮어쓰지 않음).
  //   이렇게 하면 쓰기/읽기가 서로 다른 중복 컬럼을 보는 일 없이 항상 같은
  //   컬럼으로 일관되게 동작함.
  headers.forEach((h, i) => {
    const v = String(h).trim().toLowerCase();
    if (v === 'salesconfirmed' && !r.iConfirmed) r.iConfirmed = i + 1;
    else if (v === 'salesconfirmedat' && !r.iAt) r.iAt = i + 1;
    else if (v === 'salesconfirmedby' && !r.iBy) r.iBy = i + 1;
    // ★ 2026-10-02 신규(사용자 요청) — 컨펌을 취소(Undo)한 이력. 다시 컨펌해도
    //   이 이력은 지우지 않고 계속 남겨서(영구 이력), 다른 직원이 "이 오더는
    //   한번 취소됐다가 다시 컨펌된 것"임을 알아볼 수 있게 함.
    else if (v === 'salesconfirmwasundone' && !r.iWasUndone) r.iWasUndone = i + 1;
    else if (v === 'salesconfirmundoneat' && !r.iUndoneAt) r.iUndoneAt = i + 1;
    else if (v === 'salesconfirmundoneby' && !r.iUndoneBy) r.iUndoneBy = i + 1;
  });
  return r;
}

function ensureSalesConfirmCol_(sh) {
  let cols = _scanSalesConfirmCols_(sh);
  const add = [];
  if (!cols.iConfirmed) add.push('SalesConfirmed');
  if (!cols.iAt) add.push('SalesConfirmedAt');
  if (!cols.iBy) add.push('SalesConfirmedBy');
  if (!cols.iWasUndone) add.push('SalesConfirmWasUndone');
  if (!cols.iUndoneAt) add.push('SalesConfirmUndoneAt');
  if (!cols.iUndoneBy) add.push('SalesConfirmUndoneBy');
  if (add.length) {
    // ★ 2026-10-02 긴급 수정(현장 버그 리포트 — "Undo 했더니 주황색이었다가
    //   다시 회색으로 돌아간다") — 원인은 이 함수가 "컬럼이 있는지 확인 → 없으면
    //   추가"를 락(lock) 없이 하고 있었던 것. 여러 요청이 거의 동시에 들어오면
    //   (예: 셀 한도 문제로 재시도가 쌓였다가 한꺼번에 풀리는 순간) 둘 다 "컬럼이
    //   없다"고 판단해서 각자 insertColumnsAfter를 호출 → 같은 이름의 컬럼이
    //   중복으로 생겨버림. 그러면 쓰기와 읽기가 서로 다른 중복 컬럼을 보게 되어
    //   값이 저장됐다 안 됐다 하는 것처럼 보이는 버그로 이어짐. 이제 컬럼을 새로
    //   만드는 이 드문 순간에만 짧게 락을 걸고, 락을 얻은 직후 헤더를 다시 한 번
    //   확인(double-check)해서 그 사이 다른 요청이 이미 추가했으면 또 추가하지
    //   않도록 방어함.
    const colLock = _docLock_();
    colLock.waitLock(15000);
    try {
      cols = _scanSalesConfirmCols_(sh); // 락 대기 중 다른 요청이 이미 추가했을 수 있으므로 재확인
      const add2 = [];
      if (!cols.iConfirmed) add2.push('SalesConfirmed');
      if (!cols.iAt) add2.push('SalesConfirmedAt');
      if (!cols.iBy) add2.push('SalesConfirmedBy');
      if (!cols.iWasUndone) add2.push('SalesConfirmWasUndone');
      if (!cols.iUndoneAt) add2.push('SalesConfirmUndoneAt');
      if (!cols.iUndoneBy) add2.push('SalesConfirmUndoneBy');
      if (add2.length) {
        const curLastCol = sh.getLastColumn();
        sh.insertColumnsAfter(curLastCol, add2.length);
        sh.getRange(1, curLastCol + 1, 1, add2.length).setValues([add2]);
        __HDR_CACHE = null;
        let nextCol = curLastCol + 1;
        add2.forEach(name => {
          if (name === 'SalesConfirmed') cols.iConfirmed = nextCol;
          else if (name === 'SalesConfirmedAt') cols.iAt = nextCol;
          else if (name === 'SalesConfirmedBy') cols.iBy = nextCol;
          else if (name === 'SalesConfirmWasUndone') cols.iWasUndone = nextCol;
          else if (name === 'SalesConfirmUndoneAt') cols.iUndoneAt = nextCol;
          else if (name === 'SalesConfirmUndoneBy') cols.iUndoneBy = nextCol;
          nextCol++;
        });
      }
    } catch (insertErr) {
      // ★ 2026-10-02 긴급 수정(현장 버그 리포트) — 구글 시트 전체 셀 수가 Google의
      // 워크북당 한도(약 2천만 셀)에 가까워지면 새 컬럼 추가 자체가
      // "This action would increase the number of cells... limit" 오류로 거부됨.
      // 이 예외가 그대로 터지면 Sales Confirm/Undo 전체가 먹통이 되는 사고로
      // 이어졌음(핵심 컬럼은 이미 있는데도 이력 컬럼 3개를 못 넣는다고 전체를
      // 막아버렸기 때문). 이제는 새 이력 컬럼만 "사용 불가(0)"로 남기고, 이미
      // 존재하는 핵심 컬럼(Confirmed/At/By)으로 기본 컨펌/취소 기능은 계속
      // 정상 동작하도록 조용히 건너뜀. 시트 용량을 확보하면 다음 호출에서
      // 자동으로 이력 컬럼이 추가됨.
      Logger.log('ensureSalesConfirmCol_: history column insert skipped (sheet likely at cell limit): ' + insertErr);
    } finally {
      colLock.releaseLock();
    }
  }
  return cols;
}

function buildSalesConfirmMap_() {
  const map = {};
  try {
    const sh = SHEET_();
    const cols = ensureSalesConfirmCol_(sh);
    if (!cols.iConfirmed) return map;
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return map;
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const iInv = hdr[norm('Invoice')];
    if (!iInv) return map;
    const n = lastRow - 1;
    const invVals = _jobsCol_(sh, iInv, n);
    const confVals = _jobsCol_(sh, cols.iConfirmed, n);
    const atVals = cols.iAt ? _jobsCol_(sh, cols.iAt, n) : null;
    const byVals = cols.iBy ? _jobsCol_(sh, cols.iBy, n) : null;
    const wasUndoneVals = cols.iWasUndone ? _jobsCol_(sh, cols.iWasUndone, n) : null;
    const undoneAtVals = cols.iUndoneAt ? _jobsCol_(sh, cols.iUndoneAt, n) : null;
    const undoneByVals = cols.iUndoneBy ? _jobsCol_(sh, cols.iUndoneBy, n) : null;
    for (let i = 0; i < n; i++) {
      const inv = String(invVals[i][0] || '').trim();
      if (!inv) continue;
      map[inv] = {
        confirmed: !!confVals[i][0],
        confirmedAt: atVals ? fmtShortTs_(atVals[i][0]) : '',
        confirmedBy: byVals ? String(byVals[i][0] || '') : '',
        // ★ 2026-10-02 신규(사용자 요청) — 취소(Undo) 이력. 재컨펌해도 지워지지
        //   않는 영구 이력(setSalesConfirm 참고).
        wasUndone: wasUndoneVals ? !!wasUndoneVals[i][0] : false,
        undoneAt: undoneAtVals ? fmtShortTs_(undoneAtVals[i][0]) : '',
        undoneBy: undoneByVals ? String(undoneByVals[i][0] || '') : ''
      };
    }
  } catch (e) { /* best-effort — 실패해도 호출부는 confirmed:false로 안전하게 처리됨 */ }
  return map;
}

/* ★ 2026-10-04 신규 — 열 번호(1=A) → A1 표기 열 글자. 시트 서비스 호출 없이
 *   순수 계산이라 setSalesConfirm에서 getA1Notation() 호출을 없애는 용도. */
function _colLetterA1_(n) {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/* ★ 2026-10-04 신규 — 저장 계열 함수(BOL/Mark Shipped/배송방법/박스수량)가 공통으로 쓰는
 *   "헤더 1번 + 대상 행 1번" 읽기. 예전엔 이런 함수들이 헤더를 여러 번, 셀을 하나씩
 *   따로 읽고 시트 전체 컬럼을 훑는 맵(buildXxxMap_)까지 불러서 느렸음.
 *   - headerMapCached_()와 같은 규칙(같은 이름이 여럿이면 마지막 컬럼)으로 hm 생성
 *   - 캐시 인덱스로 찾은 행이 "정말 이 인보이스 행인지" 반드시 검증, 틀리면 전체 스캔으로
 *     다시 찾음(행이 밀린 뒤 낡은 인덱스로 엉뚱한 행에 쓰는 사고 방지 — 정확성 최우선)
 *   반환: { headers, lastCol, hm, row, rowVals } 또는 { error } */
/* ★ 2026-10-05 속도 — Jobs 시트 "컬럼 단위 읽기"를 한 번의 "블록 읽기"로 합침(실행 하나 안에서만).
 * 측정: 시트 호출 1번이 서버가 바쁠 때 약 1초 → 목록 계산 한 번에 컬럼 읽기가 20번 넘게 나가 25~65초가 걸렸음.
 * sales 목록 계산(getSalesOverview/getSalesTodayList)과 그 보조표(출고·컨펌·BOL·패킹이동)가 도는 동안만(__JOBS_BLOCK_ON)
 * Jobs 시트 전체를 한 번 읽어 메모리에서 컬럼을 잘라 씀. 다른 곳(저장 등)에서는 예전처럼 필요한 컬럼만 직접 읽음.
 * 저장(bumpVersion*)이 일어나면 메모를 비움. 블록 읽기가 실패하거나 요청한 행/컬럼이 더 크면 예전 방식으로 대체. */
var __JOBS_BLOCK = null, __JOBS_BLOCK_ON = 0;
/* ★ 2026-11-11 v45 속도 — sales 목록 두 가지(overview·todayList)를 한 실행에서 같이 만들 때(1분 판매 미러·getSalesOverviewAndToday),
 *   보조표(패킹이동·디멘션·출고·BOL·컨펌·담당자)를 두 번씩 만들던 것을 한 번만 만들어 같이 씀(실측: 판매 미러 37~74초 중 중복 5~10초).
 *   두 목록은 이미 같은 Jobs 블록(같은 시점의 시트 값)을 같이 쓰므로, 보조표도 같은 시점 값을 쓰면 서로 더 잘 맞음.
 *   켜는 곳: syncSalesMirrors(FirestoreSync)·getSalesOverviewAndToday 만. 저장(bumpVersion*)이 일어나면 즉시 비움. 돌려줄 때는 복사본. */
var __SALES_MAP_MEMO_ = null;
/* ★ 2026-11-24 v54 — sales 목록 서버 저장본(캐시) 규칙.
 *   저장본 유지 시간은 예전 그대로 60초. 오늘 목록 저장본에는 날짜도 붙임(자정이 지나면 옛 날짜 저장본 무시).
 *   sales 사본 계산(syncSalesMirrors, FirestoreSync v8w)은 저장본을 읽지 않고 항상 새로 계산한 뒤 저장본을 채움(__SALES_CACHE_BYPASS_)
 *   → 버전이 안 바뀌는 변경(밤사이 자동 정리 등)도 사본에는 다음 계산에서 확실히 반영.
 *   되돌리기: 스크립트 속성 salesMirrorClassic=on → 사본 계산도 예전처럼 저장본 사용. */
var __SALES_CACHE_BYPASS_ = false;
var __SALES_CLASSIC_MEMO_ = null;
function _salesClassic_() {
  if (__SALES_CLASSIC_MEMO_ !== null) return __SALES_CLASSIC_MEMO_;
  let on = false;
  try { on = String(PropertiesService.getScriptProperties().getProperty('salesMirrorClassic') || '').trim().toLowerCase() === 'on'; } catch (e) { on = false; }
  __SALES_CLASSIC_MEMO_ = on;
  return on;
}
function _salesCacheTtl_() { return 60; } // ★ v54 검토 반영 — 저장본 유지 시간은 예전 그대로 60초(직접 조회가 예전보다 늦게 반영될 여지를 없앰)
function _salesCacheRead_(cache, key) {
  if (__SALES_CACHE_BYPASS_ && !_salesClassic_()) return null;
  return _cacheGetChunked_(cache, key);
}
//   재사용 조건: 같은 Jobs 블록(같은 객체)일 때만 — 이 실행에서 저장(bumpVersion_·bumpVersionLite_)이 있으면 블록이 버려져(__JOBS_BLOCK=null) 자동으로 새로 만듦.
//   (다른 실행의 저장은 이 실행의 Jobs 블록에도 반영되지 않으므로, 보조표만 새로 읽으면 오히려 두 값이 서로 다른 시점이 됨)
//   (bumpVersion_ 본문은 BatchPicking 의 빠른 경로가 내용을 읽어 쓰므로 일부러 건드리지 않음)
function _salesMapMemo_(name, fn) {
  if (!__SALES_MAP_MEMO_ || !__JOBS_BLOCK_ON) return fn();
  const m = __SALES_MAP_MEMO_[name];
  if (m && m.blk && m.blk === __JOBS_BLOCK) return _salesMapCopy_(m.val); // 같은 블록(같은 시점의 시트 값)일 때만
  const val = fn();
  __SALES_MAP_MEMO_[name] = { blk: __JOBS_BLOCK, val: val };
  return _salesMapCopy_(val);
}
function _salesMapCopy_(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Object.prototype.toString.call(v) === '[object Date]') return new Date(v.getTime());
  if (Array.isArray(v)) return v.map(_salesMapCopy_);
  const o = {};
  Object.keys(v).forEach(function (k) { o[k] = _salesMapCopy_(v[k]); });
  return o;
}
// 헤더 행 읽기 메모(블록 모드에서만, 같은 시트 객체 + 같은 컬럼 수일 때만 재사용 — 컬럼이 추가되면 컬럼 수가 달라져 자동으로 다시 읽음)
var __HDR_ROW = null;
function _hdrRow_(sh, lastCol) {
  if (!__JOBS_BLOCK_ON) return sh.getRange(1, 1, 1, lastCol).getValues()[0];
  if (__HDR_ROW && __HDR_ROW.sh === sh && __HDR_ROW.lc === lastCol) return __HDR_ROW.vals.slice();
  const vals = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  __HDR_ROW = { sh: sh, lc: lastCol, vals: vals.slice() };
  return vals;
}
function _jobsBlockFor_(sh, n) {
  if (!__JOBS_BLOCK_ON) return null;
  let b = __JOBS_BLOCK;
  if (b && b.vals.length >= n) return b;
  try {
    const lc = sh.getLastColumn();
    b = { vals: sh.getRange(2, 1, n, lc).getValues(), lc: lc };
    __JOBS_BLOCK = b;
    _prof_('blk_read');
    return b;
  } catch (e) { __JOBS_BLOCK = null; return null; }
}
function _jobsCol_(sh, col, n) {
  const b = _jobsBlockFor_(sh, n);
  if (!b || col > b.lc || col < 1) return sh.getRange(2, col, n, 1).getValues();
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = [b.vals[i][col - 1]];
  return out;
}
function _jobsCols_(sh, minC, maxC, n) {
  const b = _jobsBlockFor_(sh, n);
  if (!b || maxC > b.lc || minC < 1) return sh.getRange(2, minC, n, maxC - minC + 1).getValues();
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = b.vals[i].slice(minC - 1, maxC);
  return out;
}

/* ★ 2026-10-05 — 구간별 시간 측정(원인 파악용). __PROF 가 객체일 때만 기록되고, 아니면 아무 일도 안 함(성능 영향 없음).
 * 사용: __PROF = 객체; __PROF_T0 = 기준시각(ms) 로 켜두면 _prof_('이름') 이 "기준시각 이후 누적 ms"를 그 객체에 기록. */
var __PROF = null, __PROF_T0 = 0;
function _prof_(k) { if (__PROF) __PROF[k] = Date.now() - __PROF_T0; }
function _readJobRowFast_(sh, invoice) {
  const norm = normalizeHeaderName_;
  const lastCol = sh.getLastColumn();
  const headers = _hdrRow_(sh, lastCol);
  _prof_('r_hdr');
  const hm = {};
  headers.forEach(function (h, i) { hm[norm(String(h))] = i + 1; });
  const iInvoice = hm[norm('Invoice')] || 0;
  // ★ 2026-10-05 속도 — 예전엔 "인보이스→행번호 캐시"를 불러오는데(캐시 조각 여러 개 + 비었으면 컬럼 전체 재조회·재저장)
  //   약 2초가 걸렸음(측정: r_find). 시트 내장 검색(TextFinder) 한 번으로 바로 찾음 — 항상 시트의 현재 상태 기준이라 정확.
  //   못 찾거나 오류면 기존 방식으로 자동 대체. 아래에서 인보이스가 실제로 일치하는지 다시 검증함(기존 그대로).
  let row = 0;
  if (iInvoice) {
    try {
      const lastR = sh.getLastRow();
      if (lastR >= 2) {
        const hit = sh.getRange(2, iInvoice, lastR - 1, 1).createTextFinder(invoice).matchEntireCell(true).matchCase(true).findNext();
        if (hit) row = hit.getRow();
      }
    } catch (eTf) { row = 0; }
  }
  if (!row) row = findRowByKey_('invoice', invoice);
  _prof_('r_find');
  if (!row) return { error: 'invoice not found' };
  let rowVals = sh.getRange(row, 1, 1, lastCol).getValues()[0];
  if (iInvoice && String(rowVals[iInvoice - 1] || '').trim() !== invoice) {
    try { CacheService.getScriptCache().remove('jobsInvRowIdx_v1_meta'); } catch (e) {}
    row = 0;
    const lastRow = sh.getLastRow();
    if (lastRow >= 2) {
      const invVals = sh.getRange(2, iInvoice, lastRow - 1, 1).getValues();
      for (let i = 0; i < invVals.length; i++) {
        if (String(invVals[i][0] || '').trim() === invoice) { row = i + 2; break; }
      }
    }
    if (!row) return { error: 'invoice not found' };
    rowVals = sh.getRange(row, 1, 1, lastCol).getValues()[0];
  }
  _prof_('r_row');
  return { headers: headers, lastCol: lastCol, hm: hm, row: row, rowVals: rowVals };
}

/* ★ 2026-10-05 — 저장이 느렸을 때(6초 초과) 구간별 시간을 서버에 남김(최근 8건).
 *   브라우저 콘솔을 안 펼쳐도 FirestoreSync.gs 의 showLastSyncTiming 실행으로 원인(links/lock/write/bump)을 바로 확인.
 *   느린 경우에만 속성 1회 기록하므로 평소 저장 속도에는 영향 없음. 실패해도 저장 결과에는 영향 없음. */
function _logSlowSave_(op, invoice, tm) {
  try {
    if (!tm || !(tm.total > 6000)) return;
    const pr = PropertiesService.getScriptProperties();
    const prev = String(pr.getProperty('saveSlowLog') || '');
    const arr = prev ? prev.split('\n') : [];
    arr.push(nowLocal_() + ' ' + op + ' ' + invoice + ' ' + JSON.stringify(tm));
    pr.setProperty('saveSlowLog', arr.slice(-8).join('\n'));
  } catch (e) { /* 무시 */ }
}

/* 컬럼들이 서로 "빈틈없이 나란히" 붙어 있으면 한 번의 setValues로, 아니면 셀별로 정확히
 * 그 셀만 씀(사이에 낀 다른 컬럼은 절대 안 건드림). entries: [{col, value, text}] */
function _writeRowCells_(sh, row, entries) {
  const list = entries.filter(function (e) { return e.col; });
  if (!list.length) return;
  const cols = list.map(function (e) { return e.col; });
  const minC = Math.min.apply(null, cols), maxC = Math.max.apply(null, cols);
  const textRanges = list.filter(function (e) { return e.text; }).map(function (e) { return _colLetterA1_(e.col) + row; });
  const numRanges = list.filter(function (e) { return e.num; }).map(function (e) { return _colLetterA1_(e.col) + row; }); // ★ 숫자 서식 강제(날짜 서식 상속 방지)
  const intRanges = list.filter(function (e) { return e.int; }).map(function (e) { return _colLetterA1_(e.col) + row; }); // ★ 2026-10-23 정수 서식 '0'(박스/팔레트)
  if ((maxC - minC + 1) === list.length) {
    if (textRanges.length) sh.getRangeList(textRanges).setNumberFormat('@');
    if (numRanges.length) sh.getRangeList(numRanges).setNumberFormat('0.00');
    if (intRanges.length) sh.getRangeList(intRanges).setNumberFormat('0');
    const arr = new Array(list.length);
    list.forEach(function (e) { arr[e.col - minC] = e.value; });
    sh.getRange(row, minC, 1, list.length).setValues([arr]);
  } else {
    list.forEach(function (e) {
      const r = sh.getRange(row, e.col);
      if (e.text) r.setNumberFormat('@');
      if (e.num) r.setNumberFormat('0.00');
      if (e.int) r.setNumberFormat('0');
      r.setValue(e.value);
    });
  }
}

/* 시각 값을 'yyyy-MM-dd HH:mm:ss' 문자열로 통일(구글시트가 날짜처럼 보이는 문자열을 Date로
 * 자동 변환해둔 옛 셀도 같은 형식으로 읽히게 함 — 정렬 기준이 항상 일관되도록). */
function _tsToIso_(v) {
  try {
    if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v)) {
      return fmtDate_(v, scriptTz_(), 'yyyy-MM-dd HH:mm:ss');
    }
  } catch (e) { /* 아래에서 문자열로 */ }
  return String(v || '');
}

function _scanShippedCols_(headers) {
  let iShipped = 0, iAt = 0, iBy = 0;
  headers.forEach(function (h, i) {
    const v = String(h).trim().toLowerCase();
    if (v === 'shipped') iShipped = i + 1;
    else if (v === 'shippedat') iAt = i + 1;
    else if (v === 'shippedby') iBy = i + 1;
  });
  return { iShipped: iShipped, iAt: iAt, iBy: iBy };
}
function _scanBolCol_(headers) {
  let iBol = 0;
  headers.forEach(function (h, i) {
    const v = String(h).trim().toLowerCase();
    if (v === 'bol' || v === 'bolnumber') iBol = i + 1;
  });
  return iBol;
}

/* 입력: { invoice, confirmed(true|false), by }
 *
 * ★ 2026-10-04 전면 경량화(현장 보고 — "Confirm 저장에 15초, 영업 15명이 동시에
 *   누르면 너무 오래 걸린다") — 원인: 예전 구현은 오더 1건을 저장하려고
 *   (1) Dimensions 시트 "전체"를 읽는 buildDimsExistsMap_() (캐시 안 씀),
 *   (2) Undo 때는 Jobs 시트 전체 컬럼을 읽는 buildShippedMap_(),
 *   (3) 셀을 6~10번 따로따로 읽고/쓰는 개별 호출,
 *   (4) 쓰기 후 bumpVersion_()이 무거운 캐시 10개(행번호 인덱스·Dimensions·
 *       DimLinks 등)를 전부 지워서, 직후 모든 사람의 다음 요청이 전체 시트를
 *       다시 읽게 만듦
 *   을 매번 했음. 결과(값·검증 규칙·응답 형식)는 100% 그대로 두고 일하는
 *   방식만 바꿈:
 *   - 헤더 1번 + 대상 행 1번만 읽음(행 전체를 한 번에)
 *   - 묶음(LINKED) 판정은 30초 캐시된 DimLinks 맵(buildDimLinksMap_) 사용 —
 *     buildDimsExistsMap_이 linkedTo를 채우던 것과 동일한 소스
 *   - 출고 여부는 이 행의 Shipped 셀 1개만 확인
 *   - 컨펌 관련 6개 컬럼이 나란히 붙어 있으면 한 번의 setValues로 씀(안 붙어
 *     있으면 예전처럼 셀별로 안전하게 씀)
 *   - 캐시 무효화는 bumpVersionLite_() (값만 바뀌는 작업용)
 *   - 인덱스 캐시로 찾은 행은 반드시 "이 행의 Invoice가 맞는지" 확인 — 틀리면
 *     전체 스캔으로 다시 찾음(엉뚱한 행에 쓰는 사고 방지, 정확성 최우선)
 *   - 응답에 timing(구간별 ms)을 같이 실어, 앞으로 느려지면 어느 구간인지 바로 확인 */
function setSalesConfirm(data) {
  const T0 = Date.now();
  const tm = {};
  const mark = function (k) { tm[k] = Date.now() - T0; };
  try {
    const invoice = String((data && data.invoice) || '').trim();
    const confirmed = !!(data && data.confirmed);
    const by = String((data && data.by) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };

    const sh = SHEET_();
    mark('open');
    const norm = normalizeHeaderName_;

    // 1) 헤더 1번 읽기 → 필요한 컬럼 위치를 전부 여기서 계산
    let lastCol = sh.getLastColumn();
    let headers = _hdrRow_(sh, lastCol);
    let cols = _scanSalesConfirmCols_(sh, headers);
    if (!cols.iConfirmed || !cols.iAt || !cols.iBy || !cols.iWasUndone || !cols.iUndoneAt || !cols.iUndoneBy) {
      // 드문 경우(컬럼이 아직 없음): 기존의 락 보호 컬럼 추가 로직 그대로 사용
      cols = ensureSalesConfirmCol_(sh);
      lastCol = sh.getLastColumn();
      headers = _hdrRow_(sh, lastCol);
      cols = _scanSalesConfirmCols_(sh, headers);
    }
    if (!cols.iConfirmed) return { ok: false, error: 'SalesConfirmed column unavailable (server setup) — please contact the administrator' };
    let iInvoice = 0, iTruck = 0, iShipped = 0;
    headers.forEach(function (h, i) {
      const k = norm(String(h));
      if (k === norm('Invoice')) iInvoice = i + 1;
      else if (k === norm('Trucking')) iTruck = i + 1;
      const raw = String(h).trim().toLowerCase();
      if (raw === 'shipped' && !iShipped) iShipped = i + 1;
    });
    mark('header');

    // 2) 행 찾기(캐시 인덱스) + "정말 이 인보이스 행인지" 검증
    let row = findRowByKey_('invoice', invoice);
    if (!row) return { ok: false, error: 'invoice not found' };
    let rowVals = sh.getRange(row, 1, 1, lastCol).getValues()[0];
    if (iInvoice && String(rowVals[iInvoice - 1] || '').trim() !== invoice) {
      // 캐시 인덱스가 오래돼서 행 번호가 틀어진 경우 — 캐시를 버리고 전체 스캔으로 재확인
      try { CacheService.getScriptCache().remove('jobsInvRowIdx_v1_meta'); } catch (e) {}
      row = 0;
      const lastRow = sh.getLastRow();
      if (lastRow >= 2) {
        const invVals = sh.getRange(2, iInvoice, lastRow - 1, 1).getValues();
        for (let i = 0; i < invVals.length; i++) {
          if (String(invVals[i][0] || '').trim() === invoice) { row = i + 2; break; }
        }
      }
      if (!row) return { ok: false, error: 'invoice not found' };
      rowVals = sh.getRange(row, 1, 1, lastCol).getValues()[0];
    }
    mark('row');

    const method = iTruck ? String(rowVals[iTruck - 1] || '').trim().toUpperCase() : '';
    if (method !== 'TK' && method !== 'TRUCKING') {
      return { ok: false, error: 'TK orders only — this invoice is ' + (method || 'unknown') };
    }

    // 3) 묶음(LINKED) 오더는 PRIMARY에서만 — 30초 캐시된 DimLinks 맵으로 판정
    let linkedTo = '';
    try { linkedTo = (buildDimLinksMap_().childToPrimary || {})[invoice] || ''; } catch (eL) { linkedTo = ''; }
    if (linkedTo) {
      return { ok: false, error: 'Linked order — confirm on primary invoice ' + linkedTo };
    }
    mark('links');

    // 4) 이미 출고된 오더는 컨펌 취소 불가 — 이 행의 Shipped 셀만 확인
    if (!confirmed && iShipped && rowVals[iShipped - 1]) {
      return { ok: false, error: 'This order has already shipped — sales confirm can no longer be undone.' };
    }

    // 5) 쓰기 — 락은 실제로 쓰는 구간만
    const colList = [cols.iConfirmed, cols.iAt, cols.iBy, cols.iWasUndone, cols.iUndoneAt, cols.iUndoneBy].filter(Boolean);
    const minC = Math.min.apply(null, colList);
    const maxC = Math.max.apply(null, colList);
    const contiguous = (maxC - minC + 1) === colList.length;

    const lock = _docLock_();
    lock.waitLock(15000);
    mark('lock');
    let confirmedAtRaw = '';
    let undoneAtRaw = '';
    let undoneByOut = '';
    let wasUndoneOut = false;
    try {
      const now = (confirmed && __BULK_AT_) ? __BULK_AT_ : batchNow_(); // ★ 2026-11-10 — 관리자 일괄 처리일 때만 실제 컨펌일(취소 기록은 항상 지금 시각)
      confirmedAtRaw = confirmed ? now : '';
      // 락을 얻은 "이후"의 최신 값을 기준으로 이력(취소 기록)을 다룸
      const segRange = sh.getRange(row, minC, 1, maxC - minC + 1);
      const seg = segRange.getValues()[0];
      const at = function (c) { return c ? seg[c - minC] : ''; };
      const put = function (c, v) { if (c) seg[c - minC] = v; };

      put(cols.iConfirmed, confirmed);
      put(cols.iAt, confirmedAtRaw);
      put(cols.iBy, confirmed ? by : '');
      if (!confirmed) {
        // ★ 취소(Undo) 이력은 영구 보존(재컨펌해도 지우지 않음) — 취소하는 이 순간에만 기록
        undoneAtRaw = now;
        undoneByOut = by;
        wasUndoneOut = true;
        put(cols.iWasUndone, true);
        put(cols.iUndoneAt, undoneAtRaw);
        put(cols.iUndoneBy, by);
      } else {
        // 재컨펌 시에는 기존 취소 이력을 그대로 읽어 응답에만 실어줌(지우지 않음)
        undoneAtRaw = at(cols.iUndoneAt);
        undoneByOut = String(at(cols.iUndoneBy) || '');
        wasUndoneOut = cols.iWasUndone ? !!at(cols.iWasUndone) : false;
      }

      // 날짜처럼 보이는 문자열이 구글시트에서 Date로 자동 변환되는 걸 막기 위해
      // 시간 컬럼은 텍스트('@') 서식을 먼저 고정(기존 동작 그대로 — 취소 시각은 취소할 때만)
      const textCols = [cols.iAt];
      if (!confirmed && cols.iUndoneAt) textCols.push(cols.iUndoneAt);
      const textRanges = textCols.filter(Boolean).map(function (c) { return _colLetterA1_(c) + row; });

      if (contiguous) {
        if (textRanges.length) sh.getRangeList(textRanges).setNumberFormat('@');
        segRange.setValues([seg]);
      } else {
        // 컬럼이 서로 떨어져 있으면 예전처럼 셀별로 정확히 그 셀만 씀(사이에 낀 다른 컬럼은 절대 안 건드림)
        sh.getRange(row, cols.iConfirmed).setValue(confirmed);
        if (cols.iAt) sh.getRange(row, cols.iAt).setNumberFormat('@').setValue(confirmedAtRaw);
        if (cols.iBy) sh.getRange(row, cols.iBy).setValue(confirmed ? by : '');
        if (!confirmed) {
          if (cols.iWasUndone) sh.getRange(row, cols.iWasUndone).setValue(true);
          if (cols.iUndoneAt) sh.getRange(row, cols.iUndoneAt).setNumberFormat('@').setValue(undoneAtRaw);
          if (cols.iUndoneBy) sh.getRange(row, cols.iUndoneBy).setValue(by);
        }
      }
      mark('write');
    } finally {
      lock.releaseLock();
    }

    bumpVersionLite_();
    mark('total');
    return {
      ok: true, invoice: invoice, confirmed: confirmed,
      confirmedAt: fmtShortTs_(confirmedAtRaw), confirmedBy: confirmed ? by : '',
      wasUndone: wasUndoneOut, undoneAt: fmtShortTs_(undoneAtRaw), undoneBy: undoneByOut,
      timing: tm
    };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ---------------------------------------------------------------------
 * buildPackStageMap_() — ★ 2026-08-24 신규 (오출고 방지 신기능 연동)
 * sales.html이 기존의 boolean(movedToPacking)만으로는 파랑(패킹존 이동완료)과
 * 주황(최종 2차 검증완료)을 구분할 수 없어서, 4단계 문자열 상태를 별도로
 * 계산해서 반환. (K=핑크/L=파랑의 기존 의미·계산 방식은 절대 안 건드림 — 이
 * 함수는 그 뒤에 M=주황(최종 검증완료)만 추가로 얹어주는 것.)
 * 반환: { invoice: 'none'|'moved'|'taken'|'verified' }
 * ------------------------------------------------------------------- */
function buildPackStageMap_() {
  const map = {};
  try {
    const bc = bcustSheetSafe_();
    const last = bc.getLastRow();
    if (last >= 2) {
      const rows = bc.getRange(2, 1, last - 1, 13).getValues();
      rows.forEach(r => {
        const inv = String(r[1] || '').trim();
        if (!inv) return;
        if (r[12]) map[inv] = 'verified';       // M컬럼: 최종 2차 검증완료(주황)
        else if (r[11]) map[inv] = 'taken';     // L컬럼: 패킹존 이동완료(파랑) — 기존 그대로
        else if (r[10]) map[inv] = 'moved';     // K컬럼: 이동대기(핑크) — 기존 그대로
        else map[inv] = 'none';
      });
    }
  } catch (e) { /* best-effort */ }

  // ★ 2026-09-10 버그 수정 — buildMovedToPackingMap_()은 총량피킹 배치를
  //   거치지 않은 단독오더도 Jobs 시트의 수동 표시(PackingMovedManual)를 OR로
  //   합쳐서 movedToPacking=true로 정확히 반영하는데, 이 함수(buildPackStageMap_)는
  //   그동안 BatchCustomers만 보고 있어서 그런 단독오더는 항상 'none'으로 남아있었음.
  //   그 결과 packStageBadgeHtml()의 `o.packStage || (o.movedToPacking?...)` 에서
  //   'none'이 이미 참 값(비어있지 않은 문자열)이라 movedToPacking 쪽 fallback이
  //   전혀 실행되지 않고, Sales Lookup 목록에는 계속 "No"로 표시됐음(상세 모달은
  //   packStage 필드 자체가 없어서 movedToPacking으로 정상 대체됐던 것 — 그래서
  //   목록과 상세가 서로 다르게 보였던 것). 여기서도 동일하게 Jobs 시트 수동
  //   표시를 반영 — 이미 'verified'인 건 절대 덮어쓰지 않고, 그 외엔 최소 'taken'
  //   (파랑, "✓ Moved to Packing")으로 승격시킴.
  try {
    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const iInv = hdr[norm('Invoice')];
    const iManual = hdr[norm('PackingMovedManual')];
    const lastRow = sh.getLastRow();
    if (iInv && iManual && lastRow >= 2) {
      const invVals = _jobsCol_(sh, iInv, lastRow - 1);
      const manualVals = _jobsCol_(sh, iManual, lastRow - 1);
      for (let i = 0; i < invVals.length; i++) {
        const inv = String(invVals[i][0] || '').trim();
        if (!inv) continue;
        if (manualVals[i][0] && map[inv] !== 'verified') map[inv] = 'taken';
      }
    }
  } catch (e) { /* best-effort */ }

  // ★ 2026-10-09 — 2차 검증 통과(Skip) 처리된 오더는 'verified'로 취급
  try {
    const _skm = buildVerifySkipMap_();
    Object.keys(_skm).forEach(function (inv) { map[inv] = 'verified'; });
  } catch (e) { /* best-effort */ }

  return map;
}

/* =====================================================================
 * autoDeleteOldJobs() — ★ 2026-08-24 신규 (버그 수정)
 *
 * ★★★ 근본 원인 발견 ★★★
 * 지금까지 "완료건 자동 삭제"는 서버가 아니라 index.html(매니저 대시보드)
 * 브라우저 탭 안의 자바스크립트 타이머(AutoDelete 객체)에만 의존하고 있었음.
 * 즉 그 화면이 실제로 열려 있고, 그 컴퓨터가 자정을 넘겨서까지 계속 켜져
 * 있어야만 실제로 정리가 일어나는 구조였음(서버는 "지워도 되는지 규칙만
 * 검증"할 뿐, 먼저 나서서 지우자고 하지 않았음). 그래서 index.html을 밤새
 * 켜둔 날이 없으면 그날치 정리가 통째로 안 일어났고, 오래된 완료건이
 * sales.html "Recently Completed" 목록에 계속 쌓이는 문제로 이어졌음.
 *
 * 이 함수는 정확히 같은 판정 규칙(jobArchiveCheck_ — 위 3300번대)을 서버가
 * 직접 매일 새벽에 돌려서, 브라우저가 단 하나도 안 열려 있어도 정리가
 * 실제로 일어나게 만듦. 규칙 자체(영업일 3일, TK/UPS는 디멘션 저장 후
 * 기준)는 전혀 안 바뀜 — 실행 주체만 "브라우저"에서 "서버 트리거"로 옮김.
 * ===================================================================== */
/* ===================== archiveOldJobs (★ 2026-09-03 신규) =====================
 * 목적: Jobs 시트(모든 오더의 핵심 기록)가 계속 쌓여서 sales.html 조회가
 * 느려지는 걸 막기 위해, "검수 완료된 지 daysOld일이 지난" 오더의 행을
 * Archive_Jobs 시트로 옮김. archiveOldBatches(다른 6개 시트)와 완전히 같은
 * 원칙 — 기록은 하나도 안 지워지고(Archive_Jobs에 그대로 있음) 옮겨질 뿐.
 * 검수 진행중인(Inspection 값이 비어있는) 오더는 절대 안 건드림.
 * 이 함수가 옮긴 것도 getSalesInvoiceDetail이 자동으로 Archive_Jobs까지
 * 같이 찾아보므로, sales.html 검색에서 계속 정상적으로 찾을 수 있음.
 *
 * 사용법 1) 수동 실행: Apps Script 에디터에서 함수 목록 archiveOldJobs 선택
 *          → ▶ 실행 (기본 30일 지난 검수완료건을 옮김)
 * 사용법 2) 자동 실행(매일 새벽): 함수 목록에서 setupArchiveJobsTrigger 선택
 *          → ▶ 실행 (한 번만 하면 그 뒤로 매일 새벽 자동으로 정리됨)
 *          끄고 싶으면 removeArchiveJobsTrigger 실행
 * ===================================================================== */
function archiveOldJobs(daysOld) {
  daysOld = daysOld || 30; // 기본값: 검수완료 후 30일
  const lock = _docLock_();
  // ★ 2026-11-03 — 새벽 2시엔 배치 보관(archiveOldBatchesDaily)이 문서 잠금을 수 분 쥐고 있어서, 예전엔 waitLock 예외로 그날 Jobs 보관이 통째로 빠졌음.
  //   이제 잠금을 못 잡으면 오류 대신 { busy:true } 로 돌려주고, 매일 밤 실행(archiveOldJobsDaily)이 10분 뒤 한 번 더 시도함.
  if (!lock.tryLock(30000)) { Logger.log('archiveOldJobs: 다른 작업이 문서를 잠그고 있음 — 나중에 다시'); return { ok: false, busy: true }; }
  try {
    const cutoffMs = Date.now() - daysOld * 24 * 60 * 60 * 1000;
    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const last = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    if (last < 2) { Logger.log('Jobs: 데이터 없음'); return { ok: true, archived: 0 }; }

    const iInsp = hdr[norm('Inspection')];
    const iInspEnd = hdr[norm('Insp End')];
    if (!iInsp || !iInspEnd) { Logger.log('archiveOldJobs: 필요 컬럼(Inspection/Insp End)을 찾지 못함'); return { ok: false, error: '필요 컬럼 없음' }; }

    // ★ 현재 시점의 헤더를 그대로 스냅샷 — 나중에 Jobs에 컬럼이 더 늘어나도
    //   (예: PaymentStatus처럼) 지금 만드는 Archive_Jobs는 "지금 있는 컬럼
    //   그대로"로 만들어져서 문제 없음(archiveOldBatches와 동일한 원칙).
    const headers = _hdrRow_(sh, lastCol);
    const dataRange = sh.getRange(2, 1, last - 1, lastCol);
    const allRows = dataRange.getValues();
    // ★ 2026-09-03 재수정(긴급) — 이전 수정(clear() 후 값만 setValues)은
    //   "빈 줄에 예전 메모가 눌러붙는" 문제는 고쳤지만, 대신 압축될 때마다
    //   남는 행들의 PASS/ISSUES 배경색·메모가 통째로 날아가는 새 문제를
    //   만들었음(실제로 색이 전부 사라지는 사고 발생, 2026-09-03 확인).
    //   그래서 값뿐 아니라 배경색·폰트색·메모까지 "그 값의 원래 주인 행"과
    //   함께 통째로 옮기도록 재수정 — 이제 압축돼도 PASS(초록)/ISSUES(빨강)
    //   색상과 메모가 데이터와 함께 정확히 이동함.
    const allBgs = dataRange.getBackgrounds();
    const allFontColors = dataRange.getFontColors();
    const allNotes = dataRange.getNotes();

    const iInspEndIdx = iInspEnd - 1, iInspIdx = iInsp - 1;
    const keepIdx = [];
    const archiveIdx = [];
    allRows.forEach((r, i) => {
      const insp = String(r[iInspIdx] || '').trim();
      if (!insp) { keepIdx.push(i); return; } // 검수 진행중이면 절대 안 건드림
      const inspEndRaw = r[iInspEndIdx];
      let inspEndMs = null;
      if (inspEndRaw instanceof Date && !isNaN(inspEndRaw)) {
        inspEndMs = inspEndRaw.getTime();
      } else {
        const parsed = new Date(String(inspEndRaw || ''));
        if (!isNaN(parsed)) inspEndMs = parsed.getTime();
      }
      // 날짜를 못 읽으면(비어있거나 형식이상) 안전하게 보관 안 함(유지 쪽으로)
      if (inspEndMs !== null && inspEndMs < cutoffMs) {
        archiveIdx.push(i);
      } else {
        keepIdx.push(i);
      }
    });

    // ★ 2026-11-03 안전 재작성(전수 검사에서 발견) — 예전엔 옮길 행이 0건이어도 매일 밤 Jobs 전체를 clear()(서식까지 삭제) 후 다시 썼음:
    //   ① 서식이 지워져 BOL 열 텍스트(@)·PuTk 숫자 서식이 매일 밤 사라짐(BOL# 이 날짜로 바뀌는 원인) ② clear 뒤 쓰기가 실패하면 남길 행이 사라짐
    //   ③ 보관 시트에 쓴 뒤 실패하면 다음 날 같은 행을 또 보관 → Archive_Jobs 중복 → 매출 이중 합산.
    //   이제: 옮길 게 없으면 아무것도 안 건드림 / 보관 시트에 "행 전체가 똑같은" 줄이 이미 있으면 다시 안 씀(지난번 중간 실패분 — 재등록 인보이스는 내용이 달라 정상 보관)
    //   / Jobs 에서는 보관한 행만 아래쪽부터 deleteRows 로 지움(한 번의 삭제는 통째로 적용 → 어디서 끊겨도 유실·중복 없음, 색·메모·서식은 행과 함께 그대로).
    if (archiveIdx.length === 0) {
      Logger.log('✅ archiveOldJobs: 보관할 오더 없음(Jobs 시트는 건드리지 않음)');
      return { ok: true, archived: 0, kept: keepIdx.length };
    }
    const archiveSh = (typeof arcEnsureSheet_ === 'function' ? arcEnsureSheet_(ARCHIVE_PREFIX + JOBS_SHEET, headers) : _arcMainOrThrow_(null, ARCHIVE_PREFIX + JOBS_SHEET, headers)); // ★ 2026-11-03 — 보관용 파일 전환 시 그쪽(ArchiveStore.gs)
    {
      // 같은 줄 판정: 날짜는 시각, 숫자 모양 문자열은 숫자로 맞춰 비교(텍스트 서식 칸이 보관 시트에서 숫자로 읽혀도 같은 줄로 봄)
      const rowKey = r => JSON.stringify(r.slice(0, lastCol).map(v => {
        if (v instanceof Date) return 'D' + v.getTime();
        const t = String(v == null ? '' : v).trim();
        return /^-?\d+(\.\d+)?$/.test(t) ? 'N' + String(Number(t)) : 'S' + t;
      }));
      const already = {};
      const aLast = archiveSh.getLastRow();
      if (aLast >= 2) archiveSh.getRange(2, 1, aLast - 1, lastCol).getValues().forEach(r => { already[rowKey(r)] = true; });
      const toWrite = archiveIdx.filter(i => !already[rowKey(allRows[i])]);
      if (toWrite.length) {
        const archStartRow = archiveSh.getLastRow() + 1;
        const wr = archiveSh.getRange(archStartRow, 1, toWrite.length, lastCol);
        // 보관본에도 Inspection 메모는 같이 옮겨줌(감사기록 목적 — 배경색은 보관 시트라 생략). 메모 먼저 → 값(값이 있어야 '들어간 줄'로 봄)
        const nts = toWrite.map(i => { const row = new Array(lastCol).fill(''); row[iInspIdx] = allNotes[i][iInspIdx] || ''; return row; });
        try { const allFmts = dataRange.getNumberFormats(); wr.setNumberFormats(toWrite.map(i => allFmts[i])); } catch (eFm) { /* 서식 복사 실패해도 값은 씀(비교는 위 규칙으로 맞춤) */ } // 서식 먼저(BOL 텍스트·앞자리 0 보존)
        wr.setNotes(nts);
        wr.setValues(toWrite.map(i => allRows[i]));
      }
      if (toWrite.length < archiveIdx.length) Logger.log('archiveOldJobs: 보관 시트에 이미 똑같이 있는 ' + (archiveIdx.length - toWrite.length) + '줄은 다시 쓰지 않음(지난번 중간 실패분)');
    }
    // Jobs 에서 보관한 행 삭제 — 연속된 묶음 단위로, 아래쪽부터(위쪽 행 번호가 안 밀리게)
    {
      const runs = [];
      archiveIdx.slice().sort((a, b) => a - b).forEach(i => {
        const row = i + 2;
        const lastRun = runs[runs.length - 1];
        if (lastRun && lastRun.start + lastRun.count === row) lastRun.count++;
        else runs.push({ start: row, count: 1 });
      });
      for (let k = runs.length - 1; k >= 0; k--) {
        const run = runs[k];
        if (sh.getMaxRows() - run.count <= sh.getFrozenRows()) sh.insertRowsAfter(sh.getMaxRows(), 50); // 고정 행 빼고 전부 지우는 것은 불가 → 빈 행 먼저 보충
        sh.deleteRows(run.start, run.count);
      }
    }

    // ★ 2026-11-03 — 행을 지운 만큼 아래 빈 행이 줄어듦 → 앞으로 새로 생길 빈 행에도 BOL 텍스트(@)·PuTk 수량(0) 서식이 이어지도록, 데이터 아래 빈 행에만 다시 지정(데이터 칸은 안 건드림)
    try {
      const lr = sh.getLastRow(), mr = sh.getMaxRows();
      if (mr > lr) {
        const h2 = _hdrRow_(sh, sh.getLastColumn());
        h2.forEach((h, i) => {
          const k = norm(String(h || ''));
          if (k === 'bol' || k === 'bolnumber') sh.getRange(lr + 1, i + 1, mr - lr, 1).setNumberFormat('@');
          if (k === norm('PuTkBoxQty') || k === norm('PuTkPalletQty')) sh.getRange(lr + 1, i + 1, mr - lr, 1).setNumberFormat('0');
        });
      }
    } catch (eF) { Logger.log('archiveOldJobs: 빈 행 서식 지정 실패(무시): ' + eF); }
    if (archiveIdx.length > 0) bumpVersion_();
    Logger.log('✅ archiveOldJobs: ' + archiveIdx.length + '건 보관 이동(검수완료 후 ' + daysOld + '일 경과), ' + keepIdx.length + '건 유지 (배경색·메모도 값과 함께 정상 이동)');
    return { ok: true, archived: archiveIdx.length, kept: keepIdx.length };
  } catch (e) {
    Logger.log('❌ archiveOldJobs 오류: ' + String(e && e.message || e));
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

// 트리거는 인자를 못 넘기므로, 기본값(30일)으로 실행하는 래퍼 함수
/* ===================== cleanupOrphanedJobsFormatting (★ 2026-09-03 긴급 신규) =====================
 * 목적: archiveOldJobs가 clearContent()만 써서(글자만 지우고 메모·서식은 안 지움)
 * 이미 남겨놓은 "빈 줄인데 예전 검수 메모와 줄무늬 배경색이 남아있는" 흔적을
 * 한 번에 완전히 정리함. 실제 데이터가 있는 행은 절대 안 건드림(getLastRow()는
 * "글자가 있는" 마지막 행까지만 보므로, 그 다음 행부터 시트 끝까지만 정리 대상).
 * 데이터 손실 위험 없음 — 어차피 이 범위엔 지울 "글자"가 이미 없는 상태임.
 * 사용법: Apps Script 에디터에서 함수 목록 cleanupOrphanedJobsFormatting 선택
 *         → ▶ 실행 (한 번만 돌리면 됨)
 * ===================================================================== */
function cleanupOrphanedJobsFormatting() {
  const sh = SHEET_();
  const lastDataRow = sh.getLastRow(); // 실제 글자가 있는 마지막 행
  const maxRow = sh.getMaxRows();      // 시트에 존재하는 전체 행(서식·메모만 남은 행 포함)
  const lastCol = sh.getMaxColumns();
  if (maxRow > lastDataRow) {
    const startRow = lastDataRow + 1;
    const numRows = maxRow - lastDataRow;
    const range = sh.getRange(startRow, 1, numRows, lastCol);
    range.clear(); // 값 + 서식(배경색 등) 정리

    // ★ 2026-09-03 재긴급수정 — diagnoseOrphanedRow로 직접 서버(API) 상태를 찍어본 결과,
    //   range.clear()가 "메모(note)"는 전혀 지우지 않는다는 게 실제로 확인됨(문서화가
    //   명확하지 않은 부분). 그래서 여태 "정리 완료" 로그가 떴어도 메모는 계속 남아있었음.
    //   확실하게 지워지는 것이 검증된 setNotes()로 명시적으로 빈 값을 채워서 메모를 지움
    //   (repairCorruptedInspectionFormatting에서 이미 검증된 방식과 동일).
    //   행 수가 많을 수 있어(수만 행) 배열 생성 비용이 있지만, 빈 문자열만 채우는
    //   가벼운 작업이라 충분히 처리 가능함.
    const emptyNotes = Array.from({ length: numRows }, () => new Array(lastCol).fill(''));
    range.setNotes(emptyNotes);

    Logger.log('✅ cleanupOrphanedJobsFormatting: ' + numRows + '행 정리 완료 (행 ' + startRow + '~' + maxRow + ') — 값/서식/메모 모두 명시적으로 정리');
  } else {
    Logger.log('cleanupOrphanedJobsFormatting: 정리할 것 없음(흔적 없음)');
  }
}

/* ===================== cleanupStaleInspectionNotes (★ 2026-09-03 긴급 신규) =====================
 * 목적: 위 cleanupOrphanedJobsFormatting은 "완전히 빈 줄"만 정리함. 그런데
 * 예전(고치기 전) archiveOldJobs가 clearContent()만 써서, "실제 최근 데이터가
 * 들어있는 줄인데 검수결과(Inspection) 칸에는 몇 달 전 다른 오더의 메모가
 * 그대로 남아있는" 흔적이 별도로 있었음(실제 데이터 있는 행이라 위 함수가
 * 건드리지 못함).
 * 안전 원칙: Inspection 칸의 "글자"가 비어있는데(=아직 검수 안 됨/검수결과
 * 없음) 메모만 붙어있는 경우만 그 메모를 지움. PASS/ISSUES 같은 실제
 * 검수결과가 있는 칸은 절대 안 건드림(그런 칸의 메모는 진짜 데이터임).
 * 사용법: Apps Script 에디터에서 함수 목록 cleanupStaleInspectionNotes 선택
 *         → ▶ 실행 (한 번만 돌리면 됨)
 * ===================================================================== */
function cleanupStaleInspectionNotes() {
  const sh = SHEET_();
  const hdr = headerMapCached_();
  const norm = normalizeHeaderName_;
  const iInsp = hdr[norm('Inspection')];
  if (!iInsp) { Logger.log('❌ Inspection 컬럼을 찾지 못함'); return; }

  const last = sh.getLastRow();
  if (last < 2) { Logger.log('데이터 없음'); return; }

  const n = last - 1;
  const range = sh.getRange(2, iInsp, n, 1);
  const values = range.getValues();
  const notes = range.getNotes();

  let cleaned = 0;
  const newNotes = notes.map((row, i) => {
    const val = String(values[i][0] || '').trim();
    const note = row[0];
    if (!val && note) { cleaned++; return ['']; } // 검수결과 없는데 메모만 있으면 → 지움
    return row; // 그 외(검수결과 있거나, 애초에 메모도 없거나)는 그대로 둠
  });

  if (cleaned > 0) {
    range.setNotes(newNotes);
  }

  // ★ 같은 원칙으로 배경색 줄무늬도 정리 — 검수결과가 비어있는 칸만 배경색을
  //   지움(하얀색/기본값으로). 실제 PASS(초록)/ISSUES(빨강) 배경은 절대 안 건드림.
  const bgs = range.getBackgrounds();
  let bgCleaned = 0;
  const newBgs = bgs.map((row, i) => {
    const val = String(values[i][0] || '').trim();
    if (!val && row[0] && row[0] !== '#ffffff' && row[0] !== null) { bgCleaned++; return [null]; }
    return row;
  });
  if (bgCleaned > 0) {
    range.setBackgrounds(newBgs);
  }

  Logger.log('✅ cleanupStaleInspectionNotes: 메모 ' + cleaned + '개, 배경색 ' + bgCleaned + '개 흔적 정리 완료 (검수결과 없는 칸만 — 실제 검수결과 있는 칸은 전혀 안 건드림)');
}

// ★ 2026-11-03 — 잠금을 못 잡았으면 10분 간격으로 최대 4번 더(새벽 2시 배치 보관과 겹쳐도 그날 보관이 빠지지 않게). 재시도 트리거는 실행되면 스스로 지움
function _archiveJobsRetrySchedule_(n) {
  try { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'archiveOldJobsRetry') ScriptApp.deleteTrigger(t); }); } catch (e0) { /* 무시 */ }
  if (n > 4) { Logger.log('archiveOldJobs: 4번 다시 시도해도 잠금을 못 잡음 — 다음 날 다시'); return; }
  try {
    PropertiesService.getScriptProperties().setProperty('archiveJobsRetryN', String(n));
    ScriptApp.newTrigger('archiveOldJobsRetry').timeBased().after(10 * 60 * 1000).create();
    Logger.log('archiveOldJobs: 10분 뒤 다시 시도 예약(' + n + '/4)');
  } catch (eT) { Logger.log('archiveOldJobs: 재시도 예약 실패(다음 날 다시) — ' + eT); }
}
function archiveOldJobsDaily() {
  try { PropertiesService.getScriptProperties().deleteProperty('archiveJobsRetryN'); } catch (e1) { /* 무시 */ }
  try { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'archiveOldJobsRetry') ScriptApp.deleteTrigger(t); }); } catch (e0) { /* 무시 */ }
  const r = archiveOldJobs(30);
  if (r && r.busy) _archiveJobsRetrySchedule_(1);
}
function archiveOldJobsRetry() {
  let n = 1; try { n = Number(PropertiesService.getScriptProperties().getProperty('archiveJobsRetryN')) || 1; } catch (e1) { /* 무시 */ }
  try { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'archiveOldJobsRetry') ScriptApp.deleteTrigger(t); }); } catch (e0) { /* 무시 */ }
  const r = archiveOldJobs(30);
  if (r && r.busy) _archiveJobsRetrySchedule_(n + 1);
  else { try { PropertiesService.getScriptProperties().deleteProperty('archiveJobsRetryN'); } catch (e2) { /* 무시 */ } }
}

function setupArchiveJobsTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'archiveOldJobsDaily') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('archiveOldJobsDaily')
    .timeBased()
    .atHour(2) // 새벽 2시경 — 다른 보관 트리거들(1시대)과 겹치지 않게
    .everyDays(1)
    .create();
  Logger.log('✅ 트리거 설정 완료 — 매일 새벽 2시경, 검수완료 후 30일 지난 오더를 Archive_Jobs로 자동 이동합니다(삭제 아님).');
}
function removeArchiveJobsTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'archiveOldJobsDaily') ScriptApp.deleteTrigger(t);
  });
  Logger.log('트리거 삭제 완료');
}

function autoDeleteOldJobs() {
  const lock = _docLock_();
  lock.waitLock(20000);
  try {
    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const last = sh.getLastRow();
    if (last < 2) { Logger.log('autoDeleteOldJobs: 데이터 없음'); return { ok: true, checked: 0, deleted: 0 }; }

    const iInv = hdr[norm('Invoice')];
    // ★ 2026-08-28 긴급 버그 수정 — 예전엔 여기서 "Status"(피킹 진행 상태) 컬럼이
    //   'completed'인 것만 검사 대상으로 추렸음. 그런데 Status는 검수 완료
    //   여부와 다른, 순수 "피킹" 상태 필드임(getSalesOverview의 기존 주석에도
    //   "검수는 PASS인데 피킹 기록(Status)이 전혀 없었던" 실제 불일치 사례가
    //   남아있음). 그래서 검수는 이미 끝나서 진짜 삭제 대상이어야 할 오더가,
    //   피킹 세션 기록이 어떤 이유로 'completed'로 안 찍혀 있다는 이유만으로
    //   jobArchiveCheck_(진짜 판정 로직)까지 가보지도 못하고 걸러지는 사고가
    //   있었음. 삭제 대상 여부는 "검수(Inspection)가 끝났는지"로 판단해야
    //   맞으므로, 그 기준으로 바로잡음(jobArchiveCheck_ 내부 규칙과 일치).
    const iInsp = hdr[norm('Inspection')];
    const iArch = hdr[norm('archived')];
    if (!iInv || !iInsp) { Logger.log('autoDeleteOldJobs: 필요 컬럼(Invoice/Inspection)을 찾지 못함'); return { ok: false, error: '필요 컬럼 없음' }; }

    const n = last - 1;
    const invCol = sh.getRange(2, iInv, n, 1).getValues();
    const inspCol = sh.getRange(2, iInsp, n, 1).getValues();
    const archCol = iArch ? sh.getRange(2, iArch, n, 1).getValues() : null;

    const targets = [];
    for (let i = 0; i < n; i++) {
      const invoice = String(invCol[i][0] || '').trim();
      if (!invoice) continue;
      const insp = String(inspCol[i][0] || '').trim();
      if (!insp) continue; // 검수 안 끝난 건만 제외(진행중 오더는 절대 안 건드림)
      const archFlag = archCol ? String(archCol[i][0] || '').trim().toLowerCase() : '';
      if (archFlag === 'true' || archFlag === '1' || archFlag === 'y') continue; // 이미 보관된 건은 다시 검사 안 함
      targets.push(invoice);
    }

    let deleted = 0;
    __ARCH_MEMO = {}; // ★ 2026-10-05 — 이 실행 동안만 Dimensions/출고 맵을 한 번씩만 읽음
    try {
      targets.forEach(invoice => {
        const chk = jobArchiveCheck_(invoice); // ★ sales.html/index.html과 완전히 동일한 규칙으로 판정
        if (chk.eligible) { deleteJob_(invoice); deleted++; }
      });
    } finally {
      __ARCH_MEMO = null;
    }

    if (deleted > 0) bumpVersion_(); // 캐시 무효화 — 다음 조회부터 바로 반영
    Logger.log('autoDeleteOldJobs: 완료건 ' + targets.length + '건 검사, ' + deleted + '건 보관 처리(TK는 출고 후 영업일 ' + KEEP_BUSINESS_DAYS_TK_SHIPPED + '일, 그 외는 ' + KEEP_BUSINESS_DAYS_SERVER + '일 기준 충족)');
    return { ok: true, checked: targets.length, deleted: deleted };
  } catch (e) {
    Logger.log('autoDeleteOldJobs 오류: ' + String(e && e.message || e));
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

/* 트리거 설치 — Apps Script 편집기에서 이 함수를 딱 한 번 수동 실행해야 함
 * (함수 목록에서 setupAutoDeleteOldJobsTrigger 선택 → ▶ 실행).
 * 그 이후로는 매일 새벽 1시~2시 사이에 자동으로 autoDeleteOldJobs()가 실행됨 —
 * autoDeleteOldDimensions와 같은 시간대라 순서가 꼬일 일 없음. */
function setupAutoDeleteOldJobsTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'autoDeleteOldJobs') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('autoDeleteOldJobs')
    .timeBased()
    .atHour(1) // 새벽 1시~2시 사이 자동 실행
    .everyDays(1)
    .create();
  Logger.log('✅ 트리거 설정 완료 — 매일 새벽 1시경, 서버가 직접 영업일 3일 지난 완료건을 자동 보관 처리합니다(브라우저가 안 열려 있어도 동작).');
}
function removeAutoDeleteOldJobsTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'autoDeleteOldJobs') ScriptApp.deleteTrigger(t);
  });
  Logger.log('트리거 삭제 완료');
}

/* =====================================================
 * ★ 2026-07-28 신규 — 영업 공유: 오늘 완료된 오더 경량 조회
 * listJobs 전체를 재사용하지 않고, Jobs 시트에서 딱 필요한 필드만
 * 읽고 오늘 날짜(Insp. End 기준)로 서버에서 걸러서 반환.
 * ISSUES 건마다 getNote()를 개별 호출하지 않으므로 훨씬 빠름.
 * ===================================================== */
function getSalesTodayList() {
  __JOBS_BLOCK_ON++;
  try { return getSalesTodayList_impl_(); } finally { __JOBS_BLOCK_ON--; if (!__JOBS_BLOCK_ON) { __JOBS_BLOCK = null; __HDR_ROW = null; } }
}
function getSalesTodayList_impl_() {
  try {
    const cache = CacheService.getScriptCache();
    // ★ 2026-10-04 — 캐시 키에 데이터 버전을 포함. 저장(bumpVersion*)이 버전을 바꾸면 옛 키는 자동으로
    //   읽히지 않음 → 1분 동기화가 "저장 직전에 읽기 시작한 옛 데이터"를 캐시에 늦게 써넣어도
    //   저장 후 목록이 옛 값으로 60초간 되돌아가는 경합이 생기지 않음. (버전은 시트 읽기 전에 확보)
    const cacheKey = 'salesToday_cache_v1';
    const verAtStart = getVersion_();
    // ★ v54 — 오늘 목록은 날짜에 따라 달라지므로 저장본 표시에 날짜도 붙임(자정이 지나면 옛 날짜 저장본은 자동으로 무시)
    const dayAtStart = fmtDate_(new Date(), scriptTz_(), 'yyyy-MM-dd');
    const cachedRaw = _salesCacheRead_(cache, cacheKey); // ★ v54 — sales 사본 계산 중엔 읽지 않음(항상 새로 계산)
    if (cachedRaw) {
      // ★ 2026-10-04 — 캐시 값 앞에 "읽기 시작 시점 버전|"을 붙여 저장. 지금 버전과 다르면(= 그 사이 저장이
      //   있었던 옛 데이터) 무시하고 새로 읽음. 동기화가 저장 직전 데이터를 뒤늦게 캐시에 써도 되돌아가지 않음.
      const bar = cachedRaw.indexOf('|');
      if (bar > 0 && cachedRaw.substring(0, bar) === getVersion_() + '@' + fmtDate_(new Date(), scriptTz_(), 'yyyy-MM-dd')) {
        try { return JSON.parse(cachedRaw.substring(bar + 1)); } catch (e) { /* 파싱 실패 시 새로 조회 */ }
      }
    }
    _prof_('td_start');

    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return { ok: true, jobs: [] };

    const iInv      = hdr[norm('Invoice')];
    const iRemarks   = hdr[norm('Remarks')];
    const iShip      = hdr[norm('Ship Date')];
    const iTruck     = hdr[norm('Trucking')];
    const iInsp      = hdr[norm('Inspection')];
    const iInspEnd   = hdr[norm('Insp. End')];
    const iArch      = hdr[norm('archived')]; // ★ 2026-08-06 신규
    // ★ 2026-09-02 최종 수정 — hdr 캐시가 아니라 getFreshColIndex_로 매번
    //   직접 다시 찾음(updatePaymentStatus의 쓰기와 완전히 같은 방식으로 통일).
    const iPayStatus = getFreshColIndex_(sh, 'PaymentStatus'); // ★ 2026-09-02 신규 — PU 결제확인
    if (!iInv || !iInsp || !iInspEnd) return { ok: true, jobs: [] };

    const tz = scriptTz_();
    const today = fmtDate_(new Date(), tz, 'yyyy-MM-dd');

    const invVals     = _jobsCol_(sh, iInv, lastRow - 1);
    const remarksVals = iRemarks ? _jobsCol_(sh, iRemarks, lastRow - 1) : null;
    const shipVals    = iShip ? _jobsCol_(sh, iShip, lastRow - 1) : null;
    const truckVals   = iTruck ? _jobsCol_(sh, iTruck, lastRow - 1) : null;
    const inspVals    = _jobsCol_(sh, iInsp, lastRow - 1);
    const inspEndVals = _jobsCol_(sh, iInspEnd, lastRow - 1);
    const archVals    = iArch ? _jobsCol_(sh, iArch, lastRow - 1) : null; // ★ 2026-08-06 신규
    const payVals     = iPayStatus ? _jobsCol_(sh, iPayStatus, lastRow - 1) : null; // ★ 2026-09-02 신규
    // ★ 2026-10-08 신규 — PU & TK 박스/팔레트 수량(목록의 DIMS 칸 표시용). 열이 없으면 0으로 취급.
    const iPuTkQty_ = getFreshColIndex_(sh, 'PuTkBoxQty'), iPuTkPal_ = getFreshColIndex_(sh, 'PuTkPalletQty');
    const puTkQtyVals = iPuTkQty_ ? _jobsCol_(sh, iPuTkQty_, lastRow - 1) : null;
    const puTkPalVals = iPuTkPal_ ? _jobsCol_(sh, iPuTkPal_, lastRow - 1) : null;
    _prof_('td_cols');

    const movedMap = _salesMapMemo_('moved', buildMovedToPackingMap_);
    _prof_('td_moved');
    const dimsMap = _salesMapMemo_('dims', buildDimsExistsMap_);
    _prof_('td_dims');
    const packStageMap = buildPackStageMap_(); // ★ 2026-08-24 신규 — 4단계 패킹 상태(none/moved/taken/verified)
    const verifySkipMap = buildVerifySkipMap_(); // ★ 2026-10-09 — 2차 검증 통과 처리 정보(누가/언제)
    _prof_('td_pack');
    const shippedMap = _salesMapMemo_('shipped', buildShippedMap_); // ★ 2026-10-02 신규 — TK 출고 상태(Shipping Status 탭)
    _prof_('td_shipped');
    const bolInfoMap = _salesMapMemo_('bol', buildBolInfoMap_); // ★ 2026-10-05 — BOL 번호 + 트럭킹 비용(Shipping Status 탭)
    _prof_('td_bol');
    const confirmMap = _salesMapMemo_('conf', buildSalesConfirmMap_); // ★ 2026-10-03 신규 — Sales Confirm(Shipping Status 탭)
    _prof_('td_conf');
    const repMap_ = _salesMapMemo_('rep', getSalesRepMap_); // ★ 2026-10-08 신규 — Sales Rep(null이면 필드 생략)

    // ★ 2026-10-02 신규(현장 요청) — "🔗 +N" 클릭 시 묶인 오더 팝업에 고객명을
    //   같이 보여주기 위해, 인보이스→고객명(Remarks) 맵을 미리 한 번만 만듦.
    //   invVals/remarksVals는 이미 전체가 메모리에 올라와 있으므로 추가 시트
    //   조회 없이 한 번의 루프로 끝남.
    const invoiceToCustomer_ = {};
    for (let ci = 0; ci < invVals.length; ci++) {
      const civ = String(invVals[ci][0] || '').trim();
      if (civ && !invoiceToCustomer_[civ]) invoiceToCustomer_[civ] = remarksVals ? remarksVals[ci][0] : '';
    }

    // ★ 2026-08-06 재설계(매니저 요청) — 예전엔 "오늘 날짜에 검수완료된 것"만
    //   보여줬음. 그런데 이제 자동보관 규칙이 "검수 다음날"이 아니라 "디멘션
    //   저장 후 영업일 2일"로 늘어나서, 1번 표(Sales Sheet Preview)에는 여러
    //   날짜에 걸친 주문이 계속 남아있는데 이 목록은 "오늘"만 보여줘서 1번과
    //   전혀 안 맞아 보이는 문제가 있었음(1번엔 60건 검수완료인데 여기는 1건).
    //   이제 "오늘"이 아니라 "아직 보관 처리 안 된 것 전부"(1번 표와 완전히
    //   동일한 기준)로 바꿔서, 두 화면이 항상 정확히 같은 데이터를 보여주게 함.
    const jobs = [];
    for (let i = 0; i < invVals.length; i++) {
      if (archVals) {
        const a = String(archVals[i][0] || '').trim().toLowerCase();
        if (a === 'true' || a === '1' || a === 'y' || a === 'yes') continue; // 보관된 건 제외
      }
      const insp = String(inspVals[i][0] || '').trim();
      if (!insp) continue; // 검수 안 된 건 이 목록 대상 아님(원래도 그랬음)
      const inspEnd = formatInspEnd_(inspEndVals[i][0]);
      const invoice = String(invVals[i][0] || '');
      const shipRaw = shipVals ? shipVals[i][0] : '';
      const shipDate = shipRaw instanceof Date ? fmtDate_(shipRaw, tz, 'yyyy-MM-dd') : String(shipRaw || '');
      // ★ 2026-10-02 신규 — 같은 팔렛(LINKED 그룹)이면 항상 대표(PRIMARY)의
      //   출고 상태를 그대로 보여줌(디멘션과 동일한 "대표에서만 진짜 값" 원칙).
      const dimsLinkedTo_ = (dimsMap[invoice] || {}).linkedTo || '';
      const shipInfo_ = shippedMap[dimsLinkedTo_ || invoice] || {};
      jobs.push({
        invoice: invoice,
        remarks: remarksVals ? remarksVals[i][0] : '',
        shipDate: shipDate,
        method: truckVals ? truckVals[i][0] : '',
        inspection: insp,
        inspEnd: inspEnd,
        // ★ 2026-08-06 신규(매니저 요청) — 디멘션이 저장돼 있으면 물리적으로
        //   이미 패킹존에서 측정된 것이므로 자동으로 이동완료로 인정.
        movedToPacking: !!movedMap[invoice] || ((dimsMap[invoice] || {}).count || 0) > 0,
        dimsCount: (dimsMap[invoice] || {}).count || 0,
        // ★ 2026-08-06 신규 — 이 오더의 디멘션이 다른(대표) 인보이스에 포함돼 있으면 그 번호
        dimsLinkedTo: dimsLinkedTo_,
        // ★ 2026-10-02 신규(현장 피드백) — 이 오더가 PRIMARY(대표)이고 다른 오더가
        //   여기로 묶여 있으면(= DimLinks상 자식이 있으면) 그 자식 개수. 리스트
        //   화면에서 "🔗 자식인보이스"는 자식 쪽에만 보이고 대표 쪽엔 아무 표시가
        //   없어 헷갈린다는 지적 반영 — 대표 쪽도 이 값으로 링크 표시를 함.
        dimsLinkedCount: (dimsMap[invoice] || {}).linkedCount || 0,
        // ★ 2026-10-02 신규(현장 요청) — "🔗 +N" 클릭 시 묶인 오더 전체를 팝업으로
        //   보여주기 위한 실제 인보이스+고객명 목록. linkedCount>0인(= PRIMARY)
        //   건에만 값이 들어있고, 그 외엔 항상 빈 배열.
        dimsLinkedGroup: (((dimsMap[invoice] || {}).linkedInvoices) || []).map(function(inv){
          return { invoice: inv, customer: invoiceToCustomer_[inv] || '' };
        }),
        // ★ 2026-10-02 신규 — 디멘션 저장 시각(Shipping Status 탭의 "경과일" 계산용)
        dimsAt: (dimsMap[invoice] || {}).enteredAt || '',
        // ★ 2026-10-02 신규 — TK 출고 상태(Shipping Status 탭). LINKED 건은
        //   항상 대표(PRIMARY)의 값을 그대로 받음(위 shipInfo_ 참고).
        shipped: !!shipInfo_.shipped,
        shippedAt: shipInfo_.shippedAt || '',
        shippedBy: shipInfo_.shippedBy || '',
        // ★ 2026-10-02 신규 — BOL 번호(Shipping Status 탭). LINKED 건은 항상
        //   대표(PRIMARY)의 값을 그대로 받음(shipInfo_와 동일한 원칙).
        bol: (bolInfoMap[dimsLinkedTo_ || invoice] || {}).bol || '',
        bolCost: ((bolInfoMap[dimsLinkedTo_ || invoice] || {}).cost === undefined || (bolInfoMap[dimsLinkedTo_ || invoice] || {}).cost === null) ? '' : bolInfoMap[dimsLinkedTo_ || invoice].cost,
        bolBy: (bolInfoMap[dimsLinkedTo_ || invoice] || {}).by || '',
        bolAt: (bolInfoMap[dimsLinkedTo_ || invoice] || {}).at || '',
        bolHist: (bolInfoMap[dimsLinkedTo_ || invoice] || {}).hist || '', // ★ 수정 이력(없으면 빈 문자열)
        // ★ 2026-10-03 신규 — Sales Confirm(Shipping Status 탭). LINKED 건은
        //   대표(PRIMARY)의 값을 그대로 받음.
        salesConfirmed: !!(confirmMap[dimsLinkedTo_ || invoice] || {}).confirmed,
        salesConfirmedAt: (confirmMap[dimsLinkedTo_ || invoice] || {}).confirmedAt || '',
        salesConfirmedBy: (confirmMap[dimsLinkedTo_ || invoice] || {}).confirmedBy || '',
        // ★ 2026-10-02 신규(사용자 요청) — 취소(Undo) 영구 이력
        salesConfirmWasUndone: !!(confirmMap[dimsLinkedTo_ || invoice] || {}).wasUndone,
        salesConfirmUndoneAt: (confirmMap[dimsLinkedTo_ || invoice] || {}).undoneAt || '',
        salesConfirmUndoneBy: (confirmMap[dimsLinkedTo_ || invoice] || {}).undoneBy || '',
        // ★ 2026-08-24 신규 — 오출고 방지: 핑크(moved)/파랑(taken)/주황(verified, 최종 2차 검증완료) 4단계.
        //   디멘션이 이미 저장된 건(수기 배송 준비 완료로 간주) taken(파랑)으로 승격.
        // ★ 2026-09-25 긴급 수정(현장 지적 — "Moved to Packing ↔ 2nd Verification
        //   Complete가 왔다갔다 한다") — 위 승격 로직이 디멘션이 있으면 무조건
        //   'taken'으로 "덮어써서" 매겼음. 그런데 2차 검증까지 이미 끝나서
        //   packStageMap[invoice]가 'verified'인 오더도 디멘션만 있으면 이
        //   무조건 덮어쓰기 때문에 'taken'으로 강등되고 있었음 — 검증 완료
        //   문구가 떴다가 디멘션을 저장하는 순간 다시 "Moved to Packing"으로
        //   되돌아가 보이던 원인이 바로 이것. 이제 "더 진행된 단계는 절대
        //   되돌리지 않는다"는 원칙으로, 실제 packStageMap 값과 디멘션에 의한
        //   최소 보장 단계('taken') 중 더 앞선(진행된) 쪽을 취하도록 수정.
        packStage: (function () {
          const STAGE_RANK = { none: 0, moved: 1, taken: 2, verified: 3 };
          const fromMap = packStageMap[invoice] || 'none';
          const fromDims = ((dimsMap[invoice] || {}).count || 0) > 0 ? 'taken' : 'none';
          return STAGE_RANK[fromMap] >= STAGE_RANK[fromDims] ? fromMap : fromDims;
        })(),
        // ★ 2026-09-02 신규(매니저 요청) — PU 결제확인을 목록에도 표시. 값이
        //   없으면(옛날 오더·미입력) 안전하게 false(미납)로 취급.
        verifySkipBy: (verifySkipMap[invoice] ? (verifySkipMap[invoice].by || 'unknown') : undefined), // ★ 2026-10-09 — 2차 검증 통과 처리한 사람(없으면 필드 생략)
        verifySkipAt: (verifySkipMap[invoice] ? verifySkipMap[invoice].at : undefined),
        paymentPaid: payVals ? (String(payVals[i][0] || '').trim().toLowerCase() === 'paid') : false,
        salesRep: salesRepOf_(repMap_, invoice), // ★ 2026-10-08 신규 — 영업 담당자(영업시트 "Sales" 열)
        // ★ 2026-10-08 신규 — PU & TK만(그 외 방식은 필드 생략): 박스·팔레트 수량
        puTkBoxQty: _isPuTkMethod_(truckVals ? truckVals[i][0] : '') ? _puTkNum_(puTkQtyVals, i) : undefined,
        puTkPalletQty: _isPuTkMethod_(truckVals ? truckVals[i][0] : '') ? _puTkNum_(puTkPalVals, i) : undefined,
      });
    }
    jobs.sort((a, b) => String(b.inspEnd).localeCompare(String(a.inspEnd)));

    _prof_('td_loop');
    const out = { ok: true, jobs: jobs, date: today };
    try { if (today === dayAtStart) _cachePutChunked_(cache, cacheKey, verAtStart + '@' + dayAtStart + '|' + JSON.stringify(out), _salesCacheTtl_()); } catch (e) { /* 캐시 실패해도 정상 응답은 계속 진행 */ } // ★ 2026-09-25 신규 — 95000자류 가드 버그 일괄 수정(청크 캐시)
    return out;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e), jobs: [] };
  }
}

/* =====================================================
 * ★ 2026-07-28 신규 — 영업 공유: 시트 미리보기 화면용 전체 목록
 * (검수 여부 무관, 보관 처리(archived) 안 된 것 전부) — 시뮬레이션의
 * "① Sales Sheet Preview" 화면을 실제 데이터로 재현.
 * ===================================================== */
function getSalesOverview() {
  __JOBS_BLOCK_ON++;
  try { return getSalesOverview_impl_(); } finally { __JOBS_BLOCK_ON--; if (!__JOBS_BLOCK_ON) { __JOBS_BLOCK = null; __HDR_ROW = null; } }
}
function getSalesOverview_impl_() {
  try {
    const cache = CacheService.getScriptCache();
    const cacheKey = 'salesOverview_cache_v1';
    const verAtStart = getVersion_();
    const cachedRaw = _salesCacheRead_(cache, cacheKey); // ★ v54 — sales 사본 계산 중엔 읽지 않음(항상 새로 계산) // ★ 2026-09-25 신규 — 95000자류 가드 버그 일괄 수정(청크 캐시)
    if (cachedRaw) {
      // ★ 2026-10-04 — 캐시 값 앞에 "읽기 시작 시점 버전|"을 붙여 저장. 지금 버전과 다르면(= 그 사이 저장이
      //   있었던 옛 데이터) 무시하고 새로 읽음. 동기화가 저장 직전 데이터를 뒤늦게 캐시에 써도 되돌아가지 않음.
      const bar = cachedRaw.indexOf('|');
      if (bar > 0 && cachedRaw.substring(0, bar) === getVersion_()) {
        try { return JSON.parse(cachedRaw.substring(bar + 1)); } catch (e) { /* 파싱 실패 시 새로 조회 */ }
      }
    }

    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return { ok: true, jobs: [] };

    const iInv      = hdr[norm('Invoice')];
    const iRemarks   = hdr[norm('Remarks')];
    const iShip      = hdr[norm('Ship Date')];
    const iTruck     = hdr[norm('Trucking')];
    const iAmount    = hdr[norm('Amount')];
    const iInsp      = hdr[norm('Inspection')];
    const iInspEnd   = hdr[norm('Insp. End')];
    const iArch      = hdr[norm('archived')];
    const iCreated   = hdr[norm('Created At')];
    const iStartISO  = hdr[norm('StartAtISO')];
    const iEndISO    = hdr[norm('EndAtISO')]; // ★ 2026-08-05 신규 — 피킹 완료 여부 판단용
    const iStatus    = hdr[norm('Status')];   // ★ 2026-08-06 신규 — 메인 대시보드와 기준을 100% 맞추기 위해
    if (!iInv) return { ok: true, jobs: [] };

    const tz = scriptTz_();
    const n = lastRow - 1;

    // ★ 2026-07-28 신규 — 성능 개선: 예전엔 전체 컬럼(lastCol개)을 통째로
    //   읽었는데, 실제 쓰는 건 9개뿐이라 나머지(잠금·비고 등)까지 매번 읽는
    //   낭비가 있었음. 필요한 컬럼만 각각 읽도록 바꿔서 시트에서 오고가는
    //   데이터량을 크게 줄임(getSalesTodayList와 동일한 방식).
    const invVals      = _jobsCol_(sh, iInv, n);
    const remarksVals  = iRemarks  ? _jobsCol_(sh, iRemarks,  n) : null;
    const shipVals      = iShip    ? _jobsCol_(sh, iShip,     n) : null;
    const truckVals    = iTruck    ? _jobsCol_(sh, iTruck,    n) : null;
    const amountVals   = iAmount   ? _jobsCol_(sh, iAmount,   n) : null;
    const inspVals     = iInsp     ? _jobsCol_(sh, iInsp,     n) : null;
    const inspEndVals  = iInspEnd  ? _jobsCol_(sh, iInspEnd,  n) : null;
    const archVals     = iArch     ? _jobsCol_(sh, iArch,     n) : null;
    const createdVals  = iCreated  ? _jobsCol_(sh, iCreated,  n) : null;
    const startISOVals = iStartISO ? _jobsCol_(sh, iStartISO, n) : null;
    const endISOVals   = iEndISO   ? _jobsCol_(sh, iEndISO,   n) : null; // ★ 2026-08-05 신규
    const statusVals   = iStatus   ? _jobsCol_(sh, iStatus,   n) : null; // ★ 2026-08-06 신규
    // ★ 2026-10-08 신규 — PU & TK 박스/팔레트 수량(1번 탭 Dimensions 칸 표시용)
    const iPuTkQty_ = getFreshColIndex_(sh, 'PuTkBoxQty'), iPuTkPal_ = getFreshColIndex_(sh, 'PuTkPalletQty');
    const puTkQtyVals = iPuTkQty_ ? _jobsCol_(sh, iPuTkQty_, n) : null;
    const puTkPalVals = iPuTkPal_ ? _jobsCol_(sh, iPuTkPal_, n) : null;
    _prof_('ov_cols');

    const movedMap = _salesMapMemo_('moved', buildMovedToPackingMap_);
    _prof_('ov_moved');
    const dimsMap = _salesMapMemo_('dims', buildDimsExistsMap_);
    _prof_('ov_dims');
    const shippedMap = _salesMapMemo_('shipped', buildShippedMap_); // ★ 2026-10-02 신규 — TK 출고 상태(Shipping Status 탭)
    _prof_('ov_shipped');
    const bolInfoMap = _salesMapMemo_('bol', buildBolInfoMap_); // ★ 2026-10-05 — BOL 번호 + 트럭킹 비용(Shipping Status 탭)
    _prof_('ov_bol');
    const confirmMap = _salesMapMemo_('conf', buildSalesConfirmMap_); // ★ 2026-10-03 신규 — Sales Confirm(Shipping Status 탭)
    _prof_('ov_conf');
    const repMap_ = _salesMapMemo_('rep', getSalesRepMap_); // ★ 2026-10-08 신규 — Sales Rep(null이면 필드 생략)
    _prof_('ov_rep');

    // ★ 2026-10-02 신규(현장 요청) — "🔗 +N" 클릭 시 묶인 오더 팝업에 고객명을
    //   같이 보여주기 위해, 인보이스→고객명(Remarks) 맵을 미리 한 번만 만듦
    //   (getSalesTodayList와 동일한 방식 — 추가 시트 조회 없음).
    const invoiceToCustomer_ = {};
    for (let ci = 0; ci < invVals.length; ci++) {
      const civ = String(invVals[ci][0] || '').trim();
      if (civ && !invoiceToCustomer_[civ]) invoiceToCustomer_[civ] = remarksVals ? remarksVals[ci][0] : '';
    }

    // ★ 2026-11-24 v54 — 속도: 예전엔 모든 줄(약 5천 줄)을 화면용 객체로 다 만든 뒤 정렬해서 최근 500건만 남겼음.
    //   이제 1단계에서 정렬에 필요한 값(Created At·피킹 시작일)만 구해 정렬하고, 2단계에서 최근 500건만 화면용 객체로 만듦.
    //   정렬 기준·순서(같은 값이면 시트 순서 — 안정 정렬)·내용은 예전과 100% 같음.
    const cand = [];
    for (let i = 0; i < n; i++) {
      if (archVals) {
        const a = String(archVals[i][0] || '').trim().toLowerCase();
        if (a === 'true' || a === '1' || a === 'y') continue;
      }
      const invoice = String(invVals[i][0] || '');
      if (!invoice) continue;
      const createdRaw = createdVals ? createdVals[i][0] : '';
      // ★ 2026-08-31 긴급 버그 수정(진짜 원인) — 구글시트가 "2026-08-26 16:53:39"
      //   같은 문자열을 날짜/시간으로 자동 인식해서 내부적으로 Date 타입으로
      //   바꿔버리는 경우가 있음(전부는 아니고 일부 행만 — 정확히 왜 이런
      //   불일치가 생기는지는 특정 못 함). 예전엔 이걸 그냥 String()으로만
      //   감쌌는데, Date 객체를 String()하면 "Wed Aug 26 2026 16:53:39 GMT..."
      //   처럼 완전히 다른 형태의 문자열이 되어버림. 이 문자열이 순수 ISO
      //   문자열("2026-08-31")과 사전순으로 비교되면 "Wed"가 "2"보다 알파벳상
      //   뒤라서, 실제로는 훨씬 예전 날짜인데도 최신으로 잘못 정렬되는 사고로
      //   이어졌음(실제 발생 확인됨). Date 객체면 반드시 같은 형식
      //   ('yyyy-MM-dd HH:mm:ss')으로 다시 포맷해서, 문자열이든 Date든 항상
      //   똑같은 형태로 비교되게 함.
      const createdAt = createdRaw
        ? (createdRaw instanceof Date ? fmtDate_(createdRaw, tz, 'yyyy-MM-dd HH:mm:ss') : String(createdRaw))
        : '';
      // 작업(피킹) 시작일 — StartAtISO의 날짜 부분만 추출.
      let pickStart = '';
      if (startISOVals) {
        const sv = startISOVals[i][0];
        if (sv instanceof Date && !isNaN(sv)) pickStart = fmtDate_(sv, tz, 'yyyy-MM-dd');
        else { const s = String(sv || '').trim(); if (/^\d{4}-\d{2}-\d{2}/.test(s)) pickStart = s.slice(0, 10); }
      }
      cand.push({ i: i, invoice: invoice, createdAt: createdAt, pickStart: pickStart });
    }
    // ★ 2026-08-31 긴급 버그 수정 — 총량피킹으로 시작된 오더 중 일부가 실제로
    //   확인해보니 "Created At"이 비어있었음(원인 미상 — syncBatchJobsStart는
    //   Status/Picker/Start만 쓰고 Created At은 안 건드림. 이 행들이 정확히
    //   어떤 경로로 처음 만들어졌는지는 아직 못 찾았지만, 데이터를 함부로
    //   추측해서 채워넣는 대신 "정렬 목적"으로만 안전하게 보완함).
    //   Created At이 비어있으면, 이미 확실히 채워져 있는 걸 확인한 StartAtISO
    //   (=pickStart, 날짜만) 로 대신 정렬 기준을 삼음 — "방금 등록됨"을 놓쳐도
    //   "방금 피킹 시작됨"은 놓치지 않게 함. 서버가 최근 생성순으로 1차 정렬해서
    //   내려주면 sales.html이 다시 같은 기준으로 확정 정렬함.
    const sortKey = j => j.createdAt || j.pickStart || '';
    cand.sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
    const jobs = [];
    for (let ci2 = 0; ci2 < cand.length && ci2 < 500; ci2++) {
      const i = cand[ci2].i, invoice = cand[ci2].invoice, createdAt = cand[ci2].createdAt, pickStart = cand[ci2].pickStart;
      const shipRaw = shipVals ? shipVals[i][0] : '';
      const shipDate = shipRaw instanceof Date ? fmtDate_(shipRaw, tz, 'yyyy-MM-dd') : String(shipRaw || '');
      // ★ 2026-08-06 긴급 수정 — 메인 대시보드와 영업 화면이 서로 다른 값을 보이던 문제.
      //
      //   [무엇이 문제였나]
      //   예전 규칙: 피킹완료 = EndAtISO 있음 || 검수값 있음
      //   여기서 뒷부분("검수가 됐으면 피킹도 끝난 것으로 인정")이 위험했음.
      //   실제로 IN00463486은 검수는 PASS인데 피킹 기록(Status/Start/End)이 전혀 없었고,
      //   그 결과 메인 대시보드는 READY, 영업 화면은 "✓ Complete"로 정반대를 표시했음.
      //   영업팀은 영업 화면을 믿고 고객에게 답하므로 이런 불일치는 절대 있으면 안 됨.
      //
      //   [새 규칙] 메인 대시보드와 똑같이 Jobs 시트의 Status를 기준으로 삼음.
      //   추측으로 메우지 않고, 기록된 사실만 그대로 보여줌.
      const jobStatus = statusVals ? String(statusVals[i][0] || '').trim().toLowerCase() : '';
      const pickComplete = (jobStatus === 'completed') || !!(endISOVals && endISOVals[i][0]);
      // 검수는 끝났는데 피킹 기록이 없는 경우 — 데이터가 어긋난 상태이므로
      // 조용히 "완료"로 덮지 않고 화면에 경고로 드러냄(원인 파악이 가능하도록).
      const inspVal = inspVals ? String(inspVals[i][0] || '').trim() : '';
      const pickAnomaly = !!inspVal && !pickComplete;
      // ★ 2026-10-02 신규 — LINKED 건은 항상 대표(PRIMARY)의 출고 상태를 그대로 보여줌.
      const dimsLinkedTo_ = (dimsMap[invoice] || {}).linkedTo || '';
      const shipInfo_ = shippedMap[dimsLinkedTo_ || invoice] || {};
      jobs.push({
        invoice: invoice,
        remarks: remarksVals ? remarksVals[i][0] : '',
        shipDate: shipDate,
        pickStart: pickStart,
        pickComplete: pickComplete,
        status: jobStatus,          // ★ 2026-08-06 신규 — 메인 대시보드와 동일 기준
        pickAnomaly: pickAnomaly,   // ★ 2026-08-06 신규 — 검수됨인데 피킹 기록 없음
        method: truckVals ? truckVals[i][0] : '',
        amount: amountVals ? amountVals[i][0] : '',
        inspection: inspVals ? String(inspVals[i][0] || '').trim() : '',
        inspEnd: inspEndVals ? formatInspEnd_(inspEndVals[i][0]) : '',
        // ★ 2026-08-06 신규(매니저 요청) — 디멘션이 저장돼 있으면 물리적으로
        //   이미 패킹존에서 측정된 것이므로 자동으로 이동완료로 인정.
        movedToPacking: !!movedMap[invoice] || ((dimsMap[invoice] || {}).count || 0) > 0,
        dimsCount: (dimsMap[invoice] || {}).count || 0,
        // ★ 2026-08-06 신규 — 디멘션이 다른(대표) 인보이스에 포함돼 있으면 그 번호
        dimsLinkedTo: dimsLinkedTo_,
        // ★ 2026-10-02 신규(현장 피드백) — 이 오더가 PRIMARY(대표)이고 다른 오더가
        //   여기로 묶여 있으면 그 자식 개수. getSalesTodayList와 동일한 이유.
        dimsLinkedCount: (dimsMap[invoice] || {}).linkedCount || 0,
        // ★ 2026-10-02 신규(현장 요청) — "🔗 +N" 클릭 시 묶인 오더 전체를 팝업으로
        //   보여주기 위한 실제 인보이스+고객명 목록. getSalesTodayList와 동일.
        dimsLinkedGroup: (((dimsMap[invoice] || {}).linkedInvoices) || []).map(function(inv){
          return { invoice: inv, customer: invoiceToCustomer_[inv] || '' };
        }),
        // ★ 2026-10-02 신규 — 디멘션 저장 시각(Shipping Status 탭의 "경과일" 계산용)
        dimsAt: (dimsMap[invoice] || {}).enteredAt || '',
        // ★ 2026-10-02 신규 — TK 출고 상태(Shipping Status 탭)
        shipped: !!shipInfo_.shipped,
        shippedAt: shipInfo_.shippedAt || '',
        shippedBy: shipInfo_.shippedBy || '',
        // ★ 2026-10-02 신규 — BOL 번호(Shipping Status 탭)
        bol: (bolInfoMap[dimsLinkedTo_ || invoice] || {}).bol || '',
        bolCost: ((bolInfoMap[dimsLinkedTo_ || invoice] || {}).cost === undefined || (bolInfoMap[dimsLinkedTo_ || invoice] || {}).cost === null) ? '' : bolInfoMap[dimsLinkedTo_ || invoice].cost,
        bolBy: (bolInfoMap[dimsLinkedTo_ || invoice] || {}).by || '',
        bolAt: (bolInfoMap[dimsLinkedTo_ || invoice] || {}).at || '',
        bolHist: (bolInfoMap[dimsLinkedTo_ || invoice] || {}).hist || '', // ★ 수정 이력(없으면 빈 문자열)
        // ★ 2026-10-03 신규 — Sales Confirm(Shipping Status 탭)
        salesConfirmed: !!(confirmMap[dimsLinkedTo_ || invoice] || {}).confirmed,
        salesConfirmedAt: (confirmMap[dimsLinkedTo_ || invoice] || {}).confirmedAt || '',
        salesConfirmedBy: (confirmMap[dimsLinkedTo_ || invoice] || {}).confirmedBy || '',
        // ★ 2026-10-02 신규(사용자 요청) — 취소(Undo) 영구 이력
        salesConfirmWasUndone: !!(confirmMap[dimsLinkedTo_ || invoice] || {}).wasUndone,
        salesConfirmUndoneAt: (confirmMap[dimsLinkedTo_ || invoice] || {}).undoneAt || '',
        salesConfirmUndoneBy: (confirmMap[dimsLinkedTo_ || invoice] || {}).undoneBy || '',
        salesRep: salesRepOf_(repMap_, invoice), // ★ 2026-10-08 신규 — 영업 담당자(영업시트 "Sales" 열)
        puTkBoxQty: _isPuTkMethod_(truckVals ? truckVals[i][0] : '') ? _puTkNum_(puTkQtyVals, i) : undefined,   // ★ 2026-10-08 — PU & TK만
        puTkPalletQty: _isPuTkMethod_(truckVals ? truckVals[i][0] : '') ? _puTkNum_(puTkPalVals, i) : undefined,
        createdAt: createdAt
      });
    }
    const out = { ok: true, jobs: jobs.slice(0, 500) }; // 화면이 감당 못 할 정도로 많아지는 것 방지, 최근 500건
    _prof_('ov_loop');
    try { _cachePutChunked_(cache, cacheKey, verAtStart + '|' + JSON.stringify(out), _salesCacheTtl_()); } catch (e) { /* 캐시 실패해도 정상 응답은 계속 진행 */ } // ★ 2026-09-25 신규 — 95000자류 가드 버그 일괄 수정(청크 캐시)
    _prof_('ov_put');
    return out;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e), jobs: [] };
  }
}

// ★ 2026-08-19 신규(긴급, 요청 합치기) — sales.html의 autoSync()가 30초마다
//   getSalesOverview + getSalesTodayList를 항상 같이(Promise.all) 부르는데,
//   이걸 한 요청으로 합침. 폴링 주기(30초)는 그대로, 요청 개수만 절반으로
//   줄임. 기존 두 함수는 그대로 남겨둠(다른 곳에서 개별로 계속 씀).
function getSalesOverviewAndToday() {
  __JOBS_BLOCK_ON++; // ★ 두 계산이 같은 Jobs 블록 읽기를 공유(시트 호출 절약)
  const _memoOwner = !__SALES_MAP_MEMO_; if (_memoOwner) __SALES_MAP_MEMO_ = {}; // ★ v45 — 보조표도 한 번만
  try {
    const overviewRes = getSalesOverview();
    const todayRes = getSalesTodayList();
    return { ok: true, overview: overviewRes, today: todayRes };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    if (_memoOwner) __SALES_MAP_MEMO_ = null;
    __JOBS_BLOCK_ON--; if (!__JOBS_BLOCK_ON) { __JOBS_BLOCK = null; __HDR_ROW = null; }
  }
}

function testWorkerKPI() {
  var r = getWorkerKPI('');
  Logger.log('========== Worker KPI TEST ==========');
  Logger.log('ok=' + r.ok + ', date=' + r.date);
  if (!r.ok) { Logger.log('ERROR: ' + r.error); return; }
  r.workers.forEach(function(w) {
    Logger.log(w.picker + ' | ' + w.jobs + ' jobs | SKU ' + w.sku + ' / Qty ' + w.qty
      + ' | $' + w.amount + ' | avg ' + w.avgMinutes + 'm/job'
      + ' | insp ' + w.inspPass + '✓ ' + w.inspIssues + '⚠ ' + w.inspPending + ' pending');
  });
  Logger.log('TOTALS: ' + JSON.stringify(r.totals));
}

/* =====================================================================
 * ★★★ 2026-08-10 신규 — 서버측 보관 규칙 검증 (안전장치) ★★★
 *
 * [왜 필요한가 — 2026-08-08 실제 사고]
 * 자동보관은 브라우저(index.html)가 판단하고, 서버는 그 지시를 무조건 따랐음.
 * 그래서 어느 PC가 며칠 지난 index.html을 캐시로 물고 있다가 자정에 실행하면,
 * 그 옛날 규칙("검수 다음날 무조건 삭제")대로 멀쩡한 오더가 통째로 보관돼버림.
 * 실제로 8/7(금) 검수분이 8/8(토) 새벽 00:01~00:03에 전부 보관 처리됐음.
 *
 * [해결]
 * 서버가 직접 규칙을 검증한다. 클라이언트가 아무리 지우라고 해도, 규칙을
 * 만족하지 않으면 서버가 거부한다. 오래된 브라우저가 남아 있어도 안전함.
 * 매니저가 수동으로 지우는 경우에만 force=1을 붙여서 예외를 허용한다.
 *
 * [규칙 — index.html과 동일]
 *  - 검수 완료된 건만 대상
 *  - TK/UPS: 디멘션이 저장돼 있어야 하고, 저장일부터 영업일 3일 경과
 *  - 그 외(PU 등): 검수완료일부터 영업일 3일 경과
 *  - 토·일 및 미국 공휴일은 카운트에서 제외
 * ===================================================================== */

const KEEP_BUSINESS_DAYS_SERVER = 3;
// ★ 2026-10-05 신규(매니저 요청) — TK(트럭킹) 오더의 보관 규칙: "출고(Shipped) 완료 후" 영업일 N일이 지나야만 자동 보관.
//   - 미출고 TK 건은 절대 자동 보관하지 않음(영업팀이 출고 여부를 확인할 수 있도록).
//   - 토·일·미국 공휴일은 날짜로 세지 않음(businessDaysSince_ 와 동일한 규칙).
//   - 기간을 바꾸려면 이 숫자만 고치면 됨. (보관 = archived 표시만 켬. 시트 데이터는 지우지 않음.)
const KEEP_BUSINESS_DAYS_TK_SHIPPED = 7;

// ★ 2026-10-07 신규(매니저 요청) — PU / UPS / PU & TK 도 "출고(Shipped) 완료 후" 기준으로 보관.
//   - 출고일(Ship Date)이 SHIPPED_RULE_START_YMD 이후인 오더에만 적용(그 이전 오더는 예전 규칙 그대로 — 과거 건이 쌓이지 않게).
//   - 미출고면 절대 보관 안 함(Overdue에서 사라지면 안 되므로). 출고되면 출고 후 영업일 N일 뒤 보관.
//   - 기간/시작일을 바꾸려면 아래 두 값만 고치면 됨.
const SHIPPED_RULE_START_YMD = '2026-10-07';
const KEEP_BUSINESS_DAYS_NONTK_SHIPPED = 3;
function _isNonTkShipMethod_(method) {
  const m = String(method || '').trim().toUpperCase();
  return m === 'PU' || m === 'UPS' || m === 'PU & TK';
}

// ★ 2026-10-05 — autoDeleteOldJobs 한 번 도는 동안만 Dimensions/출고 맵을 재사용(건마다 시트를 다시 읽지 않도록).
//   꺼져 있으면(평소 모든 호출) 예전처럼 매번 새로 읽음.
var __ARCH_MEMO = null;
function _archDimsMap_()    { if (__ARCH_MEMO) { if (!__ARCH_MEMO.dims) __ARCH_MEMO.dims = buildDimsExistsMap_(); return __ARCH_MEMO.dims; } return buildDimsExistsMap_(); }
function _archShippedMap_() { if (__ARCH_MEMO) { if (!__ARCH_MEMO.ship) __ARCH_MEMO.ship = buildShippedMap_(); return __ARCH_MEMO.ship; } return buildShippedMap_(); }

function nthDow_(y, m, dow, n) {
  const d = new Date(y, m, 1);
  const shift = (dow - d.getDay() + 7) % 7;
  return new Date(y, m, 1 + shift + (n - 1) * 7);
}
function lastDow_(y, m, dow) {
  const d = new Date(y, m + 1, 0);
  const shift = (d.getDay() - dow + 7) % 7;
  return new Date(y, m + 1, 0 - shift);
}
function usHolidaySet_(y) {
  const pad = n => String(n).padStart(2, '0');
  const k = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  // ★ 2026-08-28 버그 수정 — 이 목록(자동삭제 판정용)이 BatchPicking.gs/sales.html의
  //   isUsFederalHoliday_(11개, "다음 영업일" 계산용)와 서로 다른 목록이었음.
  //   대통령의날·콜럼버스데이·베테랑데이가 여기만 빠져 있었음. 안 지워지는
  //   방향의 버그는 아니었지만(빠지면 오히려 더 빨리 지워지는 쪽), 시스템
  //   전체의 "영업일" 기준이 곳에 따라 다르면 안 되므로 11개로 통일함.
  const list = [
    k(new Date(y, 0, 1)),        // New Year's Day 1/1
    k(nthDow_(y, 0, 1, 3)),      // MLK (1월 셋째 월)
    k(nthDow_(y, 1, 1, 3)),      // Presidents Day (2월 셋째 월)
    k(lastDow_(y, 4, 1)),        // Memorial Day (5월 마지막 월)
    k(new Date(y, 5, 19)),       // Juneteenth
    k(new Date(y, 6, 4)),        // Independence Day
    k(nthDow_(y, 8, 1, 1)),      // Labor Day (9월 첫째 월)
    k(nthDow_(y, 9, 1, 2)),      // Columbus Day (10월 둘째 월)
    k(new Date(y, 10, 11)),      // Veterans Day 11/11
    k(nthDow_(y, 10, 4, 4)),     // Thanksgiving (11월 넷째 목)
    k(new Date(y, 11, 25))       // Christmas
  ];
  const set = {};
  list.forEach(d => { set[d] = true; });
  return set;
}
function isHoliday_(d) {
  const pad = n => String(n).padStart(2, '0');
  const key = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  return !!usHolidaySet_(d.getFullYear())[key];
}

/* 시트에서 온 값(Date 객체일 수도, 문자열일 수도)에서 yyyy-MM-dd만 뽑음 */
function ymdOf_(raw) {
  if (!raw) return '';
  if (Object.prototype.toString.call(raw) === '[object Date]' && !isNaN(raw)) {
    return fmtDate_(raw, scriptTz_(), 'yyyy-MM-dd');
  }
  const m = String(raw).match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : '';
}

/* 기준일로부터 오늘까지 경과한 영업일 수 (토·일·미국 공휴일 제외) */
function businessDaysSince_(ymd) {
  if (!ymd) return -1;
  const parts = ymd.split('-');
  if (parts.length !== 3) return -1;
  const trigger = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (isNaN(trigger.getTime())) return -1;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let count = 0;
  const d = new Date(trigger.getTime());
  while (d.getTime() < today.getTime()) {
    d.setDate(d.getDate() + 1);
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6 && !isHoliday_(d)) count++;
  }
  return count;
}

/* ---------------------------------------------------------------------
 * jobArchiveCheck_(invoice) — 이 오더가 보관 가능한 상태인지 서버가 직접 판단.
 * 반환: { eligible: true|false, reason: '...' }
 * ------------------------------------------------------------------- */
function jobArchiveCheck_(invoice) {
  try {
    invoice = String(invoice || '').trim();
    if (!invoice) return { eligible: false, reason: 'invoice 없음' };

    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const last = sh.getLastRow();
    if (last < 2) return { eligible: false, reason: '데이터 없음' };

    const iInv = hdr[norm('Invoice')];
    if (!iInv) return { eligible: false, reason: 'Invoice 컬럼 없음' };
    const n = last - 1;
    const invCol = sh.getRange(2, iInv, n, 1).getValues();
    let row = -1;
    for (let i = 0; i < n; i++) {
      if (String(invCol[i][0] || '').trim() === invoice) { row = i + 2; break; }
    }
    if (row < 0) return { eligible: false, reason: '해당 오더를 찾을 수 없음' };

    const get = name => {
      const c = hdr[norm(name)];
      return c ? sh.getRange(row, c).getValue() : '';
    };
    const insp    = String(get('Inspection') || '').trim();
    const inspEnd = get('Insp. End');
    const endISO  = get('EndAtISO');
    const method  = String(get('Trucking') || '').trim().toUpperCase();

    // 검수가 안 끝난 건 절대 보관 대상 아님
    if (!insp) return { eligible: false, reason: '아직 검수되지 않음' };

    // ★ 2026-10-05 — TK: "출고 완료 후 영업일 7일"만 기준. 미출고면 절대 보관 안 함. (묶인 오더는 대표 인보이스의 출고 상태를 따름)
    if (method === 'TK' || method === 'TRUCKING') {
      const dm = _archDimsMap_()[invoice] || {};
      const shipInfo = _archShippedMap_()[dm.linkedTo || invoice] || {};
      if (!shipInfo.shipped) return { eligible: false, reason: 'TK 미출고 — 출고 완료 전에는 보관하지 않음' };
      const shippedYmd = ymdOf_(shipInfo.shippedAt);
      if (!shippedYmd) return { eligible: false, reason: 'TK 출고 시각을 읽을 수 없음(안전하게 보관 안 함)' };
      const sdays = businessDaysSince_(shippedYmd);
      if (sdays < KEEP_BUSINESS_DAYS_TK_SHIPPED) {
        return { eligible: false, reason: 'TK 출고 후 영업일 ' + sdays + '일 경과 (' + KEEP_BUSINESS_DAYS_TK_SHIPPED + '일 필요)' };
      }
      return { eligible: true, reason: 'ok' };
    }

    // ★ 2026-10-07 — PU / UPS / PU & TK (출고일이 규칙 시작일 이후): 출고 완료 후 영업일 N일. 미출고는 보관 안 함. (묶인 오더는 대표 출고 상태를 따름)
    if (_isNonTkShipMethod_(method)) {
      const shipYmd = ymdOf_(get('Ship Date'));
      if (shipYmd && shipYmd >= SHIPPED_RULE_START_YMD) {
        const dm2 = _archDimsMap_()[invoice] || {};
        const shipInfo2 = _archShippedMap_()[dm2.linkedTo || invoice] || {};
        if (!shipInfo2.shipped) return { eligible: false, reason: method + ' 미출고 — 출고 완료 전에는 보관하지 않음' };
        const shippedYmd2 = ymdOf_(shipInfo2.shippedAt);
        if (!shippedYmd2) return { eligible: false, reason: method + ' 출고 시각을 읽을 수 없음(안전하게 보관 안 함)' };
        const sdays2 = businessDaysSince_(shippedYmd2);
        if (sdays2 < KEEP_BUSINESS_DAYS_NONTK_SHIPPED) {
          return { eligible: false, reason: method + ' 출고 후 영업일 ' + sdays2 + '일 경과 (' + KEEP_BUSINESS_DAYS_NONTK_SHIPPED + '일 필요)' };
        }
        return { eligible: true, reason: 'ok' };
      }
    }

    const needsDims = (method === 'UPS');
    if (needsDims) {
      const dimsMap = _archDimsMap_();
      const d = dimsMap[invoice] || {};
      if (!d.count || d.count <= 0) return { eligible: false, reason: '디멘션 미입력 (TK/UPS는 필수)' };
      const days = businessDaysSince_(ymdOf_(d.enteredAt));
      if (days < KEEP_BUSINESS_DAYS_SERVER) {
        return { eligible: false, reason: '디멘션 저장 후 영업일 ' + days + '일 경과 (' + KEEP_BUSINESS_DAYS_SERVER + '일 필요)' };
      }
      return { eligible: true, reason: 'ok' };
    }

    const trigger = ymdOf_(inspEnd) || ymdOf_(endISO);
    const days = businessDaysSince_(trigger);
    if (days < KEEP_BUSINESS_DAYS_SERVER) {
      return { eligible: false, reason: '검수완료 후 영업일 ' + days + '일 경과 (' + KEEP_BUSINESS_DAYS_SERVER + '일 필요)' };
    }
    return { eligible: true, reason: 'ok' };
  } catch (e) {
    // 판단에 실패하면 "보관하지 않음"으로 — 지우는 쪽이 훨씬 위험하므로
    return { eligible: false, reason: '검증 중 오류: ' + String(e && e.message || e) };
  }
}

/* ---------------------------------------------------------------------
 * restoreWronglyArchived(fromYmd, toYmd) — 규칙을 어기고 보관된 오더를 되살림.
 *
 * archivedAt이 지정 기간 안에 있는 보관 건만 검사해서, 지금 규칙으로도
 * 보관 대상이 아닌 것만 되돌립니다. 규칙상 정당하게 보관된 건은 건드리지 않음.
 * (2026-08-06에 있었던 "과도 복구 사고"를 되풀이하지 않기 위해 기간을 반드시 지정)
 *
 * 사용: ...exec?op=restoreWronglyArchived&from=2026-08-08&to=2026-08-08
 * ------------------------------------------------------------------- */
function restoreWronglyArchived(fromYmd, toYmd) {
  const lock = _docLock_();
  lock.waitLock(30000);
  try {
    fromYmd = ymdOf_(fromYmd) || String(fromYmd || '').trim();
    toYmd   = ymdOf_(toYmd)   || String(toYmd || '').trim();
    if (!fromYmd || !toYmd) return { ok: false, error: 'from, to (yyyy-MM-dd) 가 모두 필요합니다' };

    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const last = sh.getLastRow();
    if (last < 2) return { ok: true, restored: 0, kept: 0 };

    const iInv = hdr[norm('Invoice')], iArch = hdr[norm('archived')], iArchAt = hdr[norm('archivedAt')];
    if (!iInv || !iArch) return { ok: false, error: 'Invoice/archived 컬럼을 찾을 수 없습니다' };

    const n = last - 1;
    const invCol  = sh.getRange(2, iInv, n, 1).getValues();
    const archCol = sh.getRange(2, iArch, n, 1).getValues();
    const atCol   = iArchAt ? sh.getRange(2, iArchAt, n, 1).getValues() : null;

    const restored = [], kept = [];
    for (let i = 0; i < n; i++) {
      const a = String(archCol[i][0] || '').trim().toLowerCase();
      if (!(a === 'true' || a === '1' || a === 'y' || a === 'yes')) continue;
      const at = atCol ? ymdOf_(atCol[i][0]) : '';
      if (!at || at < fromYmd || at > toYmd) continue;

      const invoice = String(invCol[i][0] || '').trim();
      if (!invoice) continue;
      const chk = jobArchiveCheck_(invoice);
      if (chk.eligible) { kept.push(invoice); continue; } // 규칙상 정당한 보관은 그대로 둠

      sh.getRange(i + 2, iArch).setValue('');
      if (iArchAt) sh.getRange(i + 2, iArchAt).setValue('');
      restored.push(invoice);
    }
    if (restored.length) bumpVersion_();
    Logger.log('restoreWronglyArchived: ' + restored.length + '건 복구, ' + kept.length + '건 유지');
    return { ok: true, restored: restored.length, kept: kept.length, restoredList: restored.slice(0, 50) };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}


/* ===================== repairCorruptedInspectionFormatting (★ 2026-09-03 긴급 신규) =====================
 * 목적: 예전 archiveOldJobs가 clearContent()만 써서(값만 지우고 배경색·메모는 그 "행 위치"에
 * 그대로 남아있던) 시절에 반복적으로 압축(compaction)이 일어나면서, 서로 다른 시점의
 * 오더 데이터가 같은 행 번호를 거쳐가며 값(텍스트)은 최신으로 갱신됐지만 배경색·메모는
 * 예전에 그 행에 있었던 완전히 다른(보통 훨씬 오래된) 오더의 것이 그대로 눌러붙어 있는
 * 상태가 생겼음. 증상: Inspection 칸 글자는 "✓ PASS"인데 배경은 빨간색(ISSUES 색)이고
 * 메모를 열면 몇 달 전 다른 인보이스의 이슈 내용이 나옴.
 * (★ 2026-09-03 추가 확인 — archiveOldJobs의 중간 수정판(clear() 후 값만 재기록)이
 * 실행되면서 PASS/ISSUES 색상 자체가 전부 사라지는 사고도 발생함. 이 함수는 그 경우도
 * 똑같이 "글자에 맞게 색을 다시 칠하는" 방식으로 함께 복구함.)
 *
 * 복구 원칙: "글자"를 가장 신뢰할 수 있는 진실로 보고 그에 맞는 배경색으로 다시 칠하고,
 * 메모도 다시 만듦:
 *   - "✓ PASS" 행 → 초록 배경 + Inspector/Insp.End 컬럼(압축 때도 값이라 정확히 같이
 *     이동함)을 이용해 saveInspection과 동일한 형식으로 메모 재생성
 *   - "⚠ ISSUES(N)" 행 → 빨간 배경 + IssueLog에서 그 인보이스의 현재 살아있는(undone
 *     아닌) 이슈를 다시 조회해서 정확한 내용으로 메모 재생성
 *   - 배경색이 이미 글자와 일치하는(정상) 행은 전혀 건드리지 않음
 * 사용법: DRY_RUN=true로 먼저 실행 → 로그에서 몇 건이 고쳐질지 확인 → 문제없으면
 * DRY_RUN=false로 바꿔서 다시 실행(실제 적용)
 * ===================================================================== */
function repairCorruptedInspectionFormatting() {
  const DRY_RUN = false; // ← 실제 적용 모드

  const sh = SHEET_();
  const hdr = headerMapCached_();
  const norm = normalizeHeaderName_;
  const iInv = hdr[norm('Invoice')];
  const iInsp = hdr[norm('Inspection')];
  const iInspector = hdr[norm('Inspector')];
  const iInspEnd = hdr[norm('Insp. End')];
  if (!iInv || !iInsp) { Logger.log('❌ 필요 컬럼을 찾지 못함'); return; }

  const last = sh.getLastRow();
  if (last < 2) { Logger.log('데이터 없음'); return; }

  const n = last - 1;
  const invCol = sh.getRange(2, iInv, n, 1).getValues();
  const inspRange = sh.getRange(2, iInsp, n, 1);
  const texts = inspRange.getValues();
  const bgs = inspRange.getBackgrounds();
  const notes = inspRange.getNotes();
  const inspectorCol = iInspector ? sh.getRange(2, iInspector, n, 1).getValues() : null;
  const inspEndCol = iInspEnd ? sh.getRange(2, iInspEnd, n, 1).getValues() : null;

  // IssueLog 전체를 한 번만 읽어서 인보이스별로 미리 그룹핑(속도)
  const il = issuelogSheet_();
  const ilLast = il.getLastRow();
  const issuesByInvoice = {};
  if (ilLast >= 2) {
    il.getRange(2, 1, ilLast - 1, 13).getValues().forEach(r => {
      const inv = String(r[7] || '');
      if (!inv) return;
      if (String(r[12]) === 'undone') return; // 취소된 이슈 제외
      if (!issuesByInvoice[inv]) issuesByInvoice[inv] = [];
      issuesByInvoice[inv].push({ type: String(r[9] || 'ETC'), barcode: String(r[4] || ''), qty: Number(r[10]) || 0 });
    });
  }

  const GREEN_BG = '#0d2e1a', GREEN_FONT = '#10b981';
  const RED_BG = '#2e0d0d', RED_FONT = '#ef4444';

  const newBgs = [];
  const newNotes = [];
  const fixList = [];

  for (let i = 0; i < n; i++) {
    const val = String(texts[i][0] || '').trim();
    const curBg = String(bgs[i][0] || '').toLowerCase();
    let expectedBg = null, noteToSet = null;

    if (val === '✓ PASS') {
      expectedBg = GREEN_BG;
      if (curBg !== GREEN_BG) {
        const inspector = inspectorCol ? String(inspectorCol[i][0] || '') : '';
        const inspEnd = inspEndCol ? String(inspEndCol[i][0] || '') : '';
        noteToSet = '✓ PASS\nCompleted: ' + inspEnd + (inspector ? '\nInspector: ' + inspector : '');
      }
    } else if (val.indexOf('⚠ ISSUES') === 0) {
      expectedBg = RED_BG;
      if (curBg !== RED_BG) {
        const inv = String(invCol[i][0] || '');
        const inspector = inspectorCol ? String(inspectorCol[i][0] || '') : '';
        const inspEnd = inspEndCol ? String(inspEndCol[i][0] || '') : '';
        const activeIssues = issuesByInvoice[inv] || [];
        const noteLines = ['=== Inspection Issues ==='];
        if (activeIssues.length) {
          activeIssues.forEach(iss => noteLines.push(iss.type + ': Barcode ' + iss.barcode + ' x ' + iss.qty + ' pcs'));
        } else {
          noteLines.push('(주의: IssueLog에서 현재 활성 이슈를 찾지 못함 — 원본 메모가 유실된 것으로 보임)');
        }
        noteLines.push('');
        noteLines.push('Completed: ' + inspEnd);
        if (inspector) noteLines.push('Inspector: ' + inspector);
        noteToSet = noteLines.join('\n');
      }
    } else {
      newBgs.push([bgs[i][0]]);
      newNotes.push([notes[i][0]]);
      continue;
    }

    if (expectedBg && curBg !== expectedBg) {
      fixList.push({ row: i + 2, invoice: String(invCol[i][0] || ''), text: val, oldBg: curBg, oldNoteSnippet: String(notes[i][0] || '').slice(0, 60) });
      newBgs.push([expectedBg]);
      newNotes.push([noteToSet]);
    } else {
      newBgs.push([bgs[i][0]]);
      newNotes.push([notes[i][0]]);
    }
  }

  Logger.log('=== repairCorruptedInspectionFormatting: ' + fixList.length + '건 발견 (DRY_RUN=' + DRY_RUN + ') ===');
  Logger.log(JSON.stringify(fixList.slice(0, 50), null, 2));
  if (fixList.length > 50) Logger.log('... 외 ' + (fixList.length - 50) + '건 더 있음(로그 50건만 표시)');

  if (!DRY_RUN && fixList.length > 0) {
    inspRange.setBackgrounds(newBgs);
    const newFontColors = newBgs.map(b => b[0] === GREEN_BG ? [GREEN_FONT] : (b[0] === RED_BG ? [RED_FONT] : ['']));
    inspRange.setFontColors(newFontColors);
    inspRange.setNotes(newNotes);
    Logger.log('✅ ' + fixList.length + '건 실제 수정 완료');
  } else if (DRY_RUN) {
    Logger.log('DRY_RUN 모드라 실제로는 아무것도 안 바꿈. 위 목록 확인 후 DRY_RUN=false로 바꿔서 재실행하세요.');
  }
}


/* ===================== diagnoseOrphanedRow (★ 2026-09-03 신규 — 진단용) =====================
 * 목적: cleanupOrphanedJobsFormatting을 여러 번 돌렸는데도 화면(구글시트 UI)에
 * 메모가 계속 보인다는 보고가 있어서, "실제로 서버(API)에 아직 남아있는 것"인지
 * 아니면 "브라우저 화면 캐시가 안 갱신된 것"인지 구분하기 위한 진단 함수.
 * 특정 행의 모든 칸을 값/메모/배경색까지 직접 읽어서 로그로 그대로 보여줌.
 * 사용법: ROW_TO_CHECK을 확인하려는 실제 행 번호로 바꿔서 실행(예: 3572)
 * ===================================================================== */
function diagnoseOrphanedRow() {
  const ROW_TO_CHECK = 3572; // ← 확인하려는 행 번호로 바꿔서 실행

  const sh = SHEET_();
  const lastCol = sh.getMaxColumns();
  const range = sh.getRange(ROW_TO_CHECK, 1, 1, lastCol);
  const values = range.getValues()[0];
  const notes = range.getNotes()[0];
  const bgs = range.getBackgrounds()[0];

  const nonEmptyValues = [];
  values.forEach((v, i) => { if (v !== '' && v !== null) nonEmptyValues.push({ col: i + 1, val: String(v) }); });

  const nonEmptyNotes = [];
  notes.forEach((n, i) => { if (n) nonEmptyNotes.push({ col: i + 1, note: n.slice(0, 150) }); });

  const nonWhiteBgs = [];
  bgs.forEach((b, i) => { if (b && b !== '#ffffff' && b !== null) nonWhiteBgs.push({ col: i + 1, bg: b }); });

  Logger.log('=== 행 ' + ROW_TO_CHECK + ' 실제 서버(API) 상태 ===');
  Logger.log('값이 있는 칸: ' + JSON.stringify(nonEmptyValues));
  Logger.log('메모가 있는 칸: ' + JSON.stringify(nonEmptyNotes));
  Logger.log('흰색이 아닌 배경색이 있는 칸: ' + JSON.stringify(nonWhiteBgs));
  Logger.log('시트 getLastRow(): ' + sh.getLastRow() + ' / getMaxRows(): ' + sh.getMaxRows());
}


/* ===================== 일회성 일괄 보관 (★ 2026-10-08 신규 — 규칙 정착 전 쌓인 오래된 오더 정리) =====================
 * 배경: 웹 규칙(디멘션·Sales Confirm)이 정착되기 전부터 쌓인 오더가 1번 탭에 311건 남아 있음.
 *       "Ship Date가 2026-09-30 '이전'인 오더"를 이번 한 번만 화면에서 내림(= archived=TRUE, 기존 자동보관과 같은 방식).
 *       ※ 행을 지우지 않음. 데이터는 시트에 그대로 남고(매출 통계도 그대로), 웹 목록에서만 사라짐 → 언제든 되돌릴 수 있음.
 *
 * 사용 순서 (Apps Script 편집기에서 직접 실행 — 웹에서는 호출되지 않음):
 *   1) previewBulkArchive  ▶ 실행 → 실행 로그에서 "대상 N건"과 분류(검수상태/방식/날짜)를 확인  (아무것도 바뀌지 않음)
 *   2) 숫자가 맞으면 runBulkArchive ▶ 실행 (실제 적용)
 *   3) 잘못됐으면 undoBulkArchive ▶ 실행 (이번에 보관한 것만 정확히 원복. 원래부터 보관돼 있던 건 손대지 않음)
 * 기준일을 바꾸려면 아래 BULK_ARCHIVE_BEFORE 값만 수정. "이전" = 그 날짜는 포함하지 않음(9/29까지 보관, 9/30은 유지).
 * ====================================================================================================== */
const BULK_ARCHIVE_BEFORE = '2026-09-30';
const BULK_ARCHIVE_MAX = 800; // 안전장치: 한 번에 이 개수를 넘으면 중단(기준일을 잘못 넣은 실수 방지)

function previewBulkArchive() { return bulkArchiveBefore_(BULK_ARCHIVE_BEFORE, true); }
function runBulkArchive()     { return bulkArchiveBefore_(BULK_ARCHIVE_BEFORE, false); }

function _bulkShipYmd_(v, tz) {
  if (v === null || v === undefined || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) ? '' : fmtDate_(v, tz, 'yyyy-MM-dd');
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  return '';
}

function bulkArchiveBefore_(cutoff, dryRun) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(cutoff))) { Logger.log('기준일 형식 오류: ' + cutoff); return { ok: false, error: 'bad cutoff' }; }
  const tag = ' [bulk<' + cutoff + ']';
  const lock = _docLock_();
  lock.waitLock(30000);
  try {
    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const iInv = hdr[norm('Invoice')], iShip = hdr[norm('Ship Date')], iArch = hdr[norm('archived')], iArchAt = hdr[norm('archivedAt')];
    const iTruck = hdr[norm('Trucking')], iInsp = hdr[norm('Inspection')];
    if (!iInv || !iShip || !iArch) { Logger.log('필수 열(Invoice / Ship Date / archived)을 찾지 못함'); return { ok: false, error: 'missing columns' }; }
    const lastRow = sh.getLastRow();
    if (lastRow < 2) { Logger.log('Jobs 시트에 데이터 없음'); return { ok: true, count: 0 }; }
    const n = lastRow - 1;
    const tz = scriptTz_();
    const col = c => sh.getRange(2, c, n, 1).getValues();
    const inv = col(iInv), ship = col(iShip), arch = col(iArch);
    const archAt = iArchAt ? col(iArchAt) : null;
    const truck = iTruck ? col(iTruck) : null, insp = iInsp ? col(iInsp) : null;

    const targets = [];       // 0-based index
    const bySt = {}, byMethod = {}, oldest = { v: '' }, newest = { v: '' };
    let unparsed = 0, alreadyArchived = 0, noInvoice = 0, keptOnOrAfter = 0;
    for (let i = 0; i < n; i++) {
      if (!String(inv[i][0] || '').trim()) { noInvoice++; continue; }
      const a = String(arch[i][0] || '').trim().toLowerCase();
      if (a === 'true' || a === '1' || a === 'y' || a === 'yes') { alreadyArchived++; continue; }
      const ymd = _bulkShipYmd_(ship[i][0], tz);
      if (!ymd) { unparsed++; continue; }              // 출고일이 없거나 읽을 수 없으면 건드리지 않음
      if (ymd >= cutoff) { keptOnOrAfter++; continue; }
      targets.push(i);
      const iv = String(insp ? insp[i][0] : '').trim();
      const st = !iv ? '(검수 전)' : (iv.indexOf('ISSUES') >= 0 ? 'ISSUES' : (iv.indexOf('PASS') >= 0 ? 'PASS' : iv));
      bySt[st] = (bySt[st] || 0) + 1;
      const mt = String(truck ? truck[i][0] : '').trim().toUpperCase() || '(없음)';
      byMethod[mt] = (byMethod[mt] || 0) + 1;
      if (!oldest.v || ymd < oldest.v) oldest.v = ymd;
      if (!newest.v || ymd > newest.v) newest.v = ymd;
    }

    Logger.log('=== ' + (dryRun ? '미리보기(아무것도 바뀌지 않음)' : '일괄 보관 실행') + ' · 기준: Ship Date < ' + cutoff + ' ===');
    Logger.log('전체 행: ' + n + ' / 이미 보관됨: ' + alreadyArchived + ' / 기준일 이후(유지): ' + keptOnOrAfter + ' / 출고일 없음·읽기 실패(유지): ' + unparsed);
    Logger.log('▶ 이번 대상: ' + targets.length + '건  (가장 오래된 출고일 ' + (oldest.v || '-') + ' ~ 가장 최근 ' + (newest.v || '-') + ')');
    Logger.log('검수 상태별: ' + JSON.stringify(bySt));
    Logger.log('방식별: ' + JSON.stringify(byMethod));
    Logger.log('예시(앞 15건): ' + targets.slice(0, 15).map(i => String(inv[i][0]).trim() + ' (' + _bulkShipYmd_(ship[i][0], tz) + ')').join(', '));

    if (dryRun) { Logger.log('→ 숫자가 맞으면 runBulkArchive 를 실행하세요.'); return { ok: true, dryRun: true, count: targets.length, byInspection: bySt, byMethod: byMethod }; }
    if (!targets.length) { Logger.log('대상 없음 — 변경 없이 종료'); return { ok: true, count: 0 }; }
    if (targets.length > BULK_ARCHIVE_MAX) { Logger.log('⛔ 대상이 ' + targets.length + '건으로 안전 한도(' + BULK_ARCHIVE_MAX + ')를 넘어 중단했습니다. 기준일을 확인하세요.'); return { ok: false, error: 'over safety cap', count: targets.length }; }

    const now = nowLocal_() + tag;
    targets.forEach(i => { arch[i][0] = 'TRUE'; if (archAt) archAt[i][0] = now; });
    sh.getRange(2, iArch, n, 1).setValues(arch);
    if (archAt) sh.getRange(2, iArchAt, n, 1).setValues(archAt);
    bumpVersion_();
    SpreadsheetApp.flush();
    Logger.log('✅ ' + targets.length + '건을 웹 목록에서 내렸습니다(행은 그대로). 되돌리려면 undoBulkArchive 실행. 웹은 새로고침(Ctrl+Shift+R)하세요.');
    return { ok: true, count: targets.length };
  } finally {
    lock.releaseLock();
  }
}

function undoBulkArchive() {
  const tag = ' [bulk<' + BULK_ARCHIVE_BEFORE + ']';
  const lock = _docLock_();
  lock.waitLock(30000);
  try {
    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const iArch = hdr[norm('archived')], iArchAt = hdr[norm('archivedAt')];
    if (!iArch || !iArchAt) { Logger.log('archived / archivedAt 열을 찾지 못함'); return { ok: false, error: 'missing columns' }; }
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return { ok: true, restored: 0 };
    const n = lastRow - 1;
    const arch = sh.getRange(2, iArch, n, 1).getValues();
    const archAt = sh.getRange(2, iArchAt, n, 1).getValues();
    let restored = 0;
    for (let i = 0; i < n; i++) {
      if (String(archAt[i][0] || '').indexOf(tag) >= 0) { arch[i][0] = ''; archAt[i][0] = ''; restored++; }
    }
    if (restored) {
      sh.getRange(2, iArch, n, 1).setValues(arch);
      sh.getRange(2, iArchAt, n, 1).setValues(archAt);
      bumpVersion_();
      SpreadsheetApp.flush();
    }
    Logger.log('↩ 일괄 보관 되돌림: ' + restored + '건 (이번 일괄 보관으로 내린 것만)');
    return { ok: true, restored: restored };
  } finally {
    lock.releaseLock();
  }
}

/* =====================================================================
 * ★ 2026-11-10 신규(시뮬레이션 승인) — sales.html "Bulk Update"(관리자 전용, 여러 오더 한 번에 처리)
 *   배경: 11-09 오피스에서 Jobs 시트에 다른 행 값을 복사해 붙여 넣어 결제·출고 기록이 틀어진 일 →
 *   시트를 직접 고치지 않고, 웹에서 고른 오더만 "기존 서버 함수 그대로" 1건씩 처리(규칙·기록·미러 무효화 동일).
 *   - 관리자 판정: 스크립트 속성 BULK_ADMINS(로그인 ID, 쉼표로 여러 명).
 *     속성이 없으면 Users 시트 Department 가 정확히 'Admin' 인 계정만.
 *   - 처리 순서(필요한 것만, 체크한 옵션이 있을 때만): 패킹 이동 표시 → 2차 검증 통과 → Sales Confirm → Shipped.
 *     각 단계는 setManualPackingMoved / setVerifySkip / setSalesConfirm(TK)·updatePaymentStatus(PU·UPS·PU&TK) /
 *     setShippedStatus 를 그대로 호출 → 서버 안전장치(TK는 BOL#·운송비 필수, 묶인 오더는 대표에서만 등)는 그대로 적용됨.
 *   - 컨펌/출고 시각은 관리자가 입력한 "실제 날짜 00:00:00", 처리자는 "이름 (bulk)", 사유와 결과는 BulkLog 시트에 남김.
 *   - 이미 끝난 단계는 건너뜀 → 같은 요청이 두 번 가도(시간 초과 후 다시 시도) 결과가 같음.
 * ===================================================================== */
var __BULK_AT_ = '';
var __BULK_MP_ = false; // ★ 2026-11-10 속도 — bulkOrderAction 이 이동 완료를 이미 확인했으면 결제·출고 함수가 BatchCustomers 전체를 다시 읽지 않게
function _bulkAdminOk_(info) {
  if (!info) return false;
  let raw = '';
  try { raw = String(PropertiesService.getScriptProperties().getProperty('BULK_ADMINS') || ''); } catch (e) { raw = ''; }
  const list = raw.split(/[,;\n]/).map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
  const id = String(info.id || '').trim().toLowerCase(), name = String(info.name || '').trim().toLowerCase();
  if (list.length) return !!id && list.indexOf(id) >= 0;   // 로그인 ID 로만(같은 이름의 다른 계정 차단)
  return String(info.dept || '').trim().toLowerCase() === 'admin'; // 속성이 없으면 Department 가 정확히 'Admin' 인 계정만
}
function bulkWhoAmI_(data) {
  const info = validateSession_(data && data.token);
  if (!info) return { ok: false, error: 'session expired' };
  return { ok: true, admin: _bulkAdminOk_(info), name: info.name || info.id || '' };
}
function _bulkTruthy_(v) { return v === true || /^(true|y|yes|1)$/i.test(String(v === null || v === undefined ? '' : v).trim()); }
function _bulkState_(sh, invoice) {
  const ctx = _readJobRowFast_(sh, invoice);
  if (ctx.error) return { error: ctx.error };
  const H = ctx.headers.map(function (h) { return String(h).trim().toLowerCase(); });
  const v = function (n) { const i = H.indexOf(n); return i >= 0 ? ctx.rowVals[i] : ''; };
  const method = String(v('trucking') || '').trim().toUpperCase();
  const isTk = (method === 'TK' || method === 'TRUCKING');
  const manualOn = !!v('packingmovedmanual');
  const skipOn = !!v('verifyskipped');
  // ★ 속도 — 2차검증 통과(Skip) 기록이 있으면 이동·검증 완료가 확정이라 BatchCustomers 전체를 읽지 않음
  const st = skipOn ? { mp: true, stage: 'verified' } : _packStateForInvoice_(invoice, manualOn, skipOn);
  return {
    method: method, isTk: isTk,
    insp: String(v('inspection') || '').trim(),
    mp: !!st.mp, stage: st.stage,
    bolOk: (function () { try { const ib = _scanBolCol_(ctx.headers); return !!(ib && _bolText_(ctx.rowVals[ib - 1])); } catch (e) { return true; } })(),
    costOk: (function () { try { const ex = _scanBolExtraCols_(ctx.headers); const c = ex.iCost ? _parseBolCost_(ctx.rowVals[ex.iCost - 1]) : null; return !(c === null || isNaN(c)); } catch (e) { return true; } })(),
    paid: String(v('paymentstatus') || '').trim().toLowerCase() === 'paid',
    conf: _bulkTruthy_(v('salesconfirmed')),
    shipped: _bulkTruthy_(v('shipped'))
  };
}
function _bulkSafeCell_(s) { s = String(s === null || s === undefined ? '' : s); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function _bulkLog_(row) {
  try {
    const ss = ss_();
    let sh = ss.getSheetByName('BulkLog');
    if (!sh) {
      try {
        sh = ss.insertSheet('BulkLog');
        sh.getRange(1, 1, 1, 8).setValues([['LoggedAt', 'By', 'Invoice', 'Action', 'ActualDate', 'Reason', 'Steps', 'Result']]);
        sh.setFrozenRows(1);
      } catch (eNew) { sh = ss.getSheetByName('BulkLog'); if (!sh) throw eNew; } // 동시에 처음 만들 때 — 이미 생긴 시트 사용
    }
    sh.appendRow(row.map(_bulkSafeCell_));
  } catch (e) { /* 기록 실패는 처리 결과에 영향 없음 */ }
}
function bulkOrderAction(data) {
  const T0 = Date.now();
  const info = validateSession_(data && data.token);
  if (!info) return { ok: false, error: 'session expired — please log in again' };
  if (!_bulkAdminOk_(info)) return { ok: false, error: 'Bulk Update is for administrators only' };
  const invoice = String((data && data.invoice) || '').trim();
  const action = String((data && data.action) || '').trim();
  const date = String((data && data.date) || '').trim();
  const reason = String((data && data.reason) || '').trim().replace(/\s+/g, ' ').slice(0, 200);
  const o = { move: !!(data && data.alsoMove), verify: !!(data && data.alsoVerify), confirm: !!(data && data.alsoConfirm), correct: !!(data && data.correct) };
  if (!invoice) return { ok: false, error: 'invoice required' };
  if (action !== 'confirm' && action !== 'ship') return { ok: false, error: 'bad action' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: 'actual date required' };
  { const dt = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
    if (dt.getFullYear() !== Number(date.slice(0, 4)) || dt.getMonth() !== Number(date.slice(5, 7)) - 1 || dt.getDate() !== Number(date.slice(8, 10))) return { ok: false, error: 'invalid date' }; }
  const today = fmtDate_(new Date(), scriptTz_(), 'yyyy-MM-dd');
  if (date > today) return { ok: false, error: 'date cannot be in the future' };
  if (date < '2025-01-01') return { ok: false, error: 'date is too old' };
  if (reason.length < 3) return { ok: false, error: 'reason required' };
  const by = String(info.name || info.id || 'admin').trim() + ' (bulk)';
  const at = date + ' 00:00:00';
  const steps = [];
  const tm = {};
  const mark = function (k) { tm[k] = Date.now() - T0; };
  let sh = null, sCur = null;
  const done = function (ok, error, extra) {
    mark('end');
    const res = Object.assign({ ok: ok, invoice: invoice, steps: steps, ms: Date.now() - T0, timing: tm, by: by, at: at }, extra || {});
    if (!ok) {
      res.error = error;
      // 일부 단계만 끝나고 멈춘 경우 — 화면이 서버에 실제로 저장된 상태만 보여주도록 지금 상태를 같이 돌려줌
      if (sCur) res.isTk = sCur.isTk;
      if (steps.length && sh) { try { const f = _bulkState_(sh, invoice); if (!f.error) { res.isTk = f.isTk; res.movedToPacking = f.mp; res.packStage = f.stage; res.confirmed = f.isTk ? f.conf : f.paid; } } catch (eF) { /* 무시 */ } }
    }
    _bulkLog_([nowLocal_(), info.name || info.id || '', invoice, action + (o.correct ? ' (correct)' : ''), date, reason, steps.join(' > '), (ok ? ((extra && extra.unchanged) ? 'unchanged' : (steps.some(function (x) { return /^re/.test(x); }) ? 'corrected' : 'ok')) : ('FAIL: ' + error)) + ' · ' + (Math.round((Date.now() - T0) / 100) / 10) + 's ' + JSON.stringify(tm)]);
    return res;
  };
  try {
    sh = SHEET_();
    mark('open');
    let s = _bulkState_(sh, invoice);
    if (s.error) return done(false, s.error);
    sCur = s;
    mark('state');
    if (!s.isTk && !_isNonTkShipMethod_(s.method)) return done(false, 'Method ' + (s.method || 'unknown') + ' is not supported');
    let linkedTo = '';
    try { linkedTo = (buildDimLinksMap_().childToPrimary || {})[invoice] || ''; } catch (eL) { linkedTo = ''; }
    if (linkedTo) return done(false, 'Linked order — use primary invoice ' + linkedTo);
    mark('links');
    if (!s.insp) return done(false, 'Not inspected yet');
    const confirmedNow = function () { return s.isTk ? s.conf : s.paid; };
    // ★ 2026-11-10 — "Correct existing records"(o.correct): 이미 컨펌/출고된 오더도 입력한 실제 날짜·처리자로 다시 기록(Undo 불필요)
    if (!o.correct) {
      if (action === 'ship' && s.shipped) return done(true, '', { unchanged: true, note: 'already shipped' });
      if (action === 'confirm' && confirmedNow()) return done(true, '', { unchanged: true, note: 'already confirmed' });
      if (action === 'confirm' && s.shipped) return done(true, '', { unchanged: true, note: 'already shipped' });
    }
    const wasShipped = s.shipped;

    // TK 출고는 BOL#·운송비가 먼저 있어야 함(setShippedStatus 규칙) — 앞 단계(컨펌 등)를 해 놓고 마지막에 막히지 않게 미리 확인
    if (action === 'ship' && s.isTk && !s.bolOk) return done(false, 'BOL# missing — enter BOL# & trucking cost in the order popup first');
    if (action === 'ship' && s.isTk && !s.costOk) return done(false, 'Trucking cost missing — enter it in the order popup first');
    let r;
    if (!s.mp && !wasShipped) {
      if (!o.move) return done(false, 'Not moved to Packing');
      r = setManualPackingMoved({ invoice: invoice, moved: true, by: by });
      if (!r || !r.ok) return done(false, 'Moved to Packing failed: ' + ((r && r.error) || 'unknown'));
      steps.push('moved'); mark('moved');
      s = _bulkState_(sh, invoice);
      if (s.error) return done(false, s.error);
      sCur = s;
    }
    if (s.stage !== 'verified' && !wasShipped) {   // 이미 출고된 오더 바로잡기는 앞 단계(이동·2차검증)를 다시 요구하지 않음
      if (!o.verify) return done(false, '2nd verification not complete');
      r = setVerifySkip({ invoice: invoice, skip: true, by: by, reason: '[Bulk] ' + reason });
      if (!r || !r.ok) return done(false, '2nd verification failed: ' + ((r && r.error) || 'unknown'));
      steps.push('verify'); mark('verify');
    }
    // 여기까지 오면 이동 완료가 확인됨(이미 출고된 바로잡기는 출고 당시 이미 이동 완료) → 결제·출고 함수의 시트 전체 재조회 생략
    __BULK_MP_ = !!(s.mp || wasShipped || steps.indexOf('moved') >= 0);
    try {
    if (!confirmedNow()) {
      if (action === 'ship' && !o.confirm) return done(false, 'Sales Confirm not done');
      __BULK_AT_ = at;
      try { r = s.isTk ? setSalesConfirm({ invoice: invoice, confirmed: true, by: by }) : updatePaymentStatus({ invoice: invoice, paid: true, by: by }); }
      finally { __BULK_AT_ = ''; }
      // (안전망) 결제 저장이 '이동 미완료'로 거절하면 → 옵션이 켜져 있을 때 수동 표시 후 1번 더 (v42부터 디멘션 이동도 인정하므로 드묾)
      if (!s.isTk && r && !r.ok && /패킹존 이동/.test(String(r.error || '')) && o.move && steps.indexOf('moved') < 0) {
        const rm = setManualPackingMoved({ invoice: invoice, moved: true, by: by });
        if (rm && rm.ok) {
          steps.push('moved');
          __BULK_AT_ = at;
          try { r = updatePaymentStatus({ invoice: invoice, paid: true, by: by }); } finally { __BULK_AT_ = ''; }
        }
      }
      if (!s.isTk && r && !r.ok && /패킹존 이동/.test(String(r.error || ''))) r = { ok: false, error: 'Not moved to Packing (batch record) — check "Mark Moved to Packing too"' };
      if (!r || !r.ok) return done(false, 'Sales Confirm failed: ' + ((r && r.error) || 'unknown'));
      steps.push('confirm'); mark('confirm');
    }
    // 이미 컨펌된 기록 다시 저장 — Confirm 바로잡기이거나, 출고 바로잡기에서 "Confirm too"도 체크했을 때만
    //   (출고 날짜만 고칠 때 영업이 실제로 컨펌한 날짜·사람이 지워지지 않게). 출고 바로잡기는 출고를 먼저 → 실패 시 컨펌 기록은 그대로.
    const reconfirmNeeded = o.correct && steps.indexOf('confirm') < 0 && (action === 'confirm' || o.confirm);
    const doReconfirm = function () {
      __BULK_AT_ = at;
      try { r = s.isTk ? setSalesConfirm({ invoice: invoice, confirmed: true, by: by }) : updatePaymentStatus({ invoice: invoice, paid: true, by: by }); }
      finally { __BULK_AT_ = ''; }
      if (!r || !r.ok) return 'Sales Confirm correction failed: ' + ((r && r.error) || 'unknown');
      steps.push('reconfirm'); mark('reconfirm');
      return '';
    };
    if (reconfirmNeeded && action === 'confirm') { const er = doReconfirm(); if (er) return done(false, er); }
    let shipOut = null;
    if (action === 'ship') {
      __BULK_AT_ = at;
      try { r = setShippedStatus({ invoice: invoice, shipped: true, by: by }); }
      finally { __BULK_AT_ = ''; }
      if (!r || !r.ok) return done(false, (wasShipped ? 'Shipped correction failed: ' : 'Mark Shipped failed: ') + ((r && r.error) || 'unknown'));
      steps.push(wasShipped ? 'reship' : 'ship'); mark('ship');
      shipOut = { shipped: true, shippedAt: r.shippedAt, shippedBy: r.shippedBy };
      if (reconfirmNeeded) { const er = doReconfirm(); if (er) return done(false, er); }
    }
    // 마지막 상태 재조회 생략(속도) — 이동은 확인됨, 단계는 2차검증 처리했거나 원래 verified 면 verified
    return done(true, '', {
      isTk: s.isTk,
      movedToPacking: true, packStage: (steps.indexOf('verify') >= 0 || s.stage === 'verified') ? 'verified' : ((s.stage === 'none' || s.stage === 'moved') ? 'taken' : s.stage),
      confirmed: true, shipped: !!shipOut, shippedAt: shipOut ? shipOut.shippedAt : '', shippedBy: shipOut ? shipOut.shippedBy : ''
    });
    } finally { __BULK_MP_ = false; }
  } catch (e) {
    __BULK_AT_ = ''; __BULK_MP_ = false;
    return done(false, String(e && e.message || e));
  }
}

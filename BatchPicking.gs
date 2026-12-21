/******************************************************
 * BatchPicking.gs — 총량피킹 신규 모듈
 * ★ 2026-12-21 v72(기준 v71) — 측정만(7-3, Code v63 과 짝). 문서 잠금을 얻는 곳(LockService 문서 잠금)을
 *   (Code 에 _docLock_ 이 있으면) _docLock_() 으로 — 같은 잠금, 시간만 잼. Code 가 옛 버전이면 예전 그대로.
 *   getStandaloneOrders 에 itemRows(그 인보이스의 BatchItems 줄 수) 추가 — batch v60 이 단독 오더 업로드가 '시간 초과'로 끝났을 때
 *   실제로 끝까지 저장됐는지(줄 수·수량·등록 시각) 확인하는 데 씀. 기존 값은 그대로. 그 밖은 v71 과 100% 같음.
 * ★ 2026-12-18 v71(기준 v70) — 단독 오더 1차 검수 '완료' 중복 표시 방지(현장: 1차 완료된 오더를 검색으로 다시 열면 완료 버튼이 또 눌림, 12-18 16:30).
 *   [원인] 1차 완료(setPackingMoved stage=taken)를 같은 오더에 다시 보내면 1차 시각(L)을 지금 시각으로 덮어쓰고,
 *     2차 검증완료(M)까지 지워 '2차 검증 대기'로 되돌렸음(TV 보드의 '되돌리기'용 동작을 단독 1차 버튼도 같이 탔음).
 *   [수정] 단독 오더(STANDALONE_ORDERS)에 taken 이 왔는데 L 또는 M 에 이미 시각이 있으면 아무것도 쓰지 않고
 *     { ok:true, alreadyDone:true, doneStage:1|2, doneAt } 만 돌려줌(잠금 안에서 그 줄 확인 → 쓰기·버전·검수 동기화·대기열 없음).
 *     - 단독 오더에 taken 을 보내는 곳은 batch.html 1차 검수 완료 버튼뿐(TV 보드는 총량 배치만) → 다른 화면 동작 그대로.
 *     - 총량 배치(TV 보드 핑크/파랑/주황 되돌리기)는 예전과 100% 같음. 화면이 응답을 놓쳐 다시 보낸 요청도 성공(ok)으로 끝남.
 *     - 비상: 스크립트 속성 SS_TAKEN_GUARD_OFF=1 → v70 과 똑같이.
 *   getStandaloneOrders — takenAt(1차 완료 시각) · verifiedAt(2차 완료 시각) 글자 2개 추가(화면 표시용, 기존 값은 그대로).
 *   그 밖에는 v70 과 같음. (짝: batch v59)
 * ★ 2026-12-17 v70(기준 v69) — 로드맵 7-2: 완료 버튼 저장(setPackingMoved) 고정 비용 줄이기 + 슬립 출력 기록이 공용 잠금을 막지 않게.
 *   [실측 12-17] 15:41:15~15:43:49 슬립 출력 기록(logSlipPrint)이 공용 잠금(DocumentLock)을 쥔 채 시트 쓰기에서 153.8초 멈춤
 *     → 그 사이 setPackingMoved 3건 · upsertJob 6건 '⛔잠금대기실패'. setPackingMoved 는 고객사 줄 찾기(read) 1.2~2.7초(최대 14.8초),
 *     Firestore 대기열 시트 줄 추가(queue) 평소 0.5~1초, 시트가 바쁠 때 4~13초.
 *   [C] logSlipPrint — 공용 잠금을 쓰지 않음. 있는 인보이스 줄은 그 줄만 덮어쓰고(예전과 같은 값), 새 인보이스는 appendRow(구글이 줄 자리를
 *       하나씩 정해 줘서 다른 인보이스 기록과 같은 줄을 덮지 않음). 기록 내용(인보이스·종류·배치·최종 출력 시각·작업자·횟수)은 같음.
 *       비상: 스크립트 속성 SLIP_LOG_LOCK=1 → v69 와 똑같이(공용 잠금 사용).
 *   [A] setPackingMoved — BatchCustomers '배치|인보이스 → 줄 번호' 목록을 캐시(bcRowIdx_v1, 6시간)에 두고, 시트 마지막 줄 번호가 같을 때만
 *       그 한 줄(A~M)을 1번 읽어 배치·인보이스가 맞는지 확인한 뒤 사용. 다르거나 없으면 예전과 똑같이 전체를 읽어 찾고 목록을 다시 만듦.
 *       (줄 추가·삭제가 있으면 마지막 줄 번호가 바뀌어 자동으로 전체 찾기). 쓰는 칸·값은 예전과 같음.
 *   [B] setPackingMoved — Firestore 패킹 상태 문서(packingStatus, 화면에서 읽는 곳 없음 — 기록용)를 FirestoreQueue 시트 대신
 *       캐시 목록(pkQ_v1, 문서마다 마지막 상태 1개)에 잠금 안에서 담음 → 1분 동기화(FirestoreSync v8z5 _pkqDrain_)가 Firestore 에 씀.
 *       캐시에 못 담으면(실패·너무 많음·FirestoreSync 가 옛 버전) 예전처럼 시트 대기열. 구글 시트 K/L/M 저장은 예전과 똑같이 즉시.
 *       비상: 스크립트 속성 PKQ_OFF=1 → 예전처럼 시트 대기열.
 *   그 밖에는 v69 와 같음. (짝: FirestoreSync v8z5)
 * ★ 2026-12-14 v69(기준 v68) — 1차 검수 완료 판정을 '총수량 합계'에서 '상품(바코드)별 충족'으로(현장: IN00503655 잘못된 PASS, 12-14 17:30).
 *   [원인] 완료 판정이 '스캔 합계 ≥ 필요 합계'라서, 한 상품이 중복 기록(40→80)되면 다른 3개 상품(25개)이 0개여도 PASS.
 *   [수정] 상품별로 min(그 상품 스캔, 그 상품 필요−이슈)만 인정해서 합산 → 모든 상품이 각각 다 차야 완료.
 *     - 상품줄(BatchItems)을 못 읽으면 예전 방식(합계) 그대로. 이슈·ADJ·취소·단독 오더 라운드 규칙은 그대로.
 *     - 사전 확인(_syncInspPrecheck_)도 같은 기준(두 곳 판정이 항상 같게).
 *     - 비상 시 스크립트 속성 INSP_PER_SKU_OFF=1 → v68 과 똑같이(합계 기준).
 *   (짝: batch v55 — 화면이 진행 수를 다시 받는 순간 0이 되어 '중복'이 '정상'으로 저장되던 원인 자체를 막음)
 * ★ 2026-12-14 v68(기준 v67) — 검수 담당자 '(Unknown)' 방지(현장: IN00500745, 12-14 11:36).
 *   [원인] 검수 기록 경로 중 작업자 이름 없이 부르는 곳(1분 안전망 ss3DwAfterFlush_ 등)이 스캔 직후 알림(scanNotify, 이름 있음)보다 먼저 돌면
 *     saveInspection 이 '(Unknown)'으로 씀 → 뒤에 온 알림은 '이미 같은 PASS'라 다시 안 써서 이름이 영영 빠짐.
 *   [수정] _syncInspCore_ 가 작업자 이름을 못 받았으면, 방금 읽은 스캔 줄 중 '마지막 정상 스캔(수량>0)'의 작업자 이름을 씀(v67 의 늦은 채우기와 같은 방식).
 *     - PASS/ISSUES 판정·검수 시각(Insp. End)은 예전과 똑같음(시각을 스캔 시각으로 바꾸는 것은 v67 늦은 채우기 경로에서만).
 *     - 이름을 받은 호출은 예전과 100% 같음. 스캔 줄에도 이름이 없으면 예전처럼 '(Unknown)'.
 *     - 단독 오더(PackScanLog)도 같은 방식.
 * ★ 2026-12-14 v67(기준 v66) — 늦게 등록된 오더의 검수(PASS) 누락 방지(현장: IN00502848·IN00502855, 12-14).
 *   [원인] 1차 스캔으로 슬롯이 다 찬 순간엔 Jobs 에 오더 줄이 아직 없어서 검수 기록을 건너뜀 → 나중에 줄이 생겨도 다시 쓰는 곳이 없었음.
 *   [수정] 피킹 자동 완료(syncBatchJobsDone)가 오더를 '지금' completed 로 바꿀 때 Inspection 칸이 비어 있으면 대기 목록에 넣음(시트 쓰기 없음).
 *     90초 뒤 다음 슬롯 조회 때 그 칸 1개만 다시 읽어서 여전히 비어 있을 때만 검수 반영(syncInspectionFromPicking_)을 1번 실행.
 *     - 보통 흐름(스캔 직후 스캔 경로가 PASS 를 씀)에서는 90초 뒤 칸이 이미 차 있어서 칸 1개 읽고 끝 → 평소 부담 거의 없음.
 *     - 판정은 예전과 같은 함수 — 다 안 찼거나 이슈가 맞지 않으면 아무것도 안 씀. 이미 값이 있으면 건드리지 않음. 오더마다 '한 번만' 시도.
 *     - 이미 completed 였던 줄(매니저가 검수를 지운 줄 포함)은 대상이 아님 — 예전과 같음.
 *     - 담당자·검수 끝 시각은 '그 오더의 마지막 정상 스캔'(작업자·시각)으로 채움(지금 시각·(Unknown) 대신). 이 경로에서만.
 *     - 사람 작업자가 배정된 줄(상태는 그대로)도 같은 조건이면 대상. 등록 때부터 이미 completed 인 줄은 대상 아님(드묾 — 그때는 수동 재동기화).
 *     - 한 번에 실제 계산 최대 1건·칸 확인 최대 10건(화면 조회가 느려지지 않게). 대기 목록은 모든 배치 공용 스크립트 속성 inspFillQ(하루 지난 항목은 버림).
 *       어느 배치 화면의 슬롯 조회든 때가 되면 확인하므로, 그 배치를 아무도 안 보고 있어도 처리됨.
 *     - 비상 시 스크립트 속성 INSP_FILL_OFF=1 → v66 과 똑같이 동작.
 * ★ 2026-12-11 v66(기준 v65) — 5단계 5-B1b '쉬는 배치의 화면 자동 조회를 서버 사본으로'(FirestoreSync v8z3 · Code v61 · batch v54 와 짝).
 *   ① '지금 피킹 중' 계산을 두 부분으로 나눔: 시트 읽기 / 계산(_activePickersFromRows_). 결과·캐시 규칙은 v65 와 똑같음.
 *      1분 동기화는 getActivePickersMulti_ 로 열린 배치 전부를 PickTiming 시트 '한 번' 읽어 계산(배치마다 따로 읽지 않음).
 *   ② 결과에 apVer(피킹 시작·종료 때마다 바뀌는 번호)를 함께 돌려줌. 번호는 항상 커지게 만듦(이전+1 과 지금 시각 중 큰 값) —
 *      화면이 옛 사본으로 되돌아가지 않게 비교하는 용도.
 *   ③ publishPickersMirror(새 요청): 화면이 피킹 시작·종료 저장이 끝난 '뒤' 따로 보내면 '지금 피킹 중' 사본(mirror/pickers_<배치>)을 바로 씀
 *      (작업자는 기다리지 않음. 실패해도 1분 동기화가 씀).
 *   ④ 배치 삭제 시 pickers_ 사본에도 '삭제됨' 표시. 시트·저장 방식은 바뀌지 않음.
 * ★ 2026-12-04 v65(기준 v64) — 같은 배치·같은 페이지 중복 피킹 차단 강화(사장님 지시).
 *   ① '다시 피킹'(repick)은 매니저 승인 필수: 매니저 계정으로 로그인한 기기이거나, 매니저 ID·비밀번호 확인 시에만 허용(예전: 작업자가 확인창 OK 만 눌러도 통과).
 *   ② 페이지 없이 시작 불가(서버에서도 막음 — 빈 페이지는 중복 검사가 안 되므로).
 *   ③ 1분 미만으로 시작·종료된 기록(실수로 누른 것)은 '피킹 끝난 페이지'로 치지 않음 — 기록은 그대로 남음.
 * ★ 2026-12-04 v64(기준 v63) — 매니저 '종료 시각 지정'(End at…): 작업자가 다 끝내고 End 를 깜빡한 세션을 화면에서 실제 끝난 시각으로 닫음.
 *   시트를 손으로 고치지 않아도 종료 시각·소요시간(F열)·기록(G열: 누가·언제 지정했는지)이 함께 정확히 적힘. 로그인 세션 필수.
 *   안전장치: 그 배치·작업자의 '열린' 세션만, 화면이 본 시작 시각과 같은 세션만, 시작 이후~지금(+2분) 사이 시각만 허용.
 * ★ 2026-12-04 v63(기준 v62) — 퇴근 때 '종료'를 안 눌러도 피킹이 다음날 그대로 이어짐(사장님 지시).
 *   예전: 열린 세션이 4시간 지나면 '피킹 중' 목록에서 빠져서, 다음날 아침 화면이 시작 전 상태로 보였고 → 다시 시작하면 '강제종료 후 새로 시작'으로 끊겼음.
 *   이제: 7일 안에 시작한 열린 세션은 계속 '피킹 중'(날짜를 넘긴 것은 '이어서'). 시간은 근무시간 기준(전날 시작~17:30 + 다음날 08:30~종료, 점심 제외).
 *   마지막에 End 를 한 번만 누르면 됨. 다른 사람이 그 페이지를 시작하지 못하게 막는 것도 같은 7일 기준. 시트 원본 값은 그대로.
 * ★ 2026-12-04 v62(기준 v61) — KPI 소요시간 정확도: 같은 날 세션은 '종료−시작'(점심 12~13시 겹친 만큼만 뺌, 17:30 이후 잔업 포함).
 *   날짜를 넘긴 세션은 예전 근무시간 규칙. KPI 는 시작·종료 시각으로 다시 계산(시트 원본 값은 그대로). 종료 안 누른 세션 표시 정보 추가.
 * ★ 2026-12-03 v61(기준 v60) — B단계 '화면 직접 저장' 1단계(서버 준비, ScanStore v10·Code v59 와 짝). 스위치가 꺼져 있으면 동작은 v60 과 같음:
 *   ① scanNotify — 화면이 Firestore 에 직접 저장한 뒤 보내는 알림: 배치 캐시·번호 비움, 바뀐 인보이스의 검수 반영 확인(다 차지 않았으면 바로 끝남),
 *      영업 상세 사본은 logScan 과 같은 방식(mirrorInv). 잠금·시트 쓰기 없음, 여러 번 와도 결과 같음.
 *   ② 시트 방식 logScan 도 화면이 만든 스캔 번호(UUID)를 받고, ScanLog 끝 500줄에 같은 번호가 있으면 다시 넣지 않음(원복 직후 중복 방지).
 *   ③ 빈 배치 삭제 — 확인 '전'에 storeMeta/s3b_배치 에 삭제 표시를 먼저 쓰고, 삭제가 막히면 지움(직접 저장이 그 사이 끼어들지 못하게).
 * ★ 2026-12-01 v60(기준 v59) — 03 스캔으로 오더가 완료되는 순간의 '영업 상세조회 사본' 계산을 스캔 응답 뒤로(완료 버튼 v40 과 같은 방식).
 *   새 batch.html(v42)이 logScan 에 mirrorLater:1 을 보낼 때만. Jobs 검수 결과(PASS/ISSUES) 쓰기는 예전처럼 응답 '전'에 그대로(미루지 않음).
 *   사본은 '다시 만들 것' 표시 + 응답의 mirrorInv → 화면이 곧바로 syncInvoiceMirror 로 따로 갱신(실패 시 1분 주기 동기화가 채움).
 *   12-01 13:05~13:08 03 스캔 왕복 19~23초(서버 검수결과쓰기 9.1~11.6초) 대응. 비상 끄기: 스크립트 속성 INSP_ML_OFF=1(완료 버튼과 공용).
 *   측정: showScanTiming 에 '영업사본' 단계 추가(동작 변화 없음).
 * ★ 2026-11-25 v59(기준 v58) — 배치 만들기·단독 오더 추가/삭제 뒤 완료 배치들의 2차 검수 집계를 다시 하지 않고 이어 씀(_bsWAkeepVI_). 결과는 v58 과 같음.
 * ★ 2026-11-24 v58(기준 v57) — ① 이 파일 저장들의 버전 표시를 bumpVersionKeepRowIdx_ 로(Jobs 인보이스 목록은 남김 → 새 인보이스 저장 빠르게, 저장마다 캐시 지우기 1번)
 *   ② syncBatchJobsDone: 완료된 오더 줄만 읽기(인보이스 목록 사용, 확인 실패 시 예전처럼 4개 열 전체).
 * ★ 2026-11-24 v57(기준 v56) — getDimCandidates 속도: Jobs 요약(dimJobsSnapshot_)을 7번 → 1번 읽기. 느린 호출(3초↑) 기록 showDimCandTiming. 결과·그 밖 동작은 v56 과 같음.
 * ------------------------------------------------------
 * 기존 Code.gs(doGet/doPost, Jobs/Settings 시트)는
 * 전혀 건드리지 않습니다. 이 파일은 완전히 새로 추가되는
 * 독립 모듈이며, 같은 스프레드시트(SS_ID)에 새 시트 5개를
 * 만들어서 사용합니다.
 *
 * doGet / doPost 에 아래 op들을 연결하려면
 * 이 파일 맨 아래 "연동 방법" 안내를 참고하세요.
 *
 * 새 op 목록:
 *   createBatch, getBatch, assignSlots,
 *   logScan, undoScan, completeBatch, getBatchKPI,
 *   logPickTiming, getSlotProgress,
 *   getScanState (★ 2026-07-09 신규 — 기기간 실시간 동기화용)
 ******************************************************/

const BATCHES_SHEET  = 'Batches';
const BCUST_SHEET    = 'BatchCustomers';
const BITEMS_SHEET   = 'BatchItems';
const SCANLOG_SHEET  = 'ScanLog';
const PICKTIME_SHEET = 'PickTiming';
const ISSUELOG_SHEET = 'IssueLog'; // ★ 2026-07-16 신규 — EXP/NF/Damaged/OOS 등 고객사별 이슈 등록
// ★ 2026-07-22 신규 — 완료된 지 오래된 배치를 "삭제"가 아니라 "보관용 시트로 이동"
//   시킬 때 쓰는 짝지어진 Archive_ 시트 이름들. 메인 시트는 가볍게 유지하면서도
//   기록은 하나도 없어지지 않음(그냥 다른 탭으로 옮겨질 뿐).
const ARCHIVE_PREFIX = 'Archive_';
const BWORKERS_SHEET = 'BatchWorkers'; // ★ 2026-07-16 신규 — 총량피킹 "작업자 관리" 명단 서버 저장용
// ★ 2026-08-24 신규 — 패킹 검증 스캔 전용 로그. 검수(ScanLog)와 완전히 분리된
// 별도 감사기록. "검수에서 넘어온 물건이 실제로 이 고객사 것인지"를 패킹존에서
// 한 번 더 바코드로 확인하는 절차(오출고 방지)를 위해 신설.
const PACKSCAN_SHEET = 'PackScanLog';
// ★ 2026-08-25 신규 — 2차 검증(Pack Verify) 기능이 실제로 배포된 시점. 이보다
// 먼저 완료된 배치는 "검증"이라는 개념 자체가 없었으므로, getOpenBatches의
// "검증 안 되면 시간 무관 계속 보임" 규칙을 적용하면 안 됨(적용하면 몇 주 전
// 이미 정상 출고된 옛날 배치들까지 전부 되살아나는 사고로 이어짐 — 실제 발생).
const PACK_VERIFY_LAUNCH_MS = new Date(2026, 7, 24, 0, 0, 0).getTime(); // 2026-08-24 00:00 (월=0 기준이라 7=8월)

function batchTz_() { return scriptTz_(); }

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
function batchNow_() { return fmtDate_(new Date(), batchTz_(), 'yyyy-MM-dd HH:mm:ss'); }

/* ===================== fmtSheetTs_ (★ 세션C 버그 수정) =====================
 * 목적: 구글시트가 'yyyy-MM-dd HH:mm:ss' 형식의 텍스트를 셀에 쓰면, 다시
 * getValues()로 읽어올 때 자동으로 Date 객체로 바꿔서 돌려주는 경우가 있음
 * (이 코드베이스 다른 곳에서도 여러 번 발견된 문제 — getSalesOverview의
 * createdAt 처리 등). 이걸 그냥 String()으로 감싸면 "Fri Sep 18 2026
 * 10:23:12 GMT-0700 (Pacific Daylight Time)" 같은 JS 기본 형식이 나와서,
 * batchNow_()가 만드는 'yyyy-MM-dd HH:mm:ss' 형식과 어긋나게 됨 — 실제로
 * undoIssue()/editIssue()가 Firestore에 이 어긋난 형식을 썼던 버그가
 * 2026-09-18 세션C 테스트에서 발견됨. 이 헬퍼는 Date 객체면 batchNow_()와
 * 동일한 형식으로 다시 포맷하고, 이미 문자열이면 그대로 반환해서 항상
 * 일관된 형식을 보장함.
 * ============================================================================= */
function fmtSheetTs_(raw) {
  if (Object.prototype.toString.call(raw) === '[object Date]' && !isNaN(raw)) {
    return fmtDate_(raw, batchTz_(), 'yyyy-MM-dd HH:mm:ss');
  }
  return String(raw || '');
}

/* ===================== normBarcode_ (★ 2026-08-05 긴급 신규) =====================
 * ★★★ 매우 중요 — TV 현황판이 "스캔했는데 완료로 안 뜨는" 버그의 근본 원인 수정 ★★★
 *
 * 원인: BatchItems 시트는 Barcode 컬럼을 텍스트('@')로 고정해서 쓰기 때문에
 * "0"으로 시작하는 바코드(EAN-13/UPC 계열에 매우 흔함, 예: "0123456789012")도
 * 원본 그대로 보존됨. 그런데 ScanLog/IssueLog에 스캔·이슈를 appendRow로 쓸 때는
 * 이 텍스트 고정이 빠져 있었음 — 그 결과 순수 숫자로만 된 바코드를 구글시트가
 * 자동으로 "숫자" 타입으로 바꿔버리면서 앞자리 0이 통째로 사라짐
 * (예: "0123456789012" → 123456789012 → 다시 읽으면 "123456789012").
 *
 * 이러면 BatchItems 기준으로 만든 키("0123456789012|SKU001")와 ScanLog 기준으로
 * 만든 키("123456789012|SKU001")가 서로 달라져서, TV/웹의 진행률 계산이 그
 * 스캔을 "없는 것"으로 취급함 — 스캔 직후엔 클라이언트가 낙관적으로 화면을
 * 초록/완료로 보여주지만, 몇 초 뒤 서버 폴링이 이 어긋난 값(0)으로 덮어써서
 * 다시 미완료로 되돌아감. (2026-08-04 setPackingMoved 작업 시 발견된 정확히
 * 그 현상 — 여러 슬롯이 몇 개 SKU만 남기고 전부 진행중에 멈춰있던 이유)
 *
 * 수정 전략(이중 방어):
 *  1) 쓰기 시점 — logScan/logIssue가 이제 새 행을 쓰기 전에 Barcode/SKU
 *     컬럼을 텍스트로 먼저 고정함(BatchItems와 동일한 패턴). 이후로는 손상 자체가
 *     발생하지 않음.
 *  2) 읽기 시점(이 함수) — 이미 손상된 기존 데이터가 있어도 즉시 정상 작동하도록,
 *     바코드로 키를 만드는 모든 곳(getSlotProgress/getScanState/
 *     getInvoiceItemStatus/getOpenBatches 등)에서 이 함수로 정규화한 뒤 비교함.
 *     순수 숫자 문자열이면 앞자리 0을 제거해서 "0123..."과 "123..."이 항상 같은
 *     값으로 매칭되게 만듦. 문자가 섞인 바코드(알파벳 포함 등)는 원본 그대로 둠 —
 *     구글시트의 자동 숫자변환은 순수 숫자 문자열에만 적용되기 때문에, 정규화도
 *     그 경우에만 필요함. 배치.html(클라이언트)에도 동일한 로직의 normBarcode()
 *     함수가 있어 서버와 항상 같은 기준으로 키를 만듦.
 * ================================================================================ */
function normBarcode_(v) {
  const s = String(v == null ? '' : v).trim();
  if (s === '') return s;
  if (/^\d+$/.test(s)) {
    const stripped = s.replace(/^0+/, '');
    return stripped === '' ? '0' : stripped;
  }
  return s;
}

/* ===================== diagnoseInvoice (★ 2026-08-05 v2 — 문제 줄만 정밀 추적) =====================
 * v1에서 로그가 154줄 중간에 잘려서(구글 로그 출력 한도) 문제 있는 8개 줄을
 * 다 못 봤음 → v2는 "❌ 문제 있는 줄"만 출력하고, 그 바코드+SKU가 이 배치
 * 전체(다른 인보이스 포함) 어디에 스캔됐는지까지 추적해서 진짜 원인을 좁힘:
 *  - 배치 전체 어디에도 없음 → 스캔 자체가 서버에 한 번도 안 만들어짐(진짜 미스캔
 *    이거나, 스캔은 됐는데 저장 요청이 실패해서 유실됨 — gasCallWithRetry 3회
 *    실패 사례)
 *  - 다른 인보이스로 가 있음 → 잘못된 고객사에 배분된 것(다른 문제)
 *  - 같은 인보이스인데 result가 pass가 아니거나 status가 undone → 취소되거나
 *    스캔이 error/over로 잘못 기록된 것
 * 사용법은 v1과 동일 — DIAG_BATCH_ID, DIAG_INVOICE만 바꿔서 실행.
 * ================================================================================ */
function diagnoseInvoice() {
  const DIAG_BATCH_ID = 'B20260803-534B0F'; // ← 확인하려는 배치ID로 교체
  const DIAG_INVOICE = 'IN00462241';        // ← 확인하려는 인보이스로 교체 (예: 01번 슬롯)

  const batchId = DIAG_BATCH_ID, invoice = DIAG_INVOICE;

  // 1) BatchItems에서 이 인보이스가 필요로 하는 상품 줄 전체
  const bi = bitemsSheet_();
  const biLast = bi.getLastRow();
  const lines = [];
  const allBatchItemRows = []; // ★ v2: 배치 전체 BatchItems (바코드 중복/altVariants 점검용)
  if (biLast >= 2) {
    bi.getRange(2, 1, biLast - 1, 7).getValues().forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      allBatchItemRows.push({ invoice: String(r[1]), sku: String(r[2]), barcode: r[4] });
      if (String(r[1]) !== String(invoice)) return;
      lines.push({ sku: String(r[2]), name: String(r[3]), barcode: r[4], barcodeType: typeof r[4], reqQty: Number(r[5]) || 0 });
    });
  }

  // 2) ScanLog에서 "이 배치 전체"의 모든 스캔(인보이스 필터 없음 — v2 핵심)
  const sl = scanlogSheet_();
  const slLast = sl.getLastRow();
  const allScanRows = [];
  if (slLast >= 2) {
    sl.getRange(2, 1, slLast - 1, 12).getValues().forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      allScanRows.push({ barcode: r[4], barcodeType: typeof r[4], sku: String(r[5]), invoice: String(r[8]), result: r[9], status: r[10], qty: Number(r[11]) || 0, worker: r[3], time: String(r[2]) });
    });
  }
  const scanRows = allScanRows.filter(s => s.invoice === String(invoice));

  // 3) IssueLog에서 이 배치+인보이스의 활성 이슈
  const il = issuelogSheet_();
  const ilLast = il.getLastRow();
  const issueRows = [];
  if (ilLast >= 2) {
    il.getRange(2, 1, ilLast - 1, 13).getValues().forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      if (String(r[7]) !== String(invoice)) return;
      issueRows.push({ barcode: r[4], sku: String(r[5]), reason: r[9], qty: Number(r[10]) || 0, status: r[12] });
    });
  }

  // 4) 상품 줄마다 매칭 확인, 문제 있는 줄만 상세 추적
  const problems = [];
  let okCount = 0;
  lines.forEach(line => {
    const normKey = normBarcode_(line.barcode) + '|' + line.sku;
    let matchSum = 0;
    scanRows.forEach(s => {
      if (s.result !== 'pass' || s.status === 'undone') return;
      if (normBarcode_(s.barcode) + '|' + s.sku === normKey) matchSum += s.qty;
    });
    let issueQty = 0;
    issueRows.forEach(iss => {
      if (iss.status === 'undone') return;
      if (normBarcode_(iss.barcode) + '|' + iss.sku === normKey) issueQty += iss.qty;
    });
    const effectiveReq = Math.max(0, line.reqQty - issueQty);
    if (matchSum >= effectiveReq) { okCount++; return; }

    // ★ 문제 있는 줄 — 배치 전체에서 이 바코드+SKU가 어디 있는지 추적
    const elsewhere = allScanRows.filter(s => normBarcode_(s.barcode) + '|' + s.sku === normKey);
    const sameBarcodeOtherSku = allBatchItemRows.filter(r => normBarcode_(r.barcode) === normBarcode_(line.barcode) && r.sku !== line.sku);

    problems.push({
      SKU: line.sku, 상품명: line.name, 바코드: line.barcode,
      필요수량: line.reqQty, 이슈차감후필요: effectiveReq, 매칭된스캔합계: matchSum,
      이배치전체에서같은바코드SKU스캔기록: elsewhere.map(s => ({ 인보이스: s.invoice, 결과: s.result, 상태: s.status, 수량: s.qty, 작업자: s.worker, 시각: s.time })),
      같은바코드다른SKU존재: sameBarcodeOtherSku.map(r => ({ 인보이스: r.invoice, SKU: r.sku })),
    });
  });

  Logger.log('=== 진단 결과 v2: 배치 ' + batchId + ' / 인보이스 ' + invoice + ' ===');
  Logger.log('전체 ' + lines.length + '개 줄 중 정상 ' + okCount + '개 / 문제 ' + problems.length + '개');
  Logger.log(JSON.stringify(problems, null, 2));
  return { ok: true, totalLines: lines.length, okCount: okCount, problems: problems };
}

/* ===================== diagnoseBatchWide (★ 2026-08-05 신규 — 배치 전체 한 번에 진단) =====================
 * ★★★ 슬롯 하나씩 diagnoseInvoice 돌리는 대신, 배치 전체를 한 번에 훑어서 어느
 * 패턴이 얼마나 퍼져있는지 확인 ★★★
 *
 * 사용법: DIAG_BATCH_ID만 바꿔서 실행 → 실행 로그 확인 → 저에게 붙여넣기
 *
 * 배치 안의 모든 (인보이스, SKU) 줄 중 "필요수량을 못 채운" 줄을 전부 찾고,
 * 각각을 두 패턴으로 분류합니다:
 *  - 패턴A "다른 인보이스로는 배분됨" — 이 바코드는 배치 안 다른 고객사에게는
 *    정상적으로 스캔·배분됐는데, 유독 이 인보이스만 빠짐. 여러 인보이스에서
 *    반복되면 구조적 버그(특정 인보이스가 스캔 당시 대상 명단에서 누락되는 문제).
 *  - 패턴B "배치 전체에 스캔 기록이 아예 없음" — 이 상품은 이 배치 안 그 누구도
 *    스캔한 적이 없음. 실제로 아직 안 가져왔거나(진짜 미피킹), 스캔이 통째로
 *    누락된 것.
 * 요약에서 패턴A가 소수의 인보이스에 몰려있으면 그 인보이스(들)이 배치에
 * "나중에 추가"됐을 가능성이 매우 높습니다.
 * ================================================================================ */
function diagnoseBatchWide() {
  const DIAG_BATCH_ID = 'B20260803-534B0F'; // ← 확인하려는 배치ID로 교체
  const batchId = DIAG_BATCH_ID;

  const bi = bitemsSheet_();
  const biLast = bi.getLastRow();
  const custLines = []; // 고객사별 필요 줄만 (총량 행 제외)
  if (biLast >= 2) {
    bi.getRange(2, 1, biLast - 1, 7).getValues().forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      const inv = String(r[1]);
      if (!inv) return;
      custLines.push({ invoice: inv, sku: String(r[2]), name: String(r[3]), barcode: r[4], reqQty: Number(r[5]) || 0 });
    });
  }

  const sl = scanlogSheet_();
  const slLast = sl.getLastRow();
  const allScanRows = [];
  if (slLast >= 2) {
    sl.getRange(2, 1, slLast - 1, 12).getValues().forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      allScanRows.push({ barcode: r[4], sku: String(r[5]), invoice: String(r[8]), result: r[9], status: r[10], qty: Number(r[11]) || 0 });
    });
  }

  const il = issuelogSheet_();
  const ilLast = il.getLastRow();
  const allIssueRows = [];
  if (ilLast >= 2) {
    il.getRange(2, 1, ilLast - 1, 13).getValues().forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      allIssueRows.push({ barcode: r[4], sku: String(r[5]), invoice: String(r[7]), qty: Number(r[10]) || 0, status: r[12] });
    });
  }

  const patternA = []; // 다른 인보이스로는 배분됨
  const patternB = []; // 배치 전체 스캔기록 없음
  let okCount = 0;
  const invoiceCountInA = {}; // 패턴A에 몇 번 등장하는지 인보이스별 카운트 — 몰려있는 인보이스 찾기용

  custLines.forEach(line => {
    const normKey = normBarcode_(line.barcode) + '|' + line.sku;
    let matchSum = 0;
    allScanRows.forEach(s => {
      if (s.invoice !== line.invoice) return;
      if (s.result !== 'pass' || s.status === 'undone') return;
      if (normBarcode_(s.barcode) + '|' + s.sku === normKey) matchSum += s.qty;
    });
    let issueQty = 0;
    allIssueRows.forEach(iss => {
      if (iss.invoice !== line.invoice) return;
      if (iss.status === 'undone') return;
      if (normBarcode_(iss.barcode) + '|' + iss.sku === normKey) issueQty += iss.qty;
    });
    const effectiveReq = Math.max(0, line.reqQty - issueQty);
    if (matchSum >= effectiveReq) { okCount++; return; }

    const elsewhere = allScanRows.filter(s => normBarcode_(s.barcode) + '|' + s.sku === normKey && s.result === 'pass' && s.status !== 'undone');
    if (elsewhere.length > 0) {
      patternA.push({ 인보이스: line.invoice, SKU: line.sku, 상품명: line.name, 필요수량: line.reqQty, 매칭합계: matchSum, 다른곳배분횟수: elsewhere.length, 다른인보이스목록: [...new Set(elsewhere.map(s => s.invoice))] });
      invoiceCountInA[line.invoice] = (invoiceCountInA[line.invoice] || 0) + 1;
    } else {
      patternB.push({ 인보이스: line.invoice, SKU: line.sku, 상품명: line.name, 필요수량: line.reqQty });
    }
  });

  const invoiceCountSorted = Object.entries(invoiceCountInA).sort((a, b) => b[1] - a[1]);

  Logger.log('=== 배치 전체 진단: ' + batchId + ' ===');
  Logger.log('전체 상품줄 ' + custLines.length + '개 / 정상 ' + okCount + '개');
  Logger.log('패턴A(다른 곳엔 배분됐는데 이 인보이스만 빠짐) ' + patternA.length + '개');
  Logger.log('패턴B(배치 전체에 스캔기록 자체가 없음) ' + patternB.length + '개');
  Logger.log('--- 패턴A가 몰려있는 인보이스 순위(상위 10개) ---');
  Logger.log(JSON.stringify(invoiceCountSorted.slice(0, 10), null, 2));
  Logger.log('--- 패턴A 상세(최대 30개) ---');
  Logger.log(JSON.stringify(patternA.slice(0, 30), null, 2));
  Logger.log('--- 패턴B 상세(최대 30개) ---');
  Logger.log(JSON.stringify(patternB.slice(0, 30), null, 2));

  return { ok: true, total: custLines.length, okCount: okCount, patternACount: patternA.length, patternBCount: patternB.length, topInvoicesInA: invoiceCountSorted.slice(0, 10) };
}

/* ===================== bulkMarkAsShippedMiss (★ 2026-08-05 신규 — 일괄 정산 도구) =====================
 * ★★★ 실물 재고를 확인한 뒤에만 사용하세요 — 이 함수는 실제로 데이터를 씁니다 ★★★
 *
 * 목적: diagnoseBatchWide()로 찾은 "화면엔 미완료로 뜨지만 실제로는 이미 다
 * 출고된" 줄들을, 슬롯마다 일일이 "이슈 등록" 버튼을 누르지 않고 한 번에
 * MISS(스캔 누락, 실제 출고됨) 사유로 등록해서 정산. logIssue()를 그대로
 * 재사용하므로 IssueLog에 정상적으로 감사기록이 남고, 화면(TV/웹)도 바로
 * 완료로 바뀜.
 *
 * ⚠️ 반드시 실물(창고) 확인 후, "이 줄은 진짜로 이미 나갔다"고 확신하는 것만
 * LINES_TO_RESOLVE 배열에 넣어서 실행하세요. qty는 자동으로 "남은 부족분"만
 * 계산해서 등록하므로 직접 입력할 필요 없음(중복 이슈 방지 위해 이미 등록된
 * 이슈가 있으면 그만큼 빼고 계산함).
 *
 * 사용법:
 *   1) 아래 LINES_TO_RESOLVE 배열에 실물 확인 끝난 { invoice, sku } 쌍만 넣기
 *      (diagnoseBatchWide 결과의 "인보이스"/"SKU" 값 그대로 복사)
 *   2) 함수 목록에서 bulkMarkAsShippedMiss 선택 → ▶ 실행
 *   3) 실행 로그에서 몇 건 처리됐는지 확인
 *   4) TV 현황판 새로고침 → 해당 슬롯들이 초록으로 바뀌는지 확인
 * ================================================================================ */
function bulkMarkAsShippedMiss() {
  const DIAG_BATCH_ID = 'B20260803-534B0F'; // ← 배치ID
  const WORKER_NAME = '매니저(일괄정산)'; // ← 이슈 등록자로 표시될 이름, 원하면 실제 매니저 이름으로 교체

  // 🔴 실물 확인이 끝난 것만 여기 넣으세요. 확인 안 된 줄은 절대 넣지 마세요.
  const LINES_TO_RESOLVE = [
    // { invoice: 'IN00462241', sku: 'BODP04-M' },
    // { invoice: 'IN00462241', sku: 'JSMC02-FGUS' },
    // 여기에 실물 확인된 줄들을 계속 추가...
  ];

  if (LINES_TO_RESOLVE.length === 0) {
    Logger.log('⚠ LINES_TO_RESOLVE가 비어있습니다. 처리할 줄을 배열에 넣고 다시 실행하세요.');
    return { ok: false, error: 'LINES_TO_RESOLVE가 비어있음' };
  }

  const batchId = DIAG_BATCH_ID;

  // BatchItems에서 각 줄의 필요수량/상품정보 조회
  const bi = bitemsSheet_();
  const biLast = bi.getLastRow();
  const biRows = [];
  if (biLast >= 2) {
    bi.getRange(2, 1, biLast - 1, 7).getValues().forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      biRows.push({ invoice: String(r[1]), sku: String(r[2]), name: String(r[3]), barcode: r[4], reqQty: Number(r[5]) || 0 });
    });
  }

  const results = [];
  LINES_TO_RESOLVE.forEach(target => {
    const line = biRows.find(r => r.invoice === String(target.invoice) && r.sku === String(target.sku));
    if (!line) { results.push({ invoice: target.invoice, sku: target.sku, ok: false, error: 'BatchItems에서 해당 줄을 찾지 못함' }); return; }

    // 이미 스캔/이슈로 얼마나 채워졌는지 다시 계산해서, 정확히 "남은 부족분"만 등록
    const normKey = normBarcode_(line.barcode) + '|' + line.sku;
    const sl = scanlogSheet_();
    const slLast = sl.getLastRow();
    let scanned = 0;
    if (slLast >= 2) {
      sl.getRange(2, 1, slLast - 1, 12).getValues().forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (String(r[8]) !== line.invoice) return;
        if (r[9] !== 'pass' || r[10] === 'undone') return;
        if (normBarcode_(r[4]) + '|' + String(r[5]) === normKey) scanned += Number(r[11]) || 0;
      });
    }
    const il = issuelogSheet_();
    const ilLast = il.getLastRow();
    let existingIssueQty = 0;
    if (ilLast >= 2) {
      il.getRange(2, 1, ilLast - 1, 13).getValues().forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (String(r[7]) !== line.invoice) return;
        if (r[12] === 'undone') return;
        if (normBarcode_(r[4]) + '|' + String(r[5]) === normKey) existingIssueQty += Number(r[10]) || 0;
      });
    }
    const remaining = Math.max(0, line.reqQty - Math.max(0, scanned) - existingIssueQty);
    if (remaining <= 0) { results.push({ invoice: target.invoice, sku: target.sku, ok: true, skipped: true, reason: '이미 충분히 채워져 있어 등록 생략' }); return; }

    const res = logIssue({
      batchId: batchId, worker: WORKER_NAME, barcode: line.barcode, sku: line.sku, name: line.name,
      invoice: line.invoice, customer: '', reason: 'MISS', qty: remaining,
      note: '일괄 정산 도구로 등록됨 — 실물 확인 후 처리 (2026-08-05)',
    });
    results.push({ invoice: target.invoice, sku: target.sku, qty: remaining, ok: res.ok, issueId: res.issueId, error: res.error });
  });

  Logger.log('=== 일괄 MISS 정산 결과 ===');
  Logger.log(JSON.stringify(results, null, 2));
  const successCount = results.filter(r => r.ok && !r.skipped).length;
  Logger.log('성공: ' + successCount + '건 / 생략: ' + results.filter(r => r.skipped).length + '건 / 실패: ' + results.filter(r => !r.ok).length + '건');
  return { ok: true, results: results };
}

/* ===================== diagnoseFullBarcodeHistory (★ 2026-08-05 신규 — 상태 무관 전체 이력) =====================
 * ★★★ pass/over/error/undone 상태 전부 포함해서 이 바코드의 스캔 이력을 통째로 확인 ★★★
 * 목적: "분명히 스캔했는데 화면엔 안 잡힌다"는 현장 판단을 검증. 이전 진단들은
 * result==='pass'인 것만 "배분 기록"으로 쳤는데, 혹시 작업자가 재스캔했을 때
 * 시스템이 "이미 배분 완료됨"(over)으로 튕겨내서 그 시도 자체가 'pass'가 아닌
 * 다른 상태로 남아있을 수 있음 — 이 함수는 상태/결과 상관없이 이 바코드에 대한
 * ScanLog 전체 이력을 시간순으로 그대로 보여줌. 특정 인보이스로 한정하지 않고
 * "이 바코드"에 대해 이 배치 안에서 일어난 모든 일을 다 보여주는 것이 목적.
 *
 * 사용법: DIAG_BATCH_ID, DIAG_BARCODE만 바꿔서 실행 (SKU도 알면 정확도 위해 같이 입력)
 * ================================================================================ */
function diagnoseFullBarcodeHistory() {
  const DIAG_BATCH_ID = 'B20260803-534B0F';
  const DIAG_BARCODE = '8809937361060';  // ← 확인할 바코드
  const DIAG_SKU = 'BODP04-M';           // ← 확인할 SKU (비워두면 이 바코드의 전체 SKU 다 봄: '')

  const batchId = DIAG_BATCH_ID;
  const normTargetBarcode = normBarcode_(DIAG_BARCODE);

  // 1) BatchItems — 이 바코드(+SKU)를 필요로 하는 모든 고객사와 필요수량
  const bi = bitemsSheet_();
  const biLast = bi.getLastRow();
  const needers = [];
  if (biLast >= 2) {
    bi.getRange(2, 1, biLast - 1, 7).getValues().forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      if (normBarcode_(r[4]) !== normTargetBarcode) return;
      if (DIAG_SKU && String(r[2]) !== DIAG_SKU) return;
      const inv = String(r[1]);
      if (!inv) return; // 총량 행 제외
      needers.push({ invoice: inv, sku: String(r[2]), reqQty: Number(r[5]) || 0 });
    });
  }

  // 2) ScanLog — 상태/결과 상관없이 이 바코드에 대한 모든 행 (시간순)
  const sl = scanlogSheet_();
  const slLast = sl.getLastRow();
  const allScans = [];
  if (slLast >= 2) {
    sl.getRange(2, 1, slLast - 1, 12).getValues().forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      if (normBarcode_(r[4]) !== normTargetBarcode) return;
      if (DIAG_SKU && String(r[5]) !== DIAG_SKU) return;
      allScans.push({
        scanId: r[1], 시각: String(r[2]), 작업자: r[3], SKU: String(r[5]),
        슬롯: r[6], 고객사: r[7], 인보이스: String(r[8]) || '(없음)',
        결과: r[9], 상태: r[10], 수량: Number(r[11]) || 0,
      });
    });
  }
  allScans.sort((a, b) => String(a.시각).localeCompare(String(b.시각)));

  // 3) 이슈로그 — 이 바코드에 대한 이슈 등록 이력도 같이
  const il = issuelogSheet_();
  const ilLast = il.getLastRow();
  const allIssues = [];
  if (ilLast >= 2) {
    il.getRange(2, 1, ilLast - 1, 13).getValues().forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      if (normBarcode_(r[4]) !== normTargetBarcode) return;
      if (DIAG_SKU && String(r[5]) !== DIAG_SKU) return;
      allIssues.push({ 시각: String(r[2]), 작업자: r[3], SKU: String(r[5]), 인보이스: String(r[7]), 사유: r[9], 수량: Number(r[10]) || 0, 상태: r[12] });
    });
  }

  // 4) 어느 인보이스가 scan이든 issue든 "전혀" 흔적이 없는지 최종 정리
  const invoicesWithAnyTrace = new Set([
    ...allScans.map(s => s.인보이스),
    ...allIssues.map(i => i.인보이스),
  ]);
  const trulyUntouched = needers.filter(n => !invoicesWithAnyTrace.has(n.invoice));

  Logger.log('=== 바코드 전체 이력: ' + DIAG_BARCODE + (DIAG_SKU ? ' / SKU ' + DIAG_SKU : '') + ' (배치 ' + batchId + ') ===');
  Logger.log('이 바코드를 필요로 하는 고객사(BatchItems 기준) ' + needers.length + '곳: ' + JSON.stringify(needers.map(n => n.invoice + '(' + n.reqQty + ')')));
  Logger.log('--- ScanLog 전체 이력(상태/결과 무관, 시간순) ' + allScans.length + '건 ---');
  Logger.log(JSON.stringify(allScans, null, 2));
  Logger.log('--- IssueLog 이력 ' + allIssues.length + '건 ---');
  Logger.log(JSON.stringify(allIssues, null, 2));
  Logger.log('--- ScanLog에도 IssueLog에도 이 바코드 관련 흔적이 "전혀" 없는 고객사 ---');
  Logger.log(JSON.stringify(trulyUntouched, null, 2));

  return { ok: true, needers: needers, allScans: allScans, allIssues: allIssues, trulyUntouched: trulyUntouched };
}

/* ===================== diagnoseJobsInspectionStatus (★ 2026-08-05 신규) =====================
 * 목적: ScanLog에 흔적이 전혀 없는 인보이스들이, 혹시 총량피킹(batch.html)이
 * 아니라 구형 개별검수 앱(sk-worker)으로 별도 처리된 건 아닌지 확인.
 * sk-worker는 Jobs 시트의 Inspection/Inspector/Insp End 컬럼에 직접 기록하고
 * ScanLog와는 전혀 무관하므로, 이 인보이스들이 Jobs 시트에서 이미 PASS로
 * 검수완료 처리돼 있다면 "실제로는 다른 경로로 정상 처리됐다"는 뜻.
 *
 * 사용법: DIAG_INVOICES 배열에 확인할 인보이스 번호들 넣고 실행
 * ================================================================================ */
function diagnoseJobsInspectionStatus() {
  const DIAG_INVOICES = ['IN00462228', 'IN00462241', 'IN00462257', 'IN00461868', 'IN00462226'];

  const sh = SHEET_();
  const hm = headerMapCached_();
  const lastRow = sh.getLastRow();
  const invCol = hm['invoice'];
  if (!invCol) { Logger.log('❌ Jobs 시트에서 invoice 컬럼을 못 찾음'); return { ok: false }; }

  const results = [];
  if (lastRow >= 2) {
    const invColVals = sh.getRange(2, invCol, lastRow - 1, 1).getValues();
    DIAG_INVOICES.forEach(targetInv => {
      let rowIdx = -1;
      for (let i = 0; i < invColVals.length; i++) {
        if (String(invColVals[i][0]).trim() === String(targetInv).trim()) { rowIdx = i + 2; break; }
      }
      if (rowIdx < 0) { results.push({ invoice: targetInv, found: false }); return; }
      const row = sh.getRange(rowIdx, 1, 1, sh.getLastColumn()).getValues()[0];
      function jv(name) { const c = hm[name]; return c ? row[c - 1] : ''; }
      results.push({
        invoice: targetInv, found: true,
        검수결과: String(jv('inspection') || ''),
        검수자: String(jv('inspector') || ''),
        검수완료시각: String(jv('insp end') || ''),
        고객사: String(jv('remarks') || ''),
        트러킹: String(jv('trucking') || ''),
      });
    });
  }

  Logger.log('=== Jobs 시트(sk-worker 개별검수) 상태 확인 ===');
  Logger.log(JSON.stringify(results, null, 2));
  return { ok: true, results: results };
}

/* ===================== 동기화 사이클 전용 읽기 메모 (★ 2026-10-05 신규, 속도) =====================
 * 1분 동기화(syncToFirestore_batched_)는 열린 배치 최대 8개 × (getBatch / getScanState / getSlotProgress)를
 * 돌면서 같은 큰 시트(ScanLog 수만 행, BatchItems 수만 행, IssueLog, BatchCustomers, PackScanLog)를
 * 배치마다 통째로 다시 읽었음(시트 읽기 수십~백 회, 동기화가 몰리면 한 번에 수십 초).
 * 사이클 동안만 "같은 시트·같은 행 수·같은 열 수" 읽기 결과를 재사용 → 계산 결과는 동일, 읽기 횟수만 감소.
 * - 메모는 동기화 함수가 켜고(_syncMemoOn_) 끝나면 반드시 끔(_syncMemoOff_). 꺼져 있으면(= 평소 모든 호출) 예전과 100% 동일.
 * - 키에 "행 수"가 들어가므로 사이클 중 행이 추가되면 자동으로 새로 읽음. 반환 배열은 읽기 전용으로만 사용됨.
 * ================================================================================ */
var __SYNC_MEMO = null;
function _syncMemoOn_()  { __SYNC_MEMO = { vals: {}, sheets: {}, hit: 0, miss: 0 }; }
function _syncMemoOff_() { __SYNC_MEMO = null; }
function _vals_(sh, nRows, nCols) {
  if (!__SYNC_MEMO) return sh.getRange(2, 1, nRows, nCols).getValues();
  var k = sh.getName() + '|' + nRows + '|' + nCols;
  var m = __SYNC_MEMO.vals;
  if (m[k]) { __SYNC_MEMO.hit++; return m[k]; }
  __SYNC_MEMO.miss++;
  return (m[k] = sh.getRange(2, 1, nRows, nCols).getValues());
}

// ★ v35 — ArchiveStore.gs(보관용 파일)가 프로젝트에 없을 때만 쓰임: 보관용 파일 전환이 꺼져 있으면 예전처럼 본 파일, 켜져 있으면 오류
//   (켜진 상태에서 조용히 본 파일을 쓰면 보관 기록이 두 파일로 갈라지고 매출 합계가 줄어듦). 설정을 못 읽으면 안전하게 오류.
function _arcMainOrThrow_(ss, name, headers) {
  let on = false;
  try { const pr = PropertiesService.getScriptProperties(); const raw = pr.getProperty('ARCHIVE_SS'); if (raw) { const c = JSON.parse(raw); on = !!(c && c.on && c.id); } if (pr.getProperty('ARCHIVE_SS_MOVED')) on = true; } catch (e) { on = true; }
  if (on) throw new Error('보관용 파일 전환이 켜져 있는데 ArchiveStore.gs 가 없음 — 파일을 다시 추가해 주세요');
  return headers ? ensureBatchSheet_(name, headers) : (ss || ss_()).getSheetByName(name);
}
function ensureBatchSheet_(name, headers) {
  if (__SYNC_MEMO && __SYNC_MEMO.sheets[name]) return __SYNC_MEMO.sheets[name]; // ★ 동기화 사이클 중에는 시트 객체/헤더 확인을 1번만
  const ss = ss_(); // 기존 Code.gs 의 ss_() 재사용 (SS_ID 스프레드시트)
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
  } else if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.setFrozenRows(1);
  }
  if (__SYNC_MEMO) __SYNC_MEMO.sheets[name] = sh;
  return sh;
}

function batchesSheet_()  { return ensureBatchSheet_(BATCHES_SHEET,  ['BatchId','Date','Status','TotalSku','TotalQty','CreatedAt','CompletedAt']); }
// ★ 2026-09-28 신규 — "목록에서 숨기기"를 시트 데이터는 절대 건드리지 않고
//   영구적으로(모든 기기에서) 적용하기 위한 수동 표시용 컬럼(H: HiddenFromList).
//   기존 batchesSheet_()처럼 신규 생성 시에만 헤더가 자동으로 안 생기므로,
//   bcustSheetSafe_()와 동일한 패턴으로 이미 있는 시트에도 한 번만 채워줌.
//   ★ 2026-09-28 수정 — Records 시트에서 이미 쓰고 있던 "archived / archivedAt"
//   짝 컬럼 방식과 똑같이 맞춰서, H(HiddenFromList) 옆에 I(HiddenAt, 숨긴 시각)도
//   같이 둠 — 언제 숨겼는지 나중에 확인 가능하고, 다른 컬럼과 마찬가지로
//   "표시"만 할 뿐 어떤 데이터도 지우지 않음.
function batchesSheetSafe_() {
  const bSh = batchesSheet_();
  if (!bSh.getRange(1, 8).getValue()) bSh.getRange(1, 8).setValue('HiddenFromList');
  if (!bSh.getRange(1, 9).getValue()) bSh.getRange(1, 9).setValue('HiddenAt');
  return bSh;
}
function bcustSheet_()    { return ensureBatchSheet_(BCUST_SHEET,    ['BatchId','Invoice','Customer','ShipDate','ShipVia','TotalQty','TotalSku','SlotNum','SlotSize','Cleared','MovedToPacking']); }
// ★ 2026-07-23 신규 — 이미 운영 중이던 시트는 10개 컬럼으로 만들어져 있어서,
//   위 headers 배열을 바꿔도 기존 시트엔 11번째 컬럼(MovedToPacking)이 자동으로
//   안 생김(ensureBatchSheet_는 신규 생성 시에만 헤더를 씀). 그래서 실제 사용
//   시점에 헤더가 비어있으면 한 번만 채워주는 안전장치.
var __BC_HDR_OK_ = false; // ★ v49 — 이번 실행에서 BatchCustomers 헤더 점검을 이미 했는지
function bcustSheetSafe_() {
  if (__SYNC_MEMO && __SYNC_MEMO.sheets['__bcustSafe']) return __SYNC_MEMO.sheets['__bcustSafe']; // ★ 동기화 중엔 헤더 점검(getRange 3~4회)을 사이클당 1번만
  const bc = bcustSheet_();
  // ★ 2026-11-17 v49(속도) — K~N 헤더 칸 점검(예전: 칸마다 따로 4번 읽기 = 시트 호출 4번, 이 함수를 부르는 모든 요청마다)을
  //   '한 번에 1번 읽기'로 바꾸고, 4칸이 모두 채워진 걸 확인하면 6시간 동안은 점검을 건너뜀(헤더는 이름표일 뿐 — 데이터는 칸 번호로 읽고 씀).
  //   빈 칸을 채우는 동작은 예전과 같음(MovedToPacking / TakenOut / PackVerified / CreatedAt). 원래 이유·이력은 아래 주석 그대로.
  if (!__BC_HDR_OK_) {
    let _hdrOk = false;
    try { _hdrOk = CacheService.getScriptCache().get('bcHdrOk_v1') === '1'; } catch (eC) { _hdrOk = false; }
    if (!_hdrOk) {
      const _need = ['MovedToPacking', 'TakenOut', 'PackVerified', 'CreatedAt'];
      const _cur = bc.getRange(1, 11, 1, 4).getValues()[0];
      for (let i = 0; i < 4; i++) { if (!_cur[i]) bc.getRange(1, 11 + i).setValue(_need[i]); }
      try { CacheService.getScriptCache().put('bcHdrOk_v1', '1', 21600); } catch (eP) { /* 다음 요청이 다시 점검할 뿐 */ }
    }
    __BC_HDR_OK_ = true;
  }
  // ★ 2026-08-24 신규 — "최종 2차 검증완료"(주황, 파랑 다음 마지막 단계) 시각.
  //   K(핑크)/L(파랑)의 기존 의미는 절대 안 바꾸고, 그 뒤에 한 단계만 얹음.
  // ★ 2026-09-02 신규(매니저 요청) — 01-S 단독 오더 목록 UI 개선의 일부로
  //   "언제 등록했는지"를 보여달라는 요청. 지금까지는 등록 시각을 아예 기록
  //   안 하고 있었음(총량피킹 배치는 Batches 시트에 CreatedAt이 있지만, 단독
  //   오더는 BatchCustomers에 직접 꽂혀서 그 컬럼이 없었음). K/L/M과 같은
  //   패턴으로 안전하게 14번째 컬럼만 새로 추가 — 기존 총량피킹 행은 이 값이
  //   비어있어도 전혀 문제 없음(단독오더 목록에서만 사용).
  if (__SYNC_MEMO) __SYNC_MEMO.sheets['__bcustSafe'] = bc;
  return bc;
}
function bitemsSheet_()   { return ensureBatchSheet_(BITEMS_SHEET,   ['BatchId','Invoice','SKU','Name','Barcode','ReqQty','Rack']); }
function scanlogSheet_()  { return ensureBatchSheet_(SCANLOG_SHEET,  ['BatchId','ScanId','Timestamp','Worker','Barcode','SKU','Slot','Customer','Invoice','Result','Status','Qty']); }
function picktimeSheet_() { return ensureBatchSheet_(PICKTIME_SHEET, ['BatchId','Worker','PageRange','PickStart','PickEnd','DurationMinutes','Note']); }
// ★ 2026-08-18 신규 — 이미 운영 중이던 시트는 6개 컬럼으로 만들어져 있어서,
//   위 headers 배열을 바꿔도 기존 시트엔 7번째 컬럼(Note)이 자동으로 안 생김
//   (ensureBatchSheet_는 신규 생성 시에만 헤더를 씀). bcustSheetSafe_()와 동일한
//   패턴으로, 실제 사용 시점에 헤더가 비어있으면 한 번만 채워주는 안전장치.
//   Note는 "종료를 안 누르고 다음날 강제종료된 세션" 같은 걸 감사(audit) 목적으로
//   표시하는 용도 — 소요시간 계산 자체(calcWorkMinutes_)와는 무관.
function picktimeSheetSafe_() {
  const pt = picktimeSheet_();
  if (!pt.getRange(1, 7).getValue()) pt.getRange(1, 7).setValue('Note');
  return pt;
}

// ★ 2026-08-18 신규 — 근무시간 기준 소요시간 계산 (예전 SK B2C/SK-NJ-MOIDA
//   프로젝트에서 이미 확정·검증했던 규칙과 동일하게 재사용).
//   근무시간: 08:30~12:00(오전 210분) + 13:00~17:30(오후 270분) = 하루 최대 480분.
//   점심시간(12:00~13:00)과 근무시간 외(퇴근 후~다음날 출근 전 등)는 자동 제외.
//   여러 날에 걸치면 하루 단위로 끊어서, 그날의 근무시간과 겹치는 구간만 합산.
//   (예: 어제 15:05 시작 → 오늘 08:31 종료 = 어제 145분 + 오늘 1분 = 146분)
//   입력: Date 객체 또는 new Date()로 파싱 가능한 값. 출력: 정수 분(잘못된 입력이면 0).
function calcWorkMinutes_(startVal, endVal) {
  const WORK_START_MIN = 8 * 60 + 30;   // 08:30
  const LUNCH_START_MIN = 12 * 60;      // 12:00
  const LUNCH_END_MIN = 13 * 60;        // 13:00
  const WORK_END_MIN = 17 * 60 + 30;    // 17:30

  const start = (startVal instanceof Date) ? startVal : new Date(startVal);
  const end = (endVal instanceof Date) ? endVal : new Date(endVal);
  if (isNaN(start) || isNaN(end) || end <= start) return 0;

  // 하루 안에서(분 단위 0~1440 기준) 근무시간과 겹치는 분만 계산
  function dayWorkMinutes(dayStartMin, dayEndMin) {
    const s = Math.max(dayStartMin, WORK_START_MIN);
    const e = Math.min(dayEndMin, WORK_END_MIN);
    if (e <= s) return 0;
    let mins = 0;
    if (s < LUNCH_START_MIN) mins += Math.min(e, LUNCH_START_MIN) - s; // 점심 전
    if (e > LUNCH_END_MIN) mins += e - Math.max(s, LUNCH_END_MIN);     // 점심 후
    return Math.max(0, mins);
  }

  // ★ 2026-08-18 신규 — 미국 연방공휴일 11개(회사 전체 휴무일). 고정일 5개
  //   (신년/준틴틴/독립기념일/베테랑데이/크리스마스)와 유동일 6개(요일 기준이라
  //   매년 날짜가 바뀜 — MLK/대통령의날/메모리얼데이/노동절/콜럼버스데이/
  //   추수감사절)를 연도 상관없이 자동 계산. 공휴일이 주말과 겹쳐도 별도로
  //   평일로 옮겨서 쉬는 "관찰일(observed)" 이동은 반영하지 않음(주말은 이미
  //   근무일이 아니라 계산에 영향 없음) — 필요하면 추후 요청.
  function isUsFederalHoliday_(dateObj) {
    const y = dateObj.getFullYear(), mo = dateObj.getMonth(), d = dateObj.getDate();

    function nthWeekdayOfMonth_(year, month, weekday, n) { // month: 0=1월, weekday: 0=일~6=토
      const firstWeekday = new Date(year, month, 1).getDay();
      return 1 + ((7 + weekday - firstWeekday) % 7) + (n - 1) * 7;
    }
    function lastWeekdayOfMonth_(year, month, weekday) {
      const last = new Date(year, month + 1, 0); // 그 달의 마지막 날짜
      return last.getDate() - ((7 + last.getDay() - weekday) % 7);
    }

    const holidays = [
      [0, 1],                                     // 신년(New Year's Day) 1/1
      [0, nthWeekdayOfMonth_(y, 0, 1, 3)],         // MLK Day: 1월 셋째 월요일
      [1, nthWeekdayOfMonth_(y, 1, 1, 3)],         // 대통령의날(Presidents Day): 2월 셋째 월요일
      [4, lastWeekdayOfMonth_(y, 4, 1)],           // 메모리얼데이(Memorial Day): 5월 마지막 월요일
      [5, 19],                                     // 준틴틴(Juneteenth) 6/19
      [6, 4],                                      // 독립기념일(Independence Day) 7/4
      [8, nthWeekdayOfMonth_(y, 8, 1, 1)],         // 노동절(Labor Day): 9월 첫째 월요일
      [9, nthWeekdayOfMonth_(y, 9, 1, 2)],         // 콜럼버스데이(Columbus Day): 10월 둘째 월요일
      [10, 11],                                    // 베테랑데이(Veterans Day) 11/11
      [10, nthWeekdayOfMonth_(y, 10, 4, 4)],       // 추수감사절(Thanksgiving): 11월 넷째 목요일
      [11, 25],                                    // 크리스마스(Christmas) 12/25
    ];
    return holidays.some(h => h[0] === mo && h[1] === d);
  }

  let total = 0;
  let cur = new Date(start);
  let guard = 0; // 무한루프 방지(최대 400일)
  while (cur < end && guard++ < 400) {
    const y = cur.getFullYear(), mo = cur.getMonth(), d = cur.getDate();
    const dow = cur.getDay(); // 0=일요일, 6=토요일. 회사 근무일은 주 5일(월~금)
    const dayEnd = new Date(y, mo, d + 1, 0, 0, 0);
    // ★ 2026-08-18 신규 — 주말(토/일)뿐 아니라 미국 연방공휴일(회사 전체 휴무)도 건너뜀
    if (dow !== 0 && dow !== 6 && !isUsFederalHoliday_(cur)) {
      const curMin = cur.getHours() * 60 + cur.getMinutes();
      const sameDayAsEnd = (end.getFullYear() === y && end.getMonth() === mo && end.getDate() === d);
      const endMin = sameDayAsEnd ? (end.getHours() * 60 + end.getMinutes()) : (24 * 60);
      total += dayWorkMinutes(curMin, endMin);
    }
    cur = dayEnd;
  }
  return Math.round(total);
}
// ★ 2026-12-04 v62 — 피킹 세션 '실제 소요시간'(KPI 정확도 수정, 사장님 지적).
//   예전엔 같은 날 세션도 근무시간(08:30~17:30)만 세서, 17:30 넘어 일한 시간(잔업)이 통째로 빠졌음.
//   예: JUNGSUK CHO 16:57~18:46(실제 109분) → 33분으로 표시. Kevin Kim 16:26~19:25(179분) → 64분.
//   새 규칙:
//     · 시작과 종료가 같은 날 → 종료 − 시작(실제 시간). 단 12:00~13:00 점심과 겹친 만큼만 뺌.
//     · 날짜를 넘긴 세션(종료를 안 누르고 다음날 닫힌 경우) → 예전 근무시간 규칙(calcWorkMinutes_) 그대로
//       — 밤새 켜진 시간이 들어가지 않게.
//   시트에 이미 적힌 값(F열)은 건드리지 않고, KPI 화면은 시작·종료 시각으로 다시 계산해서 보여줌.
function pickSameDay_(a, b) {
  const tz = batchTz_();
  return fmtDate_(a, tz, 'yyyy-MM-dd') === fmtDate_(b, tz, 'yyyy-MM-dd');
}
// ★ v64 — '종료 시각 지정'(End at) 을 쓸 수 있는 계정: 스크립트 속성 PICK_END_AT_USERS(쉼표로 여러 명, Users 시트 ID). 없으면 'david'.
//   그리고 Users 시트에서 지금도 활성 계정인지 다시 확인(fbToken_ 과 같은 방식).
function pickEndAtAllowed_(sess) {
  try {
    const id = String((sess && sess.id) || '').trim();
    if (!id) return false;
    let list = 'david';
    try { list = PropertiesService.getScriptProperties().getProperty('PICK_END_AT_USERS') || 'david'; } catch (eP) { /* 기본값 */ }
    const ok = list.split(',').map(x => x.trim().toLowerCase()).filter(Boolean).indexOf(id.toLowerCase()) >= 0;
    if (!ok) return false;
    if (typeof usersSheet_ === 'function' && typeof isUserActive_ === 'function') {
      const us = usersSheet_(); const ul = us.getLastRow();
      const rows = ul >= 2 ? us.getRange(2, 1, ul - 1, 5).getValues() : [];
      const r = rows.find(x => String(x[0] || '').trim() === id);
      if (!r || !isUserActive_(r[4])) return false;
    }
    return true;
  } catch (e) { return false; }
}
// ★ v65 — 다시 피킹(같은 페이지) 승인: ① 이 요청의 로그인 세션이 매니저이거나 ② 매니저 ID·비밀번호가 맞을 때만. 승인한 매니저 ID 를 돌려줌(없으면 '').
function pickRepickApprover_(data) {
  try {
    const sess = (typeof validateSession_ === 'function' && data.token) ? validateSession_(data.token) : null;
    if (sess && pickEndAtAllowed_(sess)) return String(sess.id);
    const mid = String(data.mgrId || '').trim(), mpw = String(data.mgrPw || '');
    if (!mid || !mpw || typeof usersSheet_ !== 'function') return '';
    if (!pickEndAtAllowed_({ id: mid })) return '';
    const us = usersSheet_(); const ul = us.getLastRow();
    const rows = ul >= 2 ? us.getRange(2, 1, ul - 1, 5).getValues() : [];
    const r = rows.find(x => String(x[0] || '').trim() === mid);
    if (!r || String(r[3] || '') !== mpw) return '';
    return mid;
  } catch (e) { return ''; }
}
// ★ v65 — 실수로 바로 누른 기록(시작~종료 1분 미만)인지
function pickTooShort_(startTs, endTs) {
  const a = (Object.prototype.toString.call(startTs) === '[object Date]') ? startTs.getTime() : new Date(startTs).getTime();
  const b = (Object.prototype.toString.call(endTs) === '[object Date]') ? endTs.getTime() : new Date(endTs).getTime();
  return isFinite(a) && isFinite(b) && (b - a) < 60 * 1000;
}
// ★ v63 — 열린(종료 안 누른) 세션을 '계속 진행 중'으로 보는 기간. 이보다 오래된 것은 실수로 남은 기록으로 보고 예전처럼 강제종료 안내.
var PICK_CARRY_MS_ = 7 * 24 * 60 * 60 * 1000;
function pickOpenAlive_(startTs, nowMs) {
  return (Object.prototype.toString.call(startTs) === '[object Date]' && !isNaN(startTs)) && ((nowMs || Date.now()) - startTs.getTime() < PICK_CARRY_MS_);
}
// 시작 표시: 오늘 시작이면 'HH:mm', 지난 날짜면 'MM-dd HH:mm'
function pickStartLabel_(startTs) {
  if (!(Object.prototype.toString.call(startTs) === '[object Date]' && !isNaN(startTs))) return '';
  return pickSameDay_(startTs, new Date()) ? fmtDate_(startTs, batchTz_(), 'HH:mm') : fmtDate_(startTs, batchTz_(), 'MM-dd HH:mm');
}
function calcPickMinutes_(startVal, endVal) {
  const start = (startVal instanceof Date) ? startVal : new Date(startVal);
  const end = (endVal instanceof Date) ? endVal : new Date(endVal);
  if (isNaN(start) || isNaN(end) || end <= start) return 0;
  if (!pickSameDay_(start, end)) return calcWorkMinutes_(start, end);
  const tz = batchTz_();
  const minOf_ = d => { const hm = fmtDate_(d, tz, 'HH:mm').split(':'); return Number(hm[0]) * 60 + Number(hm[1]) + d.getSeconds() / 60; };
  const s = minOf_(start), e = minOf_(end);
  const lunch = Math.max(0, Math.min(e, 13 * 60) - Math.max(s, 12 * 60));
  return Math.max(0, Math.round(e - s - lunch));
}

// ★ 2026-07-16 신규: 고객사(Invoice) 하나에 대해 등록된 이슈 한 건 = 한 행
function issuelogSheet_() { return ensureBatchSheet_(ISSUELOG_SHEET, ['BatchId','IssueId','Timestamp','Worker','Barcode','SKU','Name','Invoice','Customer','Reason','Qty','Note','Status']); }

// ★ 2026-08-12 신규(매니저 요청) — ScanLog/IssueLog처럼 스캔마다 행이 계속
//   느는 시트는, 구글시트에 할당된 행이 다 차면 getRange(newRow,...)가 실패해서
//   스캔 저장 자체가 안 될 위험이 있음(시트 맨 아래 "더 보기 1000행" 버튼이
//   뜨는 게 바로 그 여유가 얼마 안 남았다는 신호). appendRow는 자동으로 늘려주지만
//   여기서는 텍스트 서식 고정 때문에 getRange+setValues를 쓰므로 직접 챙겨야 함.
//   매 스캔마다 검사하되, 실제로 늘리는 건 여유가 200행 이하로 줄었을 때만
//   (그것도 2000행씩 넉넉히) — 매번 늘리면 느려지고, 안 늘리면 위험하므로 절충.
function ensureSheetRoom_(sheet, neededRow) {
  try {
    const maxRows = sheet.getMaxRows();
    if (neededRow > maxRows - 200) {
      sheet.insertRowsAfter(maxRows, 2000);
    }
  } catch (e) {
    // 확장이 실패해도(권한 등) 원래 쓰기 시도는 그대로 진행 — best-effort 안전장치
  }
}
// ★ 2026-07-16 신규: 작업자 명단 — Id/Name/Status 한 명당 한 행. batch.html의 로컬 하드코딩을 대체.
function bworkersSheet_() { return ensureBatchSheet_(BWORKERS_SHEET, ['Id','Name','Status']); }
// ★ 2026-08-24 신규 — 패킹 검증 스캔 로그. 한 번의 스캔 시도(성공/오배송/초과)마다 한 행.
// pass만 "실제로 채워진 수량"으로 집계하고, wrong/over도 전부 기록해서 나중에
// "그때 뭘 잘못 스캔했는지" 감사 추적이 가능하게 함.
function packscanSheet_() { return ensureBatchSheet_(PACKSCAN_SHEET, ['BatchId','PackScanId','Timestamp','Worker','Barcode','SKU','Invoice','Result','Status','Qty']); }

// ★ 2026-09-03 신규 — 단독 오더 1차(04 Standalone Scan)와 2차(Pack Verify 단독)가
//   똑같은 PackScanLog를 batchId=STANDALONE_ORDERS+invoice로만 구분해서 써서,
//   1차 스캔을 다 채우면 2차 검증이 시작하자마자 "이미 완료됨"으로 보여버리는
//   사고가 있었음(2차 검수자가 실물을 다시 스캔하지 않아도 되는 심각한 버그).
//   11번째 컬럼(Round: 1=1차, 2=2차)을 추가해서 완전히 분리함. 기존 시트는
//   이미 10개 컬럼으로 만들어져 있어서 헤더가 자동으로 안 생기므로, 다른
//   *SheetSafe_ 함수들과 동일한 패턴으로 한 번만 채워주는 안전장치.
function packscanSheetSafe_() {
  const pl = packscanSheet_();
  if (!pl.getRange(1, 11).getValue()) pl.getRange(1, 11).setValue('Round');
  // ★ 2026-09-04 신규(현장 요청) — 박스/팔렛 추적 기능. 스캔 시점에 "지금 몇 번
  //   박스·몇 번 팔렛에 담는 중인지"를 같이 기록해서, 패킹슬립 인쇄 시 박스별
  //   (UPS/PU) 또는 팔렛별(TK)로 상품을 묶어서 보여줄 수 있게 함.
  if (!pl.getRange(1, 12).getValue()) pl.getRange(1, 12).setValue('Box');
  if (!pl.getRange(1, 13).getValue()) pl.getRange(1, 13).setValue('Pallet');
  return pl;
}

// ★ 2026-08-25 신규 — Scan & Sort "작업자 선택" 중복 방지용 가벼운 하트비트.
// 피킹(PickTiming)은 시작/종료가 명확한 이벤트라 activePickers로 잠금이 가능했지만,
// 스캔 작업자 선택은 그런 이벤트가 없이 그냥 "지금 드롭다운에 뭐가 선택돼있나"뿐임.
// 그래서 기기마다 20초 간격으로 "나 지금 이 이름 쓰고 있다"를 계속 알리고(하트비트),
// 60초(3번 놓쳐도 여유 있게) 안에 신호가 없으면 더 이상 활성 아닌 것으로 간주함.
// 한 사람이 각자 자기 기기를 쓴다는 전제 하에, 다른 기기가 내 이름을 실수로
// 골라버리는 사고(스캔 기록이 엉뚱하게 섞이는 사고)를 막기 위한 안전장치.
function scanWorkerHeartbeatSheet_() { return ensureBatchSheet_('ScanWorkerHeartbeat', ['BatchId','DeviceId','Worker','LastSeen']); }

/* pingScanWorker — 기기가 주기적으로(20초마다) + 선택이 바뀔 때마다 호출.
 * worker가 빈 문자열이면 "이 기기는 지금 아무도 선택 안 함"으로 지움. */
function pingScanWorker(data) {
  // ★ 2026-08-31 긴급 성능 개선 — 이 하트비트는 20초마다, 배치가 열려있는 모든
  //   기기에서 전역으로 계속 돌아감. 예전엔 8초까지 무조건 락을 기다렸는데,
  //   그동안 스캔·2차검증확정 같은 진짜 중요한 작업이 이 하트비트 뒤에 밀려서
  //   "처리 중..."이 오래 지속되는 사고로 이어졌음(실제 현장에서 확인됨).
  //   하트비트는 "다른 기기가 같은 이름 쓰는지" 안내용일 뿐이라 한 번 놓쳐도
  //   20초 뒤 다음 주기에 다시 시도되면 그만 — 그래서 락을 짧게(1초)만
  //   시도하고, 못 잡으면 조용히 포기함(무조건 기다리지 않음). 이러면 이
  //   하트비트가 절대로 중요한 작업의 락 대기시간을 길게 늘리지 않음.
  // ★ 2026-10-27 안정화(실측) — 하트비트가 문서 락(DocumentLock)을 매번 쥐면, 기기 20대 × 분당 수 회가 스캔/저장의 락 대기열을 계속 점유하고
  //   (특히 pingWorkerPresenceBatch 한 번이 297초 멈춘 사례 — 그동안 문서 락이 묶여 스캔 저장이 줄줄이 실패 가능) 스캔과 무관한 이 안내용 신호가
  //   진짜 작업을 막음. 하트비트는 조용히 건너뛰어도 무해한 안내용이라 문서 락 대신 스크립트 락(스캔/저장 경로와 무관)으로 옮김. 동작/데이터는 동일.
  const lock = LockService.getScriptLock();
  const gotLock = lock.tryLock(1000);
  if (!gotLock) return { ok: true, skipped: true }; // 락을 못 잡으면 이번 주기는 조용히 건너뜀
  try {
    if (!data.batchId || !data.deviceId) return { ok: false, error: 'batchId, deviceId required' };
    const sh = scanWorkerHeartbeatSheet_();
    const last = sh.getLastRow();
    const now = batchNow_();
    if (last >= 2) {
      const rows = sh.getRange(2, 1, last - 1, 2).getValues();
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0]) === String(data.batchId) && String(rows[i][1]) === String(data.deviceId)) {
          sh.getRange(i + 2, 3, 1, 2).setValues([[data.worker || '', data.worker ? now : '']]);
          return { ok: true };
        }
      }
    }
    if (!data.worker) return { ok: true }; // 처음부터 선택 안 함이면 새로 기록할 필요 없음
    const newRow = sh.getLastRow() + 1;
    ensureSheetRoom_(sh, newRow);
    sh.getRange(newRow, 1, 1, 4).setValues([[data.batchId, data.deviceId, data.worker, now]]);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

/* getActiveScanWorkers — "지금 이 배치에서 어느 기기가 누구 이름을 쓰고 있는지" 조회.
 * 반환: { active: { "작업자명": ["deviceId1","deviceId2",...] } } (60초 이내만 포함) */
function getActiveScanWorkers(data) {
  try {
    if (!data.batchId) return { ok: false, error: 'batchId required' };
    const sh = scanWorkerHeartbeatSheet_();
    const last = sh.getLastRow();
    if (last < 2) return { ok: true, active: {} };
    const rows = sh.getRange(2, 1, last - 1, 4).getValues();
    const nowMs = Date.now();
    const active = {};
    rows.forEach(r => {
      if (String(r[0]) !== String(data.batchId)) return;
      const worker = String(r[2] || '').trim();
      if (!worker) return;
      const ts = parseBatchTs_(r[3]);
      if (isNaN(ts) || (nowMs - ts) > 60000) return; // 60초 넘으면 더 이상 활성 아님
      if (!active[worker]) active[worker] = [];
      active[worker].push(String(r[1]));
    });
    return { ok: true, active: active };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== 작업자 실시간 근무 상태 (★ 2026-09-01 신규) =====================
 * ★★★ Workers 탭의 Active/Off를 "매니저가 수동으로 켜고 끄는 값"에서 "지금 실제로
 * 그 이름으로 작업 중인지"로 바꾸기 위한 전역(배치 무관) 하트비트 ★★★
 *
 * 기존 ScanWorkerHeartbeat(pingScanWorker/getActiveScanWorkers)와 이 기능이 다른 점:
 *  - ScanWorkerHeartbeat: batchId로 스코프됨(03 Scan & Sort에서 "같은 배치를 다른
 *    기기가 동시에 쓰는지" 충돌 감지가 목적). 04/P/단독P처럼 배치가 없거나(단독은
 *    STANDALONE_ORDERS 고정) 서로 다른 배치를 오가는 화면들을 하나로 묶어서
 *    "이 사람이 지금 시스템 어딘가에서 일하고 있는지"를 보려면 배치 스코프가 방해가 됨.
 *  - WorkerPresence(이 블록): 배치와 완전히 무관. "기기+화면" 단위로 하트비트를
 *    남기고, Workers 탭은 이름 기준으로 전체를 합쳐서 "지금 어디서든 활성인지"만 봄.
 *
 * 임계값(★ 매니저 확인/확정) — 03의 60초(기기 중복선택 감지 전용, 짧아도
 * 무방)와 목적이 다름. 이건 사람이 눈으로 보는 상태 표시라, 화면 잠금·탭 전환 같은
 * 짧은 하트비트 공백에 화면이 깜빡이지 않도록 여유를 더 둠.
 * ★ 2026-09-25 재조정(현장 버그 재발견) — 실제로 계속 일하고 있는 작업자가 로그인
 *   화면에서 잠깐 비활성(회색)으로 보였다가 시간이 지나면 다시 활성(초록)으로
 *   돌아오는 증상 발견. 원인: 클라이언트 하트비트 주기(batch.html, 60초)와 이
 *   임계값(기존 120초)이 정확히 2배라 여유가 전혀 없었음 — 하트비트 한 번만
 *   지연되거나(pingWorkerPresenceBatch의 lock.tryLock(1000)이 락 경합으로 실패해
 *   조용히 건너뛰는 경우 포함) 놓쳐도 곧바로 "오래된 신호"로 판정돼 비활성으로
 *   떨어졌다가, 다음 하트비트가 성공하면 다시 활성으로 돌아옴. 하트비트 주기의
 *   3배(한 번 놓쳐도 충분히 버틸 여유)로 늘려서 이 흔들림을 크게 줄임.
 * ================================================================================ */
const WORKER_PRESENCE_THRESHOLD_MS = 180000; // ★ 2026-09-25 재조정 — 120초→180초(하트비트 주기 60초의 3배로 여유 확보)

function workerPresenceSheet_() { return ensureBatchSheet_('WorkerPresence', ['DeviceId','Screen','Worker','LastSeen']); }

/* pingWorkerPresenceBatch — 기기 하나가 여러 화면(03/04/P/단독P)의 현재 선택
 * 작업자를 한 번의 요청으로 같이 보고함(요청 수를 줄이기 위해 배열로 묶음 —
 * getScanAndPickers/getSalesOverviewAndToday와 같은 이유).
 * 입력: { deviceId, entries:[{screen, worker}, ...] } */
function pingWorkerPresenceBatch_tmCore_(data) {
  // ★ pingScanWorker와 동일한 이유 — 이 하트비트가 진짜 중요한 작업(스캔/검수
  //   확정 등)의 락 대기시간을 늘리면 안 되므로, 락을 짧게(1초)만 시도하고
  //   못 잡으면 조용히 포기함(다음 30초 주기에 다시 시도되므로 한 번 놓쳐도 무해).
  // ★ 2026-10-27 안정화 — pingScanWorker와 동일한 이유로 문서 락 → 스크립트 락(위 pingScanWorker 주석 참고).
  const lock = LockService.getScriptLock();
  const gotLock = lock.tryLock(1000);
  if (!gotLock) return { ok: true, skipped: true };
  try {
    const deviceId = String((data && data.deviceId) || '').trim();
    const entries = Array.isArray(data && data.entries) ? data.entries : [];
    if (!deviceId || !entries.length) return { ok: true };

    const sh = workerPresenceSheet_();
    const last = sh.getLastRow();
    const now = batchNow_();

    // (deviceId|screen) → 행번호로 미리 인덱싱해서, 화면마다 시트를 다시 훑지 않게 함
    const rowIndex = {};
    if (last >= 2) {
      sh.getRange(2, 1, last - 1, 2).getValues().forEach((r, i) => {
        rowIndex[String(r[0]) + '|' + String(r[1])] = i + 2;
      });
    }

    const toAppend = [];
    entries.forEach(e => {
      const screen = String((e && e.screen) || '').trim();
      if (!screen) return;
      const worker = String((e && e.worker) || '').trim();
      const key = deviceId + '|' + screen;
      const rowNum = rowIndex[key];
      if (rowNum) {
        // worker가 빈 문자열이면(선택 해제) LastSeen도 같이 비워서 즉시 비활성 처리
        sh.getRange(rowNum, 3, 1, 2).setValues([[worker, worker ? now : '']]);
      } else if (worker) {
        toAppend.push([deviceId, screen, worker, now]);
      }
    });
    if (toAppend.length) {
      const startRow = sh.getLastRow() + 1;
      ensureSheetRoom_(sh, startRow + toAppend.length - 1);
      sh.getRange(startRow, 1, toAppend.length, 4).setValues(toAppend);
    }
    // ★ 2026-09-25 신규 — 로그아웃 직후 batch.html 로그인 화면의 "Active" 점이 최대
    //   10초(getActiveWorkersGlobal의 캐시 TTL)까지 옛 상태로 남아있지 않도록, 이
    //   하트비트로 실제 값이 바뀔 때마다 즉시 무효화. 청크 캐시라 '_meta' 키만 지우면
    //   다음 조회부터 바로 재계산됨(다른 invalidate*_ 함수들과 동일한 원칙).
    try { CacheService.getScriptCache().remove('activeWorkersGlobal_v1_meta'); } catch (eCache) { /* 무시 */ }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

/* getActiveWorkersGlobal — Workers 탭 전용 조회. 배치·화면과 무관하게, 지금
 * 120초 이내에 "이 이름으로 일하고 있다"는 신호가 있었던 사람 전체를 반환.
 * 반환: { active: { "작업자명": true, ... } } */
function getActiveWorkersGlobal() {
  try {
    // 여러 기기가 Workers 탭을 동시에 열어도 서버 부담이 적도록 10초 캐시
    const _cache = CacheService.getScriptCache();
    const _cacheKey = 'activeWorkersGlobal_v1';
    const _cached = _cacheGetChunked_(_cache, _cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
    if (_cached) return JSON.parse(_cached);

    const sh = workerPresenceSheet_();
    const last = sh.getLastRow();
    const active = {};
    if (last >= 2) {
      const rows = sh.getRange(2, 1, last - 1, 4).getValues();
      const nowMs = Date.now();
      rows.forEach(r => {
        const worker = String(r[2] || '').trim();
        if (!worker) return;
        const ts = parseBatchTs_(r[3]);
        if (isNaN(ts) || (nowMs - ts) > WORKER_PRESENCE_THRESHOLD_MS) return;
        active[worker] = true;
      });
    }
    const _result = { ok: true, active: active };
    try {
      const _payload = JSON.stringify(_result);
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, 10); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시)
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

// ★ 2026-08-24 재설계(매니저 요청) — 예전엔 날짜 뒤에 무작위 6자리(예: D03E5E)를
// 붙여서, 같은 날 배치가 여러 개 생겨도 작업자가 몇 번째·몇 시 배치인지 전혀
// 구분할 수 없었음. 이제 그 자리에 "생성 시각(HHmm) + 오늘 몇 번째인지(알파벳)"를
// 붙임 — 예: B20260824-1010A(오늘 오전 10:10, 1번째), B20260824-1300B(오늘 오후
// 1시, 2번째). 시각까지 있어서 자연스럽게 시간순 정렬도 되고, "아침 배치/점심
// 이후 배치"처럼 현장에서 실제로 쓰는 말과 바로 매칭됨.
// 26개(Z)를 넘어가면 AA, AB… 순으로 이어짐(하루에 26개 넘게 만드는 일은
// 사실상 없겠지만 안전하게 처리).
function seqToLetters_(n) {
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s || 'A';
}
function nextBatchSeqForDate_(datePart) {
  const sh = batchesSheet_();
  const last = sh.getLastRow();
  if (last < 2) return 1;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  const prefix = 'B' + datePart + '-';
  let count = 0;
  ids.forEach(r => { if (String(r[0]).indexOf(prefix) === 0) count++; });
  return count + 1; // 오늘 이미 만들어진 배치(예전 방식 포함) 다음 순번
}
// ★ 2026-10-19 신규(현장 요청) — "삭제된 배치" 표시(tombstone). 삭제된 배치를 모든 기기(TV·작업자 폰)가
//   실시간으로 알아채고 화면에서 정리하게 하기 위한 장치. ScriptProperties에 {배치ID: 삭제시각ms}로
//   최근 14일/최대 60건만 보관(오래되면 자동 정리). 조회는 60초 캐시 + 삭제·생성 시 즉시 무효화.
const DELETED_BATCH_PROP_ = 'deletedBatchIds_v1';
const DELETED_BATCH_CACHE_ = 'delBatches_v1';
function _deletedBatchMap_() {
  try {
    const cache = CacheService.getScriptCache();
    const c = cache.get(DELETED_BATCH_CACHE_);
    if (c !== null) return JSON.parse(c);
    const raw = PropertiesService.getScriptProperties().getProperty(DELETED_BATCH_PROP_);
    const m = raw ? JSON.parse(raw) : {};
    cache.put(DELETED_BATCH_CACHE_, JSON.stringify(m), 60);
    return m;
  } catch (e) { return {}; }
}
function isBatchDeleted_(batchId) {
  if (!batchId) return false;
  return !!_deletedBatchMap_()[String(batchId)];
}
function _writeDeletedBatchMap_(m) {
  PropertiesService.getScriptProperties().setProperty(DELETED_BATCH_PROP_, JSON.stringify(m));
  try { CacheService.getScriptCache().remove(DELETED_BATCH_CACHE_); } catch (e) {}
}
function _markBatchDeleted_(batchId) {
  const raw = PropertiesService.getScriptProperties().getProperty(DELETED_BATCH_PROP_);
  let m = {};
  try { m = raw ? JSON.parse(raw) : {}; } catch (e) { m = {}; }
  const now = Date.now();
  m[String(batchId)] = now;
  Object.keys(m).forEach(k => { if (now - Number(m[k]) > 14 * 24 * 3600 * 1000) delete m[k]; });
  const keys = Object.keys(m).sort((a, b) => m[b] - m[a]);
  keys.slice(60).forEach(k => delete m[k]);
  _writeDeletedBatchMap_(m);
}
function _unmarkBatchDeleted_(batchId) {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(DELETED_BATCH_PROP_);
    if (!raw) return;
    const m = JSON.parse(raw);
    if (m[String(batchId)] === undefined) return;
    delete m[String(batchId)];
    _writeDeletedBatchMap_(m);
  } catch (e) { /* 무시 */ }
}

function generateBatchId_() {
  const datePart = fmtDate_(new Date(), batchTz_(), 'yyyyMMdd');
  const timePart = fmtDate_(new Date(), batchTz_(), 'HHmm'); // ★ 2026-08-24 신규(매니저 요청) — "몇 시에 만든 배치인지"까지 한눈에 보이도록 시:분(HHmm) 추가
  const seq = nextBatchSeqForDate_(datePart);
  return 'B' + datePart + '-' + timePart + seqToLetters_(seq);
}

function _findBatchRow_(batchId) {
  const sh = batchesSheet_();
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const ids = _vals_(sh, last - 1, 1);
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(batchId)) return i + 2;
  }
  return 0;
}

/* ===================== ① createBatch =====================
 * 입력: { sumItems:[{sku,name,barcode,req_qty,rack}],
 *         customers:[{ meta:{invoice_no,customer,ship_date,ship_via}, items:[...] }] }
 * ============================================================ */
// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 createBatch_bsCore_
/* ★ 2026-11-19 v55 — 배치 생성 때 슬롯 번호를 '같은 저장'에서 함께 씀 + 재시도 중복 생성 방지
 *   [사고] 11-19 B20261119-0948A: createBatch(배치·고객사)는 저장됐는데 뒤따르는 assignSlots(슬롯 번호)가 빠져서
 *          14개 고객사가 전부 '미배정'으로 남고 TV 현황판은 0/0. (두 번 나눠 저장하는 구조라 서버가 느린 순간 한쪽만 성공 가능)
 *   [해결] ① data.slotAssignments([{invoice, slotNum, slotSize}]) 가 오면 BatchCustomers 줄을 쓸 때 H(SlotNum)·I(SlotSize)를 같이 씀
 *            → 응답에 slotsSaved:true, slotsAssigned(슬롯이 들어간 '서로 다른 인보이스' 수). 화면이 개수를 확인하고 모자라면 assignSlots 로 한 번 더.
 *          ② data.reqId(화면이 초안마다 하나) — 같은 번호로 다시 오면(응답 25초 초과 재시도·버튼 다시 누름) 새 배치를 만들지 않고 처음 결과를 그대로 돌려줌.
 *            잠금을 얻은 뒤 한 번 더 확인(앞 요청이 잠금을 쥐고 아직 쓰는 중이었던 경우). 결과는 캐시(6시간) + 스크립트 속성(최근 30건) 두 곳에 기록.
 *   [호환] slotAssignments·reqId 가 없으면(옛 batch.html) 예전과 100% 같음. 옛 서버에 새 화면이 오면 slotsSaved 가 없어서 화면이 예전처럼 assignSlots 로 저장. */
function _cbReqKey_(data) {
  const r = data && data.reqId != null ? String(data.reqId).trim() : '';
  return (r && r.length <= 100) ? 'cbReq_' + r : '';
}
// 확인 순서: 캐시(빠름) → 스크립트 속성 'cbReqLog'(최근 30건 — 캐시가 지워지거나 저장 실패해도 남음)
function _cbReqGet_(key) {
  if (!key) return null;
  try { const v = CacheService.getScriptCache().get(key); if (v) { const o = JSON.parse(v); if (o && o.ok && o.batchId) { o.dedup = true; return o; } } } catch (e) { /* 캐시 실패 → 아래 속성 확인 */ }
  try {
    const log = JSON.parse(PropertiesService.getScriptProperties().getProperty('cbReqLog') || '[]');
    for (let i = log.length - 1; i >= 0; i--) { if (log[i] && log[i].k === key && log[i].r && log[i].r.ok && log[i].r.batchId) { const o = log[i].r; o.dedup = true; return o; } }
  } catch (e2) { /* 무시 */ }
  return null;
}
function _cbReqPut_(key, result) {
  if (!key || !result || !result.ok) return;
  try { CacheService.getScriptCache().put(key, JSON.stringify(result), 21600); } catch (e) { /* 아래 속성에도 남김 */ }
  try {
    const pr = PropertiesService.getScriptProperties();
    const log = JSON.parse(pr.getProperty('cbReqLog') || '[]');
    log.push({ k: key, t: Date.now(), r: result });
    pr.setProperty('cbReqLog', JSON.stringify(log.slice(-30)));
  } catch (e2) { /* 무시 — 캐시만으로도 동작 */ }
}
function createBatch(data) {
  const _dk = _cbReqKey_(data);
  const _dup = _cbReqGet_(_dk);
  if (_dup) return _dup; // 이미 만든 배치 — 쓰기 없음(사본 표시도 필요 없음)
  return _bsWAkeepVI_(['bi', 'bc'], function () { return createBatch_bsCore_(data); }); // ★ v59
}
function createBatch_bsCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(15000);
  let result;
  let batchDocForFirestore = null; // ★ 세션E 신규 — 락 밖에서 Firestore 이중쓰기하기 위해 스코프 확장
  const _dk = _cbReqKey_(data);
  try {
    // ★ v55 — 잠금을 얻은 뒤 다시 확인: 같은 번호의 앞 요청이 잠금 안에서 방금 끝냈으면 그 결과를 그대로(새 배치 만들지 않음)
    const _dup2 = _cbReqGet_(_dk);
    if (_dup2) return (result = _dup2);
    const today = fmtDate_(new Date(), batchTz_(), 'yyyy-MM-dd');
    const batchId = generateBatchId_();
    _unmarkBatchDeleted_(batchId); // ★ 2026-10-19 — 삭제된 배치와 같은 번호로 새로 만들어진 경우 삭제 표시 해제

    const sumItems = Array.isArray(data.sumItems) ? data.sumItems : [];
    const customers = Array.isArray(data.customers) ? data.customers : [];

    const totalSku = sumItems.length;
    const totalQty = sumItems.reduce((a, it) => a + (Number(it.req_qty) || 0), 0);

    // ★ 세션E 신규 — 시트와 Firestore에 정확히 동일한 생성 시각을 쓰기 위해
    //   batchNow_()를 한 번만 계산해서 재사용.
    const nowStr = batchNow_();

    const bSh = batchesSheet_();
    bSh.appendRow([batchId, today, 'active', totalSku, totalQty, nowStr, '']);
    bSh.getRange(bSh.getLastRow(), 2).setNumberFormat('@'); // Date 컬럼 텍스트 고정 (자동 날짜변환 방지)

    const bi = bitemsSheet_();
    if (sumItems.length) {
      const startRow = bi.getLastRow() + 1;
      const rows = sumItems.map(it => [batchId, '', it.sku||'', it.name||'', it.barcode||'', Number(it.req_qty)||0, it.rack||'']);
      bi.getRange(startRow, 5, rows.length, 1).setNumberFormat('@'); // ★ Barcode 컬럼(E) 텍스트 고정 — 자동 숫자변환 방지
      bi.getRange(startRow, 1, rows.length, 7).setValues(rows);
    }

    const bc = bcustSheet_();
    const custRows = [];
    const itemRows = [];
    // ★ v55 — 화면이 미리 계산한 슬롯 번호(있으면). assignSlots 와 같은 값 규칙: SlotNum 그대로, SlotSize 없으면 15 이하 L / 그 외 S.
    const _slotByInv = {};
    let _slotsGiven = false;
    if (Array.isArray(data.slotAssignments)) {
      _slotsGiven = true;
      data.slotAssignments.forEach(a => {
        if (!a || a.invoice == null || String(a.invoice) === '') return;
        if (a.slotNum == null || String(a.slotNum).trim() === '') return;
        _slotByInv[String(a.invoice)] = a;
      });
    }
    const _slotInvDone = {};
    customers.forEach(c => {
      const meta = c.meta || {};
      const items = Array.isArray(c.items) ? c.items : [];
      const cQty = items.reduce((a, it) => a + (Number(it.req_qty)||0), 0);
      const _inv = meta.invoice_no||'';
      const _a = _inv !== '' ? _slotByInv[String(_inv)] : null;
      let _sn = '', _sz = '';
      if (_a) {
        _sn = _a.slotNum;
        _sz = _a.slotSize || (Number(_a.slotNum) <= 15 ? 'L' : 'S');
        _slotInvDone[String(_inv)] = true;
      }
      custRows.push([batchId, _inv, meta.customer||'', meta.ship_date||'', meta.ship_via||'', cQty, items.length, _sn, _sz, '']);
      items.forEach(it => {
        itemRows.push([batchId, meta.invoice_no||'', it.sku||'', it.name||'', it.barcode||'', Number(it.req_qty)||0, it.rack||'']);
      });
    });
    if (custRows.length) bc.getRange(bc.getLastRow()+1, 1, custRows.length, 10).setValues(custRows);
    if (itemRows.length) {
      const itemsSh = bitemsSheet_();
      const itemStartRow = itemsSh.getLastRow() + 1;
      itemsSh.getRange(itemStartRow, 5, itemRows.length, 1).setNumberFormat('@'); // ★ 여기도 동일하게 텍스트 고정
      itemsSh.getRange(itemStartRow, 1, itemRows.length, 7).setValues(itemRows);
    }

    bumpVersionKeepRowIdx_(); // 기존 Code.gs 함수 재사용
    // ★ 세션E 신규 — 구글시트에 실제로 쓴 것과 동일한 내용으로 Firestore
    //   이중쓰기용 문서를 준비. sumItems/customers는 addStandaloneOrder와 동일한
    //   이유(FirestoreApp 라이브러리가 중첩 배열/객체를 필드로 직접 다루는 방식이
    //   검증되지 않음)로 JSON 문자열로 안전하게 담음. 락 안에서는 절대 Firestore를
    //   직접 호출하지 않음(락 해제 후 아래에서 best-effort로 씀).
    batchDocForFirestore = {
      batchId: batchId, date: today, status: 'active', totalSku: totalSku, totalQty: totalQty,
      createdAt: nowStr, completedAt: '',
      sumItemsJson: JSON.stringify(sumItems), customersJson: JSON.stringify(customers),
    };
    result = { ok: true, batchId: batchId, totalSku: totalSku, totalQty: totalQty };
    if (_slotsGiven) { result.slotsSaved = true; result.slotsAssigned = Object.keys(_slotInvDone).length; }
    if (_dk) _cbReqPut_(_dk, result); // ★ v55 — 잠금 해제 '전'에 저장(뒤따르는 같은 번호 요청이 반드시 봄) — 캐시 + 스크립트 속성 두 곳
    try { CacheService.getScriptCache().remove('getBatch_v1_' + batchId + '_meta'); } catch (eGb) { /* 무시 */ } // ★ v55 — 예전 assignSlots 가 하던 화면 캐시 비우기(삭제된 같은 번호 배치의 옛 캐시 방지)
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
  if (result && result.dedup) return result; // ★ v55 — 중복 요청: 아래 후처리(큐·활성 배치 지정)는 처음 요청이 이미 함
  // ★ 세션E 신규 — "①번 이중쓰기" 패턴을 createBatch에도 동일하게 적용. 구글시트
  //   (진짜 데이터)에는 이미 성공적으로 쓴 뒤이므로, 여기서 실패해도 배치 생성
  //   결과 자체엔 전혀 영향이 없음(완전한 best-effort).
  // ★ 2026-09-21 긴급 재설계 — Firestore를 이 요청 안에서 직접 부르지 않고,
  //   큐(FirestoreQueue 시트)에 가볍게 한 줄만 남긴다. 실제 Firestore 전송은
  //   별도의 1분 트리거(processFirestoreQueue_)가 나중에 처리하므로, 작업자가
  //   기다리는 이 응답 시간에는 Firestore 네트워크 지연이 전혀 끼어들지 않는다.
  //   (자세한 이유는 FirestoreSync.gs 상단 큐 설계 주석 참고 — 튕김/지연 사고 원인)
  if (result.ok && batchDocForFirestore) {
    try { queueFirestoreWrite_('batch', batchDocForFirestore); } catch (eFs) { /* 무시 — Firestore 이중쓰기는 best-effort */ }
  }
  // ★ v24 — P 가 Firestore 방식이면 새 배치의 인보이스 문서를 1분 트리거가 미리 만들도록 표시(응답 지연 없음 — 시트 방식이면 아무것도 안 함)
  if (result.ok && result.batchId) { try { if (typeof ssQueueNewBatch_ === 'function') ssQueueNewBatch_(result.batchId); } catch (eSs) { /* 무시 — 첫 스캔 때 자동으로 만들어짐 */ } }
  // ★ 2026-09-28 신규(긴급 버그 수정) — "새로 배치를 만들었는데 board.html
  //   TV 현황판에 전혀 안 뜬다" 신고로 발견함. 2026-08-25에 batch.html의
  //   "전환"/"보기" 버튼에서 setActiveBatch 호출을 의도적으로 제거했는데
  //   (기기 독립 원칙 — 좋은 결정이었음), 그때 실수로 "새 배치를 만들 때"도
  //   같이 빠져버렸음. 그 결과 이 날짜 이후로 activeBatchId(=TV가 기본으로
  //   따라가는 배치)를 갱신하는 곳이 시스템 어디에도 없어져서, board.html은
  //   그 이후로 새 배치가 아무리 생겨도 영원히 옛날 값(또는 완료 처리 때
  //   clearActiveBatch로 지워진 빈 값)에 멈춰 있었음 — TV가 "진행중인 배치
  //   없음"만 계속 보여주던 진짜 원인.
  //   "새 배치 생성"은 "기존 배치 이어서 작업(전환)"과 성격이 달라서(여러 팀이
  //   각자 다른 배치를 계속 이어서 작업하는 것과, 오늘 작업이 새로 시작되는
  //   것은 다름) 기기 독립 원칙과 충돌하지 않음 — 그래서 여기서만 복원함.
  //   best-effort — 실패해도 배치 생성 자체(이미 시트에 저장 완료)엔 영향 없음.
  if (result.ok && result.batchId) {
    try { setActiveBatch({ batchId: result.batchId }); } catch (eActive) { /* 무시 */ }
  }
  if (result.ok && result.batchId && result.slotsAssigned) { try { bumpBatchVer_(result.batchId); } catch (eBv) { /* 무시 */ } } // ★ v55 — 슬롯이 들어간 새 배치: TV 미러가 바로 다시 계산
  return result;
}

/* ===================== ①-S 단독 오더 등록/조회/삭제 (★ 2026-08-31 신규) =====================
 * 목적: sk-worker 앱으로 개별 처리하던 "단독 오더"를, 총량피킹과 완전히 같은
 * 구조(BatchItems/BatchCustomers)로 관리해서 Pack Verify(스캔 기반 오출고
 * 방지)를 단독 오더에도 똑같이 적용할 수 있게 함.
 *
 * ★ 총량과 절대 안 섞이는 핵심 트릭: BatchId를 실제 배치ID(B{날짜}-{시간}{글자})
 * 대신 고정 문자열 'STANDALONE_ORDERS'로 씀. Batches 시트(배치 목록/이력)에는
 * 이 값으로 행을 아예 안 만들기 때문에, getOpenBatches/getBatch/다른배치
 * 목록 등 기존 "배치 목록" 관련 함수들은 이 존재 자체를 전혀 모름 —
 * 총량 쪽 화면·통계에 절대 끼어들 수 없는 구조.
 * ================================================================================ */
const STANDALONE_BATCH_ID = 'STANDALONE_ORDERS';
// ★ 2026-10-05 — "2차 검증까지 완료된" 단독 오더를 등록 후 며칠 지나면 Archive_ 시트로 옮길지(미완료는 절대 안 옮김).
//   일반 배치(60일)와 별개로 짧게 — 완료된 단독 오더가 목록에 오래 쌓이지 않게. 바꾸려면 이 숫자만 수정.
const STANDALONE_ARCHIVE_DAYS = 7;
// ★ 2026-10-05 — 일반(총량) 배치: 완료 + 2차 검증까지 끝난 뒤 며칠 지나면 Archive_ 시트로 옮길지. 예전 60일은 너무 길어 14일로 단축.
const BATCH_ARCHIVE_DAYS = 14;

/* addStandaloneOrder — 단독 오더 PDF 파싱 결과(고객사명/상품목록)를 저장.
 * 이미 같은 인보이스로 등록된 게 있으면(재업로드) 깨끗이 지우고 새로 씀. */
// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 addStandaloneOrder_bsCore_
function addStandaloneOrder(data) { return _bsWAkeepVI_(['bi', 'bc'], function () { return addStandaloneOrder_bsCore_(data); }, [STANDALONE_BATCH_ID]); }
function addStandaloneOrder_bsCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(15000);
  let result;
  let orderDocForFirestore = null; // ★ 세션C 신규 — 락 밖에서 Firestore 이중쓰기하기 위해 스코프 확장
  try {
    const invoice = String((data && data.invoice) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };
    const customer = String((data && data.customer) || '').trim();
    const shipDate = String((data && data.shipDate) || '').trim();
    const shipVia = String((data && data.shipVia) || '').trim();
    const items = Array.isArray(data && data.items) ? data.items : [];
    if (!items.length) return { ok: false, error: '상품 목록이 비어 있습니다' };

    // 재업로드 대비 — 같은 인보이스의 예전 데이터가 있으면 먼저 지움
    const bc = bcustSheetSafe_();
    const bcLast = bc.getLastRow();
    if (bcLast >= 2) {
      const rows = bc.getRange(2, 1, bcLast - 1, 2).getValues();
      _bcRowIdxClear_(); // ★ v70 — 줄을 지우고 다시 붙이면 마지막 줄 번호가 같을 수 있어 줄 번호 목록을 바로 지움
      for (let i = rows.length - 1; i >= 0; i--) {
        if (String(rows[i][0]) === STANDALONE_BATCH_ID && String(rows[i][1]) === invoice) bc.deleteRow(i + 2);
      }
    }
    const bi = bitemsSheet_();
    const biLast = bi.getLastRow();
    if (biLast >= 2) {
      const rows = bi.getRange(2, 1, biLast - 1, 2).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        if (String(rows[i][0]) === STANDALONE_BATCH_ID && String(rows[i][1]) === invoice) bi.deleteRow(i + 2);
      }
    }

    const totalQty = items.reduce((a, it) => a + (Number(it.req_qty) || 0), 0);
    const totalSku = items.length;

    // BatchCustomers: SlotNum/SlotSize/Cleared는 해당없음(빈 값) — 단독은 랙 슬롯 개념이 없음
    // ★ 2026-09-02 신규 — 14번째 컬럼(CreatedAt)에 지금 등록 시각을 같이 기록.
    //   재업로드도 위에서 기존 행을 완전히 지우고 새로 쓰므로, 자연스럽게
    //   "가장 최근 등록/재등록 시각"이 항상 정확하게 남음.
    // ★ 세션C 신규 — 시트와 Firestore에 동일한 시각을 쓰기 위해 한 번만 계산.
    const nowStr = batchNow_();
    const bcNewRow = bc.getLastRow() + 1;
    bc.getRange(bcNewRow, 1, 1, 10).setValues([[
      STANDALONE_BATCH_ID, invoice, customer, shipDate, shipVia, totalQty, totalSku, '', '', ''
    ]]);
    bc.getRange(bcNewRow, 14).setValue(nowStr);

    const itemRows = items.map(it => [STANDALONE_BATCH_ID, invoice, it.sku || '', it.name || '', it.barcode || '', Number(it.req_qty) || 0, it.rack || '']);
    const startRow = bi.getLastRow() + 1;
    bi.getRange(startRow, 5, itemRows.length, 1).setNumberFormat('@'); // 바코드 텍스트 고정(자동 숫자변환 방지)
    bi.getRange(startRow, 1, itemRows.length, 7).setValues(itemRows);

    bumpVersionKeepRowIdx_();
    // ★ 2026-09-01 신규 — 이 인보이스의 BatchItems 캐시(20초)를 즉시 비움.
    //   재업로드 직후에도 옛 상품 목록이 캐시에 남아있지 않도록.
    _bsD_('bc', STANDALONE_BATCH_ID); // ★ v33 — BatchCustomers 사본도 잠금 안에서 바로 표시(검수 연동이 옛 줄을 읽지 않게)
    clearInvoiceCache_(STANDALONE_BATCH_ID, invoice);
    // ★ 2026-10-29 v24 — 같은 인보이스를 다시 등록한 경우 Firestore 문서를 시트 기준으로 다시 만들도록 표시만 남김(가벼운 속성 쓰기, 시트 방식이면 아무것도 안 함)
    try { if (typeof ssIsFs_ === 'function' && ssAnyFs_()) ssForgetInvoice_(STANDALONE_BATCH_ID, invoice); } catch (eSs) { /* 무시 */ }
    // ★ 세션C 신규 — 구글시트에 실제로 쓴 것과 동일한 내용으로 Firestore
    //   이중쓰기용 문서를 준비. items는 writeStandaloneOrderDoc_ 주석에서
    //   설명한 이유로 JSON 문자열로 안전하게 담음. 락 안에서는 절대 Firestore를
    //   직접 호출하지 않음(다른 작업자의 등록·수정이 기다리지 않도록).
    orderDocForFirestore = {
      invoice: invoice, customer: customer, shipDate: shipDate, shipVia: shipVia,
      totalQty: totalQty, totalSku: totalSku, itemsJson: JSON.stringify(items),
      createdAt: nowStr, updatedBy: data.worker || '',
    };
    result = { ok: true, invoice: invoice, totalSku: totalSku, totalQty: totalQty };
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
  // ★ 세션C 신규 — "①번 이중쓰기" 패턴을 addStandaloneOrder에도 동일하게 적용.
  //   구글시트(진짜 데이터)에는 이미 성공적으로 쓴 뒤이므로, 여기서 실패해도
  //   단독오더 등록 결과 자체엔 전혀 영향이 없음(완전한 best-effort).
  if (orderDocForFirestore) {
    try { writeStandaloneOrderDoc_(orderDocForFirestore); } catch (eFs) { /* 무시 — Firestore 이중쓰기는 best-effort */ }
  }
  return result;
}

/* getStandaloneOrders — 지금까지 등록된 단독 오더 전체 목록(진행상태 포함). */
function _soAt_(v) { // ★ v71 — 시각 칸 → 'yyyy-MM-dd HH:mm:ss' 글자(비었으면 '')
  if (v === null || v === undefined || v === '') return '';
  try { return (v instanceof Date) ? fmtDate_(v, batchTz_(), 'yyyy-MM-dd HH:mm:ss') : String(v); } catch (e) { return ''; }
}
function _ssTakenGuardOn_() { // ★ v71 — 비상 스위치 SS_TAKEN_GUARD_OFF=1 이면 끔
  try { return PropertiesService.getScriptProperties().getProperty('SS_TAKEN_GUARD_OFF') !== '1'; } catch (e) { return true; }
}
function getStandaloneOrders() {
  try {
    const bc = bcustSheetSafe_();
    const bcLast = bc.getLastRow();
    if (bcLast < 2) return { ok: true, orders: [] };
    const rows = bc.getRange(2, 1, bcLast - 1, 14).getValues(); // ★ 2026-09-02: 14번째(CreatedAt) 포함
    const orders = [];
    rows.forEach(r => {
      if (String(r[0]) !== STANDALONE_BATCH_ID) return;
      const createdRaw = r[13];
      const createdAt = createdRaw
        ? (createdRaw instanceof Date ? fmtDate_(createdRaw, batchTz_(), 'yyyy-MM-dd HH:mm:ss') : String(createdRaw))
        : '';
      orders.push({
        invoice: String(r[1] || ''),
        customer: String(r[2] || ''),
        shipDate: String(r[3] || ''),
        shipVia: String(r[4] || ''),
        totalQty: Number(r[5]) || 0,
        totalSku: Number(r[6]) || 0,
        movedToPacking: !!r[10],
        takenOut: !!r[11],
        packVerified: !!r[12],
        takenAt: _soAt_(r[11]),    // ★ v71 — 화면 표시용(1차 완료 시각)
        verifiedAt: _soAt_(r[12]), // ★ v71 — 화면 표시용(2차 완료 시각)
        createdAt: createdAt, // ★ 2026-09-02 신규 — 등록 시각(옛날 등록건은 이 값이 비어있을 수 있음, 정상)
      });
    });
    // ★ 2026-11-18 v53(현장 요청) — "SKU" 숫자를 주문서 줄 수(같은 상품이 여러 줄이면 따로 셈) 대신 '서로 다른 상품 수'로.
    //   검수 화면(Step 04·05)의 "SKU 0 / 88" 과 같은 기준(바코드가 같으면 한 상품 — 화면이 바코드로 합쳐 보여 줌).
    //   예: IN00480096 주문 줄 126 → SKU 88. 품목을 못 읽으면 예전 숫자(줄 수) 그대로. 원래 줄 수는 lineCount 로 같이 줌.
    try {
      let biRows = null;
      if (typeof bsOn_ === 'function' && bsOn_('bi') && typeof bsSheetRows_ === 'function') biRows = bsSheetRows_('bi', STANDALONE_BATCH_ID, 7);
      if (!biRows) {
        const bi = bitemsSheet_();
        const biLast = bi.getLastRow();
        biRows = biLast >= 2 ? bi.getRange(2, 1, biLast - 1, 5).getValues().filter(r => String(r[0]) === STANDALONE_BATCH_ID) : [];
      }
      const skuSet = {}, rowCnt = {};
      biRows.forEach(r => {
        if (String(r[0]) !== STANDALONE_BATCH_ID) return;
        const inv = String(r[1] || '').trim();
        rowCnt[inv] = (rowCnt[inv] || 0) + 1; // ★ v72 — 품목 줄 수(화면이 '저장이 끝까지 됐는지' 확인용)
        const key = normBarcode_(r[4]); // 검수 화면(getPackScanState)과 똑같이 바코드로만 묶음(빈 바코드끼리도 한 줄)
        (skuSet[inv] = skuSet[inv] || {})[key] = 1;
      });
      orders.forEach(o => {
        o.lineCount = o.totalSku;
        o.itemRows = rowCnt[String(o.invoice || '').trim()] || 0; // ★ v72
        const m = skuSet[String(o.invoice || '').trim()];
        if (m) o.totalSku = Object.keys(m).length;
      });
    } catch (eSku) { /* 실패하면 예전 숫자 그대로 */ }
    return { ok: true, orders: orders };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* removeStandaloneOrder — 잘못 올린 단독 오더 정리(등록 취소). */
// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 removeStandaloneOrder_bsCore_
function removeStandaloneOrder(data) { return _bsWAkeepVI_(['bi', 'bc'], function () { return removeStandaloneOrder_bsCore_(data); }, [STANDALONE_BATCH_ID]); }
function removeStandaloneOrder_bsCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(15000);
  try {
    const invoice = String((data && data.invoice) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };
    let removed = 0;
    const bc = bcustSheetSafe_();
    const bcLast = bc.getLastRow();
    if (bcLast >= 2) {
      const rows = bc.getRange(2, 1, bcLast - 1, 2).getValues();
      _bcRowIdxClear_(); // ★ v70 — 줄을 지우고 다시 붙이면 마지막 줄 번호가 같을 수 있어 줄 번호 목록을 바로 지움
      for (let i = rows.length - 1; i >= 0; i--) {
        if (String(rows[i][0]) === STANDALONE_BATCH_ID && String(rows[i][1]) === invoice) { bc.deleteRow(i + 2); removed++; }
      }
    }
    const bi = bitemsSheet_();
    const biLast = bi.getLastRow();
    if (biLast >= 2) {
      const rows = bi.getRange(2, 1, biLast - 1, 2).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        if (String(rows[i][0]) === STANDALONE_BATCH_ID && String(rows[i][1]) === invoice) bi.deleteRow(i + 2);
      }
    }
    if (removed) bumpVersionKeepRowIdx_();
    _bsD_('bc', STANDALONE_BATCH_ID); // ★ v33 — 잠금 안에서 바로 표시
    clearInvoiceCache_(STANDALONE_BATCH_ID, invoice); // ★ 2026-09-01 신규
    return { ok: true, removed: removed };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

/* ===================== removeStandaloneOrdersBulk (★ 2026-09-03 신규) =====================
 * 01-S 목록에서 체크박스로 여러 건을 선택해서 한 번에 삭제하는 "일괄삭제" 기능.
 * removeStandaloneOrder를 여러 번 호출하는 대신(호출마다 락을 새로 잡고
 * BatchCustomers/BatchItems 전체를 매번 다시 읽어야 함), 시트를 딱 한 번씩만
 * 읽어서 요청받은 인보이스들을 한 번의 락 안에서 전부 처리 — 선택 건수가
 * 많아져도 서버 부담이 거의 늘지 않음.
 * 입력: { invoices: [invoice, ...] } */
// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 removeStandaloneOrdersBulk_bsCore_
function removeStandaloneOrdersBulk(data) { return _bsWAkeepVI_(['bi', 'bc'], function () { return removeStandaloneOrdersBulk_bsCore_(data); }, [STANDALONE_BATCH_ID]); }
function removeStandaloneOrdersBulk_bsCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(20000);
  try {
    const invoices = Array.isArray(data && data.invoices)
      ? data.invoices.map(v => String(v || '').trim()).filter(Boolean)
      : [];
    if (!invoices.length) return { ok: false, error: 'invoices required' };
    const invoiceSet = {};
    invoices.forEach(inv => { invoiceSet[inv] = true; });

    let removedCount = 0;
    const bc = bcustSheetSafe_();
    const bcLast = bc.getLastRow();
    if (bcLast >= 2) {
      const rows = bc.getRange(2, 1, bcLast - 1, 2).getValues();
      _bcRowIdxClear_(); // ★ v70 — 줄을 지우고 다시 붙이면 마지막 줄 번호가 같을 수 있어 줄 번호 목록을 바로 지움
      for (let i = rows.length - 1; i >= 0; i--) {
        if (String(rows[i][0]) === STANDALONE_BATCH_ID && invoiceSet[String(rows[i][1])]) { bc.deleteRow(i + 2); removedCount++; }
      }
    }
    const bi = bitemsSheet_();
    const biLast = bi.getLastRow();
    if (biLast >= 2) {
      const rows = bi.getRange(2, 1, biLast - 1, 2).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        if (String(rows[i][0]) === STANDALONE_BATCH_ID && invoiceSet[String(rows[i][1])]) bi.deleteRow(i + 2);
      }
    }
    if (removedCount) bumpVersionKeepRowIdx_();
    _bsD_('bc', STANDALONE_BATCH_ID); // ★ v33 — 잠금 안에서 바로 표시
    invoices.forEach(inv => { try { clearInvoiceCache_(STANDALONE_BATCH_ID, inv); } catch (e) { /* 무시 */ } });
    return { ok: true, removed: removedCount, requested: invoices.length };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

/* ===================== ② getBatch =====================
 * batchId 없이 호출하면 → 오늘자 진행중(active) 배치 자동 탐색
 * (새로고침해도 이어서 작업 가능하게 하는 핵심 op)
 * ============================================================ */
function getBatch(batchId, noCache) { // ★ v45 — noCache===true: 1분 동기화의 배치 상세 미러 전용(6초 화면 캐시를 읽지 않고 항상 새로 계산). 화면 호출은 예전 그대로
  // ★ 2026-11-17 v48 — 10초 넘게 걸리면 단계별 시간을 기록(11-17 09:24 화면 요청 1건 97.7초 — 로그가 없어 원인 미상). 동작은 그대로. 확인: showGetBatchSlowLog
  const __gbT = { t0: Date.now(), seg: [] };
  const __gbMark = function (k) { try { __gbT.seg.push(k + '=' + Math.round((Date.now() - __gbT.t0) / 100) / 10); } catch (eM) { /* 무시 */ } };
  try { return getBatch_core_(batchId, noCache, __gbMark); }
  finally { try { _gbNoteSlow_(batchId, noCache, __gbT); } catch (eS) { /* 기록 실패는 무시 */ } }
}
function _gbNoteSlow_(batchId, noCache, t) {
  const ms = Date.now() - t.t0;
  if (ms < 10000) return;
  const pr = PropertiesService.getScriptProperties();
  const arr = String(pr.getProperty('getBatchSlowLog') || '').split('\n').filter(Boolean);
  arr.push(batchNow_() + ' getBatch ' + (batchId || '(오늘)') + (noCache === true ? ' [동기화]' : ' [화면]') + ' ' + Math.round(ms / 100) / 10 + 's | ' + t.seg.join(' '));
  let keep = arr.slice(-30);
  while (keep.length > 1 && keep.join('\n').length > 8000) keep = keep.slice(1);
  pr.setProperty('getBatchSlowLog', keep.join('\n'));
}
function showGetBatchSlowLog() {
  const v = String(PropertiesService.getScriptProperties().getProperty('getBatchSlowLog') || '(10초 넘게 걸린 getBatch 기록 없음)');
  Logger.log('단계(초, 시작부터 누적): cache=화면 캐시 확인 · row=배치 행 찾기 · bc=고객사 사본 · bi=품목 사본 · put=캐시 저장\n' + v);
  return v;
}
function getBatch_core_(batchId, noCache, __gbMark) {
  try {
    // ★ 2026-08-19 신규(긴급) — getSlotProgress/getOpenBatches와 동일한 이유.
    //   getActiveBatch가 매 폴링마다 이 함수를 호출하고, batch.html의
    //   ensureBatchItemsLoaded도 이슈 모달 열 때마다 호출함. 6초 캐시로 완화.
    const _cache = CacheService.getScriptCache();
    const _cacheKey = 'getBatch_v1_' + (batchId || '_today_');
    const _cached = (noCache === true) ? null : _cacheGetChunked_(_cache, _cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
    __gbMark('cache');
    if (_cached) return JSON.parse(_cached);

    const bSh = batchesSheet_();
    let row = 0, resolvedId = batchId;

    if (!batchId) {
      const today = fmtDate_(new Date(), batchTz_(), 'yyyy-MM-dd');
      const last = bSh.getLastRow();
      if (last >= 2) {
        const vals = _vals_(bSh, last - 1, 7);
        for (let i = vals.length - 1; i >= 0; i--) {
          let rowDateStr = vals[i][1];
          if (Object.prototype.toString.call(rowDateStr) === '[object Date]') {
            rowDateStr = fmtDate_(rowDateStr, batchTz_(), 'yyyy-MM-dd');
          } else {
            rowDateStr = String(rowDateStr || '').slice(0, 10);
          }
          if (rowDateStr === today && vals[i][2] !== 'completed') {
            resolvedId = vals[i][0]; row = i + 2; break;
          }
        }
      }
      if (!row) return { ok: true, batch: null };
    } else {
      row = _findBatchRow_(batchId);
      if (!row) return { ok: false, error: 'batch not found' };
    }

    const bRow = bSh.getRange(row, 1, 1, 7).getValues()[0];
    __gbMark('row');
    const batch = {
      batchId: bRow[0], date: bRow[1], status: bRow[2],
      totalSku: bRow[3], totalQty: bRow[4], createdAt: bRow[5], completedAt: bRow[6]
    };

    const _bs_bcRows = _bsR_('bc', resolvedId, 13); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    __gbMark('bc');
    const bcLast = _bs_bcRows.length + 1;
    let customers = [];
    if (bcLast >= 2) {
      // ★ 2026-08-07 수정 — 11개 컬럼만 읽어서 12번째인 TakenOut(파란)이
      //   배열에 아예 안 들어왔음. 그래서 batch.html은 항상 false를 받았고,
      //   TV 현황판에서 파란으로 바꿔도 계속 핵크로 보였음 — 색 불일치의 진짜 원인.
      const rows = _bs_bcRows;
      customers = rows.filter(r => String(r[0]) === String(resolvedId)).map(r => ({
        invoice: r[1], customer: r[2], shipDate: r[3], shipVia: r[4],
        totalQty: r[5], totalSku: r[6], slotNum: r[7], slotSize: r[8], cleared: r[9] || '',
        movedToPacking: !!r[10], // ★ 2026-07-23 신규: 패킹존 이동 체크 상태도 복원 시 같이 가져옴
        takenOut: !!r[11], // ★ 2026-08-07 신규: 출고팀이 가져간 파란 상태.
        //   TV 현황판은 이미 쓰고 있었지만 batch.html은 이 값을 받지 못해
        //   핵크에서 멈췄음 — 두 화면 색이 서로 달랐던 직접 원인.
        packVerified: !!r[12], // ★ 2026-08-24 신규: 최종 2차 검증완료(보라) — batch.html의 Pack Verify 탭이 사용
      }));
    }

    const _bs_biRows = _bsR_('bi', resolvedId, 7); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    __gbMark('bi');
    const biLast = _bs_biRows.length + 1;
    let sumItems = [], custItemsMap = {};
    if (biLast >= 2) {
      const rows = _bs_biRows;
      rows.forEach(r => {
        if (String(r[0]) !== String(resolvedId)) return;
        const item = { sku:r[2], name:r[3], barcode:r[4], req_qty:r[5], rack:r[6] };
        if (!r[1]) { sumItems.push(item); }
        else {
          if (!custItemsMap[r[1]]) custItemsMap[r[1]] = [];
          custItemsMap[r[1]].push(item);
        }
      });
    }
    customers.forEach(c => { c.items = custItemsMap[c.invoice] || []; });

    const _result = { ok: true, batch: batch, sumItems: sumItems, customers: customers };
    try {
      const _payload = JSON.stringify(_result);
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, 6); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시)
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    __gbMark('put');
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== ③ assignSlots =====================
 * 입력: { batchId, assignments:[{invoice, slotNum, slotSize}] }
 * ============================================================ */
// ★ v30 — 배치 사본 표시는 잠금이 풀린 뒤 한 번(원래 내용은 assignSlots_bsCore_)
function assignSlots(data) { return _bsPW_(function () { return assignSlots_bsCore_(data); }); }
function assignSlots_bsCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(15000);
  try {
    const batchId = data.batchId;
    const assignments = Array.isArray(data.assignments) ? data.assignments : [];
    if (!batchId) return { ok: false, error: 'batchId required' };

    const bc = bcustSheet_();
    const last = bc.getLastRow();
    if (last < 2) return { ok: false, error: 'no customers for this batch' };

    const rows = bc.getRange(2, 1, last - 1, 10).getValues();
    const map = {};
    assignments.forEach(a => { map[a.invoice] = a; });

    let updated = 0;
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) !== String(batchId)) continue;
      const a = map[rows[i][1]];
      if (!a) continue;
      bc.getRange(i + 2, 8).setValue(a.slotNum);
      bc.getRange(i + 2, 9).setValue(a.slotSize || (Number(a.slotNum) <= 15 ? 'L' : 'S'));
      updated++;
    }
    bumpVersionKeepRowIdx_();
    // ★ 2026-09-23 신규 — getBatch()에 6초 캐시가 있는데(위 getBatch 참고)
    //   여긴 그동안 무효화가 없었음. 슬롯 배정 직후 곧바로 getBatch가 다시
    //   불리면(예: 다른 화면 전환, 새로고침) 최대 6초간 방금 저장한 슬롯번호가
    //   안 보이고 예전 값(미배정)으로 되돌아간 것처럼 보일 수 있었음 — 실제로
    //   현장에서 "슬롯 배정했는데 새로고침하니 사라졌다"로 보고된 증상과
    //   정확히 일치하는 경로라 즉시 무효화 추가.
    _bsD_('bc', batchId); // ★ v30 — 배치 사본: 고객/슬롯 줄 바뀜(화면 캐시 지우기 '전'에)
    try { CacheService.getScriptCache().remove('getBatch_v1_' + batchId + '_meta'); } catch (eCache) { /* 무시 */ } // ★ 2026-09-25 수정 — 청크 캐시는 메타 키만 지우면 됨(_cacheGetChunked_ 참고)
    bumpBatchVer_(batchId); // ★ v28 — 슬롯 배정 변경
    return { ok: true, updated: updated };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

/* ===================== ③b-1 setPackingMoved (★ 2026-07-23 신규) =====================
 * "패킹존 이동" 체크박스 — clearSlot(슬롯비우기/다른 고객사 자동교체)과는 완전히
 * 별개의, 순수 확인용 표시 상태. 체크해도 슬롯 번호는 그대로 유지되고, 다른
 * 배치/고객사가 자동으로 들어오지 않음. 그냥 "물리적으로 패킹존까지 옮겼다"는
 * 것만 다른 기기(TV·다른 작업자 폰)와 동기화해서 보여주기 위한 것.
 * ★ 2026-08-04 확장 — 2단계(켬/끔)에서 3단계로 확장:
 *   none(초록) → moved(핑크 "패킹존 이동 필요") → taken(파랑 "패킹존 이동 완료")
 *   새 클라이언트는 { stage:'none'|'moved'|'taken'|'verified' }로 호출하고,
 *   옛 클라이언트의 { moved:true|false } 호출도 그대로 동작함(하위호환).
 *   같은 op 이름을 쓰므로 Code.gs의 doPost 라우팅은 수정할 필요 없음.
 *   저장: K(11)=MovedToPacking 시각, L(12)=TakenOut 시각, M(13)=PackVerified 시각(★ 신규).
 *   - 'none'    : K,L,M 전부 비움 (초록으로 복귀)
 *   - 'moved'   : K에 시각(이미 있으면 처음 켠 시각 보존) + L,M 비움 (핑크)
 *   - 'taken'   : K 유지(없으면 지금 시각) + L에 시각 (파랑) — ★ 기존 의미·동작 그대로,
 *                 무조건 즉시 전환(검증 조건 없음). "패킹존으로 물리적으로 가져갔다"는
 *                 뜻은 절대 바뀌지 않음. M(검증)은 비움 — 다시 확인이 필요한 상태로.
 *   - 'verified': L(파랑)이 이미 있어야만 가능(먼저 물리적으로 가져간 다음에만 검증
 *                 가능) + M에 시각(항상 갱신) — 최종 "2차 검증완료"(주황) 단계.
 *                 패킹 검증 스캔(logPackScan)이 100% 끝나야만 전환 가능(오출고 방지
 *                 핵심 안전장치) — data.force===true(관리자 강제확정)면 건너뜀.
 * 입력: { batchId, invoice, stage } 또는 { batchId, invoice, moved }
 * ================================================================================ */
/* ===================== 인보이스 상세 미러 '더러움' 목록 (★ 2026-10-28 신규) =====================
 * setPackingMoved 처럼 응답 속도가 중요한 쓰기에서, 무거운 인보이스 상세 재계산·Firestore 쓰기를 응답 뒤로 미룸.
 * _markInvMirrorDirty_ : (DocumentLock 안에서 호출) 인보이스를 목록에 추가 + 상세 캐시 즉시 무효화
 * _drainInvMirrorDirty_: 1분 주기 동기화(syncSalesMirrors)가 호출 — 한 번에 최대 maxN건 꺼내 기존 빠른 미러(syncSalesInvoiceDetailMirrorFast_)로 처리 */
const INV_MIRROR_DIRTY_KEY_ = 'invMirrorDirty_v1';
function _markInvMirrorDirty_(invoice) {
  try {
    const inv = String(invoice || '').trim();
    if (!inv) return;
    const c = CacheService.getScriptCache();
    let a = [];
    try { const raw = c.get(INV_MIRROR_DIRTY_KEY_); a = raw ? JSON.parse(raw) : []; } catch (e) { a = []; }
    if (!Array.isArray(a)) a = [];
    if (a.indexOf(inv) < 0) a.push(inv);
    if (a.length > 200) a = a.slice(-200);
    c.put(INV_MIRROR_DIRTY_KEY_, JSON.stringify(a), 3600);
    c.remove('salesInvDetail_v1_' + inv + '_meta');
  } catch (e) { /* 무시 — 표시 실패해도 저장 자체엔 영향 없음(다음 변경/동기화 때 반영) */ }
}
function _drainInvMirrorDirty_(maxN) {
  let take = [];
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  if (!lock.tryLock(3000)) return 0;
  try {
    const c = CacheService.getScriptCache();
    let a = [];
    try { const raw = c.get(INV_MIRROR_DIRTY_KEY_); a = raw ? JSON.parse(raw) : []; } catch (e) { a = []; }
    if (!Array.isArray(a) || !a.length) return 0;
    take = a.slice(0, maxN || 3);
    const rest = a.slice(take.length);
    if (rest.length) c.put(INV_MIRROR_DIRTY_KEY_, JSON.stringify(rest), 3600); else c.remove(INV_MIRROR_DIRTY_KEY_);
  } finally { try { lock.releaseLock(); } catch (e) {} }
  try { syncSalesInvoiceDetailMirrorFast_(take); } catch (e) { Logger.log('_drainInvMirrorDirty_ 실패: ' + String(e && e.message || e)); }
  return take.length;
}

/* ===================== ★ v70 [A] BatchCustomers 줄 번호 목록 (setPackingMoved 전용 지름길) =====================
 * 값: { n: 목록을 만들 때 시트 마지막 줄 번호, m: { 배치: { 인보이스: 줄 번호 } } } — 캐시 6시간. (배치 이름은 한 번만 적어 크기를 줄임 — 약 5천 줄까지)
 *   같은 배치·인보이스가 2줄 이상이면 줄 번호 대신 0(= 지름길 쓰지 않음, 항상 예전처럼 전체 찾기 → 예전과 같이 '처음 줄').
 * 쓰는 쪽은 반드시 (1) 지금 마지막 줄 번호 === n 이고 (2) 그 줄의 A·B 가 배치·인보이스와 같을 때만 사용 → 틀린 줄에 쓰지 않음.
 * 줄 추가·삭제(배치 만들기·보관 등)는 마지막 줄 번호를 바꾸므로 다음 호출이 예전처럼 전체를 읽고 목록을 다시 만듦.
 * 단독 오더 추가·삭제(지우고 다시 붙여 마지막 줄 번호가 같을 수 있음)와 사람의 시트 직접 수정 신호 때는 목록을 바로 지움(_bcRowIdxClear_).
 * 캐시 실패·목록이 너무 큼(90KB 초과)·비상 스위치(BC_ROWIDX_OFF=1) → 지름길 없이 예전과 같음. */
var BC_ROWIDX_KEY_ = 'bcRowIdx_v1';
function _bcRowIdxOn_() {
  try { return PropertiesService.getScriptProperties().getProperty('BC_ROWIDX_OFF') !== '1'; } catch (e) { return false; }
}
function _bcRowIdxClear_() { try { CacheService.getScriptCache().remove(BC_ROWIDX_KEY_); } catch (e) { /* 무시 — 다음 확인(마지막 줄·A·B)이 지켜 줌 */ } }
function _bcRowHint_(batchId, invoice, last) {
  if (!_bcRowIdxOn_()) return 0;
  try {
    const raw = CacheService.getScriptCache().get(BC_ROWIDX_KEY_);
    if (!raw) return 0;
    const o = JSON.parse(raw);
    if (!o || o.n !== last || !o.m || typeof o.m !== 'object') return 0;
    const b = String(batchId), inv = String(invoice);
    if (!Object.prototype.hasOwnProperty.call(o.m, b)) return 0;
    const mb = o.m[b];
    if (!mb || typeof mb !== 'object' || !Object.prototype.hasOwnProperty.call(mb, inv)) return 0;
    const r = mb[inv];
    return (typeof r === 'number' && r >= 2 && r <= last && Math.floor(r) === r) ? r : 0;
  } catch (e) { return 0; }
}
function _bcRowIdxSave_(rows, last) {
  if (!_bcRowIdxOn_()) return;
  try {
    const m = {};
    for (let i = 0; i < rows.length; i++) {
      const b = String(rows[i][0]), inv = String(rows[i][1]);
      if (!Object.prototype.hasOwnProperty.call(m, b)) m[b] = {};
      if (Object.prototype.hasOwnProperty.call(m[b], inv)) m[b][inv] = 0; // 같은 조합이 또 있음 → 이 조합은 지름길 쓰지 않음
      else m[b][inv] = i + 2;
    }
    const txt = JSON.stringify({ n: last, m: m });
    const c = CacheService.getScriptCache();
    if (txt.length > 90000) { c.remove(BC_ROWIDX_KEY_); return; }
    c.put(BC_ROWIDX_KEY_, txt, 21600);
  } catch (e) { _bcRowIdxClear_(); /* 못 넣었으면 옛 목록도 지움 — 다음에 다시 전체 찾기 */ }
}

/* ===================== ★ v70 [B] Firestore 패킹 상태 문서 캐시 목록 =====================
 * 값: { '배치_인보이스': { d: 문서, n: 실패 횟수 } } — 문서마다 마지막 상태 1개(Firestore 문서도 같은 이름으로 덮어쓰므로 결과 같음).
 * _pkqPush_ 는 반드시 공용 잠금(DocumentLock) 안에서 부름(읽고-고쳐-쓰는 사이에 다른 저장이 끼지 않게). 꺼내는 쪽(FirestoreSync _pkqDrain_)도 같은 잠금.
 * false 를 돌려주면 부르는 쪽이 예전처럼 시트 대기열(queueFirestoreWrite_)에 넣음. 그때는 같은 문서의 옛 상태를 목록에서 지움(나중에 옛 상태가 덮어쓰지 않게). */
var PKQ_KEY_ = 'pkQ_v1';
var PKQ_MAX_ = 300;
function _pkqOn_() {
  if (typeof _pkqDrain_ !== 'function') return false; // FirestoreSync 가 꺼내는 기능이 없는 버전이면 예전 방식
  try { return PropertiesService.getScriptProperties().getProperty('PKQ_OFF') !== '1'; } catch (e) { return false; }
}
function _pkqPush_(doc) {
  if (!doc || !doc.batchId || !doc.invoice) return false;
  const id = String(doc.batchId) + '_' + String(doc.invoice);
  let c = null, m = null;
  try {
    c = CacheService.getScriptCache();
    const raw = c.get(PKQ_KEY_);
    m = raw ? JSON.parse(raw) : {};
    if (!m || typeof m !== 'object' || Array.isArray(m)) m = null;
  } catch (e) { m = null; }
  const on = _pkqOn_();
  if (on && m) {
    try {
      m[id] = { d: doc, n: 0 };
      const txt = JSON.stringify(m);
      if (Object.keys(m).length <= PKQ_MAX_ && txt.length <= 90000) { c.put(PKQ_KEY_, txt, 21600); return true; }
      delete m[id];
    } catch (e2) { try { delete m[id]; } catch (e3) { /* 무시 */ } }
  }
  // 시트 대기열로 감 → 목록에 남은 같은 문서의 옛 상태는 지움(시트 쪽 새 상태를 나중에 덮어쓰지 않게)
  try { if (c && m && Object.prototype.hasOwnProperty.call(m, id)) { delete m[id]; c.put(PKQ_KEY_, JSON.stringify(m), 21600); } } catch (e4) { /* 무시 — 기록용 문서라 화면 영향 없음 */ }
  return false;
}

// ★ v30 — 배치 사본 표시는 잠금이 풀린 뒤 한 번(원래 내용은 setPackingMoved_bsCore_)
function setPackingMoved(data) {
  // ★ 2026-11-05 v37 — 측정만(동작 동일): 완료 버튼 저장이 30초 가까이 걸리는 원인 찾기. 3초 넘으면 구간별 시간을 기록 → showPackingMovedTiming
  __PM_T_ = { t0: Date.now(), seg: [] };
  let r;
  try { r = _bsPW_(function () { return setPackingMoved_bsCore_(data); }); }
  finally { try { _pmTimingFlush_(data, r); } catch (eT) { /* 측정 실패는 무시 */ } __PM_T_ = null; }
  return r;
}
var __PM_T_ = null;
// ★ v40 — 완료 버튼(setPackingMoved)에서 검수 결과를 저장할 때, 영업 상세조회 사본(salesInvDetail_) 계산을 응답 '뒤'로 넘기는 목록.
//   화면(batch·board 새 버전)이 mirrorLater:1 을 보낸 요청에서만 [] 로 켜짐 → saveInspection(Code.gs)이 사본을 직접 만들지 않고
//   '다시 만들 것' 표시만 한 뒤 여기에 인보이스를 담음 → 응답의 mirrorInv 로 화면에 알려줌 → 화면이 곧바로 syncInvoiceMirror(빠른 방식) 요청.
//   요청이 실패해도 1분 주기 동기화가 표시된 것을 다시 채움. 예전 화면(mirrorLater 없음)·다른 경로는 예전과 100% 동일.
//   비상 시 스크립트 속성 INSP_ML_OFF=1 → 예전 방식(저장 안에서 바로 사본 계산).
var __INSP_ML_ = null;
// ★ 2026-11-10 v41 속도 — _syncInspCore_ 가 Jobs 에서 이 인보이스가 '정확히 1줄'임을 방금 확인했을 때만 그 줄 번호를 saveInspection(Code.gs)에 알려줌.
//   saveInspection 은 그 칸을 1칸만 다시 읽어 맞으면 인보이스 열 전체를 또 읽지 않음(s.find 약 2초 절약). 호출이 끝나면 항상 비움.
var __INSP_ROW_HINT_ = null;
// ★ v67 — syncBatchJobsDone 의 '늦게 등록된 오더 검수 채우기'에서만 {} 로 켬 → _syncInspCore_ 가 마지막 정상 스캔의 작업자·시각을 담아 저장에 씀. 끝나면 항상 null.
var __INSP_LATE_ = null;
const INSP_FILL_MAX_ = 1;         // 한 번 조회에 실제 검수 계산 최대 건수
const INSP_FILL_DELAY_MS_ = 90000; // 대기 목록에 넣은 뒤 이만큼 지나야 확인(스캔 경로가 먼저 쓸 시간)
function _inspFillOn_() {
  try { return PropertiesService.getScriptProperties().getProperty('INSP_FILL_OFF') !== '1'; } catch (e) { return false; }
}
// ★ v67 — 스캔 줄의 시각(Date 또는 'yyyy-MM-dd HH:mm:ss' 글자) → 밀리초(모르면 NaN)
function _inspRowMs_(t) {
  if (t instanceof Date) return t.getTime();
  const str = String(t || '').trim();
  if (/^\d{4}-\d{2}-\d{2} \d{1,2}:\d{2}:\d{2}$/.test(str)) {
    try { return Utilities.parseDate(str, batchTz_(), 'yyyy-MM-dd H:mm:ss').getTime(); } catch (e) { return NaN; }
  }
  return NaN;
}
function _inspMlOn_() {
  try { return PropertiesService.getScriptProperties().getProperty('INSP_ML_OFF') !== '1'; } catch (e) { return false; }
}
function _pmMark_(k) { try { if (__PM_T_) __PM_T_.seg.push(k + '=' + (Math.round((Date.now() - __PM_T_.t0) / 100) / 10)); } catch (e) { /* 무시 */ } }
function _pmTimingFlush_(data, r) {
  if (!__PM_T_) return;
  const total = Date.now() - __PM_T_.t0;
  if (total < 3000) return;
  const line = batchNow_() + ' ' + String(data && data.stage || '') + ' ' + String(data && data.invoice || '') + ' total=' + (Math.round(total / 100) / 10) + 's' +
    (r && r.ok === false ? ' FAIL(' + String(r.error || '').slice(0, 30) + ')' : '') + ' | ' + __PM_T_.seg.join(' ');
  const pr = PropertiesService.getScriptProperties();
  const arr = String(pr.getProperty('pmTiming') || '').split('\n').filter(Boolean);
  arr.push(line);
  let keep = arr.slice(-40), txt = keep.join('\n');
  while (txt.length > 8500 && keep.length > 1) { keep = keep.slice(1); txt = keep.join('\n'); }
  pr.setProperty('pmTiming', txt);
}
/* 편집기에서 ▶ 실행: 완료 버튼 저장(setPackingMoved) 중 3초 넘은 것의 구간별 누적 시각(초) */
function showPackingMovedTiming() {
  const v = String(PropertiesService.getScriptProperties().getProperty('pmTiming') || '(아직 3초 넘은 기록 없음)');
  const t = '=== 완료 버튼 저장(setPackingMoved) 3초 넘은 실행 — 구간 끝난 시각(초, 누적) ===\n' +
    'lock=저장 순서 기다림 끝 · read=고객사 행 찾기 · pv=2차 검증 상태 재계산(verified 만) · write=칸 쓰기 · bump=버전 표시 · unlock=잠금 해제 · insp=Jobs 검수 결과 쓰기 · queue=Firestore 대기열 · end=끝\n' +
    '(v38) insp 안: i.pre=미완료 사전확인 · i.bc=고객사 정보 · i.iss=이슈 · i.items=상품줄 · i.scan=스캔 합산 · i.find=Jobs 인보이스 줄 찾기 · i.cur=Jobs 현재 값 · i.save=검수 결과 저장 끝\n' +
    '(v39) i.skip=같은 결과라 계산 건너뜀(이슈 변화 없음 + Jobs 값 동일)\n' +
    '(v40) i.save 안: s.find=Jobs 줄 찾기 · s.write=칸 쓰기 · s.bump=버전 표시 · s.mirror=영업 상세 사본 바로 계산 · s.mirrorL=사본은 응답 뒤로(화면이 바로 요청)\n' +
    '(v70) read(hit)=줄 번호 지름길로 찾음(1줄만 읽음) · pkq=Firestore 문서를 캐시 목록에 담음(시트 대기열 없음) · pkq(no)=못 담아 queue(시트)로\n' + v;
  Logger.log(t);
  return t;
}
function setPackingMoved_bsCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  // ★ 2026-08-18 신규 — 15초→25초로 상향. TV 현황판에서 여러 슬롯을 짧은 시간에
  //   연달아 눌러(배치 막바지에 32개가 한꺼번에 완료되는 경우 자주 발생) 이
  //   함수 호출이 몰리면, 하나의 문서 락을 놓고 줄을 서다가 뒤쪽 순번은 15초
  //   안에 락을 못 잡고 예외로 실패했음. 클라이언트(board.html)가 "저장 실패
  //   확정" 판정을 내리기까지 기다려주는 시간이 30초(PENDING_PACK_MAX_MS)라,
  //   서버도 그 안에서 최대한 순서를 기다려 실제로 저장에 성공할 기회를 늘림.
  // ★ 2026-10-28 — 25초→15초. board.html 은 20초 안에 응답이 없으면 포기하고 화면을 핑크로 되돌리는데, 서버가 25초까지 기다리면
  //   화면이 포기한 '뒤에' 서버가 파랑으로 저장하는 어긋남(핑크로 튕겼다가 나중에 파랑)이 생김. 15초 안에 못 잡으면 서버가 먼저 'server_busy' 로 알려 재시도하게 함.
  lock.waitLock(15000);
  _pmMark_('lock');
  let result;
  let syncArgs = null; // ★ 2026-09-03 — 락 밖에서 처리(logScan과 동일한 이유)
  let mirrorInvoice = null; // ★ 세션A 신규 — 락 밖에서 상세조회 미러 갱신하기 위해 스코프 확장
  let packingDocForFirestore = null; // ★ 세션C 신규 — 락 밖에서 Firestore 이중쓰기하기 위해 스코프 확장
  let _alreadyVerified = false, _alreadyAt = ''; // ★ 2026-11-17 v48
  let _pkqQueued = false; // ★ v70 [B] 캐시 목록에 담았는지
  try {
    const batchId = data.batchId, invoice = data.invoice;
    mirrorInvoice = invoice;
    if (!batchId || !invoice) return { ok: false, error: 'batchId, invoice required' };

    // 신형(stage) / 구형(moved) 호출 모두 지원
    let stage;
    if (data.stage !== undefined && data.stage !== null && data.stage !== '') {
      stage = String(data.stage);
      if (stage !== 'none' && stage !== 'moved' && stage !== 'taken' && stage !== 'verified') {
        return { ok: false, error: 'stage must be none|moved|taken|verified' };
      }
    } else {
      stage = data.moved ? 'moved' : 'none';
    }

    const bc = bcustSheetSafe_();
    const last = bc.getLastRow();
    if (last < 2) return { ok: false, error: '해당 고객사 행을 찾지 못했습니다' };
    // ★ v70 [A] 줄 번호 지름길 — 목록의 마지막 줄 번호가 지금과 같을 때만, 그 한 줄(A~M)을 읽어 배치·인보이스가 맞으면 사용.
    //   아니면 예전과 똑같이 A·B 열 전체를 읽어 찾고, 읽은 김에 목록을 다시 만듦.
    let _hitRow = 0, _hitKlm = null;
    const _hint = _bcRowHint_(batchId, invoice, last);
    if (_hint) {
      try {
        const _hv = bc.getRange(_hint, 1, 1, 13).getValues()[0];
        if (String(_hv[0]) === String(batchId) && String(_hv[1]) === String(invoice)) { _hitRow = _hint; _hitKlm = [_hv[10], _hv[11], _hv[12]]; }
      } catch (eHint) { _hitRow = 0; _hitKlm = null; }
    }
    const rows = _hitRow ? [] : bc.getRange(2, 1, last - 1, 2).getValues();
    if (!_hitRow) _bcRowIdxSave_(rows, last);
    _pmMark_(_hitRow ? 'read(hit)' : 'read');
    let found = false;
    const _scanN = _hitRow ? 1 : rows.length;
    for (let i = 0; i < _scanN; i++) {
      if (!_hitRow) {
        if (String(rows[i][0]) !== String(batchId)) continue;
        if (String(rows[i][1]) !== String(invoice)) continue;
      }
      const row = _hitRow || (i + 2);
      // ★ 2026-10-28 속도 — K:M(이동/가져감/검증 시각)을 1번 읽고 1~2번만 씀. 예전엔 읽기·쓰기 5~6번(셀마다 개별 호출)을 락을 쥔 채 해서 슬롯을 연달아 누르면 줄이 길어졌음.
      //   저장되는 값·의미는 예전과 동일(핑크=K / 파랑=L / 주황=M, 되돌리면 뒤 단계 초기화).
      //   ★ v70 — 지름길로 찾았으면 방금 읽은 그 줄의 K:M 을 그대로 씀(같은 칸 같은 값)
      const _klm = _hitRow ? _hitKlm : bc.getRange(row, 11, 1, 3).getValues()[0];
      const _K = _klm[0], _L = _klm[1];
      const _nowS = batchNow_();
      let _kOut = String(_K || ''), _lOut = String(_L || ''), _mOut = String(_klm[2] || '');
      if (stage === 'none') {
        bc.getRange(row, 11, 1, 3).setValues([['', '', '']]);
        _kOut = ''; _lOut = ''; _mOut = '';
      } else if (stage === 'moved') {
        // 핑크: "이동 필요"로 처음 켠 시각을 보존 (파랑/주황에서 되돌아와도 원래 시각 유지)
        if (!_K) { bc.getRange(row, 11, 1, 3).setValues([[_nowS, '', '']]); _kOut = _nowS; }
        else { bc.getRange(row, 12, 1, 2).setValues([['', '']]); }
        _lOut = ''; _mOut = '';
      } else if (stage === 'taken' && batchId === STANDALONE_BATCH_ID && (String(_L == null ? '' : _L).trim() !== '' || String(_klm[2] == null ? '' : _klm[2]).trim() !== '') && _ssTakenGuardOn_()) {
        // ★ v71 — 단독 오더 1차 완료를 이미 끝난 오더에 또 보냄: 아무것도 쓰지 않음(1차 시각 덮어쓰기·2차 완료 지우기 방지)
        const _v2 = String(_klm[2] == null ? '' : _klm[2]).trim() !== '';
        _pmMark_('done(skip)');
        const _rDone = { ok: true, stage: _v2 ? 'verified' : 'taken', moved: true, alreadyDone: true, doneStage: _v2 ? 2 : 1, doneAt: _soAt_(_v2 ? _klm[2] : _L) };
        if (data.mirrorLater) _rDone.mirrorInv = [String(invoice)]; // 화면이 응답을 놓쳐 다시 보낸 경우에도 상세 사본 갱신 요청이 나가게(v70 과 같은 취지)
        return _rDone;
      } else if (stage === 'taken') {
        // ★ 파랑 — "패킹존으로 물리적으로 가져갔다"는 뜻. 검증 여부와 무관하게 클릭 한 번에 즉시 전환(원래 설계 그대로).
        //   여기로 다시 들어오면(주황에서 되돌아오는 경우 포함) 검증(M)은 초기화.
        if (!_K) { bc.getRange(row, 11, 1, 3).setValues([[_nowS, _nowS, '']]); _kOut = _nowS; }
        else { bc.getRange(row, 12, 1, 2).setValues([[_nowS, '']]); }
        _lOut = _nowS; _mOut = '';
        // 단독 오더 1차 검수 동기화(총량피킹은 이미 Scan & Sort 에서 처리되므로 안 탐) — round=1 기록만.
        if (batchId === STANDALONE_BATCH_ID) {
          syncArgs = [batchId, invoice, data.worker || '', 1];
        }
      } else if (String(_klm[2] == null ? '' : _klm[2]).trim() !== '') {
        // ★ 2026-11-17 v48 — 이미 2차 검증완료(M 칸에 시각 있음)인 오더를 또 확정(다른 PC·옛 화면·두 번 누름):
        //   처음 검증 시각을 지우지 않고 그대로 둠(예전엔 지금 시각으로 덮어씀). 응답은 성공 + alreadyVerified → 화면은 예전처럼 슬립 자동 인쇄.
        //   아래 공통 처리(사본·버전·미러 표시)는 그대로 거침 — 혹시 화면 쪽 값이 옛것이었다면 이번에 다시 새로 고쳐지게.
        _alreadyVerified = true;
        const _m0 = _klm[2];
        _alreadyAt = (Object.prototype.toString.call(_m0) === '[object Date]') ? fmtDate_(_m0, batchTz_(), 'yyyy-MM-dd HH:mm:ss') : String(_m0);
        _mOut = _alreadyAt;
        if (batchId === STANDALONE_BATCH_ID) {
          syncArgs = [batchId, invoice, data.worker || '', 2]; // 예전과 같은 Jobs 검수 동기화(같은 값 — 결과 동일)
        }
      } else { // 'verified' — 최종 2차 검증완료(주황). 반드시 파랑(물리적 이동)부터.
        // ★ 2026-10-23 — 단독 오더는 sales.html 디멘션 저장/수동 표시로 "Moved to Packing"이 된 경우 L(파랑)이 비어 있을 수 있음 → 같은 기준이면 통과.
        if (!_L && !_movedBySalesSignals_(invoice)) {
          return { ok: false, error: '먼저 패킹존 이동(파랑) 표시부터 완료해주세요' };
        }
        if (!data.force) {
          const pv = getPackScanState(batchId, invoice);
          _pmMark_('pv');
          if (!pv.ok || !pv.complete) {
            return {
              ok: false,
              error: '2차 검증이 완료되지 않았습니다' + (pv.ok ? ` (${pv.totalPacked}/${pv.totalReq}pcs)` : ''),
              needsVerification: true,
            };
          }
        }
        _mOut = batchNow_();
        bc.getRange(row, 13).setValue(_mOut);
        // 단독오더: 04에서 놓친 Jobs.Inspection 동기화를 이 시점에 한 번 더(round=2 기록만).
        if (batchId === STANDALONE_BATCH_ID) {
          syncArgs = [batchId, invoice, data.worker || '', 2];
        }
      }
      found = true;
      // 방금 쓴 K/L/M 값 그대로 Firestore 이중쓰기용 문서를 준비(감사기록 정확성 — 추측으로 채우지 않음)
      packingDocForFirestore = {
        batchId: batchId, invoice: invoice, stage: stage,
        movedAt: _kOut, takenAt: _lOut, verifiedAt: _mOut,
        updatedBy: data.worker || '', updatedAt: batchNow_(),
      };
      break;
    }
    if (!found) return { ok: false, error: '해당 고객사 행을 찾지 못했습니다' };
    _pmMark_('write');

    _bsD_('bc', batchId); // ★ v30 — 배치 사본: 패킹존 이동 칸 바뀜 / ★ v46 — bumpVersion_ 보다 먼저(그쪽이 오류로 끝나도 사본·열린 배치 검수 집계 번호는 반드시 바뀌게)
    bumpVersionKeepRowIdx_();
    bumpBatchVer_(batchId); // ★ v28 — 패킹존 이동(핑크·파랑·주황) 변경 → TV 슬롯 색이 다음 동기화에 바로
    _markInvMirrorDirty_(invoice); // ★ 2026-10-28 — 인보이스 상세 미러 재계산은 응답 뒤 1분 주기 동기화가 처리(캐시는 즉시 무효화). 락 안에서 표시만(캐시 1회, 가벼움).
    result = { ok: true, stage: stage, moved: stage !== 'none' };
    if (_alreadyVerified) { result.alreadyVerified = true; result.verifiedAt = _alreadyAt; } // ★ v48
    _pmMark_('bump');
    // ★ v70 [B] Firestore 패킹 상태 문서는 캐시 목록에(잠금 안 — 다른 저장과 목록을 덮어쓰지 않게). 못 담으면 아래에서 예전처럼 시트 대기열.
    if (packingDocForFirestore) { _pkqQueued = _pkqPush_(packingDocForFirestore); _pmMark_(_pkqQueued ? 'pkq' : 'pkq(no)'); }
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
    _pmMark_('unlock');
  }
  // ★ 2026-09-03 긴급 성능수정 — logScan과 동일한 이유. syncInspectionFromPicking_은
  //   여러 시트를 통째로 다시 읽는 무거운 함수라 락 밖으로 옮김. TV 현황판에서
  //   슬롯 여러 개가 짧은 시간에 연달아 눌리는 상황(배치 막바지)에 특히 효과가 큼.
  if (syncArgs) {
    // ★ v40 — 새 화면이 요청했을 때만 사본 계산을 응답 뒤로(위 __INSP_ML_ 설명)
    const _ml = (data && data.mirrorLater && result && result.ok && _inspMlOn_()) ? [] : null;
    __INSP_ML_ = _ml;
    try { syncInspectionFromPicking_(syncArgs[0], syncArgs[1], syncArgs[2], false, syncArgs[3]); } catch (eSync) { /* 무시 — 최종 확정 자체는 이미 성공했으므로 */ }
    finally { __INSP_ML_ = null; }
    // 검토 반영 — 이 인보이스는 (저장이 없었어도) 항상 넣음: 화면이 응답을 놓쳐 다시 보낸 요청(이때는 보통 저장할 것이 없음)에서도
    //   사본 갱신 요청이 나가게. 저장된 분할 줄(_1, _2 …)은 그 뒤에.
    if (_ml && result && result.ok) {
      const _seen = {};
      result.mirrorInv = [String(syncArgs[1] || '')].concat(_ml).map(function (x) { return String(x || '').trim(); }).filter(function (x) { if (!x || _seen[x]) return false; _seen[x] = 1; return true; }).slice(0, 10);
    }
    _pmMark_('insp');
  }
  // ★ 세션A 신규 — 예전엔 이 함수가 salesInvDetail 캐시/미러를 전혀 안
  //   건드렸음(신규 발견 버그). 패킹존 이동 상태를 바꾸면 상세조회 결과의
  //   movedToPacking/packStage 필드가 최대 30초간 예전 값으로 보일 수 있었던
  //   잠복 버그를 여기서 같이 고침. syncInspectionFromPicking_과 마찬가지로
  //   락 밖에서, 원래 저장이 끝난 뒤에 best-effort로 처리.
  // ★ 2026-10-28 근본 수정(현장: 31·32번 파랑 → 핑크로 튕김, 20초 초과) — 예전엔 여기서 응답 전에 (a) 인보이스 상세 재계산+Firestore 인증/쓰기,
  //   (b) 패킹상태 문서 Firestore 인증/쓰기를 직접 했음 → 락 대기와 무관하게 응답이 수 초~20초 이상 걸려 화면이 먼저 포기했음.
  //   이제 (a)는 위에서 '더러움 표시'만 하고 1분 주기 동기화(syncSalesMirrors)가 처리, (b)는 FirestoreQueue 에 가볍게 한 줄만 남김. 결과·기록은 동일.
  // ★ 세션C 신규 — "①번 이중쓰기" 패턴을 setPackingMoved에도 동일하게 적용.
  //   구글시트(진짜 데이터)에는 이미 성공적으로 쓴 뒤이므로, 여기서 실패해도
  //   패킹존 이동 처리 결과 자체엔 전혀 영향이 없음(완전한 best-effort).
  if (packingDocForFirestore && result && result.ok && !_pkqQueued) { // ★ v70 — 캐시 목록에 담았으면 시트 대기열은 건너뜀
    try { queueFirestoreWrite_('packing', packingDocForFirestore); } catch (eFs) { /* 무시 — Firestore 이중쓰기는 best-effort */ }
    _pmMark_('queue');
  }
  _pmMark_('end');
  return result;
}

/* ===================== ③c logPackScan / undoPackScan / getPackScanState (★ 2026-08-24 신규) =====================
 * ★★★ 오출고 방지 — 패킹 검증 스캔 ★★★
 *
 * 배경: 분류·검수(ScanLog)는 여러 고객사에게 물건을 나누는 과정이라 사람 실수나
 * 슬롯 간 혼입이 발생할 수 있음. 지금까지는 검수가 끝나면(핑크) 패킹 작업자가
 * 그 내용을 100% 믿고 바로 팔레타이징/박스패킹 → 출고했음. 이 함수들은 패킹존에서
 * "검수에서 넘어온 물건이 실제로 이 고객사 것이 맞는지"를 바코드로 한 번 더
 * 확인하는 마지막 관문. ScanLog와는 완전히 분리된 PackScanLog에 기록되므로
 * 검수 기록을 전혀 건드리지 않음(감사 추적 목적상 절대 섞으면 안 됨).
 *
 * 매칭 기준: SKU가 아니라 "바코드" 단위. 패킹 작업자는 SKU를 모르고 바코드만
 * 스캔하기 때문 — 같은 바코드가 그 인보이스 안에서 여러 줄(SKU)에 걸쳐 있으면
 * 합산해서 하나의 풀로 취급함(현장에서 바코드로만 구분 가능하므로 불가피한 단순화).
 * ================================================================================ */

/* logPackScan — 스캔 1번마다 호출. 이 인보이스가 필요로 하는 바코드인지,
 * 아예 다른 고객사 것인지(오배송 위험)를 즉시 판정.
 * ★ 2026-08-24 재설계(매니저 승인) — "스캔 1번 = 그 상품 전체 수량 채우기"로
 *   변경. 예전엔 스캔할 때마다 1개씩만 채워져서(qty:1), SKU 하나에 50개가
 *   있으면 50번을 스캔해야 했음. 이제 바코드를 한 번 스캔하면 그 줄(SKU)에
 *   남아있는 필요수량 전체가 한 번에 채워짐 — 실제 물류 현장 표준 방식
 *   그대로(바코드=신원 확인 담당, 수량=작업자 육안 확인 담당). 수량은 더
 *   이상 클라이언트가 지정하지 않고 서버가 "남은 만큼 전부"로 직접 계산함
 *   (data.qty는 이제 안 씀 — 혹시 옛 클라이언트가 보내도 무시됨).
 * 반환: { ok, result: 'pass'|'wrong'|'over', filled(이번 스캔으로 채워진 양),
 *         packed(누적), required, ownerInvoices(wrong일 때만) } */
/* ===================== getInvoiceBatchItemsCached_ / getInvoiceIssueQtyCached_ (★ 2026-09-01 신규) =====================
 * ★★★ "스캔했는데 15~20초씩 걸린다"는 현장 지적의 핵심 원인 수정 ★★★
 *
 * [원인] logPackScan은 스캔 1번마다 BatchItems 시트 전체(총량+단독 오더를
 * 통틀어 지금까지 만들어진 모든 배치의 상품줄 — 아카이브가 실제로 한 번도
 * 안 돌았다면 수만 행에 달할 수 있음)를 처음부터 끝까지 읽어서 이 인보이스에
 * 해당하는 줄만 걸러내고 있었음. IssueLog도 마찬가지로 매번 전체를 읽었음.
 * 스캔 1번마다 이 무거운 전체 시트 읽기를 반복하니, 연속으로 여러 개 스캔하면
 * 그 지연이 그대로 누적됨.
 *
 * [해결] 같은 인보이스를 계속 스캔하는 동안은 "이 인보이스가 필요로 하는
 * 상품줄"과 "이 인보이스의 이슈 수량"이 거의 안 바뀜(스캔 자체는 PackScanLog에만
 * 기록되고 이 두 시트엔 영향 없음) — 그래서 짧게(20초) 캐싱해서, 같은 인보이스를
 * 연속으로 스캔할 때는 두 번째 스캔부터 이 무거운 전체 시트 읽기를 건너뛰고
 * 캐시를 바로 씀. 실제로 상품 구성이 바뀌는 경우(재업로드 등)는 극히 드물고,
 * 20초면 충분히 짧아서 안전함(이 앱 다른 곳에서도 6~20초 캐시를 이미 광범위하게
 * 씀 — 같은 원칙). "이미 스캔된 수량"(PackScanLog)은 스캔마다 반드시 바뀌므로
 * 절대 캐싱하지 않고 항상 최신으로 읽음(정확성이 속도보다 우선).
 * ================================================================================ */
function getInvoiceBatchItemsCached_(batchId, invoice) {
  const cache = CacheService.getScriptCache();
  // ★ 2026-11-10 v41 속도(완료 버튼 i.items 2~3초) — 상품줄(필요수량)은 배치를 만든 뒤 거의 안 바뀌는데 30초만 기억해서
  //   완료 버튼을 누를 땐 대부분 다시 읽었음. 배치 사본 'bi' 바뀜 표시(버전)를 같이 저장하고 10분 기억:
  //   꺼낼 때 지금 버전과 같을 때만 사용 — 상품줄·스캔·이슈가 바뀌면(clearInvoiceCache_ 등이 버전을 올림) 자동으로 새로 읽음 → 사본과 같은 최신성.
  //   인보이스당 키 1개(버전이 바뀌면 같은 키를 덮어씀 → 캐시 항목이 늘지 않음).
  //   버전을 못 믿는 경우(사본 꺼짐·캐시 장애 = '' 또는 'x')는 예전 그대로(30초, 예전 키).
  const _biSig = (typeof _inspSigOf_ === 'function') ? _inspSigOf_('bi', batchId) : '';
  const cacheKey = _biSig ? ('biLines_v2_' + batchId + '_' + invoice) : ('biLines_v1_' + batchId + '_' + invoice);
  const cached = _cacheGetChunked_(cache, cacheKey); // ★ 2026-09-25 신규 — 95000자류 가드 버그 일괄 수정(청크 캐시)
  if (cached) {
    try {
      const o = JSON.parse(cached);
      if (!_biSig) return o;                                    // 예전 방식(30초)
      if (o && o.s === _biSig && Array.isArray(o.l)) return o.l; // 버전 같음 → 그대로
    } catch (e) { /* 캐시 파싱 실패 시 새로 조회 */ }
  }
  const lines = [];
  // ★ v33 (2026-11-02 속도) — 배치 사본(BatchSnap)에서 이 배치 줄만 읽음(꺼져 있으면 예전처럼 시트 전체 — 결과 동일). 측정: 캐시 없을 때 2.6~2.7초
  _bsR_('bi', batchId, 7).forEach(r => {
    if (String(r[0]) !== String(batchId)) return;
    if (String(r[1]) !== String(invoice)) return;
    lines.push({ sku: String(r[2]), name: String(r[3]), barcode: String(r[4]), reqQty: Number(r[5]) || 0 });
  });
  try {
    const payload = JSON.stringify(_biSig ? { s: _biSig, l: lines } : lines);
    _cachePutChunked_(cache, cacheKey, payload, _biSig ? 600 : 30); // ★ v41 — 버전 확인 방식이면 10분(v39 이슈 기억과 같은 상한)
  } catch (e) { /* 캐시 저장 실패해도 계산 결과는 그대로 반환 */ }
  return lines;
}
function getInvoiceIssueQtyCached_(batchId, invoice) {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'ilIssues_v1_' + batchId + '_' + invoice;
  const cached = _cacheGetChunked_(cache, cacheKey); // ★ 2026-09-25 신규 — 95000자류 가드 버그 일괄 수정(청크 캐시)
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* 캐시 파싱 실패 시 새로 조회 */ }
  }
  const issues = []; // { barcode, qty, reason } — ★ 2026-09-01: reason 추가(syncInspectionFromPicking_도 재사용)
  // ★ v33 — 배치 사본에서 이 배치 줄만(꺼져 있으면 예전처럼 시트 전체 — 결과 동일)
  _bsR_('il', batchId, 13).forEach(r => {
    if (String(r[0]) !== String(batchId)) return;
    if (String(r[7]) !== String(invoice)) return;
    if (r[12] === 'undone') return;
    issues.push({ barcode: String(r[4]), qty: Number(r[10]) || 0, reason: r[9] || 'ETC' });
  });
  try {
    const payload = JSON.stringify(issues);
    _cachePutChunked_(cache, cacheKey, payload, 30); // ★ 2026-09-25 신규 — 95000자류 가드 제거(청크 캐시)
  } catch (e) { /* 캐시 저장 실패해도 계산 결과는 그대로 반환 */ }
  return issues;
}
// ★ 이 인보이스에 새 스캔·이슈가 기록된 즉시 캐시를 지워서, 20초를 기다리지
//   않고도 다음 조회부터 바로 최신 값을 쓰게 함(속도 이득은 유지하면서 오래된
//   값을 보여줄 위험은 없앰).
function clearInvoiceCache_(batchId, invoice) {
  // ★ v33 — 두 캐시가 배치 사본(BatchSnap)에서 읽으므로 사본 바뀜 표시를 '먼저'(캐시를 지운 사이 옛 사본으로 다시 채워지지 않게). 꺼져 있으면 아무것도 안 함
  try { if (typeof bsBump_ === 'function' && batchId) bsBump_(['bi', 'il'], batchId); } catch (eBs) { /* 무시 — 최대 10분 안에 다시 맞춰짐 */ }
  try {
    const cache = CacheService.getScriptCache();
    // ★ 2026-09-25 수정 — 청크 캐시로 바뀌면서 무효화 대상도 메타 키로 변경(_cacheGetChunked_ 참고)
    cache.remove('biLines_v1_' + batchId + '_' + invoice + '_meta');
    cache.remove('biLines_v2_' + batchId + '_' + invoice + '_meta'); // ★ v41 — 버전 확인으로도 걸러지지만 같이 지움(이중 안전)
    cache.remove('ilIssues_v1_' + batchId + '_' + invoice + '_meta');
  } catch (e) { /* 무시 */ }
  // ★ 2026-10-29 v24 — Firestore 방식이면 그 인보이스 문서의 필요수량·이슈를 다음 읽기 때 새로 가져오게 표시(시트 방식이면 아무것도 안 함)
  try { if (typeof ssIsFs_ === 'function' && ssAnyFs_()) ssMarkInvoiceStale_(batchId, invoice); } catch (eSs) { /* 무시 */ }
  bumpBatchVer_(batchId); // ★ v28 — 필요수량·이슈 변경(캐시를 다 비운 '뒤에' 번호 변경)
}

/* ===================== getPackScanRowsCached_ / invalidatePackScanCache_ (★ 2026-09-25 신규) =====================
 * ★★★ "인보이스를 선택하면 데이터 불러오는 시간이 오래 걸린다"는 현장 지적의 핵심 원인 수정 ★★★
 *
 * [원인] PackScanLog는 이 시스템이 생긴 이래 있었던 모든 배치·모든 인보이스의
 * 스캔 시도(성공/오배송/초과/취소 전부 포함)가 한 줄씩 계속 쌓이기만 하고 한
 * 번도 정리(아카이브)된 적이 없는 시트임. 그런데 1차/2차 검수 화면에서 인보이스를
 * 하나 고를 때마다 실행되는 getPackScanState()는 물론, 스캔 1번(logPackScan),
 * 박스/팔렛 수정(updatePackScanBoxPallet), 분할(splitScannedItemBox), 박스·팔렛
 * 일괄이동(moveBoxOrPallet), 관리자 강제확정(forceCompletePackScan)까지 — 전부
 * 이 시트 전체를 처음부터 끝까지 getValues()로 읽은 다음에야 그 배치·인보이스에
 * 해당하는 줄만 걸러내고 있었음. 시트가 커질수록(=이 창고가 오래 쓸수록) 인보이스
 * 하나 선택하는 것조차 계속 더 느려지는 구조였던 것.
 *
 * [해결] getInvoiceBatchItemsCached_/getInvoiceIssueQtyCached_와 완전히 동일한
 * 원칙(청크 캐시 + 짧은 TTL + 값이 바뀌는 즉시 무효화)을 PackScanLog에도 적용.
 * 다만 이 시트는 한 인보이스가 아니라 "이 배치 전체"를 배치ID 하나로 캐싱함 —
 * 같은 배치 안에서 인보이스를 이것저것 옮겨다니며 볼 때(실제 작업 패턴) 매번
 * 새로 안 읽고 캐시를 재사용하기 위함. 이 배치에 새 스캔·취소·수정이 생기는
 * 즉시(6곳의 쓰기 지점 전부) invalidatePackScanCache_로 캐시를 비워서, 다음
 * 조회부터는 바로 최신 값이 반영됨 — 정확성은 그대로 유지하면서, 스캔 없이
 * 인보이스만 이동/재조회할 때는 시트를 다시 읽지 않아 훨씬 빨라짐. */
function getPackScanRowsCached_(batchId) {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'pkScanRows_v1_' + batchId;
  const cached = _cacheGetChunked_(cache, cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* 캐시 파싱 실패 시 새로 조회 */ }
  }
  const pl = packscanSheetSafe_();
  const plLast = pl.getLastRow();
  const rows = [];
  if (plLast >= 2) {
    // ★ 2026-11-11 v42 속도 — 1분 동기화가 열린 배치마다(4개) PackScanLog 전체를 따로 읽던 것을, 동기화 한 번에 1번만 읽게(_vals_ 사이클 메모).
    //   동기화 밖(화면 요청 등)에서는 _vals_ 가 예전과 똑같이 바로 읽음 → 결과 동일. 행이 추가되면 키(행 수)가 달라져 새로 읽음.
    _vals_(pl, plLast - 1, 13).forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      // ★ v24 — 시각은 'yyyy-MM-dd HH:mm:ss' 로 통일(시트가 Date 로 돌려주면 String() 이 긴 영어 날짜가 되어 화면 이력 표시·정렬이 깨졌음)
      rows.push([
        r[0], r[1], fmtSheetTs_(r[2]), r[3], String(r[4]), String(r[5]),
        r[6], r[7], r[8], Number(r[9]) || 0, Number(r[10]) || 2,
        String(r[11] || ''), String(r[12] || ''),
      ]);
    });
  }
  try {
    _cachePutChunked_(cache, cacheKey, JSON.stringify(rows), 30);
  } catch (e) { /* 캐시 저장 실패해도 계산 결과는 그대로 반환 */ }
  return rows;
}
function invalidatePackScanCache_(batchId) {
  try { CacheService.getScriptCache().remove('pkScanRows_v1_' + batchId + '_meta'); } catch (e) { /* 무시 */ }
  bumpBatchVer_(batchId); // ★ v28 — 패킹 기록이 바뀜 → 1분 동기화가 이 배치를 다시 계산
}
/* ★ 2026-10-30 v28 — 배치별 "변경 번호". 스캔·이슈·패킹·슬롯 배정 등 이 배치 화면에 보이는 값이 바뀔 때마다 새 값.
 * 1분 동기화(FirestoreSync v8)가 이 번호가 지난번과 같으면 그 배치는 다시 계산하지 않음(최대 2분마다는 안전하게 다시 계산). */
/* ★ v30 — 배치 사본(BatchSnap.gs) 연결. BatchSnap.gs 가 없어도(파일을 빠뜨려도) 예전처럼 시트를 직접 읽고 쓰기는 그대로 — 멈추지 않게 */
function _bsFallbackRows_(kind, n) {
  const sh = kind === 'il' ? issuelogSheet_() : kind === 'bi' ? bitemsSheet_() : bcustSheetSafe_();
  const L = sh.getLastRow();
  return L >= 2 ? _vals_(sh, L - 1, n) : [];
}
function _bsR_(kind, batchId, n) { return (typeof bsSheetRows_ === 'function') ? bsSheetRows_(kind, batchId, n) : _bsFallbackRows_(kind, n); }
function _bsRM_(kind, batchIds, n) { return (typeof bsSheetRowsMulti_ === 'function') ? bsSheetRowsMulti_(kind, batchIds, n) : _bsFallbackRows_(kind, n); }
var __BS_PEND = []; // 이번 실행에서 표시할 [종류, 배치] — 잠금 안에서는 기록만 하고, 함수가 끝난 뒤(잠금 해제 후) _bsFlushPend_ 가 한 번에 표시
function _bsMarkNow_(kind, batchId) { try { if (typeof bsDirty_ === 'function') bsDirty_(kind, batchId); } catch (e) { /* 무시 — 최대 10분 안에 다시 맞춰짐 */ } }
// ★ 시트에 쓴 직후(잠금 안) 바로 '가벼운 표시'(시트 확정 + 버전 변경만) → 그 뒤 어떤 계산도 옛 사본을 쓰지 않음(검토 3차 #1)
//   화면 캐시 비우기(조금 더 무거움)는 함수가 끝난 뒤(잠금 해제 후) _bsFlushPend_ 가 배치마다 한 번.
function _bsD_(kind, batchId) {
  if (!batchId) return;
  try { if (typeof bsBump_ === 'function') bsBump_(kind, batchId); } catch (e) { /* 무시 — 최대 10분 안에 다시 맞춰짐 */ }
  __BS_PEND.push([kind, String(batchId)]);
}
function _bsFlushPend_() {
  const list = __BS_PEND; __BS_PEND = [];
  const seen = {};
  list.forEach(function (x) { if (seen[x[1]]) return; seen[x[1]] = true; try { if (typeof bsAfterWrite_ === 'function') bsAfterWrite_(x[0], x[1]); } catch (e) { /* 무시 */ } });
}
// 쓰기 함수 감싸기: 끝나면(성공·실패·예외 모두) 기록해 둔 표시를 한 번에
function _bsPW_(fn) { try { return fn(); } finally { _bsFlushPend_(); } }
// ★ v70 — 줄 구조를 바꾸는 작업(배치 만들기·단독 오더·삭제·보관·복구·정리)은 모두 여기를 거침 → 시작·끝에 고객사 줄 번호 목록(_bcRowIdxClear_)을 지움
function _bsWA_(kinds, fn, clearIds) { _bcRowIdxClear_(); try { return fn(); } finally { _bcRowIdxClear_(); _bsFlushPend_(); try { if (typeof bsDirtyAll_ === 'function') bsDirtyAll_(kinds, clearIds); } catch (e) { /* 무시 */ } } }
/* ★ 2026-11-25 v59(속도 — TV 배치 사본의 '2차 검수 집계(bcAll)' 5~9초 튐) — _bsWA_ 와 똑같이 동작하되, 끝난 뒤
 *   '완료 배치별 2차 검수 집계'(obVI_v1_<배치> — _obVerifiedInfo_ 가 저장)를 새 BatchCustomers 전체 번호로 옮겨 적어 그대로 쓰게 함.
 *   쓰는 곳: 배치 만들기·단독 오더 추가·삭제(일괄) 4곳뿐 — 이 작업들은 BatchCustomers 에 '새 배치 줄 추가' 또는 '단독 오더(STANDALONE) 줄 추가·삭제'만 하고
 *   다른 배치의 줄 내용은 바꾸지 않음(코드 확인). 그래서 다른 배치의 2차 검수 집계는 그대로 맞음. 예전엔 이 작업마다 완료 배치 전부를 다시 집계(시트 통째 읽기).
 *   안전장치: ① 옮겨 적는 건 '바로 직전 전체 번호(va0)'로 서명된 값만 — 그 사이 다른 원인(사람 손수정·보관 정리 등)으로 번호가 바뀌었으면 va0 가 달라 옮기지 않음
 *            ② 배치별 번호(bsV_bc_<배치>)는 그대로 서명에 남아, 그 배치 자체가 바뀌면 여전히 다시 집계 ③ STANDALONE·이번에 건드린 배치는 옮기지 않음
 *            ④ 무엇이든 실패하면 옮기지 않음 = 예전처럼 다시 집계(느릴 뿐 정확). */
function _bsWAkeepVI_(kinds, fn, clearIds) {
  _bcRowIdxClear_(); // ★ v70 — _bsWA_ 와 같은 이유
  try { return fn(); } finally {
    _bcRowIdxClear_();
    _bsFlushPend_();
    let va0 = null;
    try { va0 = CacheService.getScriptCache().get('bsVA_bc'); } catch (eG) { va0 = null; } // 번호를 바꾸기 '바로 전'에 읽음(사이 틈 최소)
    try { if (typeof bsDirtyAll_ === 'function') bsDirtyAll_(kinds, clearIds); } catch (e) { /* 무시 */ }
    try { _obVIResign_(va0, clearIds); } catch (eR) { /* 무시 — 다음 계산에서 다시 집계 */ }
  }
}
function _obVIResign_(va0, skipIds) {
  if (!va0 || va0.charAt(0) === 'x') return;
  const C = CacheService.getScriptCache();
  const va1 = C.get('bsVA_bc');
  if (!va1 || va1 === va0 || va1.charAt(0) === 'x') return;
  // 최근 2분 안에 사람이 Jobs·BatchCustomers 를 고쳤으면(FirestoreSync v8y 가 남기는 표시) 옮기지 않음 → 다시 집계(아주 큰 붙여넣기처럼 배치별 번호를 못 바꾼 손수정 대비)
  const _humanRecent = function () { try { const hz = Number(PropertiesService.getScriptProperties().getProperty('salesMirrorHuman')) || 0; return hz > Date.now() - 120000; } catch (eH) { return true; } };
  if (_humanRecent()) return;
  const idsRaw = C.get('obVI_ids_v1');
  if (!idsRaw) return;
  let ids; try { ids = JSON.parse(idsRaw); } catch (eJ) { return; }
  if (!Array.isArray(ids) || !ids.length) return;
  const skip = {}; skip[STANDALONE_BATCH_ID] = true; (skipIds || []).forEach(function (b) { skip[String(b).trim()] = true; });
  const keys = ids.filter(function (id) { return !skip[id]; }).map(function (id) { return 'obVI_v1_' + id; });
  const got = {};
  for (let i = 0; i < keys.length; i += 90) { const part = C.getAll(keys.slice(i, i + 90)) || {}; Object.keys(part).forEach(function (k) { got[k] = part[k]; }); }
  const put = {};
  keys.forEach(function (k) {
    const raw = got[k]; if (!raw) return;
    let o; try { o = JSON.parse(raw); } catch (eP) { return; }
    if (!o || typeof o.s !== 'string' || o.s.indexOf(va0 + '|') !== 0) return; // 직전 번호로 서명된 값만
    o.s = va1 + o.s.slice(va0.length);
    put[k] = JSON.stringify(o);
  });
  const pk = Object.keys(put);
  if (!pk.length) return;
  put['obVI_ids_v1'] = idsRaw;
  const allK = Object.keys(put);
  for (let i = 0; i < allK.length; i += 90) { const o2 = {}; allK.slice(i, i + 90).forEach(function (k) { o2[k] = put[k]; }); C.putAll(o2, 600); }
  if (_humanRecent()) { try { C.removeAll(pk); } catch (eRm) { /* 무시 */ } } // 옮기는 사이 손수정이 들어왔으면 옮긴 값 버림(다시 집계)
}
// ★ v33 — 이슈 취소·수정: 정상 경로는 안쪽에서 그 배치로 표시. 중간에 오류로 끝나 표시가 없으면(시트엔 쓰였을 수 있음) 여기서 표시 — 배치를 알면 그 배치, 모르면 IssueLog 전체
function _bsWI_(data, fn) {
  try { return fn(); } finally {
    if (!__BS_PEND.some(function (x) { return x[0] === 'il'; })) {
      const b = data && data.batchId ? String(data.batchId) : '';
      if (b) _bsD_('il', b);
      else { try { if (typeof bsDirtyAll_ === 'function') bsDirtyAll_('il'); } catch (e) { /* 무시 */ } }
    }
    _bsFlushPend_();
  }
}
function _bsWB_(kind, batchId, fn) {
  try { return fn(); } finally {
    // 안쪽에서 이미 표시했으면(정상 경로) 다시 하지 않음. 오류로 중간에 끝난 경우(시트엔 쓰였을 수 있음)에만 여기서 표시.
    if (batchId && !__BS_PEND.some(function (x) { return x[0] === kind && x[1] === String(batchId); })) _bsD_(kind, batchId);
    _bsFlushPend_();
  }
}

function bumpBatchVer_(batchId) {
  if (!batchId) return;
  try { CacheService.getScriptCache().put('bVer_' + batchId, String(Date.now()) + Math.random().toString(36).slice(2, 6), 21600); } catch (e) { /* 무시 — 최대 2분 안에 다시 계산됨 */ }
}

// ★ 2026-09-23 신규(batch.html 실시간화 Phase 2 — §4-1 재설계, 트리거 없는 버전) —
//   배경: getScanState()는 캐시가 전혀 없어서, batch.html의 pollScanState()가
//   5초마다(작업자 여러 명이면 그만큼 곱해져서) 매번 ScanLog 시트 전체를
//   getRange로 통째로 읽고 있었음(§6-2에서 미리 경고해둔 항목). 예전에
//   시도했던 "스캔마다 20초 뒤 트리거 예약"(scheduleFastScanMirror_) 방식은
//   ScriptApp.newTrigger().create() 자체가 무거운 Google 서버 왕복이라, 스캔이
//   몰리는 시간대에 동시 실행 슬롯을 나눠 쓰다가 스캔 저장 자체가 실패하는
//   장애로 이어져 롤백함(BatchPicking.gs logScan() 주석 참고).
//   이번엔 트리거를 전혀 만들지 않는 방식으로 감. getActivePickers/
//   getOpenBatches와 똑같은 CacheService 짧은-TTL 패턴을 getScanState에도
//   적용하고(여러 기기의 동시 폴링을 캐시 하나로 묶어서 시트 스캔 횟수 자체를
//   줄임), 스캔·이슈 등록/취소/수정처럼 실제로 값이 바뀌는 시점마다 이
//   캐시를 즉시 비워서(clearInvoiceCache_와 동일한 원칙) TTL을 기다리지 않고도
//   다음 폴링부터 바로 최신 값이 보이게 함. CacheService.remove()는 순수
//   로컬 캐시 호출이라 ScriptApp 트리거와 달리 Google 실행 슬롯을 전혀 쓰지
//   않으므로, 스캔 응답 지연 위험이 없음.
//   TTL은 동시 스캔 중복 배정 방지처럼 정확성에 민감한 데이터라, getActivePickers와
//   동일하게 짧게(4초)만 줌 — 즉시 무효화가 주력이고 TTL은 "무효화를 놓친
//   경우의 보조 안전망" 역할만 함.
function scanStateCacheKey_(batchId) { return 'scanState_v1_' + batchId; }
function invalidateScanStateCache_(batchId) {
  // ★ 2026-09-25 수정 — getScanState()가 청크 캐시(_cacheGetChunked_/_cachePutChunked_)로
  //   바뀌면서, 무효화도 예전 단일 키가 아니라 청크의 "메타" 키를 지워야 함.
  //   _cacheGetChunked_는 baseKey+'_meta'가 없으면 무조건 캐시 미스로 처리하므로,
  //   메타만 지우면 남은 조각(_c0, _c1, ...)이 있어도 다음 조회는 항상 새로 계산됨
  //   (조각까지 일일이 지울 필요 없음 — 조각은 TTL로 자연 소멸).
  try { CacheService.getScriptCache().remove(scanStateCacheKey_(batchId) + '_meta'); } catch (e) { /* 무시 */ }
  // ★ v26 — 버전 표시도 바꿈: 이 무효화 "전에" 계산을 시작한 다른 요청이 늦게 옛 결과를 캐시에 넣어도, 버전이 달라 쓰이지 않음(Firestore 방식 60초 캐시용)
  try { CacheService.getScriptCache().put('ss3Ver_' + batchId, String(Date.now()) + Math.random().toString(36).slice(2, 6), 21600); } catch (e) { /* 무시 */ }
  bumpBatchVer_(batchId); // ★ v28 — 캐시를 비운 '뒤에'
}

// ★ 2026-09-25 신규 — board.html 슬롯 카드의 SKU/PCS 수량 표시가 스캔·이슈
//   등록/수정/취소 직후에도 최대 30~55초씩 그대로 보이던 문제의 근본 원인 수정.
//   getSlotProgress()(청크 캐시 'slotProgress_v1_{batchId}', TTL 30초)와
//   그 내부에서 호출하는 _buildBatchAggregates_()(청크 캐시
//   'batchAggr_v1_{batchId}', TTL 55초)는 실제 값이 바뀌는 시점(스캔 저장,
//   이슈 등록/수정/취소)에 지금까지 전혀 무효화되지 않고 있었음 — 오직 TTL
//   만료를 기다려야만 새 숫자가 반영됐음. invalidateScanStateCache_/
//   clearInvoiceCache_와 동일한 원칙(청크 캐시는 '_meta' 키만 지우면 다음
//   조회부터 바로 재계산됨)으로 이 두 캐시도 즉시 비워서, TV 보드가 다음
//   폴링(12초 주기)부터 바로 최신 수량을 보여주도록 함.
function invalidateBatchAggregateCaches_(batchId) {
  try {
    const cache = CacheService.getScriptCache();
    cache.remove('batchAggr_v1_' + batchId + '_meta');
    cache.remove('slotProgress_v1_' + batchId + '_meta');
  } catch (e) { /* 무시 */ }
  bumpBatchVer_(batchId); // ★ v28 — 캐시를 비운 '뒤에'
}

/* ===================== ScanTiming — 스캔 속도 측정 (★ 2026-11-02 v31 신규) =====================
 * 목적: 현장에서 "스캔 입력이 4~5초 걸린다"는 시간이 어디서 나오는지 실제 데이터로 확인.
 *  - 서버: logScan / logPackScan 처리 중 단계별 시간을 잼(Firestore 호출·필요수량 다시 읽기 등) → 응답에 _t 로 붙여 보냄.
 *    Date.now() 차이만 계산 — 저장·추가 호출 없음(스캔을 느리게 하지 않음). 계산 결과·저장 내용은 전혀 바뀌지 않음.
 *  - 화면: 스캔 왕복 시간(+앞 스캔 대기 시간)을 모아 1분 하트비트(pingWorkerPresenceBatch)에 실어 보냄(새 요청 없음).
 *  - 서버는 하트비트 처리가 끝난 뒤(잠금 밖) Firestore 'scanTiming' 에 한 번 기록 — 기기당 1분에 최대 1번, 스캔과 무관.
 *  - 결과 보기: 편집기에서 showScanTiming 실행(오늘 기록을 화면·단계·시간대별로 자동 계산).
 *  - 끄기: 스크립트 속성 SCAN_TIMING = off (기본 켜짐) → 기록 저장을 멈춤. 스캔 쪽 측정은 Date.now() 계산뿐이라 설정을 읽지 않음(스캔에 추가 읽기 0).
 * ================================================================================ */
var __TM_ACTIVE = false;
var __TM_OFF_MEMO = null;
function _tmOff_() {
  if (__TM_OFF_MEMO === null) {
    try { __TM_OFF_MEMO = String(PropertiesService.getScriptProperties().getProperty('SCAN_TIMING') || '') === 'off'; } catch (e) { __TM_OFF_MEMO = false; }
  }
  return __TM_OFF_MEMO;
}
// [함수 이름, 분류] — 이 함수들이 걸린 시간을 분류별로 합산(측정 함수 안에서 다시 불린 측정 함수 시간은 빼서 겹치지 않게)
var _TM_FNS_ = [
  ['ssFetch_', 'fs'], ['_getFirestoreAccessToken_', 'tok'], ['ssCountFetch_', 'cnt'],
  ['ssReadReqDirect_', 'req'], ['ssReadRowsDirect_', 'seed'], ['ss3ReadRowsDirect_', 'seed'],
  ['isBatchDeleted_', 'del'], ['syncInspectionFromPicking_', 'insp'],
  ['invalidateScanStateCache_', 'inv'], ['invalidateBatchAggregateCaches_', 'inv'], ['invalidatePackScanCache_', 'inv'],
  ['bumpVersion_', 'ver'], ['bumpVersionScan_', 'ver'], ['bumpVersionKeepRowIdx_', 'ver'],
  ['ssCfg_', 'cfg'], ['ssGens_', 'gen'], ['ss3Gen_', 'gen'], ['ssInflightBegin_', 'ifl'], ['ssInflightEnd_', 'ifl'], ['ssClearPending_', 'pend'], ['ssCountFlush_', 'cnt'],
  ['getInvoiceBatchItemsCached_', 'rqc'], ['getInvoiceIssueQtyCached_', 'rqc'],
  ['saveInspection', 'insv'], ['bsGet_', 'snap'], // ★ v33 — 검수 결과 쓰기(오더 완료 순간)·배치 사본 읽기를 따로 잼
  ['ssSave_', 'save'], ['ss3Save_', 'save'],
  ['syncSalesInvoiceDetailMirror_', 'mir'], // ★ v60 — 영업 상세 사본(검수결과쓰기 안에 들어 있던 시간)을 따로 잼
];
function _tmGlobal_() { return (typeof globalThis !== 'undefined') ? globalThis : this; }
function _tmRun_(core, data) {
  if (__TM_ACTIVE) return core(data); // 안쪽에서 다시 불리면(겹침) 그냥 실행 — 스캔 경로에서는 설정·캐시를 전혀 읽지 않음
  const g = _tmGlobal_();
  const T = {}, N = {};
  const stack = [];
  const saved = [];
  __TM_ACTIVE = true;
  const t0 = Date.now();
  try {
    _TM_FNS_.forEach(function (x) {
      const name = x[0], key = x[1];
      const orig = g[name];
      if (typeof orig !== 'function' || orig.__tm) return;
      const w = function () {
        const t = Date.now();
        const fr = { child: 0 };
        stack.push(fr);
        try { return orig.apply(this, arguments); }
        finally {
          stack.pop();
          const el = Date.now() - t;
          T[key] = (T[key] || 0) + (el - fr.child);
          N[key] = (N[key] || 0) + 1;
          if (stack.length) stack[stack.length - 1].child += el;
        }
      };
      w.__tm = true;
      w.__orig = orig; // 원래 함수(코드를 읽어야 하는 곳 — bumpVersionScan_ 이 씀)
      g[name] = w;
      saved.push([name, orig]);
    });
  } catch (eI) { /* 측정 준비 실패 — 아래에서 복원 후 그냥 실행 */ }
  let res;
  const canDefer = (typeof ssCountFlush_ === 'function') && (typeof __SS_CNT_DEFER !== 'undefined');
  try {
    if (canDefer) __SS_CNT_DEFER = 1; // ★ v32 — Firestore 호출 수 기록을 호출마다 하지 않고 끝에 한 번에(속도)
    res = core(data);
  } finally {
    if (canDefer) { __SS_CNT_DEFER = 0; try { ssCountFlush_(); } catch (eC) { /* 무시 */ } }
    for (let i = saved.length - 1; i >= 0; i--) { try { g[saved[i][0]] = saved[i][1]; } catch (eR) { /* 무시 */ } }
    __TM_ACTIVE = false;
  }
  try {
    if (res && typeof res === 'object' && !res._t) {
      const srv = Date.now() - t0;
      const o = { srv: srv };
      let sum = 0;
      Object.keys(T).forEach(function (k) { if (k !== 'save') { o[k] = T[k]; sum += T[k]; } });
      if (N.fs) o.fsN = N.fs;
      if (N.save) o.tries = N.save;
      o.etc = Math.max(0, srv - sum);
      res._t = o;
    }
  } catch (eT) { /* 측정 실패는 무시 — 결과는 그대로 */ }
  return res;
}
// 하트비트에 실려 온 측정값을 Firestore scanTiming 에 기록 → 저장한 개수(실패 0 — 화면이 다음 하트비트에 다시 보냄)
function _tmSave_(data, recs) {
  if (_tmOff_()) return -1; // 꺼짐 — 화면이 기록을 버리고 더 보내지 않음
  if (!Array.isArray(recs) || !recs.length) return 0;
  recs = recs.slice(0, 300).filter(function (r) { return r && typeof r === 'object'; });
  if (!recs.length) return 0;
  const dev = String((data && data.deviceId) || 'unknown').slice(0, 80);
  const seq0 = Number(recs[0].s) || 0;
  const now = new Date();
  const day = fmtDate_(now, scriptTz_(), 'yyyy-MM-dd');
  const id = ssClean_(dev) + '_' + seq0 + '_' + recs.length; // 같은 묶음을 다시 보내면 같은 문서에 덮어씀(중복 없음)
  const fields = { dev: dev, day: day, atMs: now.getTime(), n: recs.length, recs: JSON.stringify(recs) };
  const c = ssCommit_([{ update: { name: ssName_('scanTiming/' + id), fields: ssEncFields_(fields) } }]);
  return c && c.ok ? recs.length : 0;
}

/* 편집기에서 실행 — 오늘 스캔 속도를 자동 계산해서 로그에 표시(읽기 전용) */
function showScanTiming() { return showScanTimingDays_(1); }
function showScanTimingDays_(days) {
  days = Math.max(1, Math.min(7, Number(days) || 1));
  const tz = scriptTz_();
  const today0 = Utilities.parseDate(fmtDate_(new Date(), tz, 'yyyy-MM-dd') + ' 00:00:00', tz, 'yyyy-MM-dd HH:mm:ss').getTime(); // 서머타임 바뀌는 날도 정확
  const sinceMs = today0 - (days - 1) * 86400000;
  const docs = ssQuery_(ssWhereGte_('atMs', sinceMs), 3000, null, 'scanTiming');
  const seen = {};
  const all = [];
  docs.forEach(function (d) {
    let recs = [];
    try { recs = JSON.parse(d.data.recs || '[]'); } catch (e) { recs = []; }
    recs.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      const k = String(d.data.dev) + '|' + r.s;
      if (seen[k]) return; // 같은 기록이 두 번 저장된 경우 한 번만
      seen[k] = true;
      r.dev = d.data.dev;
      if (Number(r.at) >= sinceMs) all.push(r);
    });
  });
  const out = [];
  const devN = Object.keys(all.reduce(function (m, r) { m[r.dev] = 1; return m; }, {})).length;
  out.push('=== 스캔 속도 (' + (days === 1 ? '오늘' : '최근 ' + days + '일') + ' · 기록 ' + all.length + '건 · 기기 ' + devN + '대) ===');
  if (!all.length) {
    out.push('기록 없음 — 새 batch.html 이 디바이스에 적용됐는지(새로고침), 작업자가 스캔했는지 확인. 하트비트(1분)마다 올라옵니다.');
    Logger.log(out.join('\n')); return out.join('\n');
  }
  const SCR = { pv: 'P 2차 검수', psv: '단독 P 2차', ss: '04 단독 1차', s3: '03 Scan&Sort', x: '기타' };
  const KEYS = [['fs', 'Firestore'], ['tok', '토큰'], ['cnt', '호출수기록'], ['req', '필요수량 시트읽기'], ['rqc', '필요수량 캐시'], ['seed', '기록 시트읽기'], ['del', '삭제배치확인'], ['insp', '검수연동'], ['insv', '검수결과쓰기'], ['mir', '영업사본'], ['snap', '배치사본'], ['inv', '캐시비우기'], ['ver', '버전표시'], ['cfg', '설정읽기'], ['gen', '변경번호읽기'], ['ifl', '저장중표시'], ['pend', '대기표시'], ['prop', '설정(옛 분류)'], ['etc', '기타']];
  const avg = function (a) { return a.length ? Math.round(a.reduce(function (x, y) { return x + y; }, 0) / a.length) : 0; };
  const pct = function (a, p) { if (!a.length) return 0; const b = a.slice().sort(function (x, y) { return x - y; }); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; };
  const mx = function (a) { return a.length ? a.reduce(function (x, y) { return Math.max(x, y); }, 0) : 0; };
  const sec = function (ms) { return (Math.round((Number(ms) || 0) / 100) / 10).toFixed(1) + 's'; };
  function block(title, rs) {
    if (!rs.length) return;
    const rt = rs.map(function (r) { return Number(r.rt) || 0; });
    const withT = rs.filter(function (r) { return r.t && r.t.srv != null; });
    const srv = withT.map(function (r) { return Number(r.t.srv) || 0; });
    const net = withT.map(function (r) { return Math.max(0, (Number(r.rt) || 0) - (Number(r.t.srv) || 0)); });
    const qs = rs.filter(function (r) { return r.q != null; }).map(function (r) { return Number(r.q) || 0; });
    const retry = rs.filter(function (r) { return (r.n || 1) > 1; }).length;
    const fail = rs.filter(function (r) { return !r.ok; }).length;
    const slow = rt.filter(function (x) { return x >= 3000; }).length;
    out.push('■ ' + title + ' — ' + rs.length + '건 | 왕복 평균 ' + sec(avg(rt)) + ' · 중간값 ' + sec(pct(rt, 0.5)) + ' · 느린10% ' + sec(pct(rt, 0.9)) + ' · 최대 ' + sec(mx(rt)) + ' | 3초 이상 ' + slow + '건(' + Math.round(slow * 100 / rs.length) + '%)');
    if (withT.length) {
      const parts = KEYS.map(function (k) { const v = avg(withT.map(function (r) { return Number(r.t[k[0]]) || 0; })); return v >= 20 ? k[1] + ' ' + sec(v) : ''; }).filter(Boolean).join(' · ');
      out.push('    서버 평균 ' + sec(avg(srv)) + (parts ? ' (' + parts + ')' : '') + ' | 서버 밖(인터넷+Google 시작) 평균 ' + sec(avg(net)) + ' · 느린10% ' + sec(pct(net, 0.9)));
    }
    out.push('    ' + (qs.length ? '앞 스캔 기다린 시간 평균 ' + sec(avg(qs)) + ' · 최대 ' + sec(mx(qs)) + ' | ' : '') + '재시도 ' + retry + '건 · 실패 ' + fail + '건');
  }
  block('전체', all);
  Object.keys(SCR).forEach(function (k) { block(SCR[k], all.filter(function (r) { return (SCR[r.scr] ? r.scr : 'x') === k; })); });
  out.push('--- 시간대별 ---');
  const byH = {};
  all.forEach(function (r) { const h = fmtDate_(new Date(Number(r.at)), tz, 'MM-dd HH') + '시'; (byH[h] = byH[h] || []).push(r); });
  Object.keys(byH).sort().forEach(function (h) {
    const rs = byH[h];
    const rt = rs.map(function (r) { return Number(r.rt) || 0; });
    const srv = rs.filter(function (r) { return r.t; }).map(function (r) { return Number(r.t.srv) || 0; });
    out.push(h + ' ' + rs.length + '건 | 왕복 평균 ' + sec(avg(rt)) + ' · 느린10% ' + sec(pct(rt, 0.9)) + ' | 서버 평균 ' + sec(avg(srv)));
  });
  out.push('--- 가장 느린 8건 ---');
  all.slice().sort(function (a, b) { return (Number(b.rt) || 0) - (Number(a.rt) || 0); }).slice(0, 8).forEach(function (r) {
    const t = r.t || {};
    const parts = KEYS.map(function (k) { return Number(t[k[0]]) >= 50 ? k[1] + ' ' + sec(t[k[0]]) : ''; }).filter(Boolean).join(' · ');
    out.push(fmtDate_(new Date(Number(r.at)), tz, 'HH:mm:ss') + ' ' + (SCR[r.scr] || '기타') + ' ' + (r.w || '') + ' | 왕복 ' + sec(r.rt) + (r.q != null ? ' · 대기 ' + sec(r.q) : '') + ' | 서버 ' + (t.srv != null ? sec(t.srv) : '?') + (parts ? ' (' + parts + ')' : '') + (t.fsN ? ' · Firestore ' + t.fsN + '번' : '') + ' | 시도 ' + (r.n || 1) + (r.ok ? '' : ' · 실패'));
  });
  const text = out.join('\n');
  Logger.log(text);
  return text;
}
/* ★ v32 (2026-11-02 속도) — 스캔 저장 직후용 버전 표시. Code.gs 의 bumpVersion_() 과 완전히 같은 일(버전 속성 + 같은 캐시 무효화)을
 *   하되, 캐시를 하나씩 8번 지우는 대신 removeAll 한 번으로 지움(측정: 0.3~0.4초 → 약 0.1초).
 *   지울 캐시 목록은 실행할 때 Code.gs 의 bumpVersion_ 코드에서 직접 읽어옴 → Code.gs 가 나중에 바뀌어도 자동으로 똑같이 따라감.
 *   bumpVersion_ 안에 "버전 쓰기 · 메모 비우기 · 캐시 지우기" 말고 다른 내용이 있으면(모르는 변경) 원래 bumpVersion_ 을 그대로 부름(정확성 우선). */
var __BV_KEYS_MEMO = null;
function _bumpVersionKeys_() {
  if (__BV_KEYS_MEMO !== null) return __BV_KEYS_MEMO;
  __BV_KEYS_MEMO = false;
  try {
    const f = (bumpVersion_ && bumpVersion_.__orig) || bumpVersion_; // 측정 중이면 감싼 함수가 아니라 원래 코드를 읽음
    let src = String(f);
    const a = src.indexOf('{'), b = src.lastIndexOf('}');
    if (a < 0 || b <= a) return __BV_KEYS_MEMO;
    // 한 줄씩 엄격하게 확인: 주석 줄은 건너뛰고, 나머지 줄은 아래 3가지 모양 중 하나여야 함(하나라도 다르면 원래 함수 사용)
    const keys = [];
    const lines = src.slice(a + 1, b).split(/\r?\n/);
    let inBlock = false;
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (inBlock) { if (t.indexOf('*/') >= 0) { if (t.slice(t.indexOf('*/') + 2).trim() !== '') return __BV_KEYS_MEMO; inBlock = false; } continue; }
      if (t === '') continue;
      if (t.indexOf('//') === 0) continue;
      if (t.indexOf('/*') === 0) { if (t.indexOf('*/') < 0) inBlock = true; else if (t.slice(t.indexOf('*/') + 2).trim() !== '') return __BV_KEYS_MEMO; continue; }
      if (t === "PROP.setProperty('jobsVersion', _nowVer_());") continue;
      if (/^__JOBS_BLOCK = null; __HDR_ROW = null;(\s*\/\/.*)?$/.test(t)) continue;
      const m = t.match(/^try \{ CacheService\.getScriptCache\(\)\.remove\('([A-Za-z0-9_\-.]+)'\); \} catch \(e\) \{\}$/);
      if (m) { keys.push(m[1]); continue; }
      return __BV_KEYS_MEMO; // 모르는 줄 → 원래 함수 사용
    }
    if (!keys.length) return __BV_KEYS_MEMO;
    __BV_KEYS_MEMO = keys;
  } catch (e) { __BV_KEYS_MEMO = false; }
  return __BV_KEYS_MEMO;
}
function bumpVersionScan_() {
  const keys = _bumpVersionKeys_();
  if (!keys) return bumpVersion_();
  PROP.setProperty('jobsVersion', _nowVer_());
  __JOBS_BLOCK = null; __HDR_ROW = null;
  // ★ v58 — 스캔도 Jobs 줄을 넣거나 지우지 않으므로 '인보이스→줄 번호 목록'은 남김(bumpVersionKeepRowIdx_ 와 같은 이유)
  try { CacheService.getScriptCache().removeAll(keys.filter(function (k) { return k !== 'jobsInvRowIdx_v1_meta'; })); }
  catch (e) { bumpVersion_(); }
}
/* ★ 2026-11-24 v58(속도) — BatchPicking 저장들(스캔·패킹·이슈·슬롯·배치 등)용 버전 표시.
 *   bumpVersion_ 과 같은 일(버전 + 같은 캐시들 지우기)을 하되 'Jobs 인보이스→줄 번호 목록'(jobsInvRowIdx_v1)만 남겨 둠.
 *   이유: 이 파일의 저장들은 Jobs 시트에 줄을 넣거나 지우지 않음(줄 번호가 바뀌지 않음) → 목록을 지울 필요가 없는데,
 *   예전엔 이 저장들이 목록을 계속 지워서 새 인보이스 저장(upsertJob)이 매번 인보이스 열 전체를 다시 읽었음(1.5~4초).
 *   Jobs 줄을 넣고 지우는 곳(upsertJob·보관·사람 편집)은 Code.gs 의 bumpVersion_ 을 그대로 써서 목록을 지움(변경 없음).
 *   지울 캐시 목록은 bumpVersionScan_ 과 같은 방식으로 bumpVersion_ 코드에서 읽음. 못 읽으면 bumpVersion_ 그대로(정확성 우선).
 *   덤: 캐시를 하나씩 8번이 아니라 removeAll 한 번으로 지워 저장마다 약 0.2~0.3초 빨라짐(bumpVersionScan_ 과 같은 효과). */
function bumpVersionKeepRowIdx_() {
  const keys = _bumpVersionKeys_();
  if (!keys) return bumpVersion_();
  const ks = keys.filter(function (k) { return k !== 'jobsInvRowIdx_v1_meta'; });
  PROP.setProperty('jobsVersion', _nowVer_());
  __JOBS_BLOCK = null; __HDR_ROW = null;
  try { CacheService.getScriptCache().removeAll(ks); }
  catch (e) { bumpVersion_(); }
}
function logPackScan(data) { return _tmRun_(logPackScan_tmCore_, data); }
// ★ v60 — 새 화면(mirrorLater:1)에서 온 스캔만: 오더 완료 순간의 영업 상세 사본 계산을 응답 뒤로(setPackingMoved v40 과 같은 장치 __INSP_ML_).
//   Jobs 검수 결과 쓰기(saveInspection)는 그대로 응답 전에 함. 옛 화면·다른 경로는 예전과 100% 같음.
function logScan(data) {
  // 비상 끄기(INSP_ML_OFF)는 스캔마다 읽지 않고, 오더가 완료돼 실제로 사본을 미룰 때만 saveInspection(Code v57)이 확인(스캔 경로 설정 읽기 0 유지)
  const _ml = (data && data.mirrorLater) ? [] : null;
  if (!_ml) return _tmRun_(logScan_tmCore_, data);
  const _prevMl = __INSP_ML_;
  __INSP_ML_ = _ml;
  let r;
  try { r = _tmRun_(logScan_tmCore_, data); }
  finally { __INSP_ML_ = _prevMl; }
  try {
    if (r && r.ok && _ml.length) {
      const _seen = {};
      r.mirrorInv = _ml.map(function (x) { return String(x || '').trim(); }).filter(function (x) { if (!x || _seen[x]) return false; _seen[x] = 1; return true; }).slice(0, 10);
    }
  } catch (eMl) { /* 목록 실패 — '다시 만들 것' 표시는 이미 남아 1분 주기 동기화가 채움 */ }
  return r;
}
/* ★ v61 — 화면 직접 저장 뒤 알림. 입력 { batchId, invoices:[...], worker, stats? } / 출력 { ok, n, mirrorInv? }
 *   스캔 저장은 이미 끝난 뒤라 실패해도 데이터 손실 없음(1분 시트 기록의 안전망이 같은 일을 다시 함). 여러 번 와도 결과가 같음. */
function scanNotify(data) {
  try {
    data = data || {};
    const b = String(data.batchId || '');
    if (!b) return { ok: false, error: 'batchId required' };
    if (data.stats && typeof ssDwStatAdd_ === 'function') { try { const st = data.stats; ssDwStatAdd_({ d: st.d, f: st.f, msSum: st.msSum, msMax: st.msMax, r: st.r, notify: 1 }); } catch (eS) { /* 무시 */ } }
    if (isBatchDeleted_(b)) return { ok: true, skipped: 'batch_deleted' };
    try { invalidateScanStateCache_(b); } catch (e1) { /* 무시 */ }
    try { invalidateBatchAggregateCaches_(b); } catch (e2) { /* 무시 */ }
    try { CacheService.getScriptCache().put('ss3Dirty_v1', '1', 21600); } catch (e3) { /* 무시 — 직접 저장이 켜져 있으면 시트 기록이 매분 조회 */ }
    const seen = {};
    const invs = (Array.isArray(data.invoices) ? data.invoices : []).map(x => String(x == null ? '' : x).trim()).filter(x => { if (!x || seen[x]) return false; seen[x] = 1; return true; }).slice(0, 20);
    const _ml = [];
    const _prevMl = __INSP_ML_;
    __INSP_ML_ = _ml;
    try {
      invs.forEach(inv => { try { syncInspectionFromPicking_(b, inv, String(data.worker || '')); } catch (e4) { /* 무시 — 다음 알림·안전망에서 다시 */ } });
    } finally { __INSP_ML_ = _prevMl; }
    const out = { ok: true, n: invs.length };
    try {
      if (_ml.length) { const s2 = {}; out.mirrorInv = _ml.map(x => String(x || '').trim()).filter(x => { if (!x || s2[x]) return false; s2[x] = 1; return true; }).slice(0, 10); }
    } catch (eM) { /* 무시 */ }
    return out;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}
function pingWorkerPresenceBatch(data) {
  let recs = null;
  if (data && data._tm) { recs = data._tm; try { delete data._tm; } catch (e) { /* 무시 */ } }
  const res = pingWorkerPresenceBatch_tmCore_(data);
  if (recs) {
    let n = 0;
    try { n = _tmSave_(data, recs); } catch (e) { n = 0; }
    if (res && typeof res === 'object') res.tmSaved = n;
  }
  return res;
}

function logPackScan_tmCore_(data) {
  // ★ 2026-10-29 v24 — 스위치(SCAN_STORE)가 fs 면 Firestore 방식(ScanStore.gs)으로 처리. 기본값 sheet 면 아래 기존 코드 그대로.
  if (typeof ssIsFs_ === 'function' && ssIsFs_(Number(data && data.round) || 2)) return ssLogPackScan_(data);
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  // ★ v24 — 잠금을 기다리는 사이 Firestore 방식으로 바뀌었으면(전환 직후) 시트에 쓰지 않고 Firestore 방식으로 처리
  if (typeof ssIsFsFresh_ === 'function' && ssIsFsFresh_(Number(data && data.round) || 2)) { lock.releaseLock(); return ssLogPackScan_(data); }
  let result;
  let packScanDocForFirestore = null; // ★ 세션E 신규 — 락 밖에서 Firestore 이중쓰기하기 위해 스코프 확장(정상 채움 'pass' 케이스만 해당)
  try {
    if (!data.batchId) return { ok: false, error: 'batchId required' };
    if (isBatchDeleted_(data.batchId)) return { ok: false, error: 'batch_deleted' }; // ★ 2026-10-19 — 삭제된 배치에는 기록 불가(고아 기록 방지)
    if (!data.invoice) return { ok: false, error: 'invoice required' };
    const barcode = String(data.barcode || '').trim();
    if (!barcode) return { ok: false, error: 'barcode required' };
    const normBc = normBarcode_(barcode);
    // ★ 2026-09-03 긴급 신규 — 단독 오더 1차(04 Standalone Scan)와 2차(Pack Verify
    //   단독)가 같은 PackScanLog를 공유해서, 1차 스캔만으로 2차가 "이미 완료됨"
    //   으로 잘못 보이던 버그 수정. round=1(1차)/2(2차, 기본값)로 완전히 분리함.
    //   총량피킹 Pack Verify는 원래부터 round를 안 보내므로 기본값 2를 그대로
    //   쓰고, 기존에 이미 쌓인 데이터(Round 컬럼 없음)도 2로 취급되어 예전과
    //   동일하게 동작함 — 총량피킹 쪽은 이 수정으로 전혀 영향받지 않음.
    const round = Number(data.round) || 2;
    // ★ 2026-09-04 신규(현장 요청) — 박스/팔렛 추적. 값이 없으면(예: 04는 이
    //   개념 자체가 없음) 빈 문자열로 저장 — round와 달리 box/pallet은 "몰라도
    //   되는" 정보라 기본값을 강제하지 않음.
    const box = data.box !== undefined && data.box !== null && data.box !== '' ? String(data.box) : '';
    const pallet = data.pallet !== undefined && data.pallet !== null && data.pallet !== '' ? String(data.pallet) : '';

    // ★ 2026-09-01 수정(속도) — BatchItems 전체를 매번 읽는 대신, 이 인보이스
    //   범위로 캐싱된(20초) 목록에서 바코드가 일치하는 줄만 찾음. 자세한 이유는
    //   getInvoiceBatchItemsCached_ 주석 참고.
    const invoiceLines = getInvoiceBatchItemsCached_(data.batchId, data.invoice);
    const matchLines = invoiceLines
      .filter(l => normBarcode_(l.barcode) === normBc)
      .map(l => ({ sku: l.sku, name: l.name, reqQty: l.reqQty }));

    const pl = packscanSheetSafe_();

    if (matchLines.length === 0) {
      // ★ 이 인보이스 것이 아님 — 배치 안 다른 고객사 중 실제로 이 바코드가
      //   필요한 곳을 찾아서 "이 물건은 어디 것인지" 바로 안내해줌(오배송 예방 핵심)
      //   이 경로는 자주 안 일어나는 예외 상황이라, 여기서만 전체 시트를 읽음
      //   (정상 스캔 경로는 위 캐시 덕분에 이 무거운 읽기를 안 탐).
      const bi = bitemsSheet_();
      const biLast = bi.getLastRow();
      const biRows = biLast >= 2 ? bi.getRange(2, 1, biLast - 1, 7).getValues() : [];
      const owners = new Set();
      biRows.forEach(r => {
        if (String(r[0]) !== String(data.batchId)) return;
        if (!r[1]) return; // 총량 행 제외
        if (String(r[1]) === String(data.invoice)) return;
        if (normBarcode_(r[4]) !== normBc) return;
        owners.add(String(r[1]));
      });
      const packScanId = Utilities.getUuid();
      const newRow = pl.getLastRow() + 1;
      ensureSheetRoom_(pl, newRow);
      pl.getRange(newRow, 5, 1, 2).setNumberFormat('@'); // E:Barcode, F:SKU
      pl.getRange(newRow, 1, 1, 13).setValues([[
        data.batchId, packScanId, batchNow_(), data.worker || '', barcode, '',
        data.invoice, 'wrong', 'active', 0, round, box, pallet,
      ]]);
      invalidatePackScanCache_(data.batchId); // ★ 2026-09-25 신규 — 아래 getPackScanRowsCached_ 설명 참고
      return { ok: true, result: 'wrong', packScanId: packScanId, ownerInvoices: Array.from(owners) };
    }

    // 이미 이 바코드로 채운 수량(같은 배치+인보이스, pass만, undone 제외)
    // ★ 2026-09-25 수정(속도) — 이 시트 전체를 매번 읽는 대신, getPackScanRowsCached_로
    //   배치 단위(30초, 쓰기 즉시 무효화) 캐싱된 목록을 씀. 값 자체는 여전히
    //   "이번 스캔 직전까지의 최신 상태"를 정확히 반영함(직전 쓰기마다 바로
    //   무효화되므로) — 정확성은 그대로 유지하면서 무거운 전체 시트 읽기만 없앰.
    //   자세한 이유는 getPackScanRowsCached_ 주석 참고.
    let already = 0;
    const existingBoxGroups = {};
    getPackScanRowsCached_(data.batchId).forEach(r => {
      if (String(r[6]) !== String(data.invoice)) return;
      if (r[7] !== 'pass' || r[8] === 'undone') return;
      if (normBarcode_(r[4]) !== normBc) return;
      if ((Number(r[10]) || 2) !== round) return; // ★ 2026-09-03: 1차/2차 분리
      already += Number(r[9]) || 0;
      const rBox = String(r[11] || ''), rPallet = String(r[12] || '');
      if (rBox || rPallet) {
        const bk = rBox + '|' + rPallet;
        if (!existingBoxGroups[bk]) existingBoxGroups[bk] = { box: rBox, pallet: rPallet, qty: 0 };
        existingBoxGroups[bk].qty += Number(r[9]) || 0;
      }
    });
    const totalReq = matchLines.reduce((a, l) => a + l.reqQty, 0);
    // 검수 단계에서 이미 EXP/OOS 등으로 이슈 처리된 수량만큼 필요수량에서 제외
    // ★ 2026-09-01 수정(속도) — IssueLog 전체 대신 캐싱된 인보이스 범위 목록에서 계산.
    const invoiceIssues = getInvoiceIssueQtyCached_(data.batchId, data.invoice);
    let issueQty = 0;
    invoiceIssues.forEach(iss => {
      if (normBarcode_(iss.barcode) !== normBc) return;
      issueQty += iss.qty;
    });
    const effectiveReq = Math.max(0, totalReq - issueQty);
    const sku = matchLines.length === 1 ? matchLines[0].sku : matchLines.map(l => l.sku).join('+');
    const name = matchLines[0].name;

    // ★ 핵심 변경(2026-08-24) — 남은 필요수량을 전부 채움. 이미 다 채워진 상태에서 또
    //   스캔하면(중복 스캔) 채울 게 없으므로 'over'로 판정하고 기록만 남김.
    //   ★ 추가 보완 — "이미 다 채워서 남은 게 없는 경우"와 "애초에 이슈
    //   처리(EXP/OOS 등)로 필요수량 자체가 0이 된 경우"는 원인이 다르므로
    //   note로 구분해서, 클라이언트가 헷갈리지 않는 메시지를 보여줄 수 있게 함.
    const remaining = effectiveReq - already;
    if (remaining <= 0) {
      const note = effectiveReq <= 0 ? 'excluded' : 'duplicate';
      const packScanId0 = Utilities.getUuid();
      const newRow0 = pl.getLastRow() + 1;
      ensureSheetRoom_(pl, newRow0);
      pl.getRange(newRow0, 5, 1, 2).setNumberFormat('@');
      pl.getRange(newRow0, 1, 1, 13).setValues([[
        data.batchId, packScanId0, batchNow_(), data.worker || '', barcode, sku,
        data.invoice, 'over', 'active', 0, round, box, pallet,
      ]]);
      invalidatePackScanCache_(data.batchId); // ★ 2026-09-25 신규 — 기록이 추가됐으므로(이력 화면 반영) 캐시 무효화
      return {
        ok: true, result: 'over', note: note, packScanId: packScanId0, sku: sku, name: name,
        filled: 0, packed: already, required: effectiveReq,
        existingBoxes: Object.values(existingBoxGroups), // ★ 2026-09-09 신규 — 중복 스캔 시 "이미 몇 번 박스/팔렛에 있는지" 알려줌
      };
    }

    // ★ 2026-09-01 신규(매니저 요청) — 04 단독 1차 검수는 스캔 즉시 자동으로
    //   필요수량 전체를 채우면 안 됨(실물 수량을 처음 세는 단계라, 자동채움이면
    //   실제로 부족해도 시스템은 "완료"로 착각해서 검수 기능 자체가 무의미해짐).
    //   그래서 04는 클라이언트가 작업자가 직접 입력한 실제 개수(data.qty)를
    //   같이 보내고, 서버는 그 값을 "남은 필요수량 한도 안에서"만 채움. P/단독P
    //   (2차 검증)는 이 필드를 전혀 안 보내므로(undefined) 기존 그대로 전량 자동
    //   채움 — 이 분기는 04에만 영향을 주고 P/단독P의 기존 동작은 절대 안 바뀜.
    const requestedQty = (data.qty !== undefined && data.qty !== null && data.qty !== '')
      ? Math.max(0, Math.floor(Number(data.qty)) || 0)
      : null;
    const fillQty = (requestedQty !== null) ? Math.min(requestedQty, remaining) : remaining;
    if (fillQty <= 0) {
      // 작업자가 0을 입력한 경우(사실상 "확인했지만 이 스캔으로는 채울 게 없음") —
      // 기록을 남기되 아무것도 채우지 않음(이슈 등록을 유도하는 게 맞는 케이스).
      return { ok: true, result: 'over', note: 'zero', packScanId: null, sku: sku, name: name, filled: 0, packed: already, required: effectiveReq };
    }
    const packScanId = Utilities.getUuid();
    const newRow2 = pl.getLastRow() + 1;
    ensureSheetRoom_(pl, newRow2);
    pl.getRange(newRow2, 5, 1, 2).setNumberFormat('@');
    // ★ 세션E 신규 — 시트와 Firestore(아래)에 정확히 동일한 시각을 쓰기 위해
    //   한 번만 계산해서 재사용.
    const nowStr = batchNow_();
    pl.getRange(newRow2, 1, 1, 13).setValues([[
      data.batchId, packScanId, nowStr, data.worker || '', barcode, sku,
      data.invoice, 'pass', 'active', fillQty, round, box, pallet,
    ]]);
    invalidatePackScanCache_(data.batchId); // ★ 2026-09-25 신규 — 새 스캔이 기록됐으므로 캐시 무효화
    bumpVersionKeepRowIdx_();
    // ★ 세션E 신규 — 구글시트에 실제로 쓴 것과 동일한 내용으로 Firestore 이중쓰기용
    //   문서를 준비. Pack Verify의 "정상 채움(pass)" 케이스만 미러링함 — 위쪽의
    //   'wrong'(다른 인보이스 상품)/'over'(중복·이슈제외/0입력)는 진단성 로그라
    //   이번 이중쓰기 범위에서 제외함(패킹 상태에 실제 영향을 주는 건 'pass'뿐).
    //   락 안에서는 절대 Firestore를 직접 호출하지 않음(락 해제 후 아래에서
    //   best-effort로 씀).
    packScanDocForFirestore = {
      batchId: data.batchId, packScanId: packScanId, timestamp: nowStr, worker: data.worker || '',
      barcode: barcode, sku: sku, name: name, invoice: data.invoice, result: 'pass', status: 'active',
      qty: fillQty, round: round, box: box, pallet: pallet,
    };
    result = {
      ok: true, result: 'pass', packScanId: packScanId, sku: sku, name: name,
      filled: fillQty, packed: already + fillQty, required: effectiveReq, box: box, pallet: pallet,
    };
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
  // ★ 세션E 신규 — "①번 이중쓰기" 패턴을 logPackScan(정상 채움 케이스)에도 동일하게
  //   적용. 구글시트(진짜 데이터)에는 이미 성공적으로 쓴 뒤이므로, 여기서 실패해도
  //   패킹 검증 결과 자체엔 전혀 영향이 없음(완전한 best-effort).
  // ★ 2026-09-21 긴급 재설계 — logPackScan은 Step 04(Standalone 1차 검수)와
  //   Pack Verify(2차 검증)에서 스캔마다 매번 호출되고, 특히 Step 04는 서버
  //   응답을 기다렸다가 화면을 갱신하는 구조라, 여기서 Firestore를 직접 불러
  //   지연되면 작업자가 스캔이 "튕겨나오는" 것처럼 그대로 느낀다(실제 발생한
  //   장애 원인). 이제 Firestore 직접 호출 대신 큐(FirestoreQueue 시트)에
  //   가볍게 한 줄만 남기고, 실제 전송은 1분 트리거(processFirestoreQueue_)가
  //   요청과 완전히 분리된 시점에 처리한다 — 작업자 응답 속도에는 영향 없음.
  if (result && result.ok && packScanDocForFirestore) {
    try { queueFirestoreWrite_('packScan', packScanDocForFirestore); } catch (eFs) { /* 무시 — Firestore 이중쓰기는 best-effort */ }
  }
  return result;
}

/* undoPackScan — 잘못 스캔한 것을 취소(실제 삭제 대신 Status를 undone으로)
 * 입력: { packScanId } */
function undoPackScan(data) {
  // ★ 2026-10-29 v24 — Firestore 문서에 있는 기록이면 거기서 취소. 못 찾으면(시트에만 있는 기록) 아래 기존 코드로.
  const _fsAtStart = (typeof ssIsFs_ === 'function' && ssAnyFs_());
  if (_fsAtStart) { const _fr = ssUndoPackScan_(data); if (_fr) return _fr; }
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  // ★ v24 — 잠금을 기다리는 사이 Firestore 방식으로 바뀌었으면(전환 직후) 먼저 Firestore 문서에서 찾아봄
  if (!_fsAtStart && typeof ssAnyFsFresh_ === 'function' && ssAnyFsFresh_()) {
    lock.releaseLock();
    const _fr2 = ssUndoPackScan_(data);
    if (_fr2) return _fr2;
    lock.waitLock(10000);
  }
  try {
    const id = data.packScanId;
    if (!id) return { ok: false, error: 'packScanId required' };
    const sh = packscanSheet_();
    const last = sh.getLastRow();
    if (last < 2) return { ok: false, error: 'no pack scans' };
    // ★ 2026-09-25 수정 — batchId(A열)도 같이 읽어서, 찾은 즉시 그 배치의
    //   getPackScanRowsCached_ 캐시를 무효화할 수 있게 함(추가 읽기 없이).
    const idRows = sh.getRange(2, 1, last - 1, 2).getValues();
    for (let i = 0; i < idRows.length; i++) {
      if (String(idRows[i][1]) === String(id)) {
        sh.getRange(i + 2, 9).setValue('undone');
        invalidatePackScanCache_(idRows[i][0]);
        bumpVersionKeepRowIdx_();
        return { ok: true };
      }
    }
    return { ok: false, error: 'pack scan not found' };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

/* getPackScanState — 패킹 검증 모달을 열 때(그리고 몇 초마다) 호출.
 * 이 인보이스가 필요로 하는 바코드별 체크리스트 + 진행률 + 최근 스캔 이력 반환.
 * 입력: batchId, invoice (둘 다 문자열) */
/* ===================== forceCompletePackScan (★ 2026-09-01 신규) =====================
 * ★★★ "관리자 강제확정" 시 화면 데이터와 패킹슬립이 서로 안 맞던 문제 해결 ★★★
 *
 * [문제] 예전엔 강제확정을 누르면 BatchCustomers의 최종 상태(M열) 플래그만
 * 켜졌음. 그래서 패킹슬립은 별도 클라이언트 로직(forcedVerify)으로 "전량
 * 확인됨"처럼 찍어줬지만, 정작 화면(상품 목록·진행률)이 참조하는 실제 데이터
 * (PackScanLog)는 하나도 안 바뀌어서 계속 0/10으로 남아있었음 — 같은 오더인데
 * 슬립엔 100%, 화면엔 0%로 서로 안 맞는 사고.
 *
 * [해결] 강제확정 버튼을 누르면, 이 인보이스에 남아있는 모든 미완료 줄에 대해
 * "필요수량 전체가 확인된 것"으로 PackScanLog에 실제로 기록함(스캔을 대신
 * 해주는 것과 동일한 결과). 이후로는 화면 어디를 봐도(목록·진행률·패킹슬립)
 * 항상 일관되게 100%로 보임 — 강제확정이 "숫자만 속이는 것"이 아니라 "관리자가
 * 책임지고 나머지를 한 번에 확인 처리하는 것"이 되도록 의미 자체를 정확하게 함.
 * 입력: { batchId, invoice, worker } */
// ★ 2026-09-08 신규(현장 요청) — 이미 스캔 완료된 상품의 박스/팔렛 번호를
//   나중에 바로잡을 수 있는 기능. "현재 박스" 스텝퍼는 앞으로 스캔할 것에만
//   적용되고, 이미 기록된 스캔 건은 고칠 방법이 전혀 없었음. 같은 SKU는
//   절대 여러 박스에 나뉘지 않는다는 원칙이라, 이 바코드의 활성 pass 기록을
//   찾아서 Box/Pallet 값만 덮어씀(수량·다른 값은 그대로).
function updatePackScanBoxPallet(data) {
  if (typeof ssIsFs_ === 'function' && ssIsFs_(Number(data && data.round) || 2)) return ssUpdatePackScanBoxPallet_(data); // ★ 2026-10-29 v24 — Firestore 방식(스위치 fs 일 때만)
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  // ★ v24 — 잠금을 기다리는 사이 Firestore 방식으로 바뀌었으면(전환 직후) 시트에 쓰지 않고 Firestore 방식으로 처리
  if (typeof ssIsFsFresh_ === 'function' && ssIsFsFresh_(Number(data && data.round) || 2)) { lock.releaseLock(); return ssUpdatePackScanBoxPallet_(data); }
  try {
    if (!data.batchId || !data.invoice || !data.barcode) return { ok: false, error: '필요한 값이 없습니다' };
    const round = Number(data.round) || 2;
    const box = data.box !== undefined && data.box !== null ? String(data.box) : '';
    const pallet = data.pallet !== undefined && data.pallet !== null ? String(data.pallet) : '';
    const normBc = normBarcode_(String(data.barcode || ''));
    // ★ 2026-09-08 신규(현장 지적) — 한 SKU가 여러 박스로 나뉜 뒤에는 "이 조각만"
    //   수정하고 싶을 때가 있음(예: Box2의 30개만 Box3으로). fromBox/fromPallet을
    //   넘기면 그 박스·팔렛에 있는 기록만 골라서 바꾸고, 안 넘기면(보통의
    //   나뉘지 않은 경우) 예전처럼 이 바코드의 모든 기록을 다 바꿈.
    const hasFromFilter = data.fromBox !== undefined && data.fromBox !== null && data.fromBox !== '';
    const fromBox = hasFromFilter ? String(data.fromBox) : null;
    const fromPallet = data.fromPallet !== undefined && data.fromPallet !== null ? String(data.fromPallet) : '';

    const pl = packscanSheetSafe_();
    const plLast = pl.getLastRow();
    if (plLast < 2) return { ok: false, error: '스캔 기록이 없습니다' };

    const rows = pl.getRange(2, 1, plLast - 1, 13).getValues();
    let updated = 0;
    rows.forEach((r, i) => {
      if (String(r[0]) !== String(data.batchId)) return;
      if (String(r[6]) !== String(data.invoice)) return;
      if ((Number(r[10]) || 2) !== round) return;
      if (r[7] !== 'pass' || r[8] === 'undone') return;
      if (normBarcode_(r[4]) !== normBc) return;
      if (fromBox !== null) {
        if (String(r[11] || '') !== fromBox) return;
        if (fromPallet && String(r[12] || '') !== fromPallet) return;
      }
      const rowNum = i + 2;
      pl.getRange(rowNum, 12, 1, 2).setValues([[box, pallet]]);
      updated++;
    });

    if (updated === 0) return { ok: false, error: '해당 상품의 스캔 기록을 찾지 못했습니다' };
    invalidatePackScanCache_(data.batchId); // ★ 2026-09-25 신규 — 박스/팔렛 값이 바뀌었으므로 캐시 무효화
    bumpVersionKeepRowIdx_();
    return { ok: true, updated: updated };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

// ★ 2026-09-08 신규(현장 요청) — 한 SKU 수량이 실제로는 여러 박스에 나뉘어
//   담기는 경우(예: 60개 중 30개는 박스1, 나머지 30개는 박스2)를 지원.
//   기존 updatePackScanBoxPallet은 "전체를 통째로" 다른 박스로 옮기는 것뿐이라
//   이런 분할은 지원 못 했음. 이 함수는 기존 스캔 기록에서 splitQty만큼만
//   떼어내서(기존 기록은 그만큼 줄이거나, 전부 떼어내는 경우 취소 처리) 새
//   박스로 옮긴 별도 기록을 만듦 — 화면·패킹슬립에는 같은 SKU가 두 줄(각각의
//   박스)로 나뉘어 보이게 됨.
function splitScannedItemBox(data) {
  if (typeof ssIsFs_ === 'function' && ssIsFs_(Number(data && data.round) || 2)) return ssSplitScannedItemBox_(data); // ★ 2026-10-29 v24 — Firestore 방식(스위치 fs 일 때만)
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  // ★ v24 — 잠금을 기다리는 사이 Firestore 방식으로 바뀌었으면(전환 직후) 시트에 쓰지 않고 Firestore 방식으로 처리
  if (typeof ssIsFsFresh_ === 'function' && ssIsFsFresh_(Number(data && data.round) || 2)) { lock.releaseLock(); return ssSplitScannedItemBox_(data); }
  try {
    if (!data.batchId || !data.invoice || !data.barcode || !data.splitQty) {
      return { ok: false, error: '필요한 값이 없습니다' };
    }
    const round = Number(data.round) || 2;
    const splitQty = Number(data.splitQty);
    if (!splitQty || splitQty <= 0) return { ok: false, error: '옮길 수량을 올바르게 입력하세요' };
    const toBox = data.toBox !== undefined && data.toBox !== null ? String(data.toBox) : '';
    const toPallet = data.toPallet !== undefined && data.toPallet !== null ? String(data.toPallet) : '';
    const normBc = normBarcode_(String(data.barcode || ''));
    // ★ 2026-09-08 신규 — updatePackScanBoxPallet과 동일한 이유. 이미 여러
    //   박스로 나뉜 상품에서 "특정 박스 조각"만 골라서 추가로 나눠야 할 때,
    //   fromBox/fromPallet을 넘기면 그 박스에서만 떼어냄(안 넘기면 예전처럼
    //   아무 기록에서나 순서대로 떼어냄 — 나뉜 적 없는 보통의 경우엔 문제 없음).
    const hasFromFilter = data.fromBox !== undefined && data.fromBox !== null && data.fromBox !== '';
    const fromBox = hasFromFilter ? String(data.fromBox) : null;
    const fromPallet = data.fromPallet !== undefined && data.fromPallet !== null ? String(data.fromPallet) : '';

    const pl = packscanSheetSafe_();
    const plLast = pl.getLastRow();
    if (plLast < 2) return { ok: false, error: '스캔 기록이 없습니다' };

    const rows = pl.getRange(2, 1, plLast - 1, 13).getValues();
    let remaining = splitQty;
    let worker = data.worker || '';
    let sku = '';
    for (let i = 0; i < rows.length && remaining > 0; i++) {
      const r = rows[i];
      if (String(r[0]) !== String(data.batchId)) continue;
      if (String(r[6]) !== String(data.invoice)) continue;
      if ((Number(r[10]) || 2) !== round) continue;
      if (r[7] !== 'pass' || r[8] === 'undone') continue;
      if (normBarcode_(r[4]) !== normBc) continue;
      if (fromBox !== null) {
        if (String(r[11] || '') !== fromBox) continue;
        if (fromPallet && String(r[12] || '') !== fromPallet) continue;
      }
      const rowNum = i + 2;
      const curQty = Number(r[9]) || 0;
      if (curQty <= 0) continue;
      worker = r[3] || worker;
      sku = r[5];
      if (curQty <= remaining) {
        // 이 기록 전체가 떼어내는 수량에 포함됨 — 취소 처리(새 기록으로 대체되므로)
        pl.getRange(rowNum, 9, 1, 1).setValue('undone');
        remaining -= curQty;
      } else {
        // 일부만 떼어내고 나머지는 원래 박스에 그대로 남김
        pl.getRange(rowNum, 10, 1, 1).setValue(curQty - remaining);
        remaining = 0;
      }
    }
    if (remaining > 0) {
      return { ok: false, error: '요청한 수량만큼 기존 스캔 기록을 찾지 못했습니다(부족분 ' + remaining + '개) — 실제 확인된 수량을 다시 확인해주세요' };
    }

    const newRow = pl.getLastRow() + 1;
    ensureSheetRoom_(pl, newRow);
    pl.getRange(newRow, 5, 1, 2).setNumberFormat('@');
    pl.getRange(newRow, 1, 1, 13).setValues([[
      data.batchId, Utilities.getUuid(), batchNow_(), worker, String(data.barcode), sku,
      data.invoice, 'pass', 'active', splitQty, round, toBox, toPallet,
    ]]);

    invalidatePackScanCache_(data.batchId); // ★ 2026-09-25 신규 — 분할로 기록이 바뀌었으므로 캐시 무효화
    bumpVersionKeepRowIdx_();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

// ★ 2026-09-08 신규(현장 요청) — 박스 하나에 여러 상품이 들어있을 때, 물건을
//   통째로 다른 박스(또는 팔렛)로 옮겼다면 한 상품씩 일일이 고치는 건 너무
//   번거로움. "이 박스에 담긴 전체 상품"을 한 번에 다른 번호로 옮기는 기능.
//   mode: 'box' — fromBox의 모든 상품을 toBox로 이동(팔렛은 그대로 유지)
//         'pallet' — fromPallet의 모든 상품(여러 박스 포함)을 toPallet으로 이동
function moveBoxOrPallet(data) {
  if (typeof ssIsFs_ === 'function' && ssIsFs_(Number(data && data.round) || 2)) return ssMoveBoxOrPallet_(data); // ★ 2026-10-29 v24 — Firestore 방식(스위치 fs 일 때만)
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  // ★ v24 — 잠금을 기다리는 사이 Firestore 방식으로 바뀌었으면(전환 직후) 시트에 쓰지 않고 Firestore 방식으로 처리
  if (typeof ssIsFsFresh_ === 'function' && ssIsFsFresh_(Number(data && data.round) || 2)) { lock.releaseLock(); return ssMoveBoxOrPallet_(data); }
  try {
    if (!data.batchId || !data.invoice || !data.mode || !data.fromValue || !data.toValue) {
      return { ok: false, error: '필요한 값이 없습니다' };
    }
    const round = Number(data.round) || 2;
    const mode = data.mode; // 'box' | 'pallet'
    const fromValue = String(data.fromValue);
    const toValue = String(data.toValue);
    const targetCol = mode === 'pallet' ? 13 : 12; // Box=12, Pallet=13

    const pl = packscanSheetSafe_();
    const plLast = pl.getLastRow();
    if (plLast < 2) return { ok: false, error: '스캔 기록이 없습니다' };

    const rows = pl.getRange(2, 1, plLast - 1, 13).getValues();
    let updated = 0;
    rows.forEach((r, i) => {
      if (String(r[0]) !== String(data.batchId)) return;
      if (String(r[6]) !== String(data.invoice)) return;
      if ((Number(r[10]) || 2) !== round) return;
      if (r[7] !== 'pass' || r[8] === 'undone') return;
      const rowVal = mode === 'pallet' ? String(r[12] || '') : String(r[11] || '');
      if (rowVal !== fromValue) return;
      const rowNum = i + 2;
      pl.getRange(rowNum, targetCol, 1, 1).setValue(toValue);
      updated++;
    });

    if (updated === 0) return { ok: false, error: (mode === 'pallet' ? '팔렛' : '박스') + ' ' + fromValue + '번에 담긴 상품을 찾지 못했습니다' };
    invalidatePackScanCache_(data.batchId); // ★ 2026-09-25 신규 — 박스/팔렛 일괄이동으로 기록이 바뀌었으므로 캐시 무효화
    bumpVersionKeepRowIdx_();
    return { ok: true, updated: updated };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

// ★ 2026-10-08 신규(현장 요청) — 스캔 검수를 다 끝낸 뒤에도 "이 상품이 몇 번 박스/팔렛에 몇 개씩
//   들어갔는지"를 한 번에 다시 나눠 저장하는 기능(박스/팔렛 배정 수정 — 주문 전체 화면용).
//   입력: { batchId, invoice, barcode, round, kind:'box'|'pallet', rows:[{n:번호, q:수량}, ...] }
//   규칙: rows 수량 합계 = 이 바코드의 현재 기록 총수량(다르면 total_mismatch로 거절 — 누가 그 사이
//   스캔했거나 화면이 오래된 경우의 안전장치). 기존 기록은 undone 처리하고 새 배정대로 기록을 다시 씀
//   (원래 작업자/SKU 유지, 수량 합계는 절대 안 변함 → 진행률·슬립 수량에 영향 없음).
function reassignPackScanBoxes(data) {
  if (typeof ssIsFs_ === 'function' && ssIsFs_(Number(data && data.round) || 2)) return ssReassignPackScanBoxes_(data); // ★ 2026-10-29 v24 — Firestore 방식(스위치 fs 일 때만)
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  // ★ v24 — 잠금을 기다리는 사이 Firestore 방식으로 바뀌었으면(전환 직후) 시트에 쓰지 않고 Firestore 방식으로 처리
  if (typeof ssIsFsFresh_ === 'function' && ssIsFsFresh_(Number(data && data.round) || 2)) { lock.releaseLock(); return ssReassignPackScanBoxes_(data); }
  try {
    if (!data.batchId || !data.invoice || !data.barcode) return { ok: false, error: '필요한 값이 없습니다' };
    const kind = data.kind === 'pallet' ? 'pallet' : 'box';
    const round = Number(data.round) || 2;
    const inRows = Array.isArray(data.rows) ? data.rows : [];
    const want = {};
    let wantSum = 0;
    for (let i = 0; i < inRows.length; i++) {
      const n = parseInt(inRows[i] && inRows[i].n, 10);
      const q = Number(inRows[i] && inRows[i].q);
      if (!n || n < 1 || !isFinite(q) || q < 0 || Math.floor(q) !== q) return { ok: false, error: 'invalid_rows' };
      if (q === 0) continue;
      if (want[n] !== undefined) return { ok: false, error: 'duplicate_number' };
      want[n] = q;
      wantSum += q;
    }
    if (wantSum <= 0) return { ok: false, error: 'invalid_rows' };

    const normBc = normBarcode_(String(data.barcode || ''));
    const pl = packscanSheetSafe_();
    const plLast = pl.getLastRow();
    if (plLast < 2) return { ok: false, error: '스캔 기록이 없습니다' };
    const rows = pl.getRange(2, 1, plLast - 1, 13).getValues();

    const matched = [];
    let total = 0;
    rows.forEach((r, i) => {
      if (String(r[0]) !== String(data.batchId)) return;
      if (String(r[6]) !== String(data.invoice)) return;
      if ((Number(r[10]) || 2) !== round) return;
      if (r[7] !== 'pass' || r[8] === 'undone') return;
      if (normBarcode_(r[4]) !== normBc) return;
      const q = Number(r[9]) || 0;
      if (q <= 0) return;
      matched.push({ rowNum: i + 2, r: r, q: q });
      total += q;
    });
    if (!matched.length) return { ok: false, error: '해당 상품의 스캔 기록을 찾지 못했습니다' };
    // ★ 2026-10-16 버그 수정(현장 발견: IN00485418) — 저장 요청이 실제로는 서버에서 성공했는데
    //   응답이 모바일 네트워크에서 유실/지연되면, 클라이언트가 자동 재시도하면서 "화면에서 본 합계(expectedTotal)"가
    //   이미 바뀌어 있어 total_mismatch로 3번 연속 실패 표시가 떴음(실제로는 첫 시도에서 저장 완료).
    //   그래서 "현재 저장된 배정이 지금 요청한 배정과 이미 완전히 같으면" 합계 검사보다 먼저 성공으로 처리함(재시도 안전).
    const cur = {};
    let hasBlank = false;
    matched.forEach(m => {
      const n = parseInt(kind === 'pallet' ? m.r[12] : m.r[11], 10);
      if (!n || n < 1) { hasBlank = true; return; }
      cur[n] = (cur[n] || 0) + m.q;
    });
    const curKeys = Object.keys(cur), wantKeys = Object.keys(want);
    if (!hasBlank && curKeys.length === wantKeys.length && wantKeys.every(k => cur[k] === want[k])) {
      const applied = data.expectedTotal !== undefined && data.expectedTotal !== null && total !== Number(data.expectedTotal);
      return { ok: true, unchanged: true, alreadyApplied: applied };
    }

    // ★ 2026-10-09 신규(현장 요청) — 수량 수정 허용. 클라이언트가 expectedTotal(화면에서 본 합계)을 보내면
    //   그 사이 다른 스캔으로 바뀌었는지만 확인하고, 새 합계가 1 이상·필요수량(maxQty) 이하이면 수량 변경을 허용.
    //   (expectedTotal 없이 오는 구버전 화면은 예전처럼 합계가 같아야만 저장)
    let qtyChanged = false;
    if (data.expectedTotal !== undefined && data.expectedTotal !== null) {
      if (total !== Number(data.expectedTotal)) return { ok: false, error: 'total_mismatch', total: total };
      if (wantSum !== total) {
        const maxQty = Number(data.maxQty) || total;
        if (wantSum > Math.max(maxQty, total)) return { ok: false, error: 'over_required', max: maxQty };
        qtyChanged = true;
      }
    } else if (total !== wantSum) {
      return { ok: false, error: 'total_mismatch', total: total };
    }

    // 반대쪽 값(박스 모드면 팔렛, 팔렛 모드면 박스)은 기존 값을 그대로 유지(없으면 '1')
    let other = '';
    for (let i = 0; i < matched.length && !other; i++) {
      other = String(kind === 'pallet' ? (matched[i].r[11] || '') : (matched[i].r[12] || ''));
    }
    if (!other) other = '1';
    const first = matched[0].r;
    const worker = first[3] || data.worker || '';
    const sku = first[5];
    const bcOrig = String(first[4]);

    const now = batchNow_();
    const newRows = Object.keys(want).map(k => Number(k)).sort((a, b) => a - b).map(n => [
      data.batchId, Utilities.getUuid(), now, worker, bcOrig, sku,
      data.invoice, 'pass', 'active', want[n], round,
      kind === 'pallet' ? other : String(n),
      kind === 'pallet' ? String(n) : other,
    ]);

    // 새 기록을 먼저 쓰고 → 기존 기록을 undone 처리(중간에 실패해도 수량이 모자라지 않도록 순서 고정)
    const startRow = pl.getLastRow() + 1;
    ensureSheetRoom_(pl, startRow + newRows.length - 1);
    pl.getRange(startRow, 5, newRows.length, 2).setNumberFormat('@');
    pl.getRange(startRow, 1, newRows.length, 13).setValues(newRows);
    matched.forEach(m => pl.getRange(m.rowNum, 9, 1, 1).setValue('undone'));

    invalidatePackScanCache_(data.batchId);
    bumpVersionKeepRowIdx_();
    return { ok: true, written: newRows.length, replaced: matched.length, qtyChanged: qtyChanged, oldTotal: total, newTotal: wantSum };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

function forceCompletePackScan(data) {
  if (typeof ssIsFs_ === 'function' && ssIsFs_(Number(data && data.round) || 2)) return ssForceCompletePackScan_(data); // ★ 2026-10-29 v24 — Firestore 방식(스위치 fs 일 때만)
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(15000);
  // ★ v24 — 잠금을 기다리는 사이 Firestore 방식으로 바뀌었으면(전환 직후) 시트에 쓰지 않고 Firestore 방식으로 처리
  if (typeof ssIsFsFresh_ === 'function' && ssIsFsFresh_(Number(data && data.round) || 2)) { lock.releaseLock(); return ssForceCompletePackScan_(data); }
  try {
    const batchId = data.batchId, invoice = data.invoice;
    if (!batchId || !invoice) return { ok: false, error: 'batchId, invoice required' };
    const worker = String(data.worker || '').trim() || '관리자(강제확정)';
    // ★ 2026-09-03 신규 — logPackScan/getPackScanState와 동일한 1차/2차 분리(Round).
    const round = Number(data.round) || 2;

    const invoiceLines = getInvoiceBatchItemsCached_(batchId, invoice);
    if (!invoiceLines.length) return { ok: true, filledLines: 0 };

    // 바코드별 필요수량 합산(같은 바코드가 여러 SKU 줄에 걸쳐 있을 수 있음)
    const reqByBarcode = {};
    const skuByBarcode = {};
    invoiceLines.forEach(l => {
      const k = normBarcode_(l.barcode);
      reqByBarcode[k] = (reqByBarcode[k] || 0) + l.reqQty;
      if (!skuByBarcode[k]) skuByBarcode[k] = { sku: l.sku, barcodeOrig: l.barcode };
    });

    const invoiceIssues = getInvoiceIssueQtyCached_(batchId, invoice);
    const issueByBarcode = {};
    invoiceIssues.forEach(iss => {
      const k = normBarcode_(iss.barcode);
      issueByBarcode[k] = (issueByBarcode[k] || 0) + iss.qty;
    });

    const pl = packscanSheetSafe_();
    // ★ 2026-09-25 수정(속도) — logPackScan과 동일한 이유로 getPackScanRowsCached_ 사용.
    const alreadyByBarcode = {};
    getPackScanRowsCached_(batchId).forEach(r => {
      if (String(r[6]) !== String(invoice)) return;
      if (r[7] !== 'pass' || r[8] === 'undone') return;
      if ((Number(r[10]) || 2) !== round) return; // ★ 2026-09-03: 1차/2차 분리
      const k = normBarcode_(r[4]);
      alreadyByBarcode[k] = (alreadyByBarcode[k] || 0) + (Number(r[9]) || 0);
    });

    const now = batchNow_();
    const rows = [];
    Object.keys(reqByBarcode).forEach(k => {
      const effReq = Math.max(0, reqByBarcode[k] - (issueByBarcode[k] || 0));
      const already = alreadyByBarcode[k] || 0;
      const remaining = effReq - already;
      if (remaining <= 0) return;
      const info = skuByBarcode[k] || {};
      rows.push([batchId, Utilities.getUuid(), now, worker, info.barcodeOrig || k, info.sku || '', invoice, 'pass', 'active', remaining, round]);
    });

    if (rows.length) {
      const startRow = pl.getLastRow() + 1;
      ensureSheetRoom_(pl, startRow + rows.length - 1);
      pl.getRange(startRow, 5, rows.length, 2).setNumberFormat('@'); // Barcode, SKU 텍스트 고정
      pl.getRange(startRow, 1, rows.length, 11).setValues(rows);
      invalidatePackScanCache_(batchId); // ★ 2026-09-25 신규 — 강제확정으로 기록이 추가됐으므로 캐시 무효화
      bumpVersionKeepRowIdx_();
    }
    return { ok: true, filledLines: rows.length };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

function getPackScanState(batchId, invoice, round) {
  try {
    if (!batchId) return { ok: false, error: 'batchId required' };
    if (!invoice) return { ok: false, error: 'invoice required' };
    // ★ 2026-09-03 신규 — logPackScan과 동일한 1차/2차 분리(Round). round를 안 넘기면
    //   기존과 동일하게 2(2차/총량 Pack Verify 기본값)로 취급되어 총량피킹은 영향 없음.
    round = Number(round) || 2;
    if (typeof ssIsFs_ === 'function' && ssIsFs_(round)) return ssGetPackScanState_(batchId, invoice, round); // ★ 2026-10-29 v24 — Firestore 방식(스위치 fs 일 때만)

    // ★ 2026-09-01 수정(속도) — logPackScan과 완전히 동일한 이유. 스캔 1번마다
    //   화면이 곧바로 이 함수를 다시 불러서(진행률 카드 갱신용) BatchItems/IssueLog
    //   전체를 또 한 번 읽고 있었음 — 사실상 스캔 1번에 무거운 전체 시트 읽기가
    //   2번(logPackScan 안에서 1번 + 이 함수에서 1번) 일어나던 것. 같은 20초
    //   캐시를 재사용하면, logPackScan이 이미 캐시를 채워둔 직후라 이 호출은
    //   사실상 공짜(캐시 히트)가 됨.
    const rawLines = getInvoiceBatchItemsCached_(batchId, invoice);
    // 패킹검증은 바코드 단위로 매칭하므로, 같은 바코드를 쓰는 줄들을 하나로 합침
    // ★ 2026-09-14 버그 수정(현장 발견) — 서로 완전히 다른 SKU·제품명·바코드인데
    //   화면에는 두 상품이 이름/SKU가 이어붙여진 채 하나로 합쳐져 나타나고, 그중
    //   하나는 독립된 줄로 아예 안 보이는 사고가 있었음. 이 병합 로직 자체(같은
    //   바코드=한 줄) 때문인데, 지금까지는 병합돼도 화면엔 전혀 티가 안 나서
    //   "왜 합쳐졌는지" 확인할 방법이 없었음. 이제 병합이 일어나면 원본 각
    //   SKU의 실제 바코드 값까지 그대로 skuBreakdown에 담아서 내려줌 — 화면에서
    //   "이 두 SKU가 정말 같은 바코드로 등록돼 있는지" 바로 확인 가능해짐.
    const linesByBarcode = {};
    rawLines.forEach(l => {
      const k = normBarcode_(l.barcode);
      if (!linesByBarcode[k]) linesByBarcode[k] = { barcode: l.barcode, skus: [], names: [], reqQty: 0, items: [] };
      linesByBarcode[k].skus.push(l.sku);
      linesByBarcode[k].names.push(l.name);
      linesByBarcode[k].reqQty += l.reqQty;
      linesByBarcode[k].items.push({ sku: l.sku, name: l.name, barcode: l.barcode, reqQty: l.reqQty });
    });

    const invoiceIssues = getInvoiceIssueQtyCached_(batchId, invoice);
    const issueQtyByBarcode = {};
    invoiceIssues.forEach(iss => {
      const k = normBarcode_(iss.barcode);
      issueQtyByBarcode[k] = (issueQtyByBarcode[k] || 0) + iss.qty;
    });

    // ★ 2026-09-25 수정(속도, 현장 지적 — "인보이스 선택하면 로딩이 오래
    //   걸린다") — PackScanLog 전체를 매번 읽는 대신 getPackScanRowsCached_로
    //   배치 단위 캐싱된 목록을 씀. 자세한 이유는 getPackScanRowsCached_ 주석 참고.
    const packedByBarcode = {};
    const boxPalletByBarcode = {};
    // ★ 2026-09-08 신규(현장 지적) — "같은 SKU는 절대 여러 박스에 안 나뉜다"는
    //   원칙이 있었는데, 실제로 수량이 많은 SKU가 물리적으로 여러 박스에
    //   나뉘어 담기는 경우가 있어서 분할 기능(splitScannedItemBox)을 새로
    //   만들었음. 그런데 화면 목록은 여전히 바코드당 "마지막에 기록된 박스"만
    //   보여주는 구조라, 30개는 Box 1에 그대로 있는데 화면엔 Box 2(나중에
    //   나뉜 쪽)만 보이고 Box 1 몫이 안 보이는 문제가 있었음. 바코드별로
    //   박스마다 수량을 따로 집계해서, 여러 박스에 걸쳐 있으면 전부 보여줌.
    const boxBreakdownByBarcode = {};
    // ★ 2026-10-08 신규 — 스캔 후 "박스/팔렛 배정 수정"용. 바코드별로 (박스,팔렛)마다 실제 기록 수량을
    //   전부(번호가 비어있는 미배정 몫 포함) 집계. history는 최근 40건만 내려가므로 이걸로 대체.
    const assignByBarcode = {};
    const history = [];
    getPackScanRowsCached_(batchId).forEach(r => {
      if (String(r[6]) !== String(invoice)) return;
      if ((Number(r[10]) || 2) !== round) return; // ★ 2026-09-03: 1차/2차 분리 — 다른 라운드 기록은 아예 안 보여줌
      const entry = { packScanId: r[1], time: String(r[2]), worker: r[3], barcode: String(r[4]), sku: String(r[5]), result: r[7], status: r[8], qty: Number(r[9]) || 0, box: String(r[11] || ''), pallet: String(r[12] || '') };
      history.push(entry);
      if (r[8] === 'undone') return;
      if (r[7] !== 'pass') return;
      const k = normBarcode_(r[4]);
      packedByBarcode[k] = (packedByBarcode[k] || 0) + entry.qty;
      if (entry.qty > 0) {
        if (!assignByBarcode[k]) assignByBarcode[k] = {};
        const ak = entry.box + '|' + entry.pallet;
        if (!assignByBarcode[k][ak]) assignByBarcode[k][ak] = { box: entry.box, pallet: entry.pallet, qty: 0 };
        assignByBarcode[k][ak].qty += entry.qty;
      }
      // 마지막으로 기록된 박스/팔렛 값 — 분할 없이 한 박스에만 있는 보통의
      // 경우, 화면 상단의 "Box N" 표시 및 다음 스캔 기본값 등에 그대로 사용.
      if (entry.box || entry.pallet) boxPalletByBarcode[k] = { box: entry.box, pallet: entry.pallet };
      // 박스별 수량 집계 — 분할된 경우 여기서 여러 항목으로 쌓임.
      if (entry.box || entry.pallet) {
        if (!boxBreakdownByBarcode[k]) boxBreakdownByBarcode[k] = {};
        const bk = entry.box + '|' + entry.pallet;
        if (!boxBreakdownByBarcode[k][bk]) boxBreakdownByBarcode[k][bk] = { box: entry.box, pallet: entry.pallet, qty: 0 };
        boxBreakdownByBarcode[k][bk].qty += entry.qty;
      }
    });
    history.sort((a, b) => String(b.time).localeCompare(String(a.time)));

    const lines = Object.entries(linesByBarcode).map(([k, l]) => {
      const issueQty = issueQtyByBarcode[k] || 0;
      const effectiveReq = Math.max(0, l.reqQty - issueQty);
      const packed = Math.min(packedByBarcode[k] || 0, effectiveReq);
      const bp = boxPalletByBarcode[k] || { box: '', pallet: '' };
      const breakdownObj = boxBreakdownByBarcode[k] || {};
      const breakdownList = Object.values(breakdownObj);
      return {
        barcode: l.barcode, sku: l.skus.join('+'), name: l.names[0],
        reqQty: l.reqQty, issueQty: issueQty, effectiveReq: effectiveReq,
        packed: packed, complete: packed >= effectiveReq,
        box: bp.box, pallet: bp.pallet,
        // ★ 2026-09-08 신규 — 박스가 2개 이상으로 나뉜 경우만 채워짐(보통은 빈 배열).
        boxBreakdown: breakdownList.length > 1 ? breakdownList : [],
        // ★ 2026-10-08 신규 — 이 바코드의 실제 기록 전체(박스/팔렛별 수량, 번호 없는 몫 포함).
        assign: Object.values(assignByBarcode[k] || {}),
        // ★ 2026-09-14 신규 — 서로 다른 SKU 2개 이상이 같은 바코드로 묶인
        //   경우만 채워짐(보통은 빈 배열). 각 SKU의 원본 바코드 값을 그대로
        //   담아서, 정말 데이터에 같은 바코드로 들어있는지 화면에서 확인 가능.
        // ★ 2026-09-14 버그 수정(현장 발견) — 같은 SKU가 피킹 위치 분할 등의
        //   이유로 여러 줄로 나뉘어 있을 뿐인 정상 케이스(예: 60개+60개=120개)
        //   까지 "서로 다른 SKU"로 잘못 경고하던 문제. 실제로 SKU 값 자체가
        //   서로 다른 경우에만 경고를 띄우도록 제한.
        skuBreakdown: (new Set(l.items.map(it => it.sku))).size > 1 ? l.items : [],
      };
    });
    lines.sort((a, b) => String(a.name).localeCompare(String(b.name)));

    const totalReq = lines.reduce((a, l) => a + l.effectiveReq, 0);
    const totalPacked = lines.reduce((a, l) => a + l.packed, 0);
    const complete = lines.length > 0 && lines.every(l => l.complete);
    const wrongCount = history.filter(h => h.result === 'wrong' && h.status !== 'undone').length;

    return {
      ok: true, lines: lines, totalReq: totalReq, totalPacked: totalPacked,
      complete: complete, history: history.slice(0, 40), wrongCount: wrongCount,
    };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== ③b clearSlot (★ 2026-07-14 신규) =====================
 * "패킹완료·슬롯비우기" 버튼 — 그 고객사분이 실제로 패킹팀에 넘어가서 물리적으로
 * 자리가 빈 시점에 눌러야 함. 시스템이 "완료(done)"라고 판정한 것과 실물이
 * 진짜 빠진 것은 다를 수 있어서, 완료 안 된 슬롯은 절대 못 비우게 안전장치를 둠.
 * 입력: { batchId, invoice }
 * ============================================================ */
// ★ v30 — 배치 사본 표시는 잠금이 풀린 뒤 한 번(원래 내용은 clearSlot_bsCore_)
function clearSlot(data) { return _bsPW_(function () { return clearSlot_bsCore_(data); }); }
function clearSlot_bsCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(15000);
  try {
    const batchId = data.batchId, invoice = data.invoice;
    if (!batchId || !invoice) return { ok: false, error: 'batchId, invoice required' };

    // 안전장치: 정말로 완료(수량 100%)됐는지 재확인 없이 그냥 비우면, 아직
    // 스캔 안 끝난 자리를 실수로 다음 배치에 내줄 위험이 있음
    const sp = getSlotProgress(batchId);
    if (!sp.ok) return { ok: false, error: '슬롯 상태 확인 실패: ' + sp.error };
    const slot = sp.slots.find(s => String(s.invoice) === String(invoice));
    if (!slot) return { ok: false, error: '해당 슬롯을 찾을 수 없습니다' };
    if (slot.status !== 'done') {
      return { ok: false, error: '아직 완료되지 않은 슬롯은 비울 수 없습니다 (' + slot.scanned + '/' + slot.totalQty + ')' };
    }

    const bc = bcustSheet_();
    const last = bc.getLastRow();
    const rows = bc.getRange(2, 1, last - 1, 10).getValues();
    let found = false;
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) !== String(batchId)) continue;
      if (String(rows[i][1]) !== String(invoice)) continue;
      bc.getRange(i + 2, 10).setValue(batchNow_());
      _bsD_('bc', batchId); // ★ v30 — 배치 사본(쓴 직후)
      bumpBatchVer_(batchId); // ★ v28 — 슬롯 비움 → TV 다음 동기화에 바로
      found = true;
      break;
    }
    if (!found) return { ok: false, error: '해당 고객사 행을 찾지 못했습니다' };

    // ★ 2026-08-03 설계 변경(매니저 요청) — 예전엔 슬롯이 비워지는 즉시 다른
    //   대기 고객사를 자동으로 그 번호에 채워 넣었음(아래 옛 로직 참고). 그런데
    //   이게 "완료(핑크)되면 그 오더 정보가 TV에서 사라지고 다른 고객사로
    //   바뀌어버린다"는 문제로 이어졌음 — 패킹/출고 작업자가 핑크로 바뀐 뒤에도
    //   그 오더 정보를 계속 보면서 물건을 챙겨가야 하는데, 자동교체 때문에
    //   화면에서 없어져버렸음. 이제 슬롯비우기를 눌러도 그 자리는 원래 고객사
    //   정보를 그대로 유지하고("Cleared" 시각만 기록), 이 배치 안에서는 어떤
    //   슬롯도 자동으로 다른 고객사로 바뀌지 않음. 배치 전체를 바꾸고 싶으면
    //   "다른 배치" 버튼으로 완전히 다른 배치를 불러오는 것으로만 가능함.
    const autoFilled = null;

    // ★ 2026-07-23 신규 — 기존 검수 시스템(sk-worker 앱, Jobs 시트) 자동 반영.
    //   총량피킹 스캔+이슈등록 = 사실상 검수와 같은 작업인데, 지금까지는
    //   작업자가 sk-worker 앱에서 같은 송장에 대해 또 PASS/이슈를 중복
    //   입력해야 했음. "패킹완료·슬롯비우기"는 사람이 마지막으로 눈으로
    //   확인하고 누르는 확정 동작이라(스캔만으로 뜨는 "완료"보다 신뢰도가
    //   높음 — 스캔 실수로 잠깐 완료 떴다 취소되는 경우가 있어서 그 시점엔
    //   반영하지 않기로 함), 이 시점에 saveInspection()을 그대로 호출해서
    //   sk-worker와 완전히 동일한 방식(PASS / ⚠ ISSUES(N))으로 Jobs 시트에
    //   자동 기록함 — 작업자가 sk-worker 앱에 따로 또 입력할 필요 없어짐.
    //   (Invoice가 Jobs 시트에 없는 경우 saveInspection이 조용히 ok:false만
    //   반환하고 끝나서, 총량피킹 전용 주문이어도 슬롯비우기 자체는 영향 없음)
    try {
      const activeIssues = slot.issues || [];
      saveInspection({
        invoice: invoice,
        pass: activeIssues.length === 0,
        issues: activeIssues.map(i => ({ type: i.reason, barcode: i.barcode, qty: i.qty })),
        memo: '총량피킹에서 자동 반영됨' + (data.worker ? (' · 작업자: ' + data.worker) : ''),
        inspector: data.worker || '',
        inspectedAt: batchNow_(),
        inspEndAt: batchNow_(),
      });
    } catch (syncErr) {
      // 검수 시스템 반영이 실패해도 슬롯비우기 자체는 정상 진행되도록 조용히 무시하고 로그만 남김
      Logger.log('saveInspection 자동 반영 실패 (invoice=' + invoice + '): ' + String(syncErr));
    }

    bumpVersionKeepRowIdx_();
    return { ok: true, autoFilled: autoFilled };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

/* ===================== ①-2 setActiveBatch / getActiveBatch (★ 2026-07-23 신규) =====================
 * 목적: 매니저가 PC에서 배치를 "이어서 작업"하면, 그건 그 PC 화면에만
 *       적용되고 서버엔 아무 기록이 안 남아서 다른 기기(작업자 폰 등)는
 *       여전히 "완료 처리 안 된 배치" 확인 화면을 각자 따로 클릭해야 했음.
 *       → 매니저가 배치를 선택하면 서버에 "지금 활성 배치는 이거다"라고
 *       기록해두고, 다른 기기들은 페이지를 열 때 이 기록을 확인해서
 *       클릭 없이 자동으로 같은 배치를 불러오게 함.
 *       (PropertiesService는 시트가 아니라 스크립트에 딸린 간단한
 *       키-값 저장소라, 값 하나 저장하기엔 이게 훨씬 가볍고 빠름)
 * ============================================================ */
function setActiveBatch(data) {
  try {
    if (!data.batchId) return { ok: false, error: 'batchId required' };
    PropertiesService.getScriptProperties().setProperty('activeBatchId', String(data.batchId));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function clearActiveBatch() {
  try {
    PropertiesService.getScriptProperties().deleteProperty('activeBatchId');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function getActiveBatch() {
  try {
    const id = PropertiesService.getScriptProperties().getProperty('activeBatchId');
    if (!id) return { ok: true, batch: null };
    const res = getBatch(id);
    // 활성으로 기록된 배치가 이미 완료 처리됐거나 삭제된 경우, 기록을 정리하고 없다고 응답
    if (!res.ok || !res.batch || res.batch.status === 'completed') {
      PropertiesService.getScriptProperties().deleteProperty('activeBatchId');
      return { ok: true, batch: null };
    }
    return res;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}


/* ===================== ③c getOccupiedSlots (★ 2026-07-14 신규) =====================
 * 완료 처리 안 된(활성 상태) 모든 배치를 통틀어, 아직 "비워지지" 않은
 * 슬롯 번호 전체를 반환. 새 배치를 만들 때 이 목록을 피해서 자동배정하기 위함
 * (어제 배치가 아직 안 끝났는데 오늘 배치가 같은 슬롯 번호를 또 쓰는 사고 방지).
 * 입력: 없음 (오늘/이전 날짜 상관없이 완료 처리 안 된 배치 전부 대상)
 * ============================================================ */
function getOccupiedSlots() {
  try {
    const bSh = batchesSheet_();
    const bLast = bSh.getLastRow();
    const openBatchIds = {};
    if (bLast >= 2) {
      bSh.getRange(2, 1, bLast - 1, 7).getValues().forEach(r => {
        if (String(r[2] || '') !== 'completed') openBatchIds[String(r[0])] = String(r[1]);
      });
    }
    if (!Object.keys(openBatchIds).length) return { ok: true, occupied: [] };

    const bc = bcustSheet_();
    const bcLast = bc.getLastRow();
    const occupied = [];
    if (bcLast >= 2) {
      bc.getRange(2, 1, bcLast - 1, 10).getValues().forEach(r => {
        const batchId = String(r[0]);
        if (!(batchId in openBatchIds)) return;
        if (!r[7] && r[7] !== 0) return; // 슬롯 미배정
        if (r[9]) return; // 이미 비워짐(Cleared 값 있음) → 재사용 가능하니 목록에서 제외
        occupied.push({
          slotNum: r[7], batchId: batchId, batchDate: openBatchIds[batchId],
          customer: r[2], invoice: r[1],
        });
      });
    }
    return { ok: true, occupied: occupied };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== ③d autoClearStaleDoneSlots (★ 2026-07-14 신규) =====================
 * "패킹완료·슬롯비우기" 버튼을 깜빡했을 때 대비한 안전망. 매일 새벽 자정에
 * Apps Script 트리거로 자동 실행되도록 설정 (아래 안내 참고).
 * 규칙: 완료(done)됐고 + 그 배치 날짜가 "오늘"이 아닌(=밤새 지난) 슬롯만 자동으로 비움.
 *   같은 날 안에서는 절대 자동으로 안 비움 (패킹팀이 아직 못 치웠을 수 있어서) —
 *   반드시 하룻밤 지난 것만 안전하게 자동 처리.
 *
 * ★ Apps Script 트리거 등록 방법 (직접 한번만 설정하면 매일 자동 실행됨):
 *   1) Apps Script 에디터 왼쪽 시계 아이콘(트리거) 클릭
 *   2) 우측 하단 "트리거 추가" 클릭
 *   3) 실행할 함수: autoClearStaleDoneSlots 선택
 *   4) 이벤트 소스: "시간 기반" 선택
 *   5) 시간 기반 트리거 유형: "일 타이머" 선택
 *   6) 시간대: "오전 12시~오전 1시" 선택 (자정 직후)
 *   7) 저장
 * ============================================================ */
// ★ v30 — 배치 사본 표시는 잠금이 풀린 뒤 한 번
function autoClearStaleDoneSlots() { return _bsPW_(function () { return autoClearStaleDoneSlots_bsCore_(); }); }
function autoClearStaleDoneSlots_bsCore_() {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(15000);
  try {
    const today = fmtDate_(new Date(), batchTz_(), 'yyyy-MM-dd');
    const bSh = batchesSheet_();
    const bLast = bSh.getLastRow();
    const openBatchDates = {}; // batchId -> date, 완료처리 안 된 배치만
    if (bLast >= 2) {
      bSh.getRange(2, 1, bLast - 1, 7).getValues().forEach(r => {
        if (String(r[2] || '') !== 'completed') openBatchDates[String(r[0])] = String(r[1]);
      });
    }

    const bc = bcustSheet_();
    const bcLast = bc.getLastRow();
    if (bcLast < 2) return;
    const rows = bc.getRange(2, 1, bcLast - 1, 10).getValues();

    let clearedCount = 0;
    for (let i = 0; i < rows.length; i++) {
      const batchId = String(rows[i][0]);
      if (!(batchId in openBatchDates)) continue;
      if (openBatchDates[batchId] === today) continue; // 오늘 생성된 배치는 자동 비움 대상 아님 (하룻밤 지난 것만)
      if (!rows[i][7] && rows[i][7] !== 0) continue; // 슬롯 미배정
      if (rows[i][9]) continue; // 이미 비워짐

      const sp = getSlotProgress(batchId);
      if (!sp.ok) continue;
      const slot = sp.slots.find(s => String(s.invoice) === String(rows[i][1]));
      if (!slot || slot.status !== 'done') continue; // 완료된 것만 자동 비움 대상

      bc.getRange(i + 2, 10).setValue('auto:' + batchNow_());
      bumpBatchVer_(batchId); // ★ v28
      _bsD_('bc', batchId); // ★ v30 — 배치 사본(쓴 직후 — 같은 반복의 다음 슬롯 확인도 새 값으로)
      clearedCount++;
    }
    if (clearedCount) bumpVersionKeepRowIdx_();
    Logger.log('autoClearStaleDoneSlots: ' + clearedCount + '개 슬롯 자동 비움');
  } finally {
    lock.releaseLock();
  }
}

/* ===================== ④ logScan =====================
 * 입력: { batchId, worker, barcode, sku, slot, customer, invoice, result }
 * result: 'pass' | 'over' | 'error'
 * ============================================================ */
/* ===================== ④-0 syncInspectionFromPicking_ (★ 2026-07-24 신규) =====================
 * 목적: 원래 개별오더 관리 시스템(fulfillment 대시보드 + sk-worker 앱)에서 하던
 * "검수(Inspection)"를, 요즘 현장에서는 sk-worker 앱을 건너뛰고 총량피킹
 * (batch.html) 스캔으로 대체하고 있어서, 그 스캔 결과가 자동으로 같은
 * 스프레드시트의 Jobs 탭 Inspection 컬럼(PASS/ISSUES)에도 반영되도록 연결.
 *
 * 동작: 이 인보이스의 "실제 필요수량(effectiveTotal = 총수량 - 활성 이슈수량)"과
 * "실제 스캔 통과 수량"을 다시 계산해서, 지금 이 순간 완료 상태인지 판정.
 * Jobs 시트에 이미 기록된 값과 다르면(=방금 상태가 바뀌었으면)만 saveInspection()을
 * 호출해서 갱신 — 스캔마다 매번 시트에 쓰지 않고, 실제로 상태가 바뀔 때만 씀.
 *
 * 호출 시점: logScan (스캔이 완료를 만들 수 있음), logIssue/undoIssue/editIssue
 * (이슈 등록·취소·수정으로 필요수량 자체가 바뀌어 완료 여부가 뒤집힐 수 있음).
 *
 * ⚠ 이 연동은 100% best-effort임 — 여기서 에러가 나도 원래 스캔/이슈 처리
 * 자체는 절대 실패하면 안 되므로, 호출부에서 항상 try/catch로 감싸서 씀.
 * 입력: { batchId, invoice, worker }
 * ================================================================================ */
function syncInspectionFromPicking_(batchId, invoice, worker, force, round) {
  if (!batchId || !invoice) return;
  // ★ 2026-09-03 신규 — 단독 오더 1차(taken)/2차(verified) 스캔 기록을 완전히
  //   분리해서 반영하기 위한 round. 안 넘기면(=logScan/logIssue/undoIssue 등
  //   기존 호출부) 예전과 동일하게 모든 라운드를 합쳐서 계산함 — 그 호출부들은
  //   이 수정으로 전혀 영향받지 않음.

  // ★ v32 (2026-11-02 속도 — 03 스캔마다 1.5~2.3초) — 미완료 판정을 BatchCustomers 전체 읽기보다 먼저 함.
  //   상품줄(캐시)이 있으면 필요수량을 상품줄로 계산하므로 BatchCustomers 의 총수량은 쓰이지 않음 → 미완료면 BatchCustomers 를 읽지 않고 끝(결과 동일:
  //   예전에도 미완료면 아무것도 안 씀, 이 배치에 없는 인보이스여도 아무것도 안 씀). 완료일 때만 예전처럼 BatchCustomers 로 확인 후 진행.
  //   상품줄이 없거나 계산 실패면 _syncInspCore_ 가 예전 순서 그대로 처리.
  //   단독 오더(STANDALONE)는 스캔 경로에서 불리지 않고(완료 버튼 등), 문서를 한 번 더 읽게 되므로 사전 확인을 하지 않음 — 예전 그대로.
  if (batchId !== STANDALONE_BATCH_ID) try {
    const pre = _syncInspPrecheck_(batchId, invoice, round);
    _pmMark_('i.pre'); // ★ 2026-11-06 v38 — 측정만(완료 버튼 저장 중일 때만 기록됨)
    if (pre && pre.incomplete) return;
  } catch (ePre) { /* 사전 확인 실패 — 아래 예전 방식 그대로 */ }
  return _syncInspCore_(batchId, invoice, worker, force, round);
}
// 미완료 사전 확인 — 아래 _syncInspCore_ 의 2)·3) 계산과 같은 식(상품줄이 있을 때만). 반환 { incomplete: true } 이면 확실히 미완료.
function _syncInspPrecheck_(batchId, invoice, round) {
  const lines = getInvoiceBatchItemsCached_(batchId, invoice);
  if (!lines || !lines.length) return null; // 상품줄 없음 → 예전 방식(총수량 사용)
  const iss = getInvoiceIssueQtyCached_(batchId, invoice);
  let issueQty = 0;
  const reqByK = {}, issByK = {};
  lines.forEach(l => { const k = normBarcode_(l.barcode); reqByK[k] = (reqByK[k] || 0) + (Number(l.reqQty) || 0); });
  iss.forEach(x => { issueQty += x.qty; const k = normBarcode_(x.barcode); issByK[k] = (issByK[k] || 0) + (Number(x.qty) || 0); });
  let effectiveTotal = 0;
  const effReq = {}; // ★ v69
  Object.keys(reqByK).forEach(k => { effReq[k] = Math.max(0, reqByK[k] - (issByK[k] || 0)); effectiveTotal += effReq[k]; });
  let scanned;
  if (_inspPerSkuOn_()) {
    const byK = _syncInspScanned_(batchId, invoice, round, true);
    if (byK === null) return null;
    scanned = _inspCovered_(effReq, byK); // ★ v69 — 상품별 충족만 인정
  } else {
    scanned = _syncInspScanned_(batchId, invoice, round);
    if (scanned === null) return null;
  }
  const isIssueOnly = issueQty > 0 && effectiveTotal === 0;
  const isComplete = (effectiveTotal > 0 && scanned >= effectiveTotal) || isIssueOnly;
  return isComplete ? null : { incomplete: true };
}
// 3) 과 같은 스캔 합계 — Firestore 방식이면 문서 행(같은 실행 안에서는 방금 저장한 값 재사용), 시트 방식이면 null(사전 확인 생략 → 예전 방식)
// ★ v69 — 상품별 충족 판정 스위치(기본 켜짐)
function _inspPerSkuOn_() {
  try { return PropertiesService.getScriptProperties().getProperty('INSP_PER_SKU_OFF') !== '1'; } catch (e) { return true; }
}
// ★ v69 — 상품(바코드)별 충족 수량 합계. effReq = {정규화바코드: 필요−이슈(≥0)}, byKey = {'정규화바코드|SKU': 순 스캔(음수 가능)}.
//   키마다 0 밑으로 안 내려가게 고정(예전과 같음) → 바코드별로 합침 → 필요수량까지만 인정.
function _inspCovered_(effReq, byKey) {
  const byBc = {};
  Object.keys(byKey).forEach(k => {
    const bc = String(k).split('|')[0];
    byBc[bc] = (byBc[bc] || 0) + Math.max(0, Number(byKey[k]) || 0);
  });
  let covered = 0;
  Object.keys(effReq).forEach(bc => { covered += Math.min(Math.max(0, Number(effReq[bc]) || 0), byBc[bc] || 0); });
  return covered;
}
function _syncInspScanned_(batchId, invoice, round, wantMap) {
  const byK = {};
  if (batchId === STANDALONE_BATCH_ID) {
    return null; // 단독 오더는 사전 확인 안 함(위 설명)
  } else {
    const rows = (typeof ss3RowsForInvoice_ === 'function') ? ss3RowsForInvoice_(batchId, invoice) : null;
    if (!rows) return null;
    rows.forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      if (String(r[8]) !== String(invoice)) return;
      if (r[10] === 'undone') return;
      if (r[9] !== 'pass') return;
      const key = normBarcode_(r[4]) + '|' + String(r[5]);
      byK[key] = (byK[key] || 0) + (Number(r[11]) || 0);
    });
  }
  if (wantMap) return byK; // ★ v69
  let scanned = 0;
  Object.keys(byK).forEach(k => { scanned += Math.max(0, byK[k]); });
  return scanned;
}
/* ═══════════════════════════════════════════════════════════
 * ★ 2026-11-06 v39 (로드맵 3단계 — 검수 결과 쓰기 빠르게, 결과는 즉시 유지)
 *   v38 측정: 완료 버튼 저장의 insp 구간 5~10초 = 고객사(1~2s)+이슈(~2s)+상품줄(~3s)+스캔합산(~2s)+Jobs 줄 찾기(1.5~2.6s).
 *   그런데 대부분은 "이미 Jobs에 같은 값이 있어서 쓸 것이 없는" 반복 계산이었음(예: IN00492203 3번 모두 i.save=0).
 *   A) 반복 계산 건너뛰기: 마지막으로 확인한 Jobs 값을 인보이스별로 기억(6시간). 다음 일반 호출(force 아님) 때
 *      ①그 사이 이슈가 하나도 안 바뀌었고(배치 사본 'il' 버전 동일) ②Jobs 그 줄의 값이 기억한 값과 같으면
 *      → 결과가 달라질 수 없으므로 계산 전체를 건너뜀. (완료 판정은 되돌리지 않는 규칙이라 스캔이 늘어도 값은 같음.
 *      값을 바꾸는 이슈 등록/수정/취소·관리자 복구는 force 호출 → 언제나 전체 계산.)
 *      하나라도 다르거나 확인 실패 → 예전과 똑같이 전체 계산.
 *   B) Jobs 줄 위치 기억: 인보이스가 Jobs 몇 번째 줄인지 기억하고, 그 줄의 인보이스 칸이 그대로면 바로 씀.
 *      줄이 바뀌었거나(정렬·삭제) 처음이면 예전처럼 인보이스 열 전체에서 찾음.
 *   스위치: 스크립트 속성 INSP_FAST_OFF=1 이면 A·B 모두 끄고 v38과 똑같이 동작.
 * ═══════════════════════════════════════════════════════════ */
function _inspFastOn_() {
  try { return PropertiesService.getScriptProperties().getProperty('INSP_FAST_OFF') !== '1'; } catch (e) { return false; }
}
function _inspMemoKey_(batchId, invoice, round) { return 'insMemo1_' + String(batchId) + '_' + String(invoice).trim() + '_' + (round ? Number(round) : 0); }
function _inspJobsRowKey_(invoice) { return 'insJobsRow1_' + String(invoice).trim(); }
// 이슈가 바뀌면 달라지는 표시(배치 사본 'il' 버전). 사본 스위치가 꺼져 있거나 캐시 장애면 '' → 기억 사용 안 함(안전)
// ★ v41 — 'bi' 등 다른 사본에도 같은 방식. 키에 넣으므로 짧게(MD5 → 22자). 못 믿으면 ''
function _inspSigOf_(kind, batchId) {
  try {
    if (typeof bsVerNow_ !== 'function' || typeof bsOn_ !== 'function' || !bsOn_(kind)) return '';
    const v = bsVerNow_(kind, batchId) || {};
    const keys = Object.keys(v).sort();
    if (!keys.length) return '';
    const sig = keys.map(function (k) { return k + '=' + v[k]; }).join('&');
    if (sig.indexOf('=x') >= 0) return '';
    return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, sig)).replace(/=+$/, '');
  } catch (e) { return ''; }
}
function _inspIlSig_(batchId) {
  try {
    if (typeof bsVerNow_ !== 'function' || typeof bsOn_ !== 'function' || !bsOn_('il')) return '';
    const v = bsVerNow_('il', batchId) || {};
    const keys = Object.keys(v).sort();
    if (!keys.length) return '';
    const sig = keys.map(function (k) { return k + '=' + v[k]; }).join('&');
    return sig.indexOf('=x') >= 0 ? '' : sig; // 'x' = 이번엔 믿지 않는 버전
  } catch (e) { return ''; }
}
// Jobs에서 이 줄의 인보이스 칸이 이 인보이스(또는 그 분할 줄)인지
function _inspRowMatches_(cellText, invoice, savedText) {
  const t = String(cellText || '').trim(), inv = String(invoice).trim();
  if (!t) return false;
  if (savedText) return t === String(savedText).trim();
  return t === inv;
}
// 기억된 줄을 한 번에 읽기(인보이스 칸 + Inspection 칸) — 맞으면 {row, val}, 아니면 null
function _inspReadRememberedRow_(jobsSheet, invoice) {
  try {
    const c = CacheService.getScriptCache();
    const raw = c.get(_inspJobsRowKey_(invoice));
    if (!raw) return null;
    const m = JSON.parse(raw);
    const row = Number(m && m.row);
    if (!(row >= 2) || row > jobsSheet.getLastRow()) return null;
    const vals = jobsSheet.getRange(row, 1, 1, 19).getValues()[0];
    if (!_inspRowMatches_(vals[0], invoice, m.text)) return null;
    return { row: row, val: String(vals[18] || '').trim(), text: String(vals[0] || '').trim() };
  } catch (e) { return null; }
}
function _inspRememberRow_(invoice, row, text) {
  // 검토 반영 — 분할 주문(IN.._1 등)으로 찾은 줄은 기억하지 않음(나중에 정확히 같은 인보이스 줄이 생기면 그쪽을 써야 하므로 매번 예전처럼 찾음)
  if (String(text || '').trim() !== String(invoice).trim()) return;
  try { CacheService.getScriptCache().put(_inspJobsRowKey_(invoice), JSON.stringify({ row: row, text: String(text || '').trim() }), 21600); } catch (e) { /* 무시 */ }
}
function _inspRememberResult_(batchId, invoice, round, val, ilSig, row) {
  if (!ilSig || !val) return;
  // 검토 반영 — 10분만 기억(배치 사본이 10분마다 다시 만들어지는 주기와 같음): 혹시 이슈 버전 표시가 빠진 수정이 있어도 최대 10분 뒤엔 예전처럼 다시 계산
  try { CacheService.getScriptCache().put(_inspMemoKey_(batchId, invoice, round), JSON.stringify({ v: val, il: ilSig, row: row }), 600); } catch (e) { /* 무시 */ }
}
function _inspForgetResult_(batchId, invoice, round) {
  try { CacheService.getScriptCache().remove(_inspMemoKey_(batchId, invoice, round)); } catch (e) { /* 무시 */ }
}

// ★ v67 — 늦은 채우기일 때만 마지막 스캔 시각, 아니면 예전과 똑같이 지금 시각(작업자 이름은 v68 부터 _syncInspCore_ 안의 _lastScan)
function _inspLateEnd_() {
  if (__INSP_LATE_ && __INSP_LATE_.has) { const ms = _inspKeyMs_(__INSP_LATE_.k); if (!isNaN(ms)) return new Date(ms).toISOString(); } // 변환은 저장할 때 1번만
  return new Date().toISOString();
}
// ★ v68 — 스캔 줄 1개를 '마지막 정상 스캔' 기록에 반영(수량>0 만). 시각이 더 늦거나, 둘 다 시각을 모르면 뒤에 쌓인 줄 우선.
//   속도: 줄마다 시각 변환 서비스(Utilities.parseDate)를 부르지 않음 — Date 는 밀리초, 'yyyy-MM-dd H:mm:ss' 글자는 자리를 맞춘 글자 그대로 비교
//   (같은 형식끼리는 글자 순서 = 시간 순서). Date 와 글자가 섞였을 때만 그 글자를 변환.
function _inspScanKey_(t) {
  if (t instanceof Date) return isNaN(t.getTime()) ? {} : { d: t.getTime() };
  const m = String(t || '').trim().match(/^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2}:\d{2})$/);
  return m ? { s: m[1] + ' ' + (m[2].length < 2 ? '0' + m[2] : m[2]) + ':' + m[3] } : {};
}
function _inspKeyMs_(k) {
  if (!k) return NaN;
  if (k.d !== undefined) return k.d;
  if (k.s !== undefined) return _inspRowMs_(k.s);
  return NaN;
}
function _inspKeyGe_(a, b) { // a 가 b 보다 늦거나 같은가(둘 다 시각 있음)
  if (a.d !== undefined && b.d !== undefined) return a.d >= b.d;
  if (a.s !== undefined && b.s !== undefined) return a.s >= b.s;
  const am = _inspKeyMs_(a), bm = _inspKeyMs_(b);
  if (isNaN(am) || isNaN(bm)) return true; // 비교 불가 → 뒤에 쌓인 줄 우선
  return am >= bm;
}
function _inspNoteScan_(o, r, qty) {
  if (!o || !((Number(qty) || 0) > 0)) return;
  const k = _inspScanKey_(r[2]);
  const hasT = k.d !== undefined || k.s !== undefined;
  const oHasT = !!o.k && (o.k.d !== undefined || o.k.s !== undefined);
  if (!o.has || (!hasT ? !oHasT : (!oHasT || _inspKeyGe_(k, o.k)))) {
    o.has = true; o.k = k; o.worker = String(r[3] || '').trim();
  }
}
function _syncInspCore_(batchId, invoice, worker, force, round) {
  // ★ v68 — 마지막 정상 스캔 기록: 늦은 채우기(v67)면 그 객체, 작업자 이름 없이 불렸으면 이 실행만의 객체, 그 밖엔 기록 안 함
  const _lastScan = __INSP_LATE_ || (String(worker || '').trim() ? null : {});
  // ★ v39 A — 반복 계산 건너뛰기(일반 호출만). 이슈 버전은 계산 '전'에 먼저 잡아 둠(그 사이 바뀌면 다음 번에 다시 계산되게).
  const _fast = _inspFastOn_();
  const _ilSig = _fast ? _inspIlSig_(batchId) : '';
  if (_fast && !force && _ilSig) {
    try {
      const raw = CacheService.getScriptCache().get(_inspMemoKey_(batchId, invoice, round));
      const memo = raw ? JSON.parse(raw) : null;
      if (memo && memo.v && memo.il === _ilSig) {
        const js = ss_().getSheetByName(JOBS_SHEET);
        const rr = js ? _inspReadRememberedRow_(js, invoice) : null;
        if (rr && rr.row === Number(memo.row) && rr.val === memo.v) { _pmMark_('i.skip'); return; } // 결과가 같을 수밖에 없음 → 건너뜀
      }
    } catch (eMemo) { /* 확인 실패 → 아래 전체 계산 */ }
  }
  // 1) 이 인보이스의 총 필요수량(BatchCustomers) 찾기
  // ★ v33 — 배치 사본에서 이 배치 줄만(꺼져 있으면 예전처럼 시트 전체 — 결과 동일). 측정: 오더 완료 순간 이 읽기 포함 13초
  const bcRows = _bsR_('bc', batchId, 12); // ★ 2026-08-07: TakenOut(12번째) 포함
  _pmMark_('i.bc'); // ★ v38 측정
  if (!bcRows.length) return;
  let totalQty = null;
  for (let i = 0; i < bcRows.length; i++) {
    if (String(bcRows[i][0]) === String(batchId) && String(bcRows[i][1]) === String(invoice)) {
      totalQty = Number(bcRows[i][5]) || 0;
      break;
    }
  }
  if (totalQty === null) return; // 이 배치에 없는 인보이스면 아무것도 안 함

  // 2) 활성 이슈 수량 합계 + 이슈 목록 (saveInspection의 issues 형식으로 변환)
  // ★ 2026-09-01 수정(속도) — "04에서 1차 검수 완료 버튼을 눌렀는데 처리 중...이
  //   너무 오래 걸린다"는 현장 지적 확인 후 발견 — 이 함수가 IssueLog 전체를
  //   매번 직접 읽고 있었음. logPackScan/getPackScanState용으로 이미 만들어둔
  //   20초 캐시(getInvoiceIssueQtyCached_)를 그대로 재사용 — 보통 완료 버튼은
  //   마지막 스캔 직후에 누르므로, 방금 스캔 때 이미 채워진 캐시를 그대로 써서
  //   이 무거운 읽기를 대부분 건너뛰게 됨.
  const invoiceIssues2 = getInvoiceIssueQtyCached_(batchId, invoice);
  _pmMark_('i.iss'); // ★ v38 측정
  let issueQty = 0;
  const issues = [];
  invoiceIssues2.forEach(iss => {
    issueQty += iss.qty;
    issues.push({ type: iss.reason || 'ETC', barcode: iss.barcode || '', qty: iss.qty });
  });
  // ★ 2026-10-16 버그 수정(현장 발견: IN00485048) — 예전엔 "총수량 − 이슈 합계"로 한 번에 계산해서,
  //   이슈 수량이 비정상적으로 크면(예: 2027.02) 전체 필요수량이 0이 되어 정상 스캔분까지 "미완료"로
  //   판정 → Inspection이 시트에 안 써졌음. 이제 상품(바코드)별로 "필요 − 이슈"를 0 밑으로 안 내려가게
  //   계산한 뒤 합산하므로, 한 상품의 이슈가 다른 상품의 필요수량을 깎지 못함.
  let effectiveTotal = Math.max(0, totalQty - issueQty);
  let _effReq = null; // ★ v69 — 상품별 필요(−이슈). 상품줄을 못 읽으면 null → 예전 합계 방식
  try {
    const _lines = getInvoiceBatchItemsCached_(batchId, invoice);
    if (_lines && _lines.length) {
      const reqByK = {}, issByK = {};
      _lines.forEach(l => { const k = normBarcode_(l.barcode); reqByK[k] = (reqByK[k] || 0) + (Number(l.reqQty) || 0); });
      invoiceIssues2.forEach(iss => { const k = normBarcode_(iss.barcode); issByK[k] = (issByK[k] || 0) + (Number(iss.qty) || 0); });
      let tot = 0;
      const er = {};
      Object.keys(reqByK).forEach(k => { er[k] = Math.max(0, reqByK[k] - (issByK[k] || 0)); tot += er[k]; });
      effectiveTotal = tot;
      _effReq = er;
    }
  } catch (eEff) { /* 실패하면 예전 계산식 유지 */ }
  _pmMark_('i.items'); // ★ v38 측정

  // 3) 실제 스캔 통과 수량 합계 (undone 제외, pass만) — 초과분도 그대로 인정
  //    (batch.html 슬롯 완료 판정과 동일한 기준: q.doneRaw 합산과 동일 개념)
  // ★ 2026-07-24 긴급 수정 — getSlotProgress/getScanState와 똑같은 버그가 여기도
  //   있었음: 이슈 취소(undoIssue) 시 상쇄용 ADJ 기록은 일부러 안 지우는데(재스캔
  //   유도 목적), 이 함수는 그 마이너스를 SKU별로 걸러내지 않고 인보이스 전체를
  //   그냥 통째로 더해버려서, 취소된 이슈의 옛 상쇄기록이 계속 진행량을 깎아먹었음.
  //   그래서 "완료"가 안 되는 것으로 잘못 계산되어, fulfillment 대시보드
  //   Inspection 동기화 자체가 조용히 안 되는 사고로 이어졌음(예: 이슈 2건→1건
  //   취소했는데 구글시트엔 계속 2건으로 남음). SKU(바코드)별로 순 스캔량을
  //   먼저 구해서 0 밑으로 안 내려가게 고정한 뒤에 합산하도록 수정.
  // ★ 2026-08-31 긴급 수정 — 단독오더 1차 검수(04 Standalone Scan)는 logScan이
  //   아니라 logPackScan(Pack Verify와 같은 스캔 엔진)을 재사용하므로 실제
  //   스캔 기록이 ScanLog가 아니라 PackScanLog에 쌓임. 이 함수는 원래
  //   ScanLog만 읽었기 때문에, 단독오더는 스캔을 100% 다 채워도 scanned가
  //   항상 0으로 계산되어 isComplete가 절대 true가 될 수 없었고, 결과적으로
  //   Jobs.Inspection이 영원히 갱신 안 되는 사고로 이어졌음(index.html/
  //   sales.html에 검수 다 끝난 오더가 계속 "Not Inspected"/"Pending"으로
  //   표시되는 증상). 총량피킹(ScanLog)과 단독오더(PackScanLog)는 기록되는
  //   시트 자체가 다르므로, batchId로 분기해서 실제로 스캔이 쌓이는 시트를 읽는다.
  const scannedByKey = {}; // ★ 2026-07-28 수정: "바코드"만이 아니라 "바코드|SKU"로 키 변경
  // ★ 2026-10-29 v24 — Firestore 방식인 라운드는 시트(1~2분 늦음) 대신 Firestore 문서의 행을 씀. 둘 다 시트 방식이면 null → 기존 코드 그대로.
  const _fsRows = (batchId === STANDALONE_BATCH_ID && typeof ssIsFs_ === 'function') ? ssRowsForInspection_(batchId, invoice, round) : null;
  if (_fsRows) {
    _fsRows.forEach(r => {
      if (r[8] === 'undone') return;
      if (r[7] !== 'pass') return;
      if (round && (Number(r[10]) || 2) !== Number(round)) return;
      const key = normBarcode_(r[4]) + '|' + String(r[5]);
      scannedByKey[key] = (scannedByKey[key] || 0) + (Number(r[9]) || 0);
      _inspNoteScan_(_lastScan, r, r[9]); // ★ v68
    });
  } else if (batchId === STANDALONE_BATCH_ID) {
    const pl = packscanSheetSafe_();
    const plLast = pl.getLastRow();
    if (plLast >= 2) {
      pl.getRange(2, 1, plLast - 1, 11).getValues().forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (String(r[6]) !== String(invoice)) return; // PackScanLog: G=Invoice
        if (r[8] === 'undone') return;                // Status
        if (r[7] !== 'pass') return;                  // Result
        // ★ 2026-09-03 신규 — round가 명시된 경우(1차 taken / 2차 verified 호출)만
        //   그 라운드의 기록만 집계. round 미지정(기존 호출부)이면 예전처럼 전체 합산.
        if (round && (Number(r[10]) || 2) !== Number(round)) return;
        const key = normBarcode_(r[4]) + '|' + String(r[5]); // barcode|sku
        scannedByKey[key] = (scannedByKey[key] || 0) + (Number(r[9]) || 0); // Qty
        _inspNoteScan_(_lastScan, r, r[9]); // ★ v68
      });
    }
  } else {
    const _fs3Rows = (typeof ss3RowsForInvoice_ === 'function') ? ss3RowsForInvoice_(batchId, invoice) : null; // ★ v26 — Step 03 Firestore 방식이면 그 인보이스 문서 1개만
    const sl = _fs3Rows ? null : scanlogSheet_();
    const slLast = _fs3Rows ? _fs3Rows.length + 1 : sl.getLastRow();
    if (slLast >= 2) {
      (_fs3Rows || sl.getRange(2, 1, slLast - 1, 12).getValues()).forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (String(r[8]) !== String(invoice)) return;
        if (r[10] === 'undone') return;
        if (r[9] !== 'pass') return;
        const key = normBarcode_(r[4]) + '|' + String(r[5]); // barcode|sku ★ 2026-08-05: normBarcode_로 앞자리0 손실 방어
        scannedByKey[key] = (scannedByKey[key] || 0) + (Number(r[11]) || 0);
        _inspNoteScan_(_lastScan, r, r[11]); // ★ v67/v68 — 마지막 정상 스캔의 작업자·시각
      });
    }
  }
  let scanned = 0;
  if (_effReq && _inspPerSkuOn_()) {
    scanned = _inspCovered_(_effReq, scannedByKey); // ★ v69 — 상품별로 필요수량까지만 인정(한 상품 초과가 다른 상품 부족을 가리지 못함)
  } else {
    Object.keys(scannedByKey).forEach(key => {
      scanned += Math.max(0, scannedByKey[key]); // SKU별로 0 밑으로 안 내려가게 고정한 뒤 합산
    });
  }

  // ★ 2026-10-16 — 전량이 이슈로 빠진 경우(effectiveTotal=0)는 "검수 끝(이슈)"로 취급한다고 주석만 있고
  //   실제로는 어디에도 반영이 안 됐음 → 이제 완료로 판정해서 ISSUES로 기록.
  const isIssueOnly = issueQty > 0 && effectiveTotal === 0;
  const isComplete = (effectiveTotal > 0 && scanned >= effectiveTotal) || isIssueOnly;
  _pmMark_('i.scan'); // ★ v38 측정

  // ★ 2026-10-28 속도(현장 '스캔 저장 실패 server_busy' 대응) — 아래 4)~끝은 isComplete(또는 이슈 전량)일 때만 무언가를 씀(미완료면 '아무것도 안 씀').
  //   그런데 예전엔 미완료여도 Jobs 시트 인보이스 열(약 3천 행)을 스캔 1건마다 통째로 읽었음 → 스캔이 몰리면 동시 실행 슬롯·시트 서비스를 크게 잡아먹음.
  //   미완료면 여기서 바로 종료(결과는 동일, 읽기만 생략).
  if (!isComplete) return;

  // 4) Jobs 시트에서 이 인보이스가 이미 어떤 값인지 확인 → 다를 때만 씀 (불필요한 반복 저장 방지)
  const jobsSS = ss_();
  const jobsSheet = jobsSS.getSheetByName(JOBS_SHEET);
  if (!jobsSheet) return;
  const jobsLast = jobsSheet.getLastRow();
  if (jobsLast < 2) return;
  // ★ v39 B — 기억한 줄이 그대로면 인보이스 열 전체(약 3천 줄)를 읽지 않음
  const _rr = _fast ? _inspReadRememberedRow_(jobsSheet, invoice) : null;
  const jobsInvoiceCol = _rr ? [] : jobsSheet.getRange(2, 1, jobsLast - 1, 1).getValues();
  let jobsRow = _rr ? _rr.row : -1;
  let _exactN = 0; // ★ v41 — 정확히 같은 인보이스 줄 개수(1줄일 때만 saveInspection 에 줄 번호 힌트)
  for (let i = 0; i < jobsInvoiceCol.length; i++) {
    if (String(jobsInvoiceCol[i][0]).trim() === String(invoice).trim()) { if (jobsRow === -1) jobsRow = i + 2; _exactN++; }
  }
  const _rowHint = (!_rr && _exactN === 1) ? { row: jobsRow, inv: String(invoice).trim() } : null;
  // ★ 2026-09-10 버그 수정(현장 발견) — saveInspection과 동일한 이유. 정확히
  //   일치하는 인보이스가 없으면 분할 주문(IN00473862_1, _2 등)일 수 있으니
  //   "인보이스_"로 시작하는 행도 찾아봄. 여기서는 "이미 같은 값이면 저장
  //   생략"하기 위한 미리보기용 비교라, 정확한 값이 중요함 — saveInspection이
  //   이제 여러 조각 중 대표(가장 작은 분할번호) 한 줄에만 실제 PASS/ISSUES를
  //   쓰고 나머지는 "🔗 대표인보이스" 참조만 남기므로(중복 이슈 건수 표시 방지,
  //   2026-09-10 수정), 대표가 아닌 줄을 골라버리면 currentVal이 항상
  //   "🔗 ..."가 되어 매번 불필요하게 재저장을 시도하게 됨. 그래서 여기서도
  //   똑같이 분할번호가 가장 작은(=대표) 줄을 우선으로 찾음.
  if (jobsRow === -1 && !_rr) {
    const prefix = String(invoice).trim() + '_';
    let bestSuffix = Infinity;
    for (let i = 0; i < jobsInvoiceCol.length; i++) {
      const invText = String(jobsInvoiceCol[i][0]).trim();
      if (invText.indexOf(prefix) !== 0) continue;
      const m = invText.match(/_(\d+)$/);
      const suffixNum = m ? parseInt(m[1], 10) : 0;
      if (suffixNum < bestSuffix) { bestSuffix = suffixNum; jobsRow = i + 2; }
    }
  }
  _pmMark_('i.find'); // ★ v38 측정 — Jobs 인보이스 열 읽기 + 줄 찾기
  if (jobsRow === -1) return; // fulfillment 대시보드에 없는 인보이스(예: 오더 관리 시스템에 등록 안 된 경우)는 그냥 넘어감
  if (_fast && !_rr) { try { _inspRememberRow_(invoice, jobsRow, jobsInvoiceCol[jobsRow - 2][0]); } catch (eRm) { /* 무시 */ } }

  const currentVal = _rr ? _rr.val : String(jobsSheet.getRange(jobsRow, 19).getValue() || '').trim();
  _pmMark_('i.cur'); // ★ v38 측정
  const shouldBePass = isComplete && issues.length === 0;
  const shouldBeIssues = isComplete && issues.length > 0; // 완료는 됐지만 그 안에 이슈가 섞여 있으면 PASS 대신 ISSUES로

  // ★ 2026-07-24 긴급 수정 — "상태 문구가 이전과 같으면 저장 생략"하는 최적화가,
  //   담당자(Inspector) 이름만 고쳐야 하는 강제 재동기화(forceSyncInspection) 때도
  //   똑같이 걸려서 아예 아무것도 안 써지는 사고가 있었음(상태는 그대로인데
  //   담당자만 잘못돼 있던 경우). force=true면 문구가 같아도 무조건 다시 씀.
  // ★ v39 — 쓰기 전에 기억을 지우고(쓰는 도중 실패해도 옛 기억으로 건너뛰지 않게), 끝난 뒤 '확인된 값'만 기억
  let _expected = '', _wrote = false;
  if (shouldBePass && (force || currentVal !== '✓ PASS')) {
    if (_fast) _inspForgetResult_(batchId, invoice, round);
    __INSP_ROW_HINT_ = _rowHint;
    try { saveInspection({ invoice: invoice, pass: true, issues: [], inspector: String(worker || '').trim() || ((_lastScan && _lastScan.worker) || ''), inspEndAt: _inspLateEnd_() }); }
    finally { __INSP_ROW_HINT_ = null; }
    _expected = '✓ PASS'; _wrote = true;
  } else if (shouldBeIssues) {
    const expectedVal = '⚠ ISSUES(' + issues.length + ')';
    if (force || currentVal !== expectedVal) {
      if (_fast) _inspForgetResult_(batchId, invoice, round);
      __INSP_ROW_HINT_ = _rowHint;
      try { saveInspection({ invoice: invoice, pass: false, issues: issues, inspector: String(worker || '').trim() || ((_lastScan && _lastScan.worker) || ''), inspEndAt: _inspLateEnd_() }); }
      finally { __INSP_ROW_HINT_ = null; }
      _wrote = true;
    }
    _expected = expectedVal;
  } else if (shouldBePass) {
    _expected = '✓ PASS';
  }
  // 기억은 Jobs 칸을 다시 읽어 실제로 그 값일 때만(다르면 다음 번엔 전체 계산 — 예전과 동일)
  if (_fast && _expected && _ilSig) {
    try {
      const nowVal = _wrote ? String(jobsSheet.getRange(jobsRow, 19).getValue() || '').trim() : currentVal; // 안 썼으면 방금 읽은 값 그대로(추가 읽기 없음)
      if (nowVal === _expected) _inspRememberResult_(batchId, invoice, round, _expected, _ilSig, jobsRow);
    } catch (eChk) { /* 무시 — 기억 안 함 */ }
  }
  // isComplete가 false면(아직 덜 채워짐) 아무것도 안 씀 — 이미 PASS/ISSUES로 찍혀있던 걸
  // "미완료"로 되돌리는 것까지는 하지 않음 (검수 결과를 함부로 지우는 위험 방지, 필요하면 매니저가 clearInspection 사용)
  _pmMark_('i.save'); // ★ v38 측정 — 검수 결과 저장(saveInspection) 끝
}

function logScan_tmCore_(data) {
  // ★ 2026-10-29 v26 — Step 03 이 Firestore 방식(스위치 03=fs)이면 문서 잠금·시트 쓰기 없이 ScanStore 로(같은 행·같은 후속 처리)
  if (typeof ss3OnFor_ === 'function' && ss3OnFor_(data && data.batchId)) return ss3LogScanFull_(data);
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  // 잠금을 기다리는 사이 Firestore 로 전환됐으면(전환 함수가 이 잠금을 쥔 채 문서를 만듦) 시트에 쓰지 않음
  if (typeof ss3OnForFresh_ === 'function' && ss3OnForFresh_(data && data.batchId)) { lock.releaseLock(); return ss3LogScanFull_(data); }
  const _slGate = (typeof ssSheetWriteGate_ === 'function' ? ssSheetWriteGate_(1500) : { ok: true, release: function () {} }); // ★ v56(11-20) — ScanLog·PackScanLog 줄을 붙이거나 지우거나 옮기므로 시트 동기화 게이트도 쥠(ScanStore v9g — 동기화가 문서 잠금 대신 이 게이트만 쥠)
  if (!_slGate.ok) { lock.releaseLock(); return { ok: false, error: 'server_busy', detail: 'scanlog_sync_busy' }; }
  let result;
  let scanDocForFirestore = null; // ★ 세션E 신규 — 락 밖에서 Firestore 이중쓰기하기 위해 스코프 확장
  try {
    if (!data.batchId) return { ok: false, error: 'batchId required' };
    if (isBatchDeleted_(data.batchId)) return { ok: false, error: 'batch_deleted' }; // ★ 2026-10-19 — 삭제된 배치에는 기록 불가(고아 기록 방지)
    const _cid = (typeof ssClientScanId_ === 'function') ? ssClientScanId_(data.scanId) : ''; // ★ v61 — 화면이 만든 번호
    const scanId = _cid || Utilities.getUuid();
    const sl = scanlogSheet_();
    if (_cid) { // ★ v61 — 같은 번호가 이미 있으면(원복 직전 직접 저장된 스캔이 시트로 옮겨진 경우 등) 다시 넣지 않음
      const _l = sl.getLastRow();
      if (_l >= 2) {
        const _f = Math.max(2, _l - 499);
        const _ids = sl.getRange(_f, 2, _l - _f + 1, 1).getValues();
        for (let i = _ids.length - 1; i >= 0; i--) if (String(_ids[i][0]).toLowerCase() === _cid) return { ok: true, scanId: _cid, dup: true };
      }
    }
    // ★ 2026-08-05 긴급 수정 — appendRow로 그냥 쓰면 순수 숫자 바코드(0으로
    //   시작하는 경우가 흔함)가 구글시트에 의해 자동으로 숫자로 변환되어 앞자리
    //   0이 사라짐(BatchItems엔 이미 적용돼 있던 텍스트 고정이 여기 빠져있었음).
    //   새로 추가될 행 번호를 먼저 계산해서, 그 행의 Barcode(E)/SKU(F) 컬럼을
    //   텍스트로 고정한 뒤에 값을 씀 — appendRow 대신 getRange+setValues 사용.
    const newRow = sl.getLastRow() + 1;
    ensureSheetRoom_(sl, newRow); // ★ 2026-08-12 신규 — 시트 행 부족 시 자동으로 미리 늘려둠
    // ★ 2026-10-28 속도 — 락을 쥔 채 스캔마다 setNumberFormat 시트 호출을 하던 것을 줄임: 앞으로 쓸 300행 구간을 한 번에 텍스트로 고정하고
    //   20분간 그 구간은 다시 안 함(캐시 표식). 표식이 없거나 캐시 오류면 예전처럼 이번 행을 직접 고정(안전 쪽으로 동작).
    let _fmtDone = false;
    try {
      const _blk = Math.floor((newRow - 2) / 300);
      const _fk = 'slTxtFmt_v1_' + _blk;
      const _fc = CacheService.getScriptCache();
      if (_fc.get(_fk)) { _fmtDone = true; }
      else {
        const _bs = Math.max(newRow, _blk * 300 + 2);
        const _bn = Math.max(1, Math.min(300 - (_bs - (_blk * 300 + 2)), sl.getMaxRows() - _bs + 1));
        sl.getRange(_bs, 5, _bn, 2).setNumberFormat('@'); // E:Barcode, F:SKU
        _fc.put(_fk, '1', 1200);
        _fmtDone = true;
      }
    } catch (eFmt) { _fmtDone = false; }
    if (!_fmtDone) sl.getRange(newRow, 5, 1, 2).setNumberFormat('@'); // E:Barcode, F:SKU
    // ★ 세션E 신규 — 시트와 Firestore(아래)에 정확히 동일한 시각/수량을 쓰기 위해
    //   한 번만 계산해서 재사용.
    const nowStr = batchNow_();
    const qty = Number(data.qty) || 1;
    sl.getRange(newRow, 1, 1, 12).setValues([[
      data.batchId, scanId, nowStr, data.worker || '', data.barcode || '',
      data.sku || '', data.slot || '', data.customer || '', data.invoice || '',
      data.result || 'pass', 'active', qty
      // ★ 2026-07-13: '스캔 1번 = 낱개 1개'가 아니라 '스캔 1번 = 그 순간 배정된
      //   고객사가 필요한 수량 전체를 분류 완료'로 워크플로우를 변경함에 따라
      //   추가된 컬럼. 총량피킹에서 스캔의 목적은 개수 검수가 아니라 "이 상품을
      //   어느 고객사로 보낼지 분류"하는 것이므로, 스캔 1번에 여러 개가 한번에
      //   해당 고객사 몫으로 카운트되어야 함.
    ]]);
    result = { ok: true, scanId: scanId };
    invalidateScanStateCache_(data.batchId); // ★ 2026-09-23 신규 — 이 스캔이 다음 폴링부터 바로 보이게 즉시 무효화
    invalidateBatchAggregateCaches_(data.batchId); // ★ 2026-09-25 신규 — board.html 슬롯 SKU/PCS 수량도 즉시 최신화
    // ★ 세션E 신규 — 구글시트에 실제로 쓴 것과 동일한 필드·값으로 Firestore
    //   이중쓰기용 문서를 준비. 락 안에서는 절대 Firestore를 직접 호출하지
    //   않음(스캔은 창고에서 가장 빈번한 동작이라, 락을 붙잡은 채 외부 API를
    //   부르면 다른 작업자의 스캔·이슈등록이 전부 그 뒤에서 기다려야 함 —
    //   위 2026-09-03 성능수정과 동일한 원칙). 락 해제 후 아래에서 best-effort로 씀.
    scanDocForFirestore = {
      batchId: data.batchId, scanId: scanId, timestamp: nowStr, worker: data.worker || '',
      barcode: data.barcode || '', sku: data.sku || '', slot: data.slot || '',
      customer: data.customer || '', invoice: data.invoice || '',
      result: data.result || 'pass', status: 'active', qty: qty,
    };
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    try { _slGate.release(); } catch (eG) { /* 무시 */ }
    lock.releaseLock();
  }
  // ★ 2026-09-03 긴급 성능수정(가장 중요한 발견) — syncInspectionFromPicking_은
  //   BatchCustomers 전체 + ScanLog 전체(!) + Jobs 인보이스 컬럼을 매번 통째로
  //   다시 읽는 무거운 함수인데, 예전엔 이걸 위 락 안에서(스캔 저장이 끝나기도
  //   전에) 실행하고 있었음. 스캔은 창고에서 초당 여러 번 일어나는 가장 빈번한
  //   동작이라, 스캔 1번마다 이 무거운 계산이 "문서 전체 락"을 붙잡고 있어서
  //   다른 모든 저장 작업(다른 작업자의 스캔·이슈 등록 등)이 전부 그 뒤에서
  //   줄 서서 기다려야 했음 — sales.html을 포함한 시스템 전체가 느려지던
  //   근본 원인. 이제 스캔 기록 저장(락 필요)과 동기화 계산(락 불필요, 읽기
  //   위주)이 분리돼서, 락은 스캔 저장이 끝나는 즉시 풀리고 동기화는 그 이후에
  //   진행됨 — 다른 작업자의 요청이 이걸 기다릴 필요가 없어짐.
  if (result.ok) {
    try { syncInspectionFromPicking_(data.batchId, data.invoice, data.worker); } catch (e) { /* 무시 — best-effort, 스캔 자체는 이미 성공 처리됨 */ }
    // ★ 세션E 신규 — "①번 이중쓰기" 패턴을 logScan에도 동일하게 적용. 구글시트
    //   (진짜 데이터)에는 이미 성공적으로 쓴 뒤이므로, 여기서 실패해도 스캔
    //   결과 자체엔 전혀 영향이 없음(완전한 best-effort).
    // ★ 2026-09-21 긴급 재설계 — logScan은 창고에서 초당 여러 번 일어나는 가장
    //   빈번한 동작(바로 위 syncInspectionFromPicking_ 주석 참고). 이미 무거운
    //   후속 작업이 있는 함수에 Firestore 네트워크 호출까지 매번 추가로 얹은 것이
    //   실행시간 누적 → 동시 실행 슬롯 소진 → 다른 요청들까지 지연/실패로 튕겨나오는
    //   실제 장애의 핵심 원인으로 확인됨. 이제 Firestore 직접 호출 대신 큐
    //   (FirestoreQueue 시트)에 가볍게 한 줄만 남기고, 실제 전송은 1분 트리거
    //   (processFirestoreQueue_)가 요청과 완전히 분리된 시점에 처리한다.
    if (scanDocForFirestore) {
      try { queueFirestoreWrite_('scan', scanDocForFirestore); } catch (eFs) { /* 무시 — Firestore 이중쓰기는 best-effort */ }
    }
    // ★ 2026-09-23 신규(batch.html 실시간화 Phase 2) → ★ 2026-09-23 긴급 롤백
    //   (같은 날) — 원래 여기서 scheduleFastScanMirror_(data.batchId)를
    //   호출해서 20초 뒤 scanState 미러를 빠르게 갱신하도록 예약했었음.
    //   그런데 그 함수 내부의 ScriptApp.getProjectTriggers()/newTrigger().create()가
    //   락은 안 잡지만 실제 Google 서버 왕복이 있는 무거운 호출이라, 스캔
    //   응답을 반환하기 전에 매번(배치당 25초에 한 번) 동기적으로 실행되면서
    //   실행시간이 누적됨. 게다가 이렇게 생성된 트리거가 실제로 실행될 때마다
    //   워커의 스캔 요청과 같은 "동시 실행 슬롯"을 나눠 써서, 스캔이 몰리는
    //   시간대에 doPost 응답이 지연/타임아웃되어 "TypeError: Failed to fetch"로
    //   스캔 저장 자체가 실패하는 실제 장애가 발생함(2026-09-21에 Firestore
    //   직접 호출을 큐 방식으로 바꿨던 것과 완전히 동일한 패턴의 문제).
    //   scanState 실시간 갱신은 FirestoreSync.gs의 syncOpenBatchScanStateMirrors_
    //   (1분 주기 syncToFirestore 트리거 안에서 실행, 요청 경로와 완전히 분리됨)
    //   가 이미 안전하게 처리하고 있으므로, 여기서는 더 이상 아무것도 하지 않음.
    //   FirestoreSync.gs의 scheduleFastScanMirror_/syncScanStateForBatch_
    //   함수 자체는 그대로 남겨두되(추후 안전한 방식으로 재설계 가능), 이 호출부만
    //   제거함 — 앞으로 이 함수들이 새 트리거를 만드는 일은 없음.
  }
  return result;
}

/* ===================== ④-2 logIssue (★ 2026-07-16 신규) =====================
 * 목적: EXP(유통기한)/NF(재고없음)/DMG(파손)/OOS(품절) 등의 사유로
 *       "특정 고객사 주문 한 건"에 대해 필요수량 일부(또는 전량)를
 *       채워줄 수 없을 때 등록. 등록된 수량만큼 그 고객사의 완료 판정
 *       기준(totalQty)에서 빠지므로, 나머지가 다 채워지면 정상적으로
 *       "완료"로 표시된다. (배치 전체 공용이 아니라 invoice 단위로 귀속됨 —
 *       같은 SKU를 여러 고객사가 나눠 가질 때 손상분을 어느 고객사 순서로
 *       배분했는지는 작업자가 직접 판단해서 각 카드별로 등록.)
 * 입력: { batchId, worker, barcode, sku, name, invoice, customer, reason, qty, note }
 * ============================================================ */
// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 logIssue_bsCore_
function logIssue(data) { return _bsWB_('il', data && data.batchId, function () { return logIssue_bsCore_(data); }); }
function logIssue_bsCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  // ★ v56b — 문서 잠금을 쥔 채 게이트를 오래 기다리면(동기화가 멈춘 경우) 그동안 다른 저장이 문서 잠금을 기다리다 실패할 수 있음 → 짧게만 기다리고 못 얻으면 바로 실패(화면이 다시 시도)
  let _slGate = null; // ★ v56(11-20) — ScanLog·PackScanLog 줄을 붙이거나 지우거나 옮기므로 시트 동기화 게이트도 쥠(ScanStore v9g — 동기화가 문서 잠금 대신 이 게이트만 쥠) — 상쇄줄을 시트(ScanLog)에 붙일 때만
  let result;
  let needsSync = false;
  let issueDocForFirestore = null; // ★ 세션C 신규 — 락 밖에서 Firestore 이중쓰기하기 위해 스코프 확장
  try {
    if (!data.batchId) return { ok: false, error: 'batchId required' };
    if (isBatchDeleted_(data.batchId)) return { ok: false, error: 'batch_deleted' }; // ★ 2026-10-19 — 삭제된 배치에는 기록 불가(고아 기록 방지)
    if (!data.invoice) return { ok: false, error: 'invoice required' };
    const qty = Number(data.qty) || 0;
    if (qty <= 0) return { ok: false, error: 'qty must be > 0' };
    // ★ 2026-10-16 신규(현장 사고: IN00485048) — 작업자가 수량칸에 유통기한(2027.02)을 입력해서
    //   이슈 수량이 2027.02개로 등록되고, 그 때문에 필요수량이 0으로 계산되어 검수 완료가
    //   시트에 기록되지 않았음. 수량은 반드시 정수이고, 그 상품(바코드)의 남은 필요수량을
    //   넘을 수 없도록 서버에서 막음(화면이 달라도 항상 적용되는 마지막 방어선).
    if (Math.floor(qty) !== qty) return { ok: false, error: 'qty must be a whole number (정수만 입력 가능)' };
    try {
      const _bcKey = normBarcode_(data.barcode || '');
      if (_bcKey) {
        let _req = 0, _found = false;
        getInvoiceBatchItemsCached_(data.batchId, data.invoice).forEach(l => {
          if (normBarcode_(l.barcode) === _bcKey) { _req += Number(l.reqQty) || 0; _found = true; }
        });
        if (_found) {
          let _already = 0;
          getInvoiceIssueQtyCached_(data.batchId, data.invoice).forEach(iss => {
            if (normBarcode_(iss.barcode) === _bcKey) _already += Number(iss.qty) || 0;
          });
          if (qty + _already > _req) {
            return { ok: false, error: 'qty exceeds remaining required qty (필요수량 ' + _req + ', 이미 이슈 ' + _already + ' → 최대 ' + Math.max(0, _req - _already) + '개)' };
          }
        }
      }
    } catch (eCap) { /* 상한 확인이 실패해도 정수 검사는 이미 통과 — 등록은 계속 */ }
    const il = issuelogSheet_();
    // ★ 2026-08-21 긴급 신규 — 이중 등록 방지 안전장치.
    //   실제 현장에서 같은 이슈(바코드·사유·수량·작업자 전부 동일)가 몇 초 안에
    //   3번 연속 등록되는 사고가 발생함(원인: 등록 성공 후에도 폼이 초기화되지
    //   않아, 작업자가 "등록됐나?" 헷갈려서 같은 값 그대로 다시 눌렀을 가능성이
    //   높음 — board.html 쪽 폼 초기화는 별도로 같이 수정함). 원인이 다중 클릭이든
    //   네트워크 재전송이든 상관없이, 서버 쪽에서 마지막 방어선으로 한 번 더 막음.
    //   최근 50행만 확인 — 그 이상 오래된 항목까지 매번 전수 스캔하면 이슈가
    //   많이 쌓인 배치에서 등록 자체가 느려짐(성능 부담 최소화).
    const ilLastRow = il.getLastRow();
    if (ilLastRow >= 2) {
      const scanFrom = Math.max(2, ilLastRow - 49);
      const recent = il.getRange(scanFrom, 1, ilLastRow - scanFrom + 1, 13).getValues();
      const nowMs = Date.now();
      const DUP_WINDOW_MS = 120000; // 2분 — 정말 짧은 시간 안의 실수성 중복만 잡고, 나중에 실제로 또 같은 문제가 생긴 경우는 정상 등록되게 함
      for (let i = recent.length - 1; i >= 0; i--) {
        const r = recent[i];
        if (String(r[12]) !== 'active') continue;
        if (String(r[0]) !== String(data.batchId)) continue;
        if (String(r[7]) !== String(data.invoice)) continue;
        if (String(r[4]||'') !== String(data.barcode||'')) continue;
        if (String(r[9]||'ETC') !== String(data.reason||'ETC')) continue;
        if (Number(r[10]) !== qty) continue;
        if (String(r[3]||'') !== String(data.worker||'')) continue;
        // ★ 2026-09-18 버그 수정 — 구글시트가 저장된 텍스트 시각을 자동으로
        //   Date 객체로 바꿔버리는 경우, String()으로 감싸면 "Thu Sep 18
        //   2026 18:10:00 GMT-0700..." 같은 형식이 나와서 .replace(' ','T')가
        //   엉뚱한 첫 공백만 바꿔 파싱이 실패했음(isNaN → continue) — 그 결과
        //   이 중복방지 안전장치 자체가 조용히 무력화되어, 같은 이슈가 2분
        //   안에 여러 번 등록되는 사고(2026-09-18 현장 발견, board.html 15pcs
        //   중복)로 이어졌음. fmtSheetTs_()로 항상 'yyyy-MM-dd HH:mm:ss'
        //   형식으로 통일해서 파싱이 항상 성공하도록 고침.
        const rowTime = new Date(fmtSheetTs_(r[2]).replace(' ', 'T'));
        if (isNaN(rowTime.getTime())) continue;
        if (nowMs - rowTime.getTime() > DUP_WINDOW_MS) continue;
        // 2분 이내에 완전히 동일한 이슈가 이미 등록돼 있음 — 새로 만들지 않고 그 이슈를 그대로 반환
        return { ok: true, issueId: String(r[1]), duplicate: true };
      }
    }
    // ★ v56 — 상쇄줄을 시트에 붙이는 경우(단독 오더 등 03 이 Firestore 가 아닌 배치)엔 게이트를 '아무것도 쓰기 전에' 얻음 → 못 얻으면 아무것도 안 쓰고 실패(화면이 다시 시도)
    const _adjToSheet = !(typeof ss3OnForFresh_ === 'function' && ss3OnForFresh_(data.batchId));
    if (_adjToSheet) { _slGate = (typeof ssSheetWriteGate_ === 'function' ? ssSheetWriteGate_(1500) : { ok: true, release: function () {} }); if (!_slGate.ok) { _slGate = null; return { ok: false, error: 'server_busy', detail: 'scanlog_sync_busy' }; } }
    const issueId = Utilities.getUuid();
    // ★ 세션C 신규 — 시트와 Firestore(아래)에 정확히 동일한 시각을 쓰기 위해
    //   batchNow_()를 한 번만 계산해서 재사용(예전엔 두 setValues에서 각각 따로
    //   호출해서, 이론상 몇 밀리초 차이가 날 수 있었음 — 감사기록 정확성을 위해 통일).
    const nowStr = batchNow_();
    // ★ 2026-08-05 긴급 수정 — logScan과 동일한 이유로, IssueLog의 Barcode(E)/
    //   SKU(F) 컬럼도 appendRow 전에 텍스트로 먼저 고정해서 숫자 자동변환(앞자리
    //   0 소실)을 막음.
    const ilNewRow = il.getLastRow() + 1;
    ensureSheetRoom_(il, ilNewRow); // ★ 2026-08-12 신규
    il.getRange(ilNewRow, 5, 1, 2).setNumberFormat('@'); // E:Barcode, F:SKU
    il.getRange(ilNewRow, 1, 1, 13).setValues([[
      data.batchId, issueId, nowStr, data.worker || '',
      data.barcode || '', data.sku || '', data.name || '',
      data.invoice, data.customer || '', data.reason || 'ETC',
      qty, data.note || '', 'active'
    ]]);
    // ★ 2026-07-22 신규 — 매우 중요한 버그 수정:
    //   총량피킹은 "스캔 = 그 SKU를 필요로 하는 모든 고객사가 즉시 전량 pass
    //   처리"되는 구조라서, 이슈를 나중에 등록해도 그 전에 이미 서버에는
    //   "287개 pass"라는 기록이 그대로 남아있었음. 그래서 이슈를 취소(undone)
    //   해도 이 phantom pass 기록 때문에 현황판이 계속 "완료"로 잘못 표시됨
    //   (실제 사례: EXP 287개 이슈 취소했는데 TV엔 계속 287/287 완료로 남음).
    //   → 이슈 등록과 동시에 그 수량만큼 상쇄하는 마이너스 pass 기록을 남겨서
    //   실제 "확인된 처리량"이 정확해지도록 함. 이 보정 기록은 이슈를 나중에
    //   취소해도 그대로 유지됨 — "이슈 취소"는 "필요수량에 다시 포함시킨다"는
    //   뜻이지 "이미 스캔된 걸로 자동 확정한다"는 뜻이 아니기 때문
    //   (다시 필요하다고 표시된 이상, 실제로 다시 스캔해서 확인해야 정확함).
    // ★ 2026-08-05 긴급 수정 — 이 ADJ 상쇄기록도 같은 이유로 텍스트 고정.
    // ★ 2026-10-29 v26 — Step 03 이 Firestore 방식이면 상쇄 기록은 그 인보이스 문서에(시트는 1분 뒤 따라옴).
    //   문서에 못 넣으면 방금 쓴 이슈 행을 취소 상태로 되돌리고 실패를 알림(이슈만 있고 상쇄가 없는 어긋남 방지 — 화면이 다시 시도).
    if (!_adjToSheet) { // ★ v56 — 위에서 한 번 판단한 값 그대로(판단과 쓰기 사이에 바뀌지 않게)
      let _adj;
      try {
        _adj = ss3AppendAdj_(data.batchId, data.invoice, [
          data.batchId, 'ADJ-' + issueId, nowStr, data.worker || '',
          String(data.barcode || ''), String(data.sku || ''), '', data.customer || '',
          data.invoice, 'pass', 'active', -qty, 1,
        ]);
      } catch (eAdj) { _adj = { ok: false, detail: String(eAdj && eAdj.message || eAdj).slice(0, 80) }; } // 예외(할당량·장애)도 실패로 — 이슈 행을 되돌림
      if (!_adj || !_adj.ok) {
        try { il.getRange(ilNewRow, 13).setValue('undone'); } catch (eU) { /* 무시 */ }
        try { clearInvoiceCache_(data.batchId, data.invoice); invalidateScanStateCache_(data.batchId); invalidateBatchAggregateCaches_(data.batchId); } catch (eC) { /* 무시 */ } // 실패 처리 중에 읽힌 값이 남지 않게
        return { ok: false, error: 'server_busy', detail: 'adj_save_failed' + (_adj && _adj.detail ? ':' + _adj.detail : '') };
      }
    } else {
    const sl2 = scanlogSheet_();
    const sl2NewRow = sl2.getLastRow() + 1;
    ensureSheetRoom_(sl2, sl2NewRow); // ★ 2026-08-12 신규
    sl2.getRange(sl2NewRow, 5, 1, 2).setNumberFormat('@'); // E:Barcode, F:SKU
    sl2.getRange(sl2NewRow, 1, 1, 12).setValues([[
      data.batchId, 'ADJ-' + issueId, nowStr, data.worker || '',
      data.barcode || '', data.sku || '', '', data.customer || '',
      data.invoice, 'pass', 'active', -qty
    ]]);
    }
    bumpVersionKeepRowIdx_();
    // ★ 2026-09-01 신규 — 이 인보이스의 이슈수량 캐시(20초)를 즉시 비움. 이슈
    //   등록 직후 패킹 검증 스캔(logPackScan)이 곧바로 최신 필요수량을 보게 함.
    _bsD_('il', data.batchId); // ★ v30 — 배치 사본 표시(시트 확정 + 버전)를 화면 캐시 비우기 '전'에(그 사이 계산이 옛 사본으로 캐시를 다시 채우지 않게)
    clearInvoiceCache_(data.batchId, data.invoice);
    invalidateScanStateCache_(data.batchId); // ★ 2026-09-23 신규 — ADJ- 상쇄 기록이 doneMap을 바꾸므로 같이 무효화
    invalidateBatchAggregateCaches_(data.batchId); // ★ 2026-09-25 신규 — board.html 슬롯 SKU/PCS 수량도 즉시 최신화
    needsSync = true; // ★ 2026-09-03 — 락 밖에서 처리(아래 설명)
    // ★ 세션C 신규 — 구글시트에 실제로 쓴 것과 정확히 동일한 필드·값으로
    //   Firestore 이중쓰기용 문서를 준비. 락 안에서는 절대 Firestore를 직접
    //   호출하지 않음(외부 API 호출로 락을 붙잡고 있으면 다른 작업자의 스캔·
    //   이슈등록이 전부 그 뒤에서 기다려야 하므로 — logScan/logIssue의 기존
    //   성능수정과 동일한 원칙). 락 해제 후 아래에서 best-effort로 씀.
    issueDocForFirestore = {
      batchId: data.batchId, issueId: issueId, timestamp: nowStr, worker: data.worker || '',
      barcode: data.barcode || '', sku: data.sku || '', name: data.name || '',
      invoice: data.invoice, customer: data.customer || '', reason: data.reason || 'ETC',
      qty: qty, note: data.note || '', status: 'active',
    };
    result = { ok: true, issueId: issueId };
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    if (_slGate) { try { _slGate.release(); } catch (eG) { /* 무시 */ } } // ★ v56 — 문서 잠금보다 먼저 품
    lock.releaseLock();
  }
  // ★ 2026-09-03 긴급 성능수정 — logScan과 동일한 이유. syncInspectionFromPicking_은
  //   여러 시트를 통째로 다시 읽는 무거운 함수라, 락 안에서 실행하면 이슈 등록
  //   1건마다 다른 모든 저장 작업이 그 뒤에서 기다려야 함. 락 해제 후로 옮김.
  // ★ 2026-10-21 신규(현장 요청 — "Report Issue 저장이 너무 오래 걸림") — data.defer가 true면 무거운 후처리
  //   (Jobs 검수상태 동기화 · 상세 미러 · Firestore 이슈문서)를 이 응답에서 빼고 곧바로 응답함.
  //   IssueLog·ADJ 보정기록·캐시 무효화·버전 증가는 위에서 이미 끝났으므로 데이터는 그대로 저장돼 있음.
  //   빠진 후처리는 화면이 응답을 받은 직후 issueAfterSync(아래)를 따로 불러서 처리함.
  //   defer가 없는 호출(board.html·sk-worker·옛 화면)은 예전과 100% 동일하게 이 안에서 전부 처리.
  const _deferSync = (data.defer === true || String(data.defer) === 'true');
  if (needsSync && _deferSync && result && result.ok) {
    result.deferred = true;
  } else if (needsSync) {
    // ★ 2026-09-11 버그 수정(현장 발견) — force=true로 바꿈. 예전엔 "값(개수
    //   문구)이 이전과 같으면 저장 생략"하는 최적화 때문에, 이슈를 새로
    //   등록해도 우연히 전체 이슈 개수가 그대로면(예: 다른 이슈가 취소되면서
    //   숫자가 상쇄됨) Jobs 시트 노트(상세 이슈 목록)가 갱신 안 되고 옛
    //   내용 그대로 남는 사고가 있었음. 이슈 등록은 항상 실제 데이터가
    //   바뀌는 동작이므로 무조건 다시 씀.
    try { syncInspectionFromPicking_(data.batchId, data.invoice, data.worker, true); } catch (e) { /* 무시 */ }
    // ★ 세션A 신규 — 예전엔 logIssue가 salesInvDetail 캐시/미러를 전혀 안
    //   건드렸음(신규 발견 버그). 이슈 등록 직후 상세조회를 열면 최대 6초간
    //   예전 이슈 목록/상태가 보일 수 있었던 잠복 버그를 여기서 같이 고침.
    //   syncInspectionFromPicking_과 마찬가지로 락 밖에서, best-effort로 처리.
    try { syncSalesInvoiceDetailMirror_(data.invoice); } catch (eMirror) { /* 무시 */ }
    // ★ 세션C 신규 — "①번 이중쓰기" 설계의 첫 적용. 구글시트(진짜 데이터)에는
    //   이미 성공적으로 쓴 뒤이므로, 여기서 실패해도 이슈 등록 결과 자체엔
    //   전혀 영향이 없음(호출부인 board.html/batch.html은 이 실패를 알 수도
    //   없고 알 필요도 없음 — 완전한 best-effort).
    if (issueDocForFirestore) {
      try { writeIssueLogDoc_(issueDocForFirestore); } catch (eFs) { /* 무시 — Firestore 이중쓰기는 best-effort */ }
    }
  }
  return result;
}

/* ===================== issueAfterSync (★ 2026-10-21 신규) =====================
 * logIssue(defer:true)가 응답에서 뺀 후처리를 따로 수행. 화면(batch.html)이 logIssue 응답을 받은 직후,
 * 작업자를 기다리게 하지 않고 백그라운드로 호출함.
 *   1) Jobs 시트 검수 상태/이슈 노트 동기화(syncInspectionFromPicking_, force)
 *   2) 상세조회 캐시·Firestore 미러(syncSalesInvoiceDetailMirror_)
 *   3) Firestore 이슈 문서(writeIssueLogDoc_)
 * 모두 best-effort — 실패해도 IssueLog(진짜 데이터)에는 영향 없고, 같은 인보이스의 다음 스캔/검수 이벤트에서
 * 1)이 다시 계산되므로 스스로 바로잡힘. 여러 번 호출돼도 결과가 같은(멱등) 작업뿐이라 안전함.
 * 입력: { batchId, invoice, issueId, worker } / 출력: { ok:true }
 * ================================================================================ */
function issueAfterSync(data) {
  try {
    data = data || {};
    if (!data.batchId || !data.invoice) return { ok: false, error: 'batchId, invoice required' };
    if (isBatchDeleted_(data.batchId)) return { ok: true, skipped: 'batch_deleted' };
    // 서버 시트의 실제 이슈 기록으로 Firestore 문서를 만듦(화면이 보낸 값은 믿지 않음). 최근 300행만 확인.
    let doc = null;
    try {
      if (data.issueId) {
        const il = issuelogSheet_();
        const last = il.getLastRow();
        if (last >= 2) {
          const from = Math.max(2, last - 299);
          const rows = il.getRange(from, 1, last - from + 1, 13).getValues();
          for (let i = rows.length - 1; i >= 0; i--) {
            const r = rows[i];
            if (String(r[1]) !== String(data.issueId)) continue;
            if (String(r[0]) !== String(data.batchId) || String(r[7]) !== String(data.invoice)) break;
            doc = {
              batchId: r[0], issueId: String(r[1]), timestamp: fmtSheetTs_(r[2]), worker: String(r[3] || ''),
              barcode: String(r[4] || ''), sku: String(r[5] || ''), name: String(r[6] || ''),
              invoice: String(r[7]), customer: String(r[8] || ''), reason: String(r[9] || 'ETC'),
              qty: Number(r[10]) || 0, note: String(r[11] || ''), status: String(r[12] || 'active'),
            };
            break;
          }
        }
      }
    } catch (eDoc) { /* 문서 준비 실패 — 아래 1)·2)만 진행 */ }
    try { syncInspectionFromPicking_(data.batchId, data.invoice, data.worker || '', true); } catch (e1) { /* 무시 */ }
    try { syncSalesInvoiceDetailMirror_(data.invoice); } catch (e2) { /* 무시 */ }
    if (doc) { try { writeIssueLogDoc_(doc); } catch (e3) { /* 무시 — best-effort */ } }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== getInvoiceIssues (★ 2026-09-01 신규) =====================
 * 목적: 04 단독 1차 검수에서 "잘못 등록한 이슈를 취소/수정할 방법이 없다"는
 * 현장 지적 해결. 총량피킹 쪽엔 이미 소급 이슈 등록/취소 모달(retroIssue)이
 * 있지만, 단독오더 화면(04)엔 이슈를 한 번 등록하고 나면 그걸 다시 보거나
 * 취소할 방법이 전혀 없었음(그 상품이 "완료"로 바뀌면 이슈 버튼 자체가
 * 화면에서 사라져버림). 이 함수는 이 인보이스의 현재 활성 이슈 전체를
 * issueId 포함 그대로 반환해서, 화면에서 목록으로 보여주고 각각 취소(undoIssue)
 * 버튼을 붙일 수 있게 함.
 * 입력: batchId, invoice / 출력: { ok, issues:[{issueId,time,worker,barcode,sku,name,reason,qty,note}] }
 * ================================================================================ */
function getInvoiceIssues(batchId, invoice) {
  try {
    if (!batchId || !invoice) return { ok: false, error: 'batchId, invoice required' };
    const il = issuelogSheet_();
    const ilLast = il.getLastRow();
    const issues = [];
    if (ilLast >= 2) {
      il.getRange(2, 1, ilLast - 1, 13).getValues().forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (String(r[7]) !== String(invoice)) return;
        if (r[12] === 'undone') return;
        const ts = r[2];
        const timeStr = (Object.prototype.toString.call(ts) === '[object Date]' && !isNaN(ts))
          ? fmtDate_(ts, batchTz_(), 'MM-dd HH:mm') : String(ts || '');
        issues.push({
          issueId: r[1], time: timeStr, worker: r[3], barcode: String(r[4] || ''),
          sku: String(r[5] || ''), name: String(r[6] || ''), reason: r[9] || 'ETC',
          qty: Number(r[10]) || 0, note: r[11] || '',
        });
      });
    }
    issues.sort((a, b) => String(b.time).localeCompare(String(a.time)));
    return { ok: true, issues: issues };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== ④-3 undoIssue (★ 2026-07-16 신규) =====================
 * 잘못 등록한 이슈를 취소 (삭제 대신 Status를 'undone'으로 변경)
 * ★ 2026-07-22: logIssue가 같이 남긴 상쇄용 보정 스캔 기록(ADJ-이슈ID)은
 *   여기서 일부러 건드리지 않음 — "이슈 취소"는 "다시 필요수량에 포함시킨다"
 *   는 뜻이지 "그 수량이 이미 정상적으로 스캔된 걸로 자동 확정한다"는 뜻이
 *   아니기 때문. 다시 필요하다고 표시된 이상, 실제로 재스캔해서 확인해야 함.
 * 입력: { issueId }
 * ============================================================ */
// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 undoIssue_bsCore_
function undoIssue(data) { return _bsWI_(data, function () { return undoIssue_bsCore_(data); }); } // ★ v30 — 사본 표시는 안쪽에서 그 배치로(rowVals[0]) 기록 → 끝에 한 번
function undoIssue_bsCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  let result;
  let syncArgs = null;
  let issueDocForFirestore = null; // ★ 세션C 신규 — 락 밖에서 Firestore 이중쓰기하기 위해 스코프 확장
  try {
    const issueId = data.issueId;
    if (!issueId) return { ok: false, error: 'issueId required' };
    const sh = issuelogSheet_();
    const last = sh.getLastRow();
    if (last < 2) return { ok: false, error: 'no issues' };
    const ids = sh.getRange(2, 2, last - 1, 1).getValues();
    let found = false;
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(issueId)) {
        sh.getRange(i + 2, 13).setValue('undone');
        // ★ 2026-07-24 신규: 이슈 취소로 필요수량이 다시 늘어나 완료 상태가
        //   풀릴 수도, 반대로(다른 이슈 겹침 등) 그대로 완료일 수도 있음 — 재확인
        // ★ 세션C 수정 — 예전엔 A~H(8개 컬럼)만 읽었음. Firestore 이중쓰기용
        //   전체 문서를 다시 만들려면 I~M(customer/reason/qty/note/status)도
        //   필요해서 13개 컬럼 전체로 확장. 기존 rowVals 인덱스(0,3,7)는 그대로
        //   유효하므로 기존 로직에는 전혀 영향 없음.
        const rowVals = sh.getRange(i + 2, 1, 1, 13).getValues()[0]; // A~M
        _bsD_('il', rowVals[0]); // ★ v30 — 배치 사본 표시(그 배치만, 화면 캐시 비우기 '전')
        clearInvoiceCache_(rowVals[0], rowVals[7]); // ★ 2026-09-01 신규 — 이슈수량 캐시 즉시 무효화
        invalidateScanStateCache_(rowVals[0]); // ★ 2026-09-23 신규 — 이슈 취소로 issueMap이 바뀌므로 같이 무효화
        invalidateBatchAggregateCaches_(rowVals[0]); // ★ 2026-09-25 신규 — board.html 슬롯 SKU/PCS 수량도 즉시 최신화
        syncArgs = [rowVals[0], rowVals[7], rowVals[3]]; // ★ 2026-09-03 — 락 밖에서 처리
        // ★ 세션C 신규 — logIssue()와 완전히 같은 필드 구조로 Firestore
        //   이중쓰기용 문서를 준비(이번엔 status만 'undone'으로 바뀐 전체 문서).
        //   writeIssueLogDoc_()가 createDocument 실패 시 updateDocument로
        //   대체하는데, updateDocument는 넘긴 필드로 문서 전체를 덮어쓰므로
        //   반드시 "전체" 필드를 다시 채워서 넘겨야 함(부분 필드만 넘기면
        //   나머지 필드가 사라지는 사고가 날 수 있음) — 그래서 8개가 아니라
        //   13개 컬럼을 전부 읽도록 위에서 확장한 것.
        issueDocForFirestore = {
          batchId: rowVals[0], issueId: String(rowVals[1]), timestamp: fmtSheetTs_(rowVals[2]), worker: rowVals[3] || '',
          barcode: rowVals[4] || '', sku: rowVals[5] || '', name: rowVals[6] || '',
          invoice: rowVals[7], customer: rowVals[8] || '', reason: rowVals[9] || 'ETC',
          qty: Number(rowVals[10]) || 0, note: rowVals[11] || '', status: 'undone',
        };
        bumpVersionKeepRowIdx_();
        found = true;
        break;
      }
    }
    result = found ? { ok: true } : { ok: false, error: 'issue not found' };
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
  // ★ 2026-09-03 긴급 성능수정 — logScan/logIssue와 동일한 이유로 락 밖에서 처리
  if (syncArgs) {
    // ★ 2026-09-11 버그 수정(현장 발견) — force=true로 바꿈. logIssue와 동일한
    //   이유 — 이슈 취소는 항상 실제 데이터가 바뀌는 동작이므로, 전체 개수가
    //   우연히 같더라도 Jobs 시트 노트(상세 이슈 목록)를 무조건 다시 씀.
    try { syncInspectionFromPicking_(syncArgs[0], syncArgs[1], syncArgs[2], true); } catch (e) { /* 무시 */ }
    // ★ 세션A 신규 — 이슈 취소도 상세조회 결과(이슈 목록/완료여부)를 바꾸므로
    //   같이 갱신. logIssue와 동일한 이유·동일한 패턴.
    try { syncSalesInvoiceDetailMirror_(syncArgs[1]); } catch (eMirror) { /* 무시 */ }
    // ★ 세션C 신규 — "①번 이중쓰기" 패턴을 undoIssue에도 동일하게 적용.
    //   구글시트(진짜 데이터)에는 이미 성공적으로 쓴 뒤이므로, 여기서
    //   실패해도 이슈 취소 결과 자체엔 전혀 영향이 없음(완전한 best-effort).
    if (issueDocForFirestore) {
      try { writeIssueLogDoc_(issueDocForFirestore); } catch (eFs) { /* 무시 — Firestore 이중쓰기는 best-effort */ }
    }
  }
  return result;
}

/* ===================== diagnoseAndFixInvoiceInspection (★ 2026-09-11 신규) =====================
 * 목적: 04/Psv/Pv 화면의 "이슈 취소" 기능(undoIssue) 대신 구글시트를 직접 수동으로
 * 건드린 경우(IssueLog 행 삭제 + Jobs.Inspection 텍스트 직접 수정), 화면들끼리
 * 서로 다른 숫자/내용을 보여주는 사고가 생김. 이 함수는 그 인보이스 하나를
 * 지정해서:
 *   1) IssueLog에 지금 실제로 남아있는 것(active/undone 전부)을 그대로 보여주고,
 *   2) Jobs 시트에 지금 적혀있는 값/노트를 보여주고,
 *   3) (DRY_RUN=false일 때만) syncInspectionFromPicking_을 force=true로 강제
 *      실행해서 Jobs 시트를 "지금 IssueLog에 실제로 있는 것" 기준으로 다시 씀
 *      (값 문구 + 상세 노트 전부 새로 계산 — 수동 편집으로 생긴 불일치를 없앰).
 * 사용법: DRY_RUN=true로 먼저 실행해서 로그로 확인 → 문제없으면 false로 바꿔서
 *         다시 실행.
 * 입력: INVOICE_TO_FIX (아래에서 직접 바꿔서 실행)
 * ================================================================================ */
function diagnoseAndFixInvoiceInspection() {
  const DRY_RUN = true;               // ← 확인 끝나면 false로 바꿔서 한 번 더 실행
  const INVOICE_TO_FIX = 'IN00474429'; // ← 고칠 인보이스 번호로 바꿔서 실행

  const invoice = String(INVOICE_TO_FIX).trim();

  // 1) batchId 찾기 — BatchCustomers에 있으면 그 배치, 없으면 단독오더로 간주
  let batchId = STANDALONE_BATCH_ID;
  try {
    const bc = bcustSheetSafe_();
    const bcLast = bc.getLastRow();
    if (bcLast >= 2) {
      const bcRows = bc.getRange(2, 1, bcLast - 1, 2).getValues();
      for (let i = 0; i < bcRows.length; i++) {
        if (String(bcRows[i][1]).trim() === invoice) { batchId = String(bcRows[i][0]); break; }
      }
    }
  } catch (e) { /* best-effort */ }

  // 2) IssueLog에 지금 실제로 남아있는 것 전부(active + undone) 보여줌
  const il = issuelogSheet_();
  const ilLast = il.getLastRow();
  const issueRows = [];
  if (ilLast >= 2) {
    il.getRange(2, 1, ilLast - 1, 13).getValues().forEach((r, idx) => {
      if (String(r[7]).trim() !== invoice) return;
      issueRows.push({
        row: idx + 2, batchId: String(r[0]), issueId: r[1], barcode: String(r[4]), sku: String(r[5]),
        name: String(r[6]), reason: r[9], qty: Number(r[10]) || 0, note: r[11], status: r[12] || 'active'
      });
    });
  }

  // 3) Jobs 시트 현재 값/노트
  const jobsSS = ss_();
  const jobsSheet = jobsSS.getSheetByName(JOBS_SHEET);
  const jobsLast = jobsSheet.getLastRow();
  let jobsRow = -1;
  const invCol = jobsSheet.getRange(2, 1, jobsLast - 1, 1).getValues();
  for (let i = 0; i < invCol.length; i++) {
    if (String(invCol[i][0]).trim() === invoice) { jobsRow = i + 2; break; }
  }
  const beforeVal = jobsRow > 0 ? String(jobsSheet.getRange(jobsRow, 19).getValue() || '') : '(인보이스를 Jobs 시트에서 못 찾음)';
  const beforeNote = jobsRow > 0 ? String(jobsSheet.getRange(jobsRow, 19).getNote() || '') : '';

  Logger.log('=== 인보이스 검수결과 진단: ' + invoice + ' (batchId=' + batchId + ', DRY_RUN=' + DRY_RUN + ') ===');
  Logger.log('IssueLog 실제 행(' + issueRows.length + '개, active+undone 전부):');
  Logger.log(JSON.stringify(issueRows, null, 2));
  Logger.log('Jobs 시트 현재 값: ' + beforeVal);
  Logger.log('Jobs 시트 현재 노트:\n' + beforeNote);

  if (DRY_RUN) {
    Logger.log('⚠ DRY_RUN=true — 아직 아무것도 안 바꿨습니다. 위 내용 확인 후 DRY_RUN=false로 바꿔서 다시 실행하세요.');
    return { ok: true, dryRun: true, issueRows: issueRows, beforeVal: beforeVal, beforeNote: beforeNote };
  }

  clearInvoiceCache_(batchId, invoice);
  syncInspectionFromPicking_(batchId, invoice, 'Admin Repair', true);

  const afterVal = jobsRow > 0 ? String(jobsSheet.getRange(jobsRow, 19).getValue() || '') : '';
  const afterNote = jobsRow > 0 ? String(jobsSheet.getRange(jobsRow, 19).getNote() || '') : '';
  Logger.log('✅ 강제 재계산 완료.');
  Logger.log('바뀐 후 값: ' + afterVal);
  Logger.log('바뀐 후 노트:\n' + afterNote);
  return { ok: true, dryRun: false, beforeVal: beforeVal, afterVal: afterVal, beforeNote: beforeNote, afterNote: afterNote };
}

/* ===================== ④-4 editIssue (★ 2026-07-22 신규) =====================
 * 목적: 잘못 등록한 이슈를 "취소"하는 게 아니라, 사유/수량/메모를 그 자리에서
 *       직접 고쳐서 저장. (undoIssue는 완전히 무효화만 시키는 것이고, 이건
 *       "287pcs를 87pcs로 고친다" 같은 실제 수정 요청에 맞는 기능.)
 * 입력: { issueId, reason, qty, note }
 * ============================================================ */
// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 editIssue_bsCore_
function editIssue(data) { return _bsWI_(data, function () { return editIssue_bsCore_(data); }); } // ★ v30 — 사본 표시는 안쪽에서 그 배치로(rowVals[0]) 기록 → 끝에 한 번
function editIssue_bsCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  let result;
  let syncArgs = null;
  let issueDocForFirestore = null; // ★ 세션C 신규 — 락 밖에서 Firestore 이중쓰기하기 위해 스코프 확장
  try {
    const issueId = data.issueId;
    if (!issueId) return { ok: false, error: 'issueId required' };
    const qty = Number(data.qty) || 0;
    if (qty <= 0) return { ok: false, error: 'qty must be > 0' };
    const sh = issuelogSheet_();
    const last = sh.getLastRow();
    if (last < 2) return { ok: false, error: 'no issues' };
    const ids = sh.getRange(2, 2, last - 1, 1).getValues();
    let found = false;
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(issueId)) {
        const row = i + 2;
        // ★ 2026-10-29 v26 — Step 03 Firestore 방식: 상쇄 기록(ADJ) 수량을 먼저 문서에서 고침 — 실패하면 이슈도 안 바꾸고 알림(둘이 어긋나지 않게)
        let _adjDoneFs = false;
        const _cur = sh.getRange(row, 1, 1, 8).getValues()[0];
        if (typeof ss3OnForFresh_ === 'function' && ss3OnForFresh_(_cur[0])) {
          let _r;
          try { _r = ss3SetAdjQty_(_cur[0], _cur[7], issueId, qty); } catch (eAdj) { _r = null; }
          if (!_r || !_r.ok) return { ok: false, error: 'server_busy', detail: 'adj_save_failed' };
          _adjDoneFs = !!_r.found;
        }
        sh.getRange(row, 10).setValue(data.reason || 'ETC'); // J: Reason
        sh.getRange(row, 11).setValue(qty);                  // K: Qty
        sh.getRange(row, 12).setValue(data.note || '');      // L: Note
        // ★ 2026-07-22 신규: 수량을 고치면, logIssue가 같이 남겨둔 상쇄용
        //   보정 스캔 기록(ADJ-이슈ID)의 수량도 같이 맞춰줘야 정확함.
        const sl = scanlogSheet_();
        const slLast = _adjDoneFs ? 0 : sl.getLastRow(); // 문서에서 이미 고쳤으면 시트는 1분 동기화가 따라옴
        if (slLast >= 2) {
          const scanIds = sl.getRange(2, 2, slLast - 1, 1).getValues();
          const adjTarget = 'ADJ-' + issueId;
          for (let j = 0; j < scanIds.length; j++) {
            if (String(scanIds[j][0]) === adjTarget) {
              sl.getRange(j + 2, 12).setValue(-qty); // L: Qty
              break;
            }
          }
        }
        bumpVersionKeepRowIdx_();
        // ★ 2026-07-24 신규: 수량/사유를 고치면 완료 여부가 바뀔 수 있음 — 재확인
        // ★ 세션C 수정 — 예전엔 A~H(8개 컬럼)만 읽었음. 여기서 이미 J~L(사유/
        //   수량/메모)을 위에서 새로 써놓은 뒤라, 13개 컬럼 전체로 다시 읽으면
        //   방금 수정한 최신 값이 그대로 포함됨 — Firestore 이중쓰기용 완전한
        //   문서를 만들기 위해 필요. 기존 rowVals 인덱스(0,3,7)는 그대로
        //   유효하므로 기존 로직에는 전혀 영향 없음.
        const rowVals = sh.getRange(row, 1, 1, 13).getValues()[0]; // A~M (수정된 값 포함)
        _bsD_('il', rowVals[0]); // ★ v30 — 배치 사본 표시(그 배치만, 화면 캐시 비우기 '전')
        clearInvoiceCache_(rowVals[0], rowVals[7]); // ★ 2026-09-01 신규 — 이슈수량 캐시 즉시 무효화
        invalidateScanStateCache_(rowVals[0]); // ★ 2026-09-23 신규 — 수량 수정이 issueMap/doneMap(ADJ-)을 바꾸므로 같이 무효화
        invalidateBatchAggregateCaches_(rowVals[0]); // ★ 2026-09-25 신규 — board.html 슬롯 SKU/PCS 수량도 즉시 최신화
        syncArgs = [rowVals[0], rowVals[7], rowVals[3]]; // ★ 2026-09-03 — 락 밖에서 처리
        // ★ 세션C 신규 — logIssue()/undoIssue()와 동일한 패턴으로 Firestore
        //   이중쓰기용 전체 문서 준비(방금 수정된 reason/qty/note 반영됨).
        issueDocForFirestore = {
          batchId: rowVals[0], issueId: String(rowVals[1]), timestamp: fmtSheetTs_(rowVals[2]), worker: rowVals[3] || '',
          barcode: rowVals[4] || '', sku: rowVals[5] || '', name: rowVals[6] || '',
          invoice: rowVals[7], customer: rowVals[8] || '', reason: rowVals[9] || 'ETC',
          qty: Number(rowVals[10]) || 0, note: rowVals[11] || '', status: rowVals[12] || 'active',
        };
        found = true;
        break;
      }
    }
    result = found ? { ok: true } : { ok: false, error: 'issue not found' };
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
  // ★ 2026-09-03 긴급 성능수정 — logScan/logIssue/undoIssue와 동일한 이유로 락 밖에서 처리
  if (syncArgs) {
    // ★ 2026-09-11 버그 수정(현장 발견) — force=true로 바꿈. 위 두 함수와 동일한 이유.
    try { syncInspectionFromPicking_(syncArgs[0], syncArgs[1], syncArgs[2], true); } catch (e) { /* 무시 */ }
    // ★ 세션A 신규 — 이슈 수정도 상세조회 결과를 바꾸므로 같이 갱신.
    try { syncSalesInvoiceDetailMirror_(syncArgs[1]); } catch (eMirror) { /* 무시 */ }
    // ★ 세션C 신규 — "①번 이중쓰기" 패턴을 editIssue에도 동일하게 적용.
    //   best-effort — 실패해도 이슈 수정 결과 자체엔 전혀 영향 없음.
    if (issueDocForFirestore) {
      try { writeIssueLogDoc_(issueDocForFirestore); } catch (eFs) { /* 무시 — Firestore 이중쓰기는 best-effort */ }
    }
  }
  return result;
}

/* ===================== ⑤ undoScan =====================
 * 입력: { scanId }
 * → 실제 삭제 대신 Status를 'undone' 으로 변경 (동시 스캔 중 안전)
 * ============================================================ */
function undoScan(data) {
  // ★ 2026-10-29 v26 — Step 03 Firestore 방식: 문서에서 찾아 취소. 어느 문서에도 없으면(null) 아래 시트 방식(시트에만 있는 옛 기록)
  const _fs3AtStart = (typeof ss3IsFs_ === 'function' && ss3IsFs_());
  if (_fs3AtStart) { const r3 = ss3UndoScan_(data || {}); if (r3) return r3; }
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  if (!_fs3AtStart && typeof ss3IsFsFresh_ === 'function' && ss3IsFsFresh_()) {
    lock.releaseLock();
    const r3b = ss3UndoScan_(data || {});
    if (r3b) return r3b;
    lock.waitLock(10000);
  }
  try {
    const scanId = data.scanId;
    if (!scanId) return { ok: false, error: 'scanId required' };
    const sh = scanlogSheet_();
    const last = sh.getLastRow();
    if (last < 2) return { ok: false, error: 'no scans' };
    const ids = sh.getRange(2, 2, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(scanId)) {
        sh.getRange(i + 2, 11).setValue('undone');
        // ★ 2026-09-23 신규 — 이 스캔의 batchId(A열)를 같이 읽어서 즉시 무효화.
        //   data엔 scanId만 오고 batchId가 없는 호출부가 있어서, 방금 고친
        //   바로 그 행에서 직접 읽는 게 가장 확실함.
        try { invalidateScanStateCache_(sh.getRange(i + 2, 1).getValue()); } catch (eCache) { /* 무시 */ }
        try { invalidateBatchAggregateCaches_(sh.getRange(i + 2, 1).getValue()); } catch (eCache2) { /* 무시 — ★ 2026-09-25 신규, board.html 슬롯 SKU/PCS 수량도 즉시 최신화 */ }
        return { ok: true };
      }
    }
    return { ok: false, error: 'scan not found' };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

/* ===================== ⑥ completeBatch =====================
 * 입력: { batchId }
 * ============================================================ */
/* ===================== deleteBatchIfEmpty (★ 2026-09-03 신규) =====================
 * 목적: 실수로 잘못 만든 배치를 "완료 처리"(목록에서만 안 보이게)가 아니라
 * 진짜로 지워서, 다른 작업자가 실수로 그 배치를 열어 작업하는 사고(오늘 실제로
 * 발생한 B20260903-0937A 사고)를 애초에 막기 위함.
 *
 * 안전 원칙: ScanLog·IssueLog·PickTiming 중 단 1건이라도 이 배치로 기록된 게
 * 있으면 절대 삭제하지 않고 거부함 — "정말 아무도 손 안 댄" 배치만 지울 수 있음.
 * 이미 스캔이 조금이라도 있는 배치는 실제 작업 흔적(감사 기록)이라 지우면 안 되므로,
 * 그런 경우엔 completeBatch(완료 처리)를 쓰도록 안내함.
 *
 * 통과하면 Batches / BatchCustomers / BatchItems 세 시트에서 이 배치의 행을
 * 전부 제거하고, 이 배치가 활성 배치로 지정돼 있었다면 그것도 같이 해제함.
 * 입력: { batchId } */
// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 deleteBatchIfEmpty_bsCore_
function deleteBatchIfEmpty(data) { return _bsWA_(null, function () { return deleteBatchIfEmpty_bsCore_(data); }); }
function deleteBatchIfEmpty_bsCore_(data) {
  const res = _deleteBatchIfEmptyCore_(data);
  // ★ 2026-10-19 신규 — 락이 풀린 뒤(외부 호출을 락 안에서 하지 않는 기존 원칙), 모든 화면이 1분 동기화를 기다리지 않고
  //   즉시 "삭제됨"을 알아채도록 Firestore 미러를 바로 갱신(best-effort — 실패해도 삭제 결과엔 영향 없음).
  if (res && res.ok && res.deleted) { try { _publishBatchDeletedMirror_(String(data.batchId)); } catch (e) { Logger.log('삭제 미러 반영 실패: ' + String(e)); } }
  return res;
}
function _publishBatchDeletedMirror_(batchId) {
  const writes = [];
  _collectMirrorWrite_(writes, 'board_openBatches', getOpenBatches() || { ok: false });
  ['slotProgress_', 'batch_', 'scanState_', 'unfulfilledAlerts_', 'pickers_'].forEach(p => { // ★ v66 pickers_
    _collectMirrorWrite_(writes, p + batchId, { ok: false, deleted: true, batchId: batchId });
  });
  _firestoreBatchWrite_(writes);
}
function _deleteBatchIfEmptyCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(15000);
  const _slGate = (typeof ssSheetWriteGate_ === 'function' ? ssSheetWriteGate_(1500) : { ok: true, release: function () {} }); // ★ v56(11-20) — ScanLog·PackScanLog 줄을 붙이거나 지우거나 옮기므로 시트 동기화 게이트도 쥠(ScanStore v9g — 동기화가 문서 잠금 대신 이 게이트만 쥠)
  if (!_slGate.ok) { lock.releaseLock(); return { ok: false, error: 'server_busy', detail: 'scanlog_sync_busy' }; }
  let _metaMarked = false, _deletedOk = false; // ★ v61
  try {
    const batchId = data.batchId;
    if (!batchId) return { ok: false, error: 'batchId required' };

    const row = _findBatchRow_(batchId);
    if (!row) return { ok: false, error: '배치를 찾을 수 없습니다' };

    // 1) 안전 검사 — ScanLog / IssueLog / PickTiming 중 하나라도 흔적이 있으면 거부
    const checks = [
      { name: 'ScanLog', sh: scanlogSheet_() },
      { name: 'IssueLog', sh: issuelogSheet_() },
      { name: 'PickTiming', sh: picktimeSheetSafe_() },
    ];
    // ★ v26 — Step 03 Firestore 방식: 아직 시트에 안 옮겨진 스캔도 "작업 흔적"으로 봄
    // ★ v61 — 화면 직접 저장이 확인~삭제 사이에 끼어들지 못하게 삭제 표시를 '먼저' 씀(삭제가 막히면 finally 에서 지움)
    if (typeof ss3MetaSetDeleted_ === 'function' && typeof ss3OnFor_ === 'function' && ss3OnFor_(batchId)) {
      try { ss3MetaSetDeleted_(batchId, true); _metaMarked = true; }
      catch (eMk) { return { ok: false, error: 'server_busy', detail: 'delete_mark_failed' }; }
    }
    if (typeof ss3AnyRows_ === 'function' && ss3AnyRows_(batchId)) {
      return { ok: false, blocked: true, error: 'ScanLog에 이미 기록이 있어 삭제할 수 없습니다(실제 작업 흔적). "완료 처리"를 사용해주세요.' };
    }
    for (const c of checks) {
      const last = c.sh.getLastRow();
      if (last < 2) continue;
      const col1 = c.sh.getRange(2, 1, last - 1, 1).getValues();
      const hasAny = col1.some(r => String(r[0]) === String(batchId));
      if (hasAny) {
        return {
          ok: false, blocked: true,
          error: c.name + '에 이미 기록이 있어 삭제할 수 없습니다(실제 작업 흔적). "완료 처리"를 사용해주세요.',
        };
      }
    }

    // 2) Batches / BatchCustomers / BatchItems 에서 이 배치의 행 전부 제거
    const sheetsToClean = [
      { get: batchesSheet_ },
      { get: bcustSheet_ },
      { get: bitemsSheet_ },
    ];
    let totalRemoved = 0;
    sheetsToClean.forEach(({ get }) => {
      const sh = get();
      const last = sh.getLastRow();
      if (last < 2) return;
      const lastCol = sh.getLastColumn();
      const rows = sh.getRange(2, 1, last - 1, lastCol).getValues();
      const kept = rows.filter(r => String(r[0]) !== String(batchId));
      totalRemoved += rows.length - kept.length;
      sh.getRange(2, 1, last - 1, lastCol).clear();
      if (kept.length > 0) sh.getRange(2, 1, kept.length, lastCol).setValues(kept);
    });

    // 3) 이 배치가 "활성 배치"로 지정돼 있었다면 같이 해제(다른 기기가 계속 이 배치를 자동으로 불러오지 않게)
    try {
      const activeId = PropertiesService.getScriptProperties().getProperty('activeBatchId');
      if (String(activeId) === String(batchId)) {
        PropertiesService.getScriptProperties().deleteProperty('activeBatchId');
      }
    } catch (e) { /* 무시 */ }

    _markBatchDeleted_(batchId); // ★ 2026-10-19 — 모든 기기가 알아챌 수 있게 삭제 표시
    try { CacheService.getScriptCache().remove('openBatches_v1_meta'); } catch (eC) {}
    bumpVersionKeepRowIdx_();
    Logger.log('✅ deleteBatchIfEmpty: ' + batchId + ' 완전 삭제됨 (행 ' + totalRemoved + '개 제거)');
    _deletedOk = true;
    return { ok: true, deleted: true, rowsRemoved: totalRemoved };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    if (_metaMarked && !_deletedOk) { try { ss3MetaSetDeleted_(data.batchId, false); } catch (eUm) { Logger.log('삭제 표시 지우기 실패(그 배치는 화면 직접 저장 대신 서버 저장으로 동작 — 정확성 영향 없음): ' + String(eUm)); } }
    try { _slGate.release(); } catch (eG) { /* 무시 */ }
    lock.releaseLock();
  }
}

function completeBatch(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  let result;
  let batchDocForFirestore = null; // ★ 세션E 신규 — 락 밖에서 Firestore 이중쓰기하기 위해 스코프 확장
  try {
    const row = _findBatchRow_(data.batchId);
    if (!row) {
      result = { ok: false, error: 'batch not found' };
    } else {
      // ★ 세션E 신규 — 시트와 Firestore에 정확히 동일한 완료 시각을 쓰기 위해
      //   batchNow_()를 한 번만 계산해서 재사용.
      const nowStr = batchNow_();
      batchesSheet_().getRange(row, 3).setValue('completed');
      batchesSheet_().getRange(row, 7).setValue(nowStr);
      bumpVersionKeepRowIdx_();
      bumpBatchVer_(data.batchId); // ★ v28
      // ★ 세션E 신규 — completeBatch는 status/completedAt 두 필드만 바뀌므로,
      //   여기선 그 두 필드만 담아 Firestore 이중쓰기용 문서를 준비함(문서
      //   전체를 새로 만들지 않음). writeBatchDoc_이 기존 문서(createBatch가
      //   저장해둔 sumItemsJson/customersJson 등)를 먼저 읽어와 이 필드들만
      //   덮어써서 병합하므로, 다른 필드가 사라지지 않음.
      batchDocForFirestore = { batchId: data.batchId, status: 'completed', completedAt: nowStr };
      result = { ok: true };
    }
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
  // ★ 세션E 신규 — "①번 이중쓰기" 패턴을 completeBatch에도 동일하게 적용.
  //   구글시트(진짜 데이터)에는 이미 성공적으로 쓴 뒤이므로, 여기서 실패해도
  //   배치 완료처리 결과 자체엔 전혀 영향이 없음(완전한 best-effort).
  // ★ 2026-09-21 긴급 재설계 — Firestore 직접 호출 대신 큐(FirestoreQueue 시트)에
  //   가볍게 한 줄만 남긴다. 큐는 항상 쌓인 순서(=시간 순서) 그대로 처리되므로,
  //   같은 batchId의 createBatch 큐 항목이 completeBatch 큐 항목보다 먼저 쌓여
  //   먼저 처리되고, writeBatchDoc_의 기존 문서 병합(read-merge-write) 로직은
  //   처리 "시점"에 Firestore에서 다시 읽어 병합하므로 지금과 동일하게 정확함.
  if (result.ok && batchDocForFirestore) {
    try { queueFirestoreWrite_('batch', batchDocForFirestore); } catch (eFs) { /* 무시 — Firestore 이중쓰기는 best-effort */ }
  }
  return result;
}

/* ===================== ⑦ logPickTiming =====================
 * 설계도 KPI①(피킹시간) 기록용 — 원래 7개 op 목록엔 없었지만
 * PickTiming 시트를 실제로 채우려면 반드시 필요해서 추가함.
 * 입력: { batchId, worker, action:'start'|'end', pageRange }
 * ============================================================ */
function logPickTiming(data) {
  const r = logPickTimingCore_(data);
  // ★ 2026-10-28 — 시작/종료가 저장되면 '지금 피킹 중' 목록 캐시(4초)를 즉시 비움(안 비우면 방금 종료한 사람이 몇 초간 다시 '피킹 중'으로 보였음)
  try { if (r && r.ok && data && data.batchId) { const _c = CacheService.getScriptCache(); _c.remove('activePickers_v1_' + data.batchId + '_meta'); _apVerBump_(_c, data.batchId); } } catch (eC) { /* 무시 */ }
  if (r && r.ok && data && data.action === 'start') {
    try { syncBatchJobsStart(data.batchId); } catch (e) { Logger.log('syncBatchJobsStart 실패: ' + e); }
  }
  return r;
}
function logPickTimingCore_(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  try {
    if (!data.batchId || !data.worker) return { ok: false, error: 'batchId, worker required' };
    const sh = picktimeSheetSafe_();

    if (data.action === 'start') {
      // ★ v65 — 페이지 없이 시작 불가(빈 페이지는 중복 검사가 안 됨) + '다시 피킹'은 매니저 승인 필수
      if (!pickPagesOf_(data.pageRange)) return { ok: false, error: 'pages_required' };
      const _repickBy = data.allowRepick ? pickRepickApprover_(data) : '';
      if (data.allowRepick && !_repickBy) return { ok: false, error: 'repick_needs_manager' };
      // ★ 2026-07-22 신규: 두 기기에서 거의 동시에 같은 작업자로 "피킹 시작"을
      //   누르는 경합 상황을 서버단에서 완전히 차단 — 이미 종료 안 된(진행중인)
      //   세션이 있으면 새로 시작하지 못하게 막음. LockService로 감싸져 있어
      //   이 체크와 appendRow 사이에 다른 요청이 끼어들 수 없음(원자적 처리).
      const last0 = sh.getLastRow();
      let _rowsAll0 = []; // ★ v64 — 아래 '다른 배치에 열린 세션' 안내에 씀
      if (last0 >= 2) {
        const rows0 = sh.getRange(2, 1, last0 - 1, 7).getValues();
        _rowsAll0 = rows0;
        for (let i = 0; i < rows0.length; i++) {
          const hasEnd = (rows0[i][4] !== '' && rows0[i][4] !== null && rows0[i][4] !== undefined);
          if (String(rows0[i][0]) === String(data.batchId) && String(rows0[i][1]) === String(data.worker) && !hasEnd) {
            if (!data.force) {
              return { ok: false, error: 'already_picking', startedAt: rows0[i][3] };
            }
            // ★ 2026-08-03 신규 — 강제 시작: 태블릿이 새로고침되는 등으로 원래
            //   기기가 "종료"를 누를 방법이 없어져 버린 orphan(고아) 세션을
            //   지금 시각으로 자동 종료 처리한 뒤, 새 세션을 시작함. 작업자/매니저가
            //   명시적으로 "강제 종료 후 새로 시작"을 선택했을 때만 이 경로를 탐.
            // ★ 2026-08-18 수정 — 예전엔 (지금시각−시작시각)을 그대로 분으로
            //   써서, 전날 퇴근 후 종료를 안 누르고 다음날 강제종료하면 17시간
            //   넘는 값이 그대로 찍혔음. 근무시간 기준 계산(calcWorkMinutes_)으로
            //   바꿔서, 실제 근무시간에 해당하는 만큼만 정확히 반영되게 함.
            //   또한 Note 컬럼에 강제종료 사실을 남겨 감사(audit) 시 구분 가능하게 함.
            const forceEndTs = batchNow_();
            const forceMins = calcWorkMinutes_(rows0[i][3], forceEndTs);
            sh.getRange(i + 2, 5).setValue(forceEndTs);
            sh.getRange(i + 2, 6).setValue(forceMins);
            sh.getRange(i + 2, 7).setValue('⚠ force-closed · 전날(이전) 세션 미종료 상태에서 강제종료됨 · 시간은 근무시간 기준 자동계산');
            rows0[i][4] = forceEndTs; rows0[i][6] = '⚠ force-closed'; // 아래 페이지 중복 검사에서 '강제종료'로 봄
            break; // 한 작업자당 열린 세션은 최대 1개이므로 찾으면 종료 처리 후 계속 진행
          }
        }
        // ★ 2026-10-29 v27 — 이미 피킹이 끝난 페이지(누가 했든) 또는 다른 작업자가 지금 피킹 중인 페이지는 다시 시작하지 못하게(서버 최종 확인).
        //   관리자가 확인하고 다시 피킹해야 하는 경우만 allowRepick=true 로 통과(기록에 표시). 강제종료된 기록은 '끝난 페이지'로 보지 않음.
        const _req = pickPagesOf_(data.pageRange);
        if (_req && !_repickBy) {
          const STALE_MS0 = 4 * 60 * 60 * 1000;
          for (let i = 0; i < rows0.length; i++) {
            if (String(rows0[i][0]) !== String(data.batchId)) continue;
            const _pg = pickPagesOf_(rows0[i][2]);
            if (!pickPagesOverlap_(_req, _pg)) continue;
            const _ended = (rows0[i][4] !== '' && rows0[i][4] !== null && rows0[i][4] !== undefined);
            const _forced = String(rows0[i][6] || '').indexOf('force-closed') >= 0;
            const _who = String(rows0[i][1] || '');
            if (_ended && !_forced && !pickTooShort_(rows0[i][3], rows0[i][4])) { // ★ v65 — 1분 미만 실수 기록은 '끝난 페이지' 아님
              return { ok: false, error: 'pages_already_picked', conflict: { worker: _who, pageRange: fixPageRange_(rows0[i][2]), end: pickHHmm_(rows0[i][4]) } };
            }
            if (!_ended && _who !== String(data.worker)) {
              const _st = rows0[i][3];
              const _fresh = !(Object.prototype.toString.call(_st) === '[object Date]' && !isNaN(_st)) || pickOpenAlive_(_st); // ★ v63 — 4시간 → 7일(다음날 이어서 하는 중인 페이지도 보호)
              if (_fresh) return { ok: false, error: 'pages_in_progress', conflict: { worker: _who, pageRange: fixPageRange_(rows0[i][2]), start: pickStartLabel_(_st) || pickHHmm_(_st) } };
            }
          }
        }
      }
      // ★ 2026-08-07 수정(현장 발견) — 담당페이지가 KPI에 날짜로 표시되던 문제.
      //   구글시트는 "1-3", "4-6", "7-9" 같은 값을 날짜로 자동 변환함(1-3 → 1월 3일).
      //   그래서 담당페이지가 2026-01-03T07:00:00.000Z 처럼 저장됐음.
      //   Kevin Kim의 "13-17"만 멀쥰했던 건 13월이 없어 변환이 안 됐기 때문.
      //   → 저장할 칸의 서식을 '텍스트'로 고정해서 입력값이 그대로 남게 함.
      const _ptRow = sh.getLastRow() + 1;
      try { sh.getRange(_ptRow, 3).setNumberFormat('@'); } catch (e) { /* 서식 실패해도 저장은 진행 */ }
      // ★ v64 — 같은 작업자가 '다른 배치'에 열어 둔 세션(7일 이내)이 있으면 알려 줌(막지는 않음 — 매니저가 End at 으로 정리)
      const otherOpen = [];
      try {
        _rowsAll0.forEach(r0 => {
          if (String(r0[1]) !== String(data.worker) || String(r0[0]) === String(data.batchId)) return;
          if (r0[4] !== '' && r0[4] !== null && r0[4] !== undefined) return;
          if (!pickOpenAlive_(r0[3])) return;
          otherOpen.push({ batchId: String(r0[0]), pageRange: fixPageRange_(r0[2]), start: pickStartLabel_(r0[3]) });
        });
      } catch (eOO) { /* 안내용일 뿐 */ }
      const _startNowMs = Date.now();
      sh.appendRow([data.batchId, data.worker, data.pageRange || '', batchNow_(), '', '', _repickBy ? '↻ repick approved by ' + _repickBy : '']);
      // ★ 2026-08-06 신규 — 작업자가 "▶ 피킹 시작"을 누른 이 순간이 실제 피킹 시작.
      //   스캔은 분류 단계일 뿐이라 스캔 유무로 판단하면 안 됨(매니저 확인 사항).
      //   배치에 속한 모든 오더를 한꺼번에 Started로 만들어, 메인 대시보드·영업
      //   화면이 창고 실제 상황과 같은 값을 보이게 함. 이미 시작/완료된 건과
      //   사람이 직접 배정한 건은 건드리지 않음.
      // ★ 2026-10-28 — syncBatchJobsStart(Jobs 시트 갱신)는 락을 쥔 채 실행하면 다른 작업자 요청을 오래 막으므로 락 밖(logPickTiming 래퍼)에서 실행.
      return { ok: true, startMs: _startNowMs, otherOpen: otherOpen }; // ★ v64 — 화면이 이 세션의 시작 시각을 기억(End 때 같은 세션인지 확인)
    }
    if (data.action === 'end') {
      const last = sh.getLastRow();
      if (last >= 2) {
        const rows = sh.getRange(2, 1, last - 1, 6).getValues();
        for (let i = rows.length - 1; i >= 0; i--) {
          if (String(rows[i][0]) === String(data.batchId) && String(rows[i][1]) === String(data.worker) && !rows[i][4]) {
            // ★ v64 — 화면이 기억한 시작 시각과 다른 세션이면 닫지 않음(그사이 매니저가 End at 으로 닫고 새 세션이 시작된 경우 — 엉뚱한 세션을 닫지 않게)
            const _ws = Number(data.startMs);
            if (_ws && Object.prototype.toString.call(rows[i][3]) === '[object Date]' && !isNaN(rows[i][3]) && Math.abs(rows[i][3].getTime() - _ws) > 2000) {
              return { ok: false, error: 'session_changed' };
            }
            // ★ 2026-08-18 수정 — 근무시간 기준 계산으로 교체(위 force-close와 동일 함수).
            //   평소(당일 종료) 케이스는 근무시간 안에서 끝나므로 예전 계산과 결과가 같음.
            let endTs = batchNow_();
            let mins = calcPickMinutes_(rows[i][3], endTs); // ★ v62 — 같은 날이면 실제 시간(잔업 포함)
            // ★ 2026-10-28 — 서버가 바빠 종료 요청이 재시도로 늦게 도착해도 '작업자가 End 를 누른 실제 시각'으로 기록(endedAtMs, 최근 36시간 이내·미래 아님만 인정)
            const _em = Number(data.endedAtMs);
            if (_em && isFinite(_em) && _em <= Date.now() + 5000 && _em >= Date.now() - 36 * 3600 * 1000) {
              try {
                const _ts2 = fmtDate_(new Date(_em), batchTz_(), 'yyyy-MM-dd HH:mm:ss');
                const _m2 = calcPickMinutes_(rows[i][3], _ts2);
                if (typeof _m2 === 'number' && _m2 >= 0) { endTs = _ts2; mins = _m2; }
              } catch (eEm) { /* 실패하면 서버 현재 시각 사용 */ }
            }
            sh.getRange(i + 2, 5).setValue(endTs);
            sh.getRange(i + 2, 6).setValue(mins);
            return { ok: true, durationMinutes: mins };
          }
        }
      }
      return { ok: false, error: 'no open pick timing found' };
    }
    // ★ v64 — 매니저 '종료 시각 지정'. 작업자가 피킹을 다 끝내고도 End 를 안 누른 세션을, 실제 끝난 시각으로 닫음.
    if (data.action === 'endAt') {
      const sess = (typeof validateSession_ === 'function') ? validateSession_(data.token) : null;
      if (!sess) return { ok: false, error: 'session expired' };
      if (!pickEndAtAllowed_(sess)) return { ok: false, error: 'not_manager' };
      const endAtMs = Number(data.endAtMs);
      const nowMsE = Date.now();
      if (!isFinite(endAtMs) || endAtMs <= 0) return { ok: false, error: 'bad_end_time' };
      if (endAtMs > nowMsE + 2 * 60 * 1000) return { ok: false, error: 'end_in_future' };
      const lastE = sh.getLastRow();
      if (lastE < 2) return { ok: false, error: 'no open pick timing found' };
      const rowsE = sh.getRange(2, 1, lastE - 1, 7).getValues();
      for (let i = rowsE.length - 1; i >= 0; i--) {
        const r = rowsE[i];
        if (String(r[0]) !== String(data.batchId) || String(r[1]) !== String(data.worker)) continue;
        if (r[4] !== '' && r[4] !== null && r[4] !== undefined) continue; // 이미 닫힌 세션은 건드리지 않음
        const st = r[3];
        if (!(Object.prototype.toString.call(st) === '[object Date]' && !isNaN(st))) return { ok: false, error: 'bad_start_time' };
        const wantStart = Number(data.startMs);
        if (wantStart && Math.abs(st.getTime() - wantStart) > 2000) return { ok: false, error: 'session_changed' }; // 그사이 다른 세션으로 바뀜 → 다시 확인
        if (endAtMs <= st.getTime()) return { ok: false, error: 'end_before_start', start: fmtDate_(st, batchTz_(), 'yyyy-MM-dd HH:mm') };
        const endDate = new Date(endAtMs);
        const endTs = fmtDate_(endDate, batchTz_(), 'yyyy-MM-dd HH:mm:ss');
        const mins = calcPickMinutes_(st, endDate);
        const who = String(sess.id || sess.name || 'unknown');
        const note = (String(r[6] || '') ? String(r[6]) + ' · ' : '') + '⏱ manager-set end by ' + who + ' (' + fmtDate_(new Date(nowMsE), batchTz_(), 'MM-dd HH:mm') + ')';
        sh.getRange(i + 2, 5, 1, 3).setValues([[endTs, mins, note]]);
        return { ok: true, durationMinutes: mins, end: endTs };
      }
      return { ok: false, error: 'no open pick timing found' };
    }
    return { ok: false, error: "action must be 'start' or 'end'" };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    try { SpreadsheetApp.flush(); } catch (eF) { /* 무시 */ } // ★ v28 — 저장이 시트에 확실히 반영된 뒤 잠금 해제·번호 변경(60초 캐시에 옛 값이 들어가지 않게)
    lock.releaseLock();
  }
}

/* ===================== ⑦-2 getActivePickers (★ 2026-07-22 신규) =====================
 * 목적: "지금 이 순간 피킹 중인 작업자가 누구누구인지"를 기기 간에 공유해서,
 *       한 사람이 이미 피킹 시작한 걸 다른 기기에서도 "ON"으로 보고 그 사람을
 *       중복으로 선택 못 하게 하기 위함. PickTiming 시트에서 "시작은 있는데
 *       종료가 없는" 줄을 찾으면 그게 지금 피킹 중이라는 뜻.
 * 안전장치: 실수로 "피킹 종료"를 안 누르고 꺼버린 경우 그 사람이 영원히
 *       "ON"으로 묶여버리는 걸 막기 위해, 시작한 지 4시간 넘으면 자동으로
 *       무시함(끄는 걸 깜빡한 걸로 간주).
 * 반환: { ok:true, active: { "작업자명": "14:02" (시작시각), ... } }
 * ============================================================ */
/* ★ v66 — apVer: 피킹 시작·종료 때마다 바뀌는 번호. 항상 앞 번호보다 커지게(이전 숫자+1 과 지금 시각 중 큰 값 + 임의 4자). */
function _apVerNum_(v) { const m = /([0-9]{13})/.exec(String(v || '')); return m ? Number(m[1]) : 0; }
function _apVerBump_(cache, batchId) {
  const prev = _apVerNum_(cache.get('apVer_' + batchId));
  const n = Math.max(Date.now(), prev + 1);
  cache.put('apVer_' + batchId, String(n) + Math.random().toString(36).slice(2, 6), 21600);
}
function _apVerGet_(cache, batchId) {
  let v = '';
  try { v = cache.get('apVer_' + batchId) || ''; if (!v) { v = 'n' + Date.now() + Math.random().toString(36).slice(2, 6); cache.put('apVer_' + batchId, v, 21600); } } catch (eV) { v = 'x' + Date.now(); }
  return v;
}
// ★ v66 — 캐시에서 꺼냄(번호가 같을 때만). 없거나 옛것이면 null
function _activePickersFromCache_(cache, batchId, apVer) {
  try {
    const _cached = _cacheGetChunked_(cache, 'activePickers_v1_' + batchId);
    if (!_cached) return null;
    const _o = JSON.parse(_cached);
    if (_o._v === undefined) return _o;
    if (_o._v === apVer) { delete _o._v; if (_o.apVer === undefined) _o.apVer = String(apVer || ''); return _o; }
  } catch (e) { /* 아래에서 새로 계산 */ }
  return null;
}
function _activePickersToCache_(cache, batchId, apVer, result) {
  try {
    const _payload = JSON.stringify(Object.assign({ _v: apVer }, result));
    // ★ v28 — 60초(피킹 시작·종료 때 버전이 바뀌므로 바로 새로 읽음). 단, 4시간 지난 세션을 '활성'에서 빼는 시간 판정은 최대 60초 늦을 수 있음(무해)
    _cachePutChunked_(cache, 'activePickers_v1_' + batchId, _payload, 60);
  } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
}
// ★ v66 — PickTiming 시트에서 읽은 줄(rows)로 한 배치의 '지금 피킹 중'을 계산(v65 getActivePickers 의 계산 부분 그대로)
function _activePickersFromRows_(batchId, rows, apVer) {
    const active = {};
    const STALE_MS = 4 * 60 * 60 * 1000; // 4시간
    const nowMs = Date.now();
    // ★ 2026-08-19 신규 — 작업자별 "이 배치에서 가장 최근에 담당했던 페이지
    //   범위"도 같이 계산. 시간순으로 훑으면서 매번 최신 것으로 덮어씀(시트가
    //   시간순 append라 순서대로 훑으면 마지막에 남는 게 최신).
    //   batch.html에서 "전날 담당페이지 이어서 시작할까요?" 확인창에 씀.
    const lastPageRange = {};
    const activeInfo = {}; // ★ v63 — 작업자별 열린 세션 정보 { start:'MM-dd HH:mm'|'HH:mm', carried, pageRange, workMinutes }
    const sessions = []; // ★ v27 — 이 배치의 피킹 기록 전부(화면 '피킹 기록' 목록 + 같은 페이지 재시작 막기)
    (rows || []).forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        try {
          const _hasEnd = (r[4] !== '' && r[4] !== null && r[4] !== undefined);
          sessions.push({
            worker: String(r[1] || ''), pageRange: fixPageRange_(r[2]), start: (!_hasEnd && pickStartLabel_(r[3])) || pickHHmm_(r[3]), end: _hasEnd ? pickHHmm_(r[4]) : '',
            mins: (r[5] === '' || r[5] === null || r[5] === undefined) ? '' : Number(r[5]),
            open: !_hasEnd, forced: String(r[6] || '').indexOf('force-closed') >= 0,
            startMs: (Object.prototype.toString.call(r[3]) === '[object Date]' && !isNaN(r[3])) ? r[3].getTime() : 0, // ★ v64 — 종료 시각 지정 때 같은 세션인지 확인용
            short: _hasEnd && pickTooShort_(r[3], r[4]), // ★ v65 — 1분 미만 실수 기록(끝난 페이지로 안 침)
          });
        } catch (eS) { /* 한 줄 실패해도 나머지는 표시 */ }
        const worker = r[1];
        const pageRange = fixPageRange_(r[2]);
        const startTs = r[3], endTs = r[4];
        const hasStart = (Object.prototype.toString.call(startTs) === '[object Date]' && !isNaN(startTs));
        const hasEnd = (endTs !== '' && endTs !== null && endTs !== undefined);
        if (hasStart && !hasEnd) {
          // ★ v63 — 4시간 → 7일. 전날 종료를 안 누르고 퇴근한 세션도 다음날 계속 '피킹 중'(이어서)으로 보임.
          if (pickOpenAlive_(startTs, nowMs)) {
            active[worker] = pickStartLabel_(startTs);
            activeInfo[worker] = { start: active[worker], startMs: startTs.getTime(), carried: !pickSameDay_(startTs, new Date()),
              pageRange: pageRange, workMinutes: calcPickMinutes_(startTs, new Date()), computedAtMs: Date.now() }; // ★ v64 computedAtMs — 화면 시계 기준점
          }
        }
        if (worker && pageRange) {
          lastPageRange[worker] = { pageRange: pageRange, ended: hasEnd };
        }
      });
    return { ok: true, active: active, activeInfo: activeInfo, lastPageRange: lastPageRange, sessions: sessions, apVer: String(apVer || '') }; // ★ v66 apVer
}
function getActivePickers(batchId) {
  try {
    if (!batchId) return { ok: false, error: 'batchId required' };
    // ★ 2026-08-19 신규(긴급) — 작업자 6명 이상이 각자 10초마다 이 함수를
    //   호출해서 서버 부담이 큼. 다른 함수보다 짧게(4초) 캐싱 — 피킹 시작/종료
    //   확인은 좀 더 즉각적이어야 하므로.
    const _cache = CacheService.getScriptCache();
    // ★ v28 — 버전 표시(피킹 시작·종료 때마다 바뀜). 계산 시작 전 값을 결과와 함께 저장 → 계산 중에 바뀌었으면 그 결과는 다음 조회에서 버림.
    //   그래서 4초 → 60초 보관해도 항상 최신(기기 20대가 25초마다 PickTiming 시트를 읽던 부담을 줄임)
    const _apVer = _apVerGet_(_cache, batchId);
    const _hit = _activePickersFromCache_(_cache, batchId, _apVer);
    if (_hit) return _hit;
    const sh = picktimeSheetSafe_();
    const last = sh.getLastRow();
    const rows = (last >= 2) ? sh.getRange(2, 1, last - 1, 7).getValues() : [];
    const _result = _activePickersFromRows_(batchId, rows, _apVer);
    _activePickersToCache_(_cache, batchId, _apVer, _result);
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}
/* ★ v66 — 여러 배치를 한꺼번에(1분 동기화용). 캐시에 있는 배치는 그대로, 없는 배치만 PickTiming 시트를 '한 번' 읽어 계산.
 *   돌려주는 값: { <batchId>: getActivePickers 와 같은 결과 } — 실패한 배치는 빠짐. */
function getActivePickersMulti_(batchIds) {
  const out = {};
  const ids = (batchIds || []).map(String).filter(Boolean);
  if (!ids.length) return out;
  const _cache = CacheService.getScriptCache();
  const vers = {}, miss = [];
  ids.forEach(id => {
    vers[id] = _apVerGet_(_cache, id);
    const hit = _activePickersFromCache_(_cache, id, vers[id]);
    if (hit) out[id] = hit; else miss.push(id);
  });
  if (!miss.length) return out;
  const sh = picktimeSheetSafe_();
  const last = sh.getLastRow();
  const rows = (last >= 2) ? sh.getRange(2, 1, last - 1, 7).getValues() : [];
  miss.forEach(id => {
    try {
      const res = _activePickersFromRows_(id, rows, vers[id]);
      _activePickersToCache_(_cache, id, vers[id], res);
      out[id] = res;
    } catch (e) { /* 그 배치만 빠짐 — 화면은 직접 조회로 대체 */ }
  });
  return out;
}
/* ★ 2026-12-11 v66 신규 — '지금 피킹 중' 사본(mirror/pickers_<배치>) 바로 쓰기. 입력 { batchId }.
 *   화면(batch v54)이 피킹 시작·종료 저장이 성공한 '뒤에' 따로 보냄(작업자는 응답을 기다리지 않음).
 *   같은 배치·같은 번호(apVer)를 3초 안에 다시 요청하면 건너뜀(중복 요청 보호). 실패해도 1분 동기화가 다시 씀. */
function publishPickersMirror(data) {
  try {
    const batchId = String((data && data.batchId) || '').trim();
    if (!batchId) return { ok: false, error: 'batchId required' };
    const cache = CacheService.getScriptCache();
    const ver = String(cache.get('apVer_' + batchId) || '');
    const guardKey = 'pkPub_' + batchId;
    if (ver && cache.get(guardKey) === ver) return { ok: true, skipped: 'recent' };
    const res = getActivePickers(batchId);
    if (!res || !res.ok) return { ok: false, error: (res && res.error) || 'pickers failed' };
    const writes = [];
    _collectMirrorWrite_(writes, 'pickers_' + batchId, res);
    const w = _firestoreBatchWrite_(writes);
    if (!w || !w.ok) return { ok: false, error: 'mirror write failed' };
    try { if (res.apVer) cache.put(guardKey, String(res.apVer), 3); } catch (eG) { /* 무시 */ }
    return { ok: true, apVer: res.apVer || '' };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== ⑧ getBatchKPI (★ 2026-07-16 개편) =====================
 * KPI 2종:
 *  ① 피킹 세션 목록 — 세션(시작~종료) 한 건당 한 줄. 작업자/담당페이지/
 *     시작시각/종료시각/소요시간과 함께, 그 시간대에 그 작업자 이름으로
 *     실제 스캔·분류 완료(pass)된 SKU 개수(distinct)/PCS 합계를 계산해
 *     "이 사람이 그 시간 동안 실제로 얼마나 처리했는지"를 보여준다.
 *     ※ 전제: 피킹한 사람과 스캔한 사람이 동일인(또는 그 시간대 담당자가
 *       일치)이라고 가정. 담당 페이지(pageRange)는 참고용 메모일 뿐 실제
 *       SKU/PCS 계산에는 쓰이지 않음 — PDF 파싱 단계에서 페이지-SKU
 *       매핑이 저장되지 않아 계산 불가능하기 때문.
 *  ② 작업자별 분류·검수 현황 — Pass 건수 + 이슈(EXP/NF/Damaged/OOS) 건수·수량.
 *     예전엔 Over/Error(오조작성 스캔)를 보여줬는데, 작업자 평가에 의미가
 *     적어서 실제 재고/품질 이슈 쪽으로 교체함.
 * 입력: batchId (문자열)
 * ============================================================ */
function getBatchKPI(batchId) {
  try {
    if (!batchId) return { ok: false, error: 'batchId required' };

    // ★ 2026-08-19 신규(긴급) — Scan Log 탭 열 때마다(그리고 자동 새로고침 때마다)
    //   부르는 무거운 함수(ScanLog/PickTiming/IssueLog 조합 계산)라 6초 캐시로 완화.
    const _cache = CacheService.getScriptCache();
    const _cacheKey = 'batchKPI_v2_' + batchId; // ★ v62 — 소요시간 계산 바뀜(예전 캐시 안 씀)
    const _cached = _cacheGetChunked_(_cache, _cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
    if (_cached) return JSON.parse(_cached);

    // 이 배치의 pass 스캔 전체를 먼저 한 번에 읽어둔다 (세션별 SKU/PCS 계산과
    // 작업자별 Pass 집계 양쪽에서 재사용)
    const _fs3Rows = (typeof ss3RowsForBatch_ === 'function') ? ss3RowsForBatch_(batchId) : null; // ★ v26 — Step 03 Firestore 방식이면 문서에서
    const sl = _fs3Rows ? null : scanlogSheet_();
    const slLast = _fs3Rows ? _fs3Rows.length + 1 : sl.getLastRow();
    const passScans = []; // {worker, sku, qty, timeMs}
    const scanByWorker = {}; // worker -> {pass}
    let totalPass = 0;
    if (slLast >= 2) {
      (_fs3Rows || sl.getRange(2, 1, slLast - 1, 12).getValues()).forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (r[10] === 'undone' || r[9] !== 'pass') return;
        const w = r[3];
        const qty = Number(r[11]) || 1;
        const ts = r[2];
        const timeMs = (Object.prototype.toString.call(ts) === '[object Date]' && !isNaN(ts)) ? ts.getTime() : NaN;
        passScans.push({ worker: w, workerKey: String(w || '').trim().toUpperCase(), sku: r[5], qty: qty, timeMs: timeMs });
        if (!scanByWorker[w]) scanByWorker[w] = { worker: w, pass: 0 };
        scanByWorker[w].pass++;
        totalPass++;
      });
    }

    // ① 피킹 세션 목록
    const pt = picktimeSheetSafe_();
    const ptLast = pt.getLastRow();
    // ★ 2026-08-07 재설계 — SKU/PCS 집계 구간을 바꿈.
    //   예전: 피킹 시작 ~ 피킹 종료 사이만 집계.
    //   문제: 총량피킹은 "집기 → 분류 → 집기 → 분류"를 반복하고, 작업자는
        //   담당 페이지를 다 집은 순간 종료를 누른 뒤에도 분류 스캔을 계속함.
    //   그래서 JAMES PARK처럼 140분 일했는데 SKU/PCS가 0으로 나왔음.
    //   새 기준: 이 세션 시작 ~ 같은 사람의 다음 세션 시작 직전까지.
    //   다음 세션이 없으면 지금까지. 구간이 겹치지 않아 중복 집계도 없음.
    const rawSessions = [];
    // ★ v64 — 작업자별 가장 늦은 세션 시작(모든 배치). 열린 세션보다 나중에 시작한 세션이 있으면 그 열린 세션은 '이어서'가 아니라 '종료 안 누름'.
    const _ptAll = ptLast >= 2 ? pt.getRange(2, 1, ptLast - 1, 7).getValues() : [];
    const _latestStart = {};
    _ptAll.forEach(r => { const st = r[3]; if (Object.prototype.toString.call(st) === '[object Date]' && !isNaN(st)) { const k = String(r[1] || '').trim().toUpperCase(); _latestStart[k] = Math.max(_latestStart[k] || 0, st.getTime()); } });
    if (ptLast >= 2) {
      _ptAll.forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        const worker = r[1];
        const workerKey = String(worker || '').trim().toUpperCase();
        const startTs = r[3], endTs = r[4];
        const startMs = (Object.prototype.toString.call(startTs) === '[object Date]' && !isNaN(startTs)) ? startTs.getTime() : NaN;
        const endMs = (Object.prototype.toString.call(endTs) === '[object Date]' && !isNaN(endTs)) ? endTs.getTime() : NaN;

        rawSessions.push({
          worker: worker,
          workerKey: workerKey,
          pageRange: fixPageRange_(r[2]),
          start: !isNaN(startMs) ? fmtDate_(startTs, batchTz_(), 'HH:mm') : '-',
          end: !isNaN(endMs) ? fmtDate_(endTs, batchTz_(), 'HH:mm') : '진행중',
          // ★ v62 — 시작·종료 시각이 있으면 실제 시간으로 다시 계산(시트 F열은 예전 규칙 값이라 쓰지 않음).
          //   강제종료 세션은 서버가 근무시간 기준으로 적은 값 그대로(밤새 켜진 시간 제외).
          durationMinutes: (!isNaN(startMs) && !isNaN(endMs) && String(r[6] || '').indexOf('force-closed') < 0)
            ? calcPickMinutes_(startTs, endTs) : (Number(r[5]) || 0),
          // ★ v62 — 종료를 아직 안 누른 세션: 오늘 시작이면 지금까지 경과(분), 예전 날짜면 '종료 안 누름' 표시용
          open: isNaN(endMs) && !isNaN(startMs),
          // ★ v63 — 날짜를 넘겨 이어지는 세션도 '진행중'(근무시간 기준 경과). 7일 넘게 열린 것만 '종료 안 누름'.
          openMinutes: (isNaN(endMs) && !isNaN(startMs) && pickOpenAlive_(startTs)) ? calcPickMinutes_(startTs, new Date()) : 0,
          openCarried: (isNaN(endMs) && !isNaN(startMs) && pickOpenAlive_(startTs) && !pickSameDay_(startTs, new Date()) && !((_latestStart[workerKey] || 0) > startMs + 1000)),
          openStale: (isNaN(endMs) && !isNaN(startMs) && (!pickOpenAlive_(startTs) || ((_latestStart[workerKey] || 0) > startMs + 1000))),
          endDay: (!isNaN(endMs) && !isNaN(startMs) && !pickSameDay_(startTs, endTs)) ? fmtDate_(endTs, batchTz_(), 'MM-dd') : '', // ★ v64 — 날짜를 넘겨 끝난 세션은 날짜 표시
          startDay: !isNaN(startMs) ? fmtDate_(startTs, batchTz_(), 'MM-dd') : '',
          note: String(r[6] || ''), // ★ 2026-08-18 신규 — 강제종료(전날 미종료) 등 감사용 메모
          totalSku: 0, totalQty: 0,
          _startMs: startMs,
          _sortMs: isNaN(startMs) ? 0 : startMs,
        });
      });
    }
    // 같은 작업자의 세션을 시간순으로 줄 세워, 각 세션의 집계 끝을
    // "다음 세션 시작 직전"으로 잡음. 마지막 세션은 지금까지.
    const byWorker = {};
    rawSessions.forEach(s2 => {
      if (isNaN(s2._startMs)) return;
      if (!byWorker[s2.workerKey]) byWorker[s2.workerKey] = [];
      byWorker[s2.workerKey].push(s2);
    });
    const nowMs2 = Date.now();
    Object.keys(byWorker).forEach(k => {
      const list = byWorker[k].sort((a, b) => a._startMs - b._startMs);
      list.forEach((s2, i) => {
        const from = s2._startMs;
        const to = (i + 1 < list.length) ? list[i + 1]._startMs : nowMs2;
        const skuSet = {};
        let qty = 0;
        passScans.forEach(sc => {
          if (sc.workerKey !== k) return;
          if (isNaN(sc.timeMs) || sc.timeMs < from || sc.timeMs >= to) return;
          skuSet[String(sc.sku)] = true;
          qty += sc.qty;
        });
        s2.totalSku = Object.keys(skuSet).length;
        s2.totalQty = qty;
      });
    });
    const sessions = rawSessions;
    sessions.sort((a, b) => b._sortMs - a._sortMs); // 최신순
    sessions.forEach(s => delete s._sortMs);

    // ② 작업자별 이슈(EXP/NF/Damaged/OOS) 집계
    const il = issuelogSheet_();
    const ilLast = il.getLastRow();
    const issueByWorker = {};
    const issueTotalsByReason = {};
    // ★ 2026-08-19 신규 — 이슈 "건수"만이 아니라 실제 내역(어떤 고객사의
    //   어떤 상품이 무슨 사유로 등록됐는지)도 작업자별로 모아둠. KPI 표에서
    //   이슈 건수를 클릭하면 팝업으로 상세를 바로 보여주기 위함.
    const issueItemsByWorker = {};
    let totalIssueCount = 0, totalIssueQty = 0;
    if (ilLast >= 2) {
      il.getRange(2, 1, ilLast - 1, 13).getValues().forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (r[12] === 'undone') return;
        const w = r[3], reason = r[9] || 'ETC', qty = Number(r[10]) || 0;
        if (!issueByWorker[w]) issueByWorker[w] = { issueCount: 0, issueQty: 0 };
        issueByWorker[w].issueCount++;
        issueByWorker[w].issueQty += qty;
        issueTotalsByReason[reason] = (issueTotalsByReason[reason] || 0) + qty;
        totalIssueCount++; totalIssueQty += qty;

        if (!issueItemsByWorker[w]) issueItemsByWorker[w] = [];
        const tsVal = r[2];
        const timeStr = (Object.prototype.toString.call(tsVal) === '[object Date]' && !isNaN(tsVal))
          ? fmtDate_(tsVal, batchTz_(), 'MM-dd HH:mm') : String(tsVal || '');
        issueItemsByWorker[w].push({
          time: timeStr, barcode: r[4], sku: r[5], name: r[6],
          invoice: r[7], customer: r[8], reason: reason, qty: qty, note: r[11] || ''
        });
      });
    }

    // scanByWorker(Pass)와 issueByWorker(이슈)를 작업자 기준으로 합쳐서 하나의 표로
    const workerNames = new Set([...Object.keys(scanByWorker), ...Object.keys(issueByWorker)]);
    const scanStats = Array.from(workerNames).map(w => ({
      worker: w,
      pass: (scanByWorker[w] || {}).pass || 0,
      issueCount: (issueByWorker[w] || {}).issueCount || 0,
      issueQty: (issueByWorker[w] || {}).issueQty || 0,
    })).sort((a, b) => b.pass - a.pass);

    const row = _findBatchRow_(batchId);
    let batchInfo = null;
    if (row) {
      const bRow = batchesSheet_().getRange(row, 1, 1, 7).getValues()[0];
      batchInfo = { batchId: bRow[0], date: bRow[1], status: bRow[2], totalSku: bRow[3], totalQty: bRow[4], createdAt: bRow[5], completedAt: bRow[6] };
    }

    const _result = {
      ok: true,
      batch: batchInfo,
      pickSessions: sessions,
      scanStats: scanStats,
      issueItemsByWorker: issueItemsByWorker, // ★ 2026-08-19 신규 — 이슈 클릭 팝업용
      totals: {
        pass: totalPass,
        issueCount: totalIssueCount,
        issueQty: totalIssueQty,
        byReason: issueTotalsByReason,
      }
    };
    try {
      const _payload = JSON.stringify(_result);
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, 6); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시)
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== ⑨ getSlotProgress =====================
 * TV 현황판(board.html) 전용 — 슬롯별 완료 상태 계산
 * 각 고객사(=슬롯)마다 "필요 수량 대비 실제 통과 스캔 수"를 계산해서
 * waiting(대기) / active(진행중) / done(완료) 상태로 반환한다.
 * ★ 2026-07-10: 수량(QTY) 진행률뿐 아니라 "몇 개 상품(SKU)이 다 채워졌는지"
 *   (doneSku/totalSku)도 같이 계산해서 반환하도록 확장 — TV 화면에 QTY만
 *   나오고 SKU 개수가 안 보이던 문제 수정.
 * ============================================================ */
/* ===================== ③d getInvoiceItemStatus (★ 2026-07-24 신규) =====================
 * 목적: "이 고객사(인보이스) 중 어떤 SKU가 아직 안 채워졌는지 모르겠다"는
 * 현장 피드백 반영 — 이슈 등록 팝업의 SKU 목록에서, 각 상품이 얼마나
 * 스캔됐는지(완료/부족)를 같이 보여줘서 미완료 SKU를 목록만 보고 바로
 * 찾을 수 있게 함. TV(board.html)가 이 함수를 씀 (웹은 이미 로컬 데이터로 계산 가능).
 * 입력: batchId, invoice / 출력: { ok, items:[{sku,name,barcode,reqQty,scannedQty,issueQty,short}] }
 * ================================================================================ */
// ★ 2026-09-24 신규(속도 개선, 재설계) — 어제 시도했던 "배치 전체를 새 캐시에
//   따로 저장" 방식은 처리·저장할 데이터量이 오히려 늘어나서 역효과였음(되돌림).
//   이번엔 다른 접근: getSlotProgress()는 board.html/TV가 8~20초마다 쉬지 않고
//   호출해서 이미 거의 항상 "따뜻하게" 캐시돼 있는 함수인데, 그 안에서 매번
//   다시 계산하던 "고객사별/SKU별 스캔·이슈·필요수량 집계"를 getInvoiceItemStatus()도
//   그대로 재사용할 수 있게 분리함. 슬롯을 클릭하는 시점엔 대부분 이 집계가
//   이미 계산·캐싱돼 있으므로(TV/보드가 계속 폴링 중이라면) 슬롯 클릭 시 시트를
//   다시 읽지 않고 즉시 응답 가능. 캐시가 비어있는 드문 경우(예: 배치 시작 직후,
//   또는 아무 화면도 안 열려 있던 경우)만 기존과 동일하게 실제로 시트를 읽음.
//   ※ 필터링 조건(undone/pass 판정, ADJ 상쇄, 분할입고 합산 등)은 기존
//   getSlotProgress()·getInvoiceItemStatus() 두 함수와 완전히 동일 — 결과값은
//   전혀 바뀌지 않음(합성 데이터로 신구 로직 결과가 정확히 일치함을 별도로
//   검증했음). "어디서 몇 번 계산하느냐"만 바뀜.
// ★ 2026-09-24 신규(진단용, 임시) — Apps Script Executions 화면의 Cloud logs가
//   이 프로젝트에서 제대로 뜨지 않아서(GCP 프로젝트 연동 문제로 추정), 로그를
//   Google 쪽 로그 뷰어에 의존하지 않고 API 응답(JSON) 안에 직접 실어서
//   브라우저 개발자도구 콘솔(F12)에서 바로 보이게 하기 위한 전역 버퍼.
//   getInvoiceItemStatus 호출 시작 시 비우고, 끝날 때 응답의 diag 필드로 담아 보냄.
var __DIAG__ = [];
function _diagPush_(msg) { __DIAG__.push(msg); console.log('[진단] ' + msg); }

// ★ 2026-09-24 신규(핵심 수정) — 진단 로그로 실제 원인을 확인함: 배치가 크면
//   (예: ScanLog 2.7만행, BatchItems 5.5만행) 집계 결과 JSON이 172KB까지 나옴.
//   CacheService는 값 1개당 약 95~100KB 제한이 있어서, 기존 코드의
//   `if (payload.length < 95000) cache.put(...)` 조건 때문에 큰 배치는
//   캐시가 "절대" 저장되지 않고 있었음 — 그래서 TTL을 아무리 조정해도
//   매번 시트 3개(총 8만 행 이상)를 처음부터 다시 읽고 있었던 것이 진짜 원인.
//   → 값 1개에 다 넣으려 하지 않고 여러 키로 쪼개서 저장(청크)하도록 변경.
//   CacheService는 "키 개수"에는 이런 제한이 없으므로 크기와 무관하게 안전하게 캐싱됨.
function _cacheGetChunked_(cache, baseKey) {
  const metaRaw = cache.get(baseKey + '_meta');
  if (!metaRaw) return null;
  let meta;
  try { meta = JSON.parse(metaRaw); } catch (e) { return null; }
  if (!meta || !meta.n) return null;
  const keys = [];
  for (let i = 0; i < meta.n; i++) keys.push(baseKey + '_c' + i);
  const parts = cache.getAll(keys);
  let combined = '';
  for (let i = 0; i < meta.n; i++) {
    const part = parts[baseKey + '_c' + i];
    if (part == null) return null; // 조각 하나라도 만료/누락되면 캐시 미스로 처리(부분 데이터 방지)
    combined += part;
  }
  return combined;
}
function _cachePutChunked_(cache, baseKey, payload, ttlSeconds) {
  const CHUNK_SIZE = 30000; // 한글 포함 시 UTF-8 바이트가 문자 수의 최대 3배까지 될 수 있어
                             // 30000자 기준으로 나눠도 청크 1개가 100KB 한도 안에 안전하게 들어감.
  const n = Math.max(1, Math.ceil(payload.length / CHUNK_SIZE));
  const obj = {};
  for (let i = 0; i < n; i++) {
    obj[baseKey + '_c' + i] = payload.substr(i * CHUNK_SIZE, CHUNK_SIZE);
  }
  cache.putAll(obj, ttlSeconds); // 청크 먼저 저장
  cache.put(baseKey + '_meta', JSON.stringify({ n: n }), ttlSeconds); // meta는 마지막에(부분 상태 방지)
  return n;
}

function _buildBatchAggregates_(batchId) {
  // ★ 2026-09-24 신규(진단용, 임시) — 어디서 시간이 새는지 숫자로 확인하기 위한
  //   타임스탬프 로그. 로직은 전혀 안 바뀜, 로그만 추가됨. 확인 끝나면
  //   제거해도 되고, 당장은 그대로 둬도 동작에 영향 없음.
  const _t0 = Date.now();
  const _cache = CacheService.getScriptCache();
  const _cacheKey = 'batchAggr_v1_' + batchId;
  const _cached = _cacheGetChunked_(_cache, _cacheKey);
  const _tAfterCacheGet = Date.now();
  if (_cached) {
    _diagPush_('_buildBatchAggregates_ CACHE HIT batchId=' + batchId + ' cache.get(청크)=' + (_tAfterCacheGet - _t0) + 'ms');
    return JSON.parse(_cached);
  }
  _diagPush_('_buildBatchAggregates_ CACHE MISS batchId=' + batchId + ' cache.get(청크)=' + (_tAfterCacheGet - _t0) + 'ms — 실제 시트 읽기 시작');

  // 고객사별/SKU별 스캔 통과(pass) 수량 집계 (undone 제외) — getSlotProgress()와 동일 로직
  const _fs3Rows = (typeof ss3RowsForBatch_ === 'function') ? ss3RowsForBatch_(batchId) : null; // ★ v26 — Step 03 Firestore 방식이면 문서에서
  const sl = _fs3Rows ? null : scanlogSheet_();
  const slLast = _fs3Rows ? _fs3Rows.length + 1 : sl.getLastRow();
  const scannedByKey = {}; // "invoice|barcode|sku"
  if (slLast >= 2) {
    (_fs3Rows || _vals_(sl, slLast - 1, 12)).forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      if (r[10] === 'undone') return;
      if (r[9] !== 'pass') return;
      const qty = Number(r[11]) || 1;
      const inv = r[8];
      const key = inv + '|' + normBarcode_(r[4]) + '|' + String(r[5]);
      scannedByKey[key] = (scannedByKey[key] || 0) + qty;
    });
  }
  Object.keys(scannedByKey).forEach(key => { if (scannedByKey[key] < 0) scannedByKey[key] = 0; });
  const _tAfterScanLog = Date.now();
  _diagPush_('ScanLog 읽기+집계: ' + (_tAfterScanLog - _tAfterCacheGet) + 'ms (총 ' + (slLast - 1) + '행 읽음)');

  // 이슈 집계 — getSlotProgress()와 동일 로직
  const _bs_ilRows = _bsR_('il', batchId, 13); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
  const ilLast = _bs_ilRows.length + 1;
  const issueQtyByInvoice = {};
  const issueQtyByKey = {};
  const issuesByInvoice = {};
  if (ilLast >= 2) {
    _bs_ilRows.forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      if (r[12] === 'undone') return;
      const inv = r[7];
      const qty = Number(r[10]) || 0;
      issueQtyByInvoice[inv] = (issueQtyByInvoice[inv] || 0) + qty;
      const key = inv + '|' + normBarcode_(r[4]) + '|' + String(r[5]);
      issueQtyByKey[key] = (issueQtyByKey[key] || 0) + qty;
      if (!issuesByInvoice[inv]) issuesByInvoice[inv] = [];
      issuesByInvoice[inv].push({
        issueId: r[1], time: r[2], worker: r[3], barcode: r[4],
        sku: r[5], name: r[6], reason: r[9], qty: qty, note: r[11] || '',
      });
    });
  }
  const _tAfterIssueLog = Date.now();
  _diagPush_('IssueLog 읽기+집계: ' + (_tAfterIssueLog - _tAfterScanLog) + 'ms (총 ' + (ilLast - 1) + '행 읽음)');

  // 고객사별 필요 SKU 목록 — getSlotProgress()와 동일 로직 + getInvoiceItemStatus()가
  // 쓰는 상품정보(sku/name/barcode 표시값)만 추가로 같이 담음(getSlotProgress는 그냥 무시).
  const _bs_biRows = _bsR_('bi', batchId, 7); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
  const biLast = _bs_biRows.length + 1;
  const skuLinesByKey = {}; // "invoice|barcode|sku" -> {invoice, reqQty, sku, name, barcode}
  if (biLast >= 2) {
    _bs_biRows.forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      const inv = r[1];
      if (!inv) return; // 총량 행(Invoice 빈값)은 제외
      const bcDisplay = String(r[4]); // 원본 표시용(정규화 안 함)
      const key = inv + '|' + normBarcode_(r[4]) + '|' + String(r[2]);
      if (!skuLinesByKey[key]) {
        skuLinesByKey[key] = { invoice: inv, reqQty: 0, sku: r[2], name: r[3], barcode: bcDisplay };
      }
      skuLinesByKey[key].reqQty += Number(r[5]) || 0;
    });
  }
  const _tAfterBatchItems = Date.now();
  _diagPush_('BatchItems 읽기+집계: ' + (_tAfterBatchItems - _tAfterIssueLog) + 'ms (총 ' + (biLast - 1) + '행 읽음)');

  const aggr = { scannedByKey, issueQtyByInvoice, issueQtyByKey, issuesByInvoice, skuLinesByKey };
  try {
    const _payload = JSON.stringify(aggr);
    const _tAfterStringify = Date.now();
    _diagPush_('JSON.stringify: ' + (_tAfterStringify - _tAfterBatchItems) + 'ms (payload 크기 ' + _payload.length + '바이트)');
    // ★ 2026-09-24 세 번째 수정(TTL 재조정) — 6초→60초→25초로 계속 맞춰봤는데도
    //   안 빨라진 이유: board.html이 "30초마다 폴링한다"고 해도, Firestore
    //   미러가 연결된 정상 상태에서는 그 폴링이 실제 getSlotProgress() 서버
    //   함수를 직접 호출하지 않음(board.html의 getSlotProgressLiveData_ 참고 —
    //   FIRESTORE_MIRROR_OK가 true면 Firestore에 미리 복사된 값만 읽고 끝남).
    //   getSlotProgress()를 실제로 호출해서 이 캐시를 채워주는 건 1분마다 도는
    //   백그라운드 트리거(FirestoreSync.gs의 syncToFirestore)뿐임. 즉 진짜
    //   호출 주기는 30초가 아니라 60초였음 → 실제 호출 주기(1분)에 맞춰
    //   55초로 재조정. TV 실시간성은 원래부터 이 1분 트리거 주기로 정해져
    //   있던 것이라(오늘 제가 건드린 부분이 아님), 55초 TTL이 이를 더
    //   나쁘게 만들지 않음.
    // ★ 2026-09-24 네 번째 수정(진짜 원인 발견, 핵심) — 진단 로그로 실측한 결과,
    //   이 배치(ScanLog 2.7만행/BatchItems 5.5만행)는 집계 결과가 172KB까지
    //   나옴. 기존엔 "95000자 미만일 때만 캐싱" 조건 때문에 이런 큰 배치는
    //   캐시가 단 한 번도 저장되지 않고 있었음 — TTL을 아무리 조정해도 매번
    //   시트 3개(8만행 이상)를 처음부터 다시 읽고 있었던 게 실제 원인.
    //   → _cachePutChunked_로 여러 키에 나눠 담아 크기 제한 없이 캐싱되도록 변경.
    _cachePutChunked_(_cache, _cacheKey, _payload, 55);
    const _tAfterCachePut = Date.now();
    _diagPush_('cache.put(청크): ' + (_tAfterCachePut - _tAfterStringify) + 'ms');
  } catch (eCache) { /* 캐시 실패해도 정상 계산 결과는 그대로 반환 */ }
  _diagPush_('_buildBatchAggregates_ 전체(캐시 미스 경로) 총 소요: ' + (Date.now() - _t0) + 'ms');
  return aggr;
}

function getInvoiceItemStatus(batchId, invoice) {
  // ★ 2026-09-24 신규(진단용, 임시) — 어디서 시간이 새는지 숫자로 확인.
  //   Apps Script Executions 화면의 Cloud logs가 이 프로젝트에서 뜨지 않는
  //   문제가 있어(GCP 연동 이슈로 추정), 로그를 Google 로그 뷰어에 기대지 않고
  //   응답 JSON의 diag 필드에 직접 실어 보냄 → 브라우저 콘솔(F12)에서 바로 확인.
  __DIAG__ = []; // 이 요청 전용으로 초기화
  const _reqT0 = Date.now();
  try {
    if (!batchId || !invoice) return { ok: false, error: 'batchId, invoice required' };

    // ★ 2026-08-19 신규(긴급) — 슬롯 클릭 시(이슈 모달 열 때)마다 부르는 함수라
    //   6초 캐시로 서버 부담 완화. 여러 사람이 같은 슬롯을 거의 동시에 봐도
    //   첫 번째만 실제 계산.
    const _cache = CacheService.getScriptCache();
    const _cacheKey = 'invItemStatus_v1_' + batchId + '_' + invoice;
    const _cached = _cacheGetChunked_(_cache, _cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
    if (_cached) {
      _diagPush_('getInvoiceItemStatus CACHE HIT(이 인보이스) invoice=' + invoice + ' 총 ' + (Date.now() - _reqT0) + 'ms');
      const _cachedResult = JSON.parse(_cached);
      _cachedResult.diag = __DIAG__.slice();
      return _cachedResult;
    }

    // ★ 2026-09-24 수정(속도) — 시트 3개를 매번 이 함수 혼자 통째로 읽던 것을,
    //   getSlotProgress()와 공유하는 배치 단위 집계(_buildBatchAggregates_)에서
    //   가져오도록 변경. TV/보드가 이미 폴링 중이면 대부분 캐시 히트로 즉시 응답됨.
    const _tBeforeAggr = Date.now();
    const aggr = _buildBatchAggregates_(batchId);
    const _tAfterAggr = Date.now();
    _diagPush_('getInvoiceItemStatus: _buildBatchAggregates_ 호출 소요 ' + (_tAfterAggr - _tBeforeAggr) + 'ms (이 안의 세부 내역은 위 로그들 참고)');
    const scannedByKey = aggr.scannedByKey;
    const issueByKey = aggr.issueQtyByKey;
    const skuLines = aggr.skuLinesByKey;

    const items = Object.keys(skuLines)
      .filter(key => String(skuLines[key].invoice) === String(invoice))
      .map(key => {
        const line = skuLines[key];
        const reqQty = line.reqQty;
        const scannedQty = scannedByKey[key] || 0;
        const issueQty = issueByKey[key] || 0;
        return {
          barcode: line.barcode || key.split('|')[1], sku: line.sku || '', name: line.name || '',
          reqQty: reqQty, scannedQty: scannedQty, issueQty: issueQty,
          short: Math.max(0, reqQty - scannedQty - issueQty),
        };
      });
    const _tAfterItems = Date.now();
    _diagPush_('getInvoiceItemStatus: items 배열 구성(' + items.length + '개) ' + (_tAfterItems - _tAfterAggr) + 'ms');
    const _result = { ok: true, invoice: invoice, items: items };
    try {
      const _payload = JSON.stringify(_result);
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, 6); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시)
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    _diagPush_('getInvoiceItemStatus 전체(캐시 미스 경로) invoice=' + invoice + ' 총 소요 ' + (Date.now() - _reqT0) + 'ms');
    _result.diag = __DIAG__.slice();
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e), diag: __DIAG__.slice() };
  }
}

/* ★ 2026-10-27 안정화(실측 근거) — 스캔/이슈 저장마다 slotProgress·batchAggr 캐시가 즉시 무효화되므로(위 invalidateBatchAggregateCaches_),
 *   여러 기기가 동시에 물으면 "캐시 미스 → 전부가 동시에 같은 무거운 계산(시트 전체 읽기 5~9초)을 각자 수행"하는 구조였음(thundering herd).
 *   이제 누군가 이미 계산 중이면(표식 _calc, 최대 25초) 나머지는 시트를 읽지 않고 그 결과가 캐시에 올라올 때까지 짧게 기다렸다가 그 값을 받음.
 *   값의 신선도는 예전과 동일(결과는 같은 계산의 산출물). 기다리다 시간이 지나거나 계산 주자가 실패하면 예전처럼 직접 계산(안전망). */
function getSlotProgress(batchId) {
  if (!batchId) return { ok: false, error: 'batchId required' };
  let _cache = null, _lk = '', _mine = false;
  try {
    _cache = CacheService.getScriptCache();
    const _key = 'slotProgress_v1_' + batchId;
    _lk = _key + '_calc';
    const _fresh = _cacheGetChunked_(_cache, _key);
    if (_fresh) return JSON.parse(_fresh);
    if (_cache.get(_lk)) {
      const tEnd = Date.now() + 12000;
      while (Date.now() < tEnd) {
        Utilities.sleep(500);
        const c2 = _cacheGetChunked_(_cache, _key);
        if (c2) return JSON.parse(c2);
        if (!_cache.get(_lk)) break; // 계산 주자가 끝났는데 캐시가 비었음(무효화/실패) → 내가 계산
      }
    }
    _cache.put(_lk, '1', 25);
    _mine = true;
  } catch (eSf) { /* 단일비행 보조 실패 → 예전 방식(바로 계산) */ }
  try {
    return getSlotProgressCore_(batchId);
  } finally {
    if (_mine) { try { _cache.remove(_lk); } catch (eRm) { /* 무시 */ } }
  }
}

function getSlotProgressCore_(batchId) {
  try {
    if (!batchId) return { ok: false, error: 'batchId required' };

    // ★ 2026-08-19 신규(긴급) — TV가 12초, batch.html이 8~10초마다 이 함수를
    //   부르는데, 그때마다 ScanLog/IssueLog 등 여러 시트를 통째로 훑는 무거운
    //   계산을 매번 새로 함. 오늘 여러 기기(TV+작업자 6명+폰)가 동시에 몰리면서
    //   Apps Script 동시 실행 한도에 부딪혀 fetch/XHR/JSONP 전부 실패하는 사고로
    //   이어짐. 6초짜리 짧은 캐시를 둬서, 그 사이 여러 기기가 물어봐도 첫
    //   번째만 실제 계산하고 나머지는 캐시를 즉시 돌려줌(계산 자체가 없어서
    //   실행시간이 거의 0에 가까움 → 동시 실행 슬롯을 훨씬 빨리 비워줌).
    //   데이터가 실제로 바뀌면(logScan 등) 최대 6초의 지연만 감수하면 됨.
    const _cache = CacheService.getScriptCache();
    const _cacheKey = 'slotProgress_v1_' + batchId;
    // ★ 2026-09-24 수정(핵심) — 아래 cache.put과 마찬가지로, 이 배치처럼
    //   결과가 커지면(95000자 넘으면) 기존엔 아예 캐시가 저장 안 되고 있었음
    //   → 청크 저장/조회로 변경(_buildBatchAggregates_와 동일한 방식).
    const _cached = _cacheGetChunked_(_cache, _cacheKey);
    if (_cached) return JSON.parse(_cached);

    // ★ 2026-09-24 수정(속도) — 고객사별/SKU별 스캔·이슈·필요수량 집계를 이 함수
    //   혼자 다시 계산하지 않고, getInvoiceItemStatus()와 공유하는 배치 단위
    //   캐시(_buildBatchAggregates_)에서 가져오도록 변경. 필터링 조건(undone/pass
    //   판정, ADJ 상쇄, 분할입고 합산 등)은 아래에 있던 것과 완전히 동일 —
    //   합성 데이터로 신구 로직 결과가 정확히 일치함을 검증했음.
    const __spT0 = Date.now(), __spP = []; const __spM = k => __spP.push(k + '=' + ((Date.now() - __spT0) / 1000).toFixed(1)); // ★ v42 측정(3초 넘으면 로그)
    const _aggr = _buildBatchAggregates_(batchId);
    __spM('aggr');
    const scannedByKey = _aggr.scannedByKey; // "invoice|barcode|sku"
    const issueQtyByInvoice = _aggr.issueQtyByInvoice;
    const issueQtyByKey = _aggr.issueQtyByKey; // "invoice|barcode|sku"
    const issuesByInvoice = _aggr.issuesByInvoice;
    const skuLinesByKey = _aggr.skuLinesByKey; // "invoice|barcode|sku" -> { invoice, reqQty(합산), sku, name, barcode }

    // ★ 2026-07-29 설계 변경 — 예전엔 스캔량을 인보이스 단위로 그냥 다 더해서,
    //   SKU 한 줄이 필요수량보다 많이 찍혀도 그 초과분까지 합계에 그대로
    //   반영됐음. 그 결과 "SKU 30/30(전부 완료)"인데 "수량 767/731"처럼 분자가
    //   분모를 넘는 앞뒤 안 맞는 숫자가 노출되는 사고가 있었음. 현장에서는
    //   작업자가 정확한 수량만 가져오는 게 원칙이라(초과가 있으면 안 됨), 이제
    //   SKU 한 줄의 기여분을 "그 줄의 필요수량(이슈 반영)"으로 캡핑한 뒤에만
    //   인보이스 합계에 더함 — 이러면 수학적으로 분자가 분모를 절대 못 넘고,
    //   "SKU 전부 완료"와 "수량 100%"가 항상 정확히 일치하게 됨.
    const scannedByInvoice = {};
    Object.entries(skuLinesByKey).forEach(([key, line]) => {
      const inv = line.invoice;
      const scannedQty = scannedByKey[key] || 0;
      const issueQty = issueQtyByKey[key] || 0;
      const lineCap = Math.max(0, line.reqQty - issueQty); // 이 줄이 실제로 채워야 할 몫
      const cappedContribution = Math.min(scannedQty, lineCap); // 초과분은 버림
      scannedByInvoice[inv] = (scannedByInvoice[inv] || 0) + cappedContribution;
    });
    const skuStatsByInvoice = {}; // invoice -> {totalSku, doneSku}
    Object.entries(skuLinesByKey).forEach(([key, line]) => {
      const inv = line.invoice;
      if (!skuStatsByInvoice[inv]) skuStatsByInvoice[inv] = { totalSku: 0, doneSku: 0 };
      skuStatsByInvoice[inv].totalSku++; // invoice+바코드+SKU 기준 고유 상품 1개로 카운트
      const scannedQty = scannedByKey[key] || 0;
      const issueQty = issueQtyByKey[key] || 0;
      // 병합된(=진짜) 필요수량 기준으로, 스캔+이슈 합계가 그걸 채웠을 때만 완료로 카운트
      // (완료 판정 로직 scanned>=effectiveTotal과 같은 원칙을 SKU 단위로도 적용).
      if (scannedQty + issueQty >= line.reqQty) skuStatsByInvoice[inv].doneSku++;
    });

    // ★ 2026-09-24 수정 — 위 _buildBatchAggregates_로 옮기면서 아래 패킹 집계 구간이
    //   쓰던 bi/biLast, il/ilLast 원본 시트 참조가 없어졌으므로 다시 선언함(패킹
    //   집계는 "invoice|바코드"만 키로 쓰는 별도 구조라 공유 집계에는 안 담음 — 기존과
    //   동일하게 이 구간에서 별도로 한 번 더 읽음, 동작 변화 없음).
    const _bs_biRows = _bsR_('bi', batchId, 7); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    const biLast = _bs_biRows.length + 1;
    const _bs_ilRows = _bsR_('il', batchId, 13); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    const ilLast = _bs_ilRows.length + 1;

    // ★ 2026-08-24 신규 — 패킹검증 진행률 집계(오출고 방지 신기능). 검수 진행률과는
    //   완전히 별개로, PackScanLog(패킹존 재검증 스캔)를 바코드 단위로 집계함.
    //   패킹 작업자는 SKU를 모르고 바코드만 스캔하므로 SKU가 아니라 바코드로 매칭.
    const packedByInvBarcode = {}; // "invoice|바코드"
    // ★ v24 — P/04 가 Firestore 방식이면 시트(1~2분 늦음) 대신 문서의 실제 합계를 씀(아래 필요수량 계산 뒤에 채움). 시트 방식이면 아래 기존 코드 그대로.
    const _fsPackMode = (typeof ssAnyFs_ === 'function') && ssAnyFs_();
    const pl = _fsPackMode ? null : packscanSheet_();
    const plLast = _fsPackMode ? 0 : pl.getLastRow();
    if (plLast >= 2) {
      _vals_(pl, plLast - 1, 10).forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (r[8] === 'undone') return;
        if (r[7] !== 'pass') return;
        const key = String(r[6]) + '|' + normBarcode_(r[4]);
        packedByInvBarcode[key] = (packedByInvBarcode[key] || 0) + (Number(r[9]) || 0);
      });
    }
    const packReqByInvBarcode = {}; // "invoice|바코드" -> 필요수량(합산)
    if (biLast >= 2) {
      _bs_biRows.forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        const inv = r[1];
        if (!inv) return;
        const key = String(inv) + '|' + normBarcode_(r[4]);
        packReqByInvBarcode[key] = (packReqByInvBarcode[key] || 0) + (Number(r[5]) || 0);
      });
    }
    if (_fsPackMode) {
      const _invs = {};
      Object.keys(packReqByInvBarcode).forEach(k => { _invs[k.slice(0, k.lastIndexOf('|'))] = true; });
      Object.assign(packedByInvBarcode, ssPackedForBatch_(batchId, Object.keys(_invs)) || {});
    }
    __spM('pack');
    const packIssueByInvBarcode = {}; // 검수 단계 이슈 반영(같은 바코드 기준으로 재집계)
    if (ilLast >= 2) {
      _bs_ilRows.forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (r[12] === 'undone') return;
        const key = String(r[7]) + '|' + normBarcode_(r[4]);
        packIssueByInvBarcode[key] = (packIssueByInvBarcode[key] || 0) + (Number(r[10]) || 0);
      });
    }
    const packStatsByInvoice = {}; // invoice -> {totalReq, packed, totalLines, doneLines}
    Object.entries(packReqByInvBarcode).forEach(([key, reqQty]) => {
      const inv = key.slice(0, key.lastIndexOf('|'));
      const issueQty = packIssueByInvBarcode[key] || 0;
      const effReq = Math.max(0, reqQty - issueQty);
      const packedQty = Math.min(packedByInvBarcode[key] || 0, effReq);
      if (!packStatsByInvoice[inv]) packStatsByInvoice[inv] = { totalReq: 0, packed: 0, totalLines: 0, doneLines: 0 };
      const st = packStatsByInvoice[inv];
      st.totalReq += effReq;
      st.packed += packedQty;
      st.totalLines++;
      if (packedQty >= effReq) st.doneLines++;
    });

    // 고객사별 슬롯 정보 + 목표 수량
    const _bs_bcRows = _bsR_('bc', batchId, 13); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    const bcLast = _bs_bcRows.length + 1;
    const slots = [];
    if (bcLast >= 2) {
      // ★ 2026-08-24 확장 — 13번째 컬럼(PackVerified, 주황/최종 2차 검증완료)까지 읽음
      _bs_bcRows.forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (!r[7] && r[7] !== 0) return; // 슬롯 미배정이면 현황판에 안 띄움
        const invoice = r[1];
        const totalQty = Number(r[5]) || 0;
        const scanned = scannedByInvoice[invoice] || 0;
        const issueQty = issueQtyByInvoice[invoice] || 0;
        // ★ 2026-07-16: 완료 판정 기준 수량 = 원래 필요수량 - 이슈로 빠진 수량.
        //   예) 20개 필요 중 3개가 EXP로 등록되면 → 17개만 채우면 완료.
        const effectiveTotal = Math.max(0, totalQty - issueQty);
        const skuStat = skuStatsByInvoice[invoice] || { totalSku: Number(r[6]) || 0, doneSku: 0 };
        // ★ 2026-07-29 긴급 수정 — 심각한 사고 발견: "완료(초록)" 판정이 예전엔
        //   전체 수량 합계(scanned>=effectiveTotal)만 보고 있었음. 그런데 SKU가
        //   여러 개인 슬롯에서 어떤 SKU는 덜 스캔되고 다른 SKU는 초과 스캔되면,
        //   합계 수량은 우연히 딱 맞아떨어져도 실제로는 특정 SKU가 하나도 안
        //   채워진 채로 "완료"라고 잘못 표시되는 사고가 있었음(실제 사례: SKU
        //   148/156인데 카드가 초록색으로 뜸). 이제 수량 조건과 "SKU 단위로도
        //   전부 채워졌는지(doneSku>=totalSku)"를 둘 다 만족해야만 완료로 판정.
        const skuComplete = skuStat.totalSku > 0 ? (skuStat.doneSku >= skuStat.totalSku) : true;
        let status = 'waiting';
        if (scanned > 0 && scanned < effectiveTotal) status = 'active';
        if (effectiveTotal >= 0 && totalQty > 0 && scanned >= effectiveTotal) {
          status = skuComplete ? 'done' : 'active'; // 수량은 찼는데 SKU가 덜 끝났으면 진행중으로 유지
        }
        // ★ 2026-08-24 신규 — 패킹 단계(오출고 방지). K/L/M 컬럼 값을 그대로 신뢰.
        //   none: 검수완료 전 / moved(핑크): 이동대기 / taken(파랑): 패킹존 이동완료
        //   (★ 기존 의미·동작 그대로, 검증과 무관하게 즉시 전환됨)
        //   verified(주황): 최종 2차 검증완료 — 파랑 다음의 마지막 단계
        const packStat = packStatsByInvoice[invoice] || { totalReq: 0, packed: 0, totalLines: 0, doneLines: 0 };
        let packStage = 'none';
        if (r[12]) { packStage = 'verified'; }
        else if (r[11]) { packStage = 'taken'; }
        else if (r[10]) { packStage = 'moved'; }
        // ★ 매니저가 "임시A" 같은 문자 라벨로 수동 배정한 슬롯도 있을 수 있어
        //   숫자로 안 바뀌면 원래 값을 그대로 씀 (화면 정렬은 숫자만 우선순위로)
        const rawSlot = r[7];
        const numericSlot = Number(rawSlot);
        slots.push({
          slotNum: isNaN(numericSlot) ? rawSlot : numericSlot,
          slotSize: r[8], invoice: invoice,
          customer: r[2], shipVia: r[4], totalQty: totalQty,
          effectiveTotal: effectiveTotal, // ★ 2026-07-23 신규: 이슈 반영된 실제 필요수량 — TV가 웹(batch.html)과 같은 기준으로 보여주도록
          scanned: scanned, status: status,
          totalSku: skuStat.totalSku, doneSku: skuStat.doneSku,
          cleared: r[9] || '', // ★ 2026-07-14 신규: 비어있으면 "패킹완료·슬롯비우기" 버튼 표시 대상
          movedToPacking: !!r[10], // ★ 2026-07-23 신규: 패킹존 이동 체크(순수 표시용, clearSlot과 무관) — 기존 그대로
          takenOut: !!r[11], // ★ 2026-08-04 신규: 출고팀이 실제로 가져감(파란색 "패킹존 이동 완료" 상태) — 기존 그대로, 절대 안 바뀜
          packVerified: !!r[12], // ★ 2026-08-24 신규: 최종 2차 검증완료(주황) — 파랑 다음의 별도 마지막 단계
          issueQty: issueQty, // ★ 2026-07-16 신규: 현황판 "⚠ N" 뱃지용
          issues: issuesByInvoice[invoice] || [], // ★ 2026-07-16 신규: 뱃지 클릭 시 상세 목록
          // ★ 2026-08-24 신규 — 패킹검증(오출고 방지) 진행 상태
          packStage: packStage, packScanned: packStat.packed, packRequired: packStat.totalReq,
          packDoneLines: packStat.doneLines, packTotalLines: packStat.totalLines,
        });
      });
    }
    slots.sort((a, b) => {
      const an = Number(a.slotNum), bn = Number(b.slotNum);
      if (!isNaN(an) && !isNaN(bn)) return an - bn;
      return String(a.slotNum).localeCompare(String(b.slotNum));
    });

    const doneCount = slots.filter(s => s.status === 'done').length;
    // ★ 2026-08-06 신규 — 슬롯이 100% 찬 오더를 Jobs에 자동으로 완료 처리.
    //   여기 얹은 이유: 완료 판정에 필요한 계산이 바로 위에서 이미 끝났으므로
    //   따로 다시 계산할 필요가 없음. 다만 이 API는 TV가 8초, batch.html이 5초마다
    //   부르므로, "완료된 슬롯 목록이 지난번과 같으면 즉시 빠져나가기"로 막아둠.
    __spM('slots');
    maybeSyncBatchJobsDone_(batchId, slots);
    __spM('jobsDone');
    if (Date.now() - __spT0 > 3000) Logger.log('[slotProgressTiming] ' + batchId + ' ' + __spP.join(' '));
    const _result = { ok: true, slots: slots, doneCount: doneCount, totalCount: slots.length };
    // ★ 2026-08-19 신규 — 위 캐시 조회와 짝을 이루는 저장. 6초 후 자동 만료.
    // ★ 2026-09-24 수정(핵심) — 95000자 미만일 때만 저장하던 걸 청크 저장으로
    //   바꿔서, 배치가 크든 작든 항상 캐시가 실제로 저장되도록 함(TV/여러 기기가
    //   동시에 몰릴 때의 원래 보호 목적이 큰 배치에서는 무력화되고 있었음).
    try {
      const _payload = JSON.stringify(_result);
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, 6);
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== getUnfulfilledSkuAlerts (★ 2026-08-05 신규 — 재발 방지 핵심 기능) =====================
 * ★★★ "한쪽 고객사엔 배분됐는데 다른 고객사는 완전히 0인" 패턴을 실시간 감지 ★★★
 *
 * 배경: 총량피킹은 "스캔 1번 = 그 순간 대기 중인 모든 고객사 동시 배분" 방식이라,
 * 어떤 이유로든(정확한 원인 불명 — 조사 결과 클라이언트 화면 상태 문제로 추정)
 * 일부 고객사가 그 스캔 순간에 빠지면, 그 이후로 아무도 다시 스캔하지 않는 한
 * 영원히 "미완료"로 숨어있다가 TV 화면이 안 채워져야만 뒤늦게 발견됐음
 * (2026-08-05 실제 사고: BODP04-M 등 여러 상품이 9곳 중 4곳에게만 배분되고
 * 나머지 5곳은 스캔·이슈 기록이 전혀 없이 방치됨 — 지난주·이전에도 반복 발생).
 *
 * 이 함수는 그 패턴을 "TV가 안 채워지는 걸 사람이 알아챌 때까지" 기다리지 않고
 * 매 폴링마다 서버가 직접 찾아서 경보를 띄우기 위한 것. 배치 안의 모든
 * (인보이스, SKU) 줄 중, 같은 바코드+SKU가 배치 안 다른 고객사에게는 이미
 * 정상적으로 스캔(pass)됐는데 이 줄만 스캔·이슈 기록이 전혀 없는(matchSum=0)
 * 경우를 찾아서 반환한다. board.html이 이걸 주기적으로 조회해서 눈에 띄는
 * 배너로 보여줌 — 매니저가 실물을 확인하고 재피킹하거나 MISS로 정산하면 됨.
 * ================================================================================ */
function getUnfulfilledSkuAlerts(batchId) {
  try {
    if (!batchId) return { ok: false, error: 'batchId required' };

    // ★ 2026-08-19 신규(긴급) — 오늘 확인된 서버 혼잡("Too many simultaneous
    //   invocations: Spreadsheets") 완화 조치를 이 함수까지 확대. 45초 폴링
    //   주기보다 짧은 15초 캐시라 실시간성 저하는 거의 없음.
    const _cache = CacheService.getScriptCache();
    const _cacheKey = 'unfulfilledAlerts_v1_' + batchId;
    const _cached = _cacheGetChunked_(_cache, _cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
    if (_cached) return JSON.parse(_cached);

    const _bs_biRows = _bsR_('bi', batchId, 7); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    const biLast = _bs_biRows.length + 1;
    const custLines = [];
    if (biLast >= 2) {
      _bs_biRows.forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        const inv = String(r[1]);
        if (!inv) return;
        custLines.push({ invoice: inv, sku: String(r[2]), name: String(r[3]), barcode: r[4], reqQty: Number(r[5]) || 0 });
      });
    }
    if (!custLines.length) return { ok: true, alerts: [] };

    const _fs3Rows = (typeof ss3RowsForBatch_ === 'function') ? ss3RowsForBatch_(batchId) : null; // ★ v26 — Step 03 Firestore 방식이면 문서에서
    const sl = _fs3Rows ? null : scanlogSheet_();
    const slLast = _fs3Rows ? _fs3Rows.length + 1 : sl.getLastRow();
    const allScanRows = [];
    if (slLast >= 2) {
      (_fs3Rows || _vals_(sl, slLast - 1, 12)).forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (r[9] !== 'pass' || r[10] === 'undone') return;
        allScanRows.push({ barcode: r[4], sku: String(r[5]), invoice: String(r[8]), qty: Number(r[11]) || 0 });
      });
    }

    const _bs_ilRows = _bsR_('il', batchId, 13); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    const ilLast = _bs_ilRows.length + 1;
    const allIssueRows = [];
    if (ilLast >= 2) {
      _bs_ilRows.forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (r[12] === 'undone') return;
        allIssueRows.push({ barcode: r[4], sku: String(r[5]), invoice: String(r[7]), qty: Number(r[10]) || 0 });
      });
    }

    // 슬롯 배정 정보(고객사명 표시용)
    const _bs_bcRows = _bsR_('bc', batchId, 8); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    const bcLast = _bs_bcRows.length + 1;
    const custNameByInvoice = {}, slotByInvoice = {};
    if (bcLast >= 2) {
      _bs_bcRows.forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        custNameByInvoice[String(r[1])] = r[2];
        slotByInvoice[String(r[1])] = r[7];
      });
    }

    const alerts = [];
    custLines.forEach(line => {
      const normKey = normBarcode_(line.barcode) + '|' + line.sku;
      let matchSum = 0;
      allScanRows.forEach(s => { if (s.invoice === line.invoice && normBarcode_(s.barcode) + '|' + s.sku === normKey) matchSum += s.qty; });
      let issueQty = 0;
      allIssueRows.forEach(iss => { if (iss.invoice === line.invoice && normBarcode_(iss.barcode) + '|' + iss.sku === normKey) issueQty += iss.qty; });
      if (matchSum > 0 || issueQty > 0) return; // 조금이라도 처리된 흔적 있으면 경보 대상 아님
      if (matchSum >= line.reqQty) return;

      // 배치 안 다른 고객사에게는 이 바코드+SKU가 정상 스캔됐는지 확인
      const scannedElsewhere = allScanRows.some(s => s.invoice !== line.invoice && normBarcode_(s.barcode) + '|' + s.sku === normKey);
      if (!scannedElsewhere) return; // 배치 전체에 아무도 안 스캔했으면(진짜 미피킹 가능성) 이 경보 대상 아님 — 슬롯 카드의 기존 미완료 표시로 충분

      alerts.push({
        invoice: line.invoice, customer: custNameByInvoice[line.invoice] || '', slotNum: slotByInvoice[line.invoice] || '',
        sku: line.sku, name: line.name, barcode: String(line.barcode), reqQty: line.reqQty,
      });
    });

    const _result = { ok: true, alerts: alerts, count: alerts.length };
    try {
      const _payload = JSON.stringify(_result);
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, 15); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시)
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== ⑩ getScanState (★ 2026-07-09 신규) =====================
 * 목적: 여러 기기(매니저 PC, 작업자 폰/태블릿)가 batch.html을 동시에 열어놓고
 *       스캔할 때, "다른 기기가 이미 스캔한 내용"을 이 op로 몇 초마다 다시
 *       가져와서 각자의 화면 상태(done 카운트, 최근 스캔 로그)를 서버 기준으로
 *       항상 덮어써서 동기화한다.
 *
 * 반환:
 *   doneMap: { "인보이스|바코드": 통과(pass) 스캔 누적 개수, ... }
 *            → 클라이언트가 sku.queue[].done 을 이 값으로 "항상 대입"하면
 *              어느 기기에서 스캔했든 모든 기기가 같은 진행률을 보게 됨.
 *   issueMap: { "인보이스|바코드": 이슈로 등록된 누적 수량, ... } (★ 2026-07-16 신규)
 *            → 클라이언트가 sku.queue[].need 를 "원래수량 - 이 값"으로 항상
 *              재계산하면, 어느 기기에서 이슈를 등록했든 모든 기기가 같은
 *              필요수량/완료 여부를 보게 됨.
 *   scans:   이 배치의 전체 스캔 이벤트 목록(undone 제외, 최신순),
 *            "최근 스캔"/"전체 로그" 화면을 모든 기기가 동일하게 보여주는 데 사용.
 * ================================================================== */
function getScanState(batchId) {
  try {
    if (!batchId) return { ok: false, error: 'batchId required' };

    // ★ 2026-09-23 신규 — 위 invalidateScanStateCache_ 설명 참고. getActivePickers와
    //   동일한 get-or-compute 패턴. 스캔/이슈 변경 시 즉시 비워지므로, 여기 히트하는
    //   경우는 "같은 4초 사이 여러 기기가 같은 배치를 동시에 물어본" 경우뿐임.
    const _cache = CacheService.getScriptCache();
    const _cacheKey = scanStateCacheKey_(batchId);
    // ★ 2026-09-25 수정 — _buildBatchAggregates_/getJobsInvoiceRowIndex_ 등과 동일하게
    //   발견된 버그: 스캔·이슈가 많이 쌓인 배치는 doneMap+scans+issueMap+issues를 합친
    //   JSON이 100KB CacheService 한도를 넘는 경우가 실제로 있음(예: 스캔 2만건대 배치).
    //   기존 단일 cache.get()은 그런 배치에서 "캐시가 있는 척 하다가 실은 한 번도
    //   저장된 적 없는" 상태라 매번 전체 시트 재계산 → 팝업/폴링이 느려짐. 청크 캐시로 교체.
    // ★ v26 — 버전(무효화할 때마다 바뀜). 계산 시작 "전" 값을 결과와 함께 저장 → 계산 중에 스캔이 들어왔으면 그 결과는 다음 조회에서 버려짐
    let _verNow = '';
    try {
      const _vv = _cache.getAll(['ss3Ver_' + batchId, 'ss3VerAll']);
      // 버전 표시가 캐시에서 사라졌으면(조기 삭제) 새로 만듦 — 빈 값끼리 맞아서 옛 결과가 쓰이는 일이 없게
      ['ss3Ver_' + batchId, 'ss3VerAll'].forEach(k => { if (!_vv[k]) { _vv[k] = 'n' + Date.now() + Math.random().toString(36).slice(2, 6); try { _cache.put(k, _vv[k], 21600); } catch (eP) { /* 무시 */ } } });
      _verNow = String(_vv['ss3Ver_' + batchId]) + '/' + String(_vv['ss3VerAll']);
    } catch (eV) { _verNow = 'x' + Date.now(); }
    const _cached = _cacheGetChunked_(_cache, _cacheKey);
    if (_cached) {
      const _o = JSON.parse(_cached);
      if (_o._v === undefined) return _o;                    // 시트 방식으로 만든 결과(4초 캐시) — 예전 그대로
      if (_o._v === _verNow) { delete _o._v; return _o; }    // Firestore 방식 결과 — 그 뒤 변경이 없을 때만
    }

    // ★ 2026-10-29 v26 — Step 03 Firestore 방식이면 이 배치 문서들에서(쿼리 1번, 실행 내 메모 안 씀), 아니면 예전처럼 ScanLog 전체. 계산은 아래 그대로.
    const _fs3Rows = (typeof ss3RowsForBatch_ === 'function') ? ss3RowsForBatch_(batchId, true) : null;
    const sl = _fs3Rows ? null : scanlogSheet_();
    const last = _fs3Rows ? _fs3Rows.length + 1 : sl.getLastRow();
    const doneMap = {};
    const scans = [];

    if (last >= 2) {
      const rows = _fs3Rows || _vals_(sl, last - 1, 12);
      rows.forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (r[10] === 'undone') return; // 취소된 스캔은 진행률/로그에서 제외

        const ts = r[2];
        const timeStr = (Object.prototype.toString.call(ts) === '[object Date]' && !isNaN(ts))
          ? fmtDate_(ts, batchTz_(), 'yyyy-MM-dd HH:mm:ss')
          : String(ts || '');
        const qty = Number(r[11]) || 1; // ★ 2026-07-13: Qty 컬럼 없는 예전 데이터는 1로 하위호환

        scans.push({
          scanId: r[1], time: timeStr, worker: r[3], barcode: r[4],
          sku: r[5], slot: r[6], customer: r[7], invoice: r[8], result: r[9], qty: qty
        });

        if (r[9] === 'pass' && r[8] && r[4]) {
          // ★ 2026-07-28 긴급 수정 — 심각한 사고 발견: 같은 바코드가 서로 다른
          //   두 SKU에 중복으로 쓰이는 경우(예: 동일 바코드로 "Flower Park"
          //   12개와 "Flower Shop" 24개가 서로 다른 상품인데), 예전엔 키가
          //   invoice+바코드뿐이라 두 SKU의 스캔량이 하나로 합쳐져서(36개)
          //   서로 다른 상품인데 같은 진행률을 나눠 갖는 사고가 있었음.
          //   이제 SKU까지 포함한 키로 완전히 분리 추적함.
          const key = r[8] + '|' + normBarcode_(r[4]) + '|' + r[5]; // invoice|barcode|sku ★ 2026-08-05: normBarcode_ 적용 — TV/웹이 "스캔했는데 완료 안 됨" 버그의 근본 수정
          doneMap[key] = (doneMap[key] || 0) + qty;
        }
      });
      // ★ 2026-07-24 긴급 수정 — getSlotProgress와 같은 버그: 이슈 등록 시 남는
      //   상쇄 기록(ADJ-, 마이너스 수량)이 상쇄할 phantom pass가 없으면 그 SKU의
      //   순 스캔량이 영구적으로 음수가 되어, 이미 이슈로 해결된 수량이 웹
      //   화면(batch.html)에서도 "진행량 부족"으로 이중으로 잡히는 문제가 있었음.
      //   SKU 하나(=인보이스+바코드+SKU)의 순 스캔량은 0 밑으로 안 내려가게 고정.
      Object.keys(doneMap).forEach(key => { if (doneMap[key] < 0) doneMap[key] = 0; });
    }

    scans.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0)); // 최신순

    // ★ 2026-07-16 신규: 이슈 맵도 함께 반환 — invoice|barcode|sku 키로 누적 수량 집계
    const issueMap = {};
    const issues = [];
    const _bs_ilRows = _bsR_('il', batchId, 13); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    const ilLast = _bs_ilRows.length + 1;
    if (ilLast >= 2) {
      _bs_ilRows.forEach(r => {
        if (String(r[0]) !== String(batchId)) return;
        if (r[12] === 'undone') return;
        const inv = r[7], bc = String(r[4]), skuCode = String(r[5]);
        const qty = Number(r[10]) || 0;
        // ★ 2026-07-28 수정 — doneMap과 동일하게 SKU까지 포함한 키로 변경
        // ★ 2026-08-05 수정 — 키는 normBarcode_로 정규화, bc(표시용)는 원본 그대로 유지
        const key = inv + '|' + normBarcode_(r[4]) + '|' + skuCode;
        issueMap[key] = (issueMap[key] || 0) + qty;
        const ts = r[2];
        const timeStr = (Object.prototype.toString.call(ts) === '[object Date]' && !isNaN(ts))
          ? fmtDate_(ts, batchTz_(), 'yyyy-MM-dd HH:mm:ss')
          : String(ts || '');
        issues.push({
          issueId: r[1], time: timeStr, worker: r[3], barcode: bc,
          sku: r[5], name: r[6], invoice: inv, customer: r[8],
          reason: r[9], qty: qty, note: r[11] || '',
        });
      });
    }
    issues.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));

    const _result = { ok: true, doneMap: doneMap, scans: scans, issueMap: issueMap, issues: issues };
    try {
      const _payload = _fs3Rows ? JSON.stringify(Object.assign({ _v: _verNow }, _result)) : JSON.stringify(_result);
      // ★ 2026-09-25 수정 — 95000자 미만일 때만 저장하던 가드 제거. 청크 캐시는
      //   크기 제한 없이 안전하게 저장되므로, 큰 배치도 이제 정상적으로 캐시가 적용됨.
      // ★ v26 — Firestore 방식(03)이면 모든 스캔·취소·이슈 변경이 이 캐시를 즉시 지우므로 60초 보관해도 최신(조회마다 Firestore 를 부르지 않게)
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, _fs3Rows ? 60 : 4);
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

// ★ 2026-08-19 신규(긴급, 요청 합치기) — batch.html이 8초·10초마다 따로따로
//   getScanState/getActivePickers 두 번 물어보던 걸 한 요청으로 합침. 폴링
//   주기는 그대로 유지하면서(느려지지 않음), 실제 네트워크 요청 개수 자체를
//   줄이는 게 목적. 기존 getScanState/getActivePickers는 그대로 남겨둠(다른
//   화면·기존 코드가 개별적으로 계속 쓸 수 있음) — 이 함수는 그 둘을 그대로
//   호출해서 한 응답에 담아줄 뿐, 계산 로직 자체는 중복 작성하지 않음.
function getScanAndPickers(batchId) {
  try {
    if (!batchId) return { ok: false, error: 'batchId required' };
    const scanRes = getScanState(batchId);
    const pickersRes = getActivePickers(batchId);
    return {
      ok: true,
      scanState: scanRes,
      activePickers: pickersRes,
    };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== ⑪ getOpenBatches (★ 2026-07-10 신규) =====================
 * 목적: "오늘 날짜"가 아니어도, completeBatch()로 매니저가 명시적으로 완료 처리
 *       하지 않은 배치는 전부 보여준다. (예: 어제 배치를 완료 처리 안 하고
 *       퇴근했는데 다음날 열면 화면에서 조용히 사라지는 문제 — 데이터는 시트에
 *       그대로 있지만 매니저가 확인할 기회 없이 안 보이던 것을 고침)
 * 반환: 완료(status='completed') 안 된 배치 전부, 최신순, 대략적인 진행률 포함
 * ================================================================== */
/* getBatchHistoryList — ★ 2026-08-25 신규(매니저 요청)
 * TV 현황판에서 "지난 배치"를 볼 수 있게 하는 전체 이력 조회. getOpenBatches()는
 * 일부러 "미완료 배치"만 보여주도록 설계돼 있어서(완료된 배치는 정상적으로
 * 목록에서 빠짐 — 이건 원래 의도된 동작), 몇 주 전에 이미 정상적으로 끝난
 * 배치의 고객사별 진행상황을 다시 보고 싶을 때 볼 방법이 없었음. 이 함수는
 * 완료 여부와 무관하게 전체 배치를 최신순으로 돌려줌(가벼운 요약 정보만 —
 * getOpenBatches처럼 스캔량까지 집계하면 무거워지므로 기본 정보만).
 * ★ 2026-08-25 수정(매니저 요청) — 계속 쌓이면 목록이 지저분해지니, 기본은
 * 최근 14일(2주)치만 보여줌. "지난주 배치"는 요일과 무관하게 항상 이 안에
 * 들어옴(7일이면 주 초반 조회 시 애매하게 걸릴 수 있어서 여유를 둠).
 * 더 예전 것이 필요하면 클라이언트가 data.days를 크게(예: 365) 넘겨서 요청.
 * 입력: { days (기본 14) } */
function getBatchHistoryList(data) {
  try {
    const days = (data && data.days) ? Number(data.days) : 14;
    const bSh = batchesSheet_();
    const last = bSh.getLastRow();
    if (last < 2) return { ok: true, batches: [] };
    const rows = bSh.getRange(2, 1, last - 1, 7).getValues();
    let list = rows.map(r => ({
      batchId: String(r[0]), date: r[1], status: String(r[2] || ''),
      totalSku: r[3], totalQty: r[4], createdAt: r[5], completedAt: r[6],
    }));
    if (days > 0) {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - days);
      const cutoffStr = fmtDate_(cutoff, batchTz_(), 'yyyy-MM-dd');
      list = list.filter(b => {
        let dStr = b.date;
        if (Object.prototype.toString.call(dStr) === '[object Date]') {
          dStr = fmtDate_(dStr, batchTz_(), 'yyyy-MM-dd');
        } else {
          dStr = String(dStr || '').slice(0, 10);
        }
        return dStr >= cutoffStr;
      });
    }
    // ★ 2026-09-04 긴급 버그 수정 — createdAt이 시트에 따라 실제 Date 객체가 아니라
    //   텍스트로 저장된 행이 섞여 있어서(예: 예전 수동 입력·재시딩), 단순 문자열
    //   비교(localeCompare)로는 최신순 정렬이 뒤죽박죽이 됐음(실제 현장에서 확인됨).
    //   new Date()로 실제 시각값으로 변환해서 비교 — 파싱 안 되면(NaN) date 칸으로
    //   대체해서 최소한 날짜 단위로는 정확히 정렬되게 함.
    list.sort((a, b) => {
      let ta = new Date(a.createdAt).getTime();
      if (isNaN(ta)) ta = new Date(a.date).getTime() || 0;
      let tb = new Date(b.createdAt).getTime();
      if (isNaN(tb)) tb = new Date(b.date).getTime() || 0;
      return tb - ta;
    });
    return { ok: true, batches: list.slice(0, 90), days: days };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function getOpenBatches() {
  const r = getOpenBatchesCore_();
  // ★ 2026-10-19 신규 — 삭제된 배치 번호 목록을 같이 내려줌(캐시된 결과에도 항상 최신값을 덧붙임).
  //   board.html·batch.html이 "내가 보던 배치가 삭제됐는지" 판단하는 유일한 근거.
  try { if (r && r.ok) r.deletedBatchIds = Object.keys(_deletedBatchMap_()); } catch (e) {}
  return r;
}
// ★ v47 — 열린 배치 목록 '계산 중' 표시(캐시). 값 = 실행ID|시작시각. 확인과 기록만 스크립트 잠금 안에서(최대 2초 대기, 수 밀리초 사용).
//   반환: 'mine'(내가 계산) · 'other'(다른 실행이 계산 중) · 'nolock'(잠금을 못 잡음).
var OB_COMPUTING_KEY_ = 'obComputing_v1';
var OB_COMPUTING_STALE_MS_ = 25000;
function _obClaimCompute_(cache, runId) {
  const lock = LockService.getScriptLock();
  let got = false;
  try { got = lock.tryLock(2000); } catch (e) { got = false; }
  if (!got) return 'nolock';
  try {
    const cur = String(cache.get(OB_COMPUTING_KEY_) || '');
    const at = Number(cur.split('|')[1]) || 0;
    if (cur && cur.split('|')[0] !== runId && (Date.now() - at) < OB_COMPUTING_STALE_MS_) return 'other';
    cache.put(OB_COMPUTING_KEY_, runId + '|' + Date.now(), 60);
    return 'mine';
  } catch (e) {
    return 'nolock';
  } finally {
    try { lock.releaseLock(); } catch (eR) { /* 무시 */ }
  }
}
function getOpenBatchesCore_() {
  try {
    // ★ 2026-08-19 신규(긴급) — getSlotProgress와 동일한 이유. "다른 배치"
    //   드롭다운·초기 배치 감지 등에서 자주 불리는데 시트 여러 개를 훑는
    //   무거운 함수라, 여러 기기가 동시에 부르면 부담이 큼. 캐시로 완화.
    const _cache = CacheService.getScriptCache();
    const _cacheKey = 'openBatches_v1';
    const _cached = _cacheGetChunked_(_cache, _cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
    if (_cached) return JSON.parse(_cached);

    // ★ 2026-09-28 신규(긴급 안정성 강화) — 2026-09-28 실제 장애로 확인됨:
    //   이 함수는 ScanLog·IssueLog·BatchItems·BatchCustomers를 매번 통째로
    //   훑는 무거운 함수인데(수만 행 단위), 캐시가 막 만료된 그 순간에 여러
    //   기기(batch.html "다른 배치" 드롭다운, board.html TV, 1분 동기화 트리거 등)가
    //   동시에 몰리면 각자 따로 이 무거운 계산을 중복 실행하면서 서버 동시
    //   실행 한도에 부딪혀 타임아웃(AbortError/jsonp error)이 나는 것을 실제로
    //   확인했음. 짧은 스크립트 락으로 "동시에는 딱 한 곳만 계산"하도록 보호함 —
    //   락을 못 얻은 요청은 먼저 계산 중이던 요청이 채워놨을 캐시를 한 번 더
    //   확인해서 그대로 씀(중복 계산 방지). 락 획득 자체가 실패해도(드묾)
    //   그냥 기존처럼 직접 계산해서 응답은 항상 보장됨 — 이 안전장치가 실패해도
    //   기능 자체가 죽지는 않음.
    // ★ 2026-11-13 v47(로드맵 6-4) — '동시에 한 곳만 계산'은 그대로, 방법만 바꿈.
    //   예전: 계산하는 내내(3~20초) 프로젝트 공용 스크립트 잠금을 쥠 → 그동안 1분 동기화의 겹침 확인(최대 3초 대기)·스캔 시트 옮기기(flush) 관문·
    //   세대 번호 올리기 등 같은 잠금을 쓰는 일이 줄줄이 기다리거나 건너뜀(11-13 08:07 guard=1.7s 등).
    //   지금: 잠금은 '내가 계산 중' 표시를 확인·기록하는 순간(수 밀리초)에만 쥠. 계산은 잠금 밖에서.
    //   다른 곳이 계산 중이거나 잠금을 잠깐 못 잡으면 0.3초마다 결과(캐시)를 확인하며 최대 8초 기다림 → 결과가 오면 그대로 씀(중복 계산 없음).
    //   표시가 25초 넘게 오래됐거나(계산하던 실행이 멈춤), 8초 안에 결과가 안 오면 직접 계산(예전과 같은 안전한 쪽 — 응답은 항상 보장).
    const _myRun = Utilities.getUuid();
    const _until = Date.now() + 8000; // 예전 잠금 대기(8초)와 같게 — 화면 요청 제한시간(20초) 안에 들어오게
    let _mine = false;
    for (;;) {
      const _c = _obClaimCompute_(_cache, _myRun);
      if (_c === 'mine') { _mine = true; break; }
      Utilities.sleep(300);
      const _cw = _cacheGetChunked_(_cache, _cacheKey);
      if (_cw) return JSON.parse(_cw);
      if (Date.now() > _until) break;
    }
    try {
      // 기다리는 사이 다른 실행이 이미 캐시를 채웠을 수 있으니 한 번 더 확인
      const _cachedInsideLock = _cacheGetChunked_(_cache, _cacheKey);
      if (_cachedInsideLock) return JSON.parse(_cachedInsideLock);
      return _computeOpenBatches_(_cache, _cacheKey);
    } finally {
      if (_mine) { try { if (String(_cache.get(OB_COMPUTING_KEY_) || '').split('|')[0] === _myRun) _cache.remove(OB_COMPUTING_KEY_); } catch (eRel) { /* 25초 뒤 저절로 오래된 표시가 됨 */ } }
    }
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

// ★ 2026-09-28 신규 — getOpenBatches()의 실제 계산 로직을 분리(락 안에서만
//   실행되도록). 계산 내용은 기존과 100% 동일 — "어디서 감싸느냐"만 바뀜.
// ★ 2026-09-28 신규 — batch.html의 "✕ 목록에서 숨기기"가 부르는 서버 함수.
//   시트의 BatchId/Date/Status/... 등 어떤 값도 지우거나 옮기지 않고, Batches
//   시트 H열(HiddenFromList)에 TRUE만 세팅함. 이 배치는 getOpenBatches()가
//   화면용 목록을 만들 때만 제외되고, 원본 데이터는 시트에 그대로 남아 언제든
//   확인 가능함. hidden:false로 다시 부르면 원래대로 목록에 복귀함(즉시 되돌릴
//   수 있음 — 값을 지운 게 아니라 표시만 바꾼 것이므로).
function setBatchHiddenFlag(data) {
  try {
    const batchId = String(data && data.batchId || '').trim();
    if (!batchId) return { ok: false, error: 'batchId required' };
    const hidden = !!(data && data.hidden);
    const bSh = batchesSheetSafe_();
    const last = bSh.getLastRow();
    if (last < 2) return { ok: false, error: 'no batches' };
    const ids = bSh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim() === batchId) {
        bSh.getRange(i + 2, 8).setValue(hidden);
        // ★ 2026-09-28 신규 — Records 시트의 archived/archivedAt 짝 컬럼 방식과 동일하게,
        //   숨길 때는 시각을 남기고 다시 되돌리면(hidden:false) 시각도 같이 비움.
        bSh.getRange(i + 2, 9).setValue(hidden ? batchNow_() : '');
        // getOpenBatches()의 청크 캐시를 즉시 무효화해서, 다음 조회부터 바로 반영되게 함
        // (그냥 두면 최대 60초 뒤에나 반영됨 — meta 키만 지우면 _cacheGetChunked_가
        //  캐시 미스로 처리해서 다음 호출이 새로 계산함).
        try { CacheService.getScriptCache().remove('openBatches_v1_meta'); } catch (eCache) { /* 무시 */ }
        return { ok: true, batchId: batchId, hidden: hidden };
      }
    }
    return { ok: false, error: 'batchId not found: ' + batchId };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

// ★ v46 — 예전 BatchCustomers 전체 집계와 같은 결과(그 배치 고객사 줄 수·M열 채워진 수·M열 가장 늦은 시각)를 ids 배치만 채워 넣음.
//   (줄이 하나도 없는 배치는 예전처럼 비워 둠 = 예전과 같은 판정)
function _obVerAgg_(rowsArr, needSet, out) {
  const agg = {};
  rowsArr.forEach(r2 => {
    const bid = String(r2[0] || '').trim();
    if (!bid || !needSet[bid]) return;
    if (!agg[bid]) agg[bid] = { total: 0, verified: 0, lastMs: 0 };
    const info = agg[bid];
    info.total++;
    const v = r2[12]; // M열: PackVerified
    if (v) {
      info.verified++;
      const ms = parseBatchTs_(v);
      if (!isNaN(ms) && ms > info.lastMs) info.lastMs = ms;
    }
  });
  Object.keys(agg).forEach(k => { out[k] = agg[k]; });
  return agg;
}
function _obVerifiedInfoFull_(ids, out) { // 예전 방식(시트 전체) — 사본이 꺼져 있거나, 배치가 많거나, 무슨 오류든 있을 때
  const bc = bcustSheetSafe_();
  const bcLast = bc.getLastRow();
  if (bcLast < 2) return {};
  const need = {}; ids.forEach(id => { need[id] = true; });
  // 실행 중 메모(_vals_) 대신 지금 시트를 직접 읽음 — 같은 1분 주기 안의 앞선 읽기 값을 새 번호와 함께 저장하는 일이 없게
  return _obVerAgg_(bc.getRange(2, 1, bcLast - 1, 13).getValues(), need, out);
}
function _obVerifiedInfo_(ids, out) {
  if (!ids.length) return;
  let canUse = false;
  try { canUse = (typeof bsOn_ === 'function') && bsOn_('bc') && (typeof bsGet_ === 'function') && (typeof bsNewVer_ === 'function'); } catch (e) { canUse = false; }
  if (!canUse) { _obVerifiedInfoFull_(ids, out); return; }
  const tmp = {};
  try {
    const C = CacheService.getScriptCache();
    // 1) 번호를 '읽기 전에' 확보. 없는 번호는 한 번에 만들어 둠(배치마다 따로 만들면 배치 수만큼 캐시 호출)
    const keys = ['bsVA_bc'];
    ids.forEach(id => { keys.push('bsV_bc_' + id, 'obVI_v1_' + id); });
    const got = {};
    for (let i = 0; i < keys.length; i += 90) { const part = C.getAll(keys.slice(i, i + 90)) || {}; Object.keys(part).forEach(k => { got[k] = part[k]; }); }
    const mkv = {};
    if (!got['bsVA_bc']) mkv['bsVA_bc'] = 'n' + bsNewVer_();
    ids.forEach(id => { if (!got['bsV_bc_' + id]) mkv['bsV_bc_' + id] = 'n' + bsNewVer_(); });
    const fresh = {}; // 이번에 만든 번호 → 이 배치는 저장해 둔 값이 없으므로 새로 읽음(만든 번호로 저장은 해도 됨: 읽기보다 먼저 만듦)
    if (Object.keys(mkv).length) {
      let okPut = true;
      try { const mk = Object.keys(mkv); for (let i = 0; i < mk.length; i += 90) { const o = {}; mk.slice(i, i + 90).forEach(k => { o[k] = mkv[k]; }); C.putAll(o, 21600); } } catch (eP) { okPut = false; }
      Object.keys(mkv).forEach(k => { got[k] = okPut ? mkv[k] : ('x' + bsNewVer_()); fresh[k] = true; try { if (okPut && typeof __BS_CREATED !== 'undefined') __BS_CREATED[mkv[k]] = Date.now(); } catch (eC) { /* 무시 */ } });
    }
    const need = [], sig = {};
    const va = got['bsVA_bc'];
    ids.forEach(id => {
      const vb = got['bsV_bc_' + id];
      if (!va || !vb || va.charAt(0) === 'x' || vb.charAt(0) === 'x') { need.push(id); return; } // 캐시 장애 → 저장·재사용 안 함
      const s0 = va + '|' + vb;
      sig[id] = s0;
      if (!fresh['bsVA_bc'] && !fresh['bsV_bc_' + id]) {
        const raw = got['obVI_v1_' + id];
        if (raw) {
          try {
            const o = JSON.parse(raw);
            if (o && o.s === s0) { if (o.t > 0) tmp[id] = { total: o.t, verified: o.v, lastMs: o.l }; return; }
          } catch (eJ) { /* 새로 읽음 */ }
        }
      }
      need.push(id);
    });
    if (need.length) {
      const needSet = {}; need.forEach(id => { needSet[id] = true; });
      // 2) 읽기: 8개 이하면 배치 사본(번호로 관리되는 사본 — 실행 중 메모 안 씀), 넘거나 사본이 실패하면 시트를 직접 전체
      let rowsArr = null;
      if (need.length <= 8) {
        try { let acc = []; for (let i = 0; i < need.length; i++) { const r = bsGet_('bc', need[i]); if (!r) { acc = null; break; } acc = acc.concat(r); } rowsArr = acc; } catch (eG) { rowsArr = null; }
      }
      let agg;
      if (rowsArr) agg = _obVerAgg_(rowsArr, needSet, tmp);
      else agg = _obVerifiedInfoFull_(need, tmp);
      const put = {};
      need.forEach(id => {
        if (!sig[id]) return;
        const a = agg[id] || { total: 0, verified: 0, lastMs: 0 };
        put['obVI_v1_' + id] = JSON.stringify({ s: sig[id], t: a.total, v: a.verified, l: a.lastMs });
      });
      if (Object.keys(put).length) put['obVI_ids_v1'] = JSON.stringify(ids); // ★ v59 — 옮겨 적기(_obVIResign_)용 배치 목록
      try { const pk = Object.keys(put); for (let i = 0; i < pk.length; i += 90) { const o = {}; pk.slice(i, i + 90).forEach(k => { o[k] = put[k]; }); C.putAll(o, 600); } } catch (eS) { /* 저장 실패 = 다음에 새로 읽음 */ }
    }
  } catch (e) {
    // 무슨 오류든(캐시 장애 등) → 예전 방식으로 처음부터(반쯤 채운 값은 버림 — 검수 대기 배치가 목록에서 빠지는 일 없게)
    _obVerifiedInfoFull_(ids, out);
    return;
  }
  Object.keys(tmp).forEach(k => { out[k] = tmp[k]; });
}

function _computeOpenBatches_(_cache, _cacheKey) {
  const __obT0 = Date.now(), __obP = []; const __obM = k => __obP.push(k + '=' + ((Date.now() - __obT0) / 1000).toFixed(1)); // ★ v42 측정(3초 넘으면 로그)
  try {
    // ★ 2026-09-28 신규 — H열(HiddenFromList)을 같이 읽기 위해 batchesSheetSafe_()로
    //   바꾸고 범위를 7열→8열로 넓힘. 이 컬럼이 TRUE인 배치는 화면 목록에서만
    //   제외됨(시트 데이터는 전혀 삭제/이동되지 않음 — 아래 forEach 참고).
    const bSh = batchesSheetSafe_();
    const last = bSh.getLastRow();
    if (last < 2) return { ok: true, batches: [] };

    const rows = _vals_(bSh, last - 1, 8);
    const open = [];
    const openIds = {};

    // ★ 2026-08-07 수정(매니저 지적) — 배치가 목록에서 사라지는 기준을 바꿈.
    //   예전: 모든 상품 스캔이 끝난 시점(completeBatch)부터 1시간.
    //   문제: 그 시점엔 물건이 아직 분류존에 그대로 있음(TV 현황판 전부 핵크).
    //   실제로 18/18이 전부 핵크인데 목록에서 사라져 당황하는 일이 생겼음.
    //   중간 기준: 출고팀이 전부 가져가서 파랑(TakenOut)이 된 뒤부터 1시간.
    // ★ 2026-08-24 재수정(매니저 지적) — 오출고 방지용 "최종 2차 검증"(보라)
    //   기능이 새로 생기면서, 위 "파랑 기준"이 또 낡아버렸음. 파랑은 이제
    //   "물리적으로 옮겼다"는 뜻일 뿐 진짜 끝난 게 아닌데, 이 기준대로면
    //   2차 검증이 채 끝나기도 전에 배치가 "다른 배치" 목록에서 사라질 수
    //   있었음(실제로 이 문제가 발생해서 TV에서 지난 배치를 못 찾는 일이 있었음).
    //   최종 기준: 전부 보라(PackVerified)가 된 뒤부터 1시간. 하나라도 아직
    //   검증 전이면(파랑에 머물러 있어도) 시간과 무관하게 계속 보임.
    __obM('batches');
    // ★ 2026-11-12 v46(로드맵 4단계) — '2차 검수 끝났는지'(BatchCustomers M열) 집계를 시트 전체 읽기 대신 배치별로.
    //   필요한 건 '완료(completed)' 배치뿐(아래 forEach 에서 그 배치에만 씀). 배치마다 결과를 BatchCustomers 변경 번호(bsV_bc_<배치>·bsVA_bc)와
    //   함께 저장해 두고, 번호가 그대로면 재사용 · 바뀌었거나 없으면 그 배치만 배치 사본(BatchSnap)으로 다시 읽음.
    //   M열을 쓰는 곳(setPackingMoved)·손수정·줄 추가/삭제는 모두 이 번호를 바꿈(v44 진행 숫자와 같은 근거). 사본이 꺼져 있으면 예전처럼 시트 전체.
    //   실측(11-12 14:02): 시트 전체 읽기 포함 2.2초 → 대부분 캐시 1번.
    const verifiedInfo = {}; // batchId -> { total, verified, lastMs }
    try {
      const _cIds = [], _cSeen = {};
      rows.forEach(r => {
        const _h = r[7]; if (_h === true || String(_h).trim().toUpperCase() === 'TRUE') return; // 숨긴 배치는 어차피 목록에서 빠짐
        if (String(r[2] || '') === 'completed') { const id = String(r[0] || '').trim(); if (id && !_cSeen[id]) { _cSeen[id] = true; _cIds.push(id); } }
      });
      _obVerifiedInfo_(_cIds, verifiedInfo);
    } catch (e) { /* 집계 실패해도 목록 조회는 계속 */ }
    __obM('bcAll');
    // ★ 2026-08-05 신규(매니저 요청) — 예전엔 status==='completed'면 무조건
    //   목록에서 제외했음. 그런데 batch.html이 스캔 100% 완료 시 자동으로
    //   completeBatch를 호출하는 순간, 배치가 "미완료 목록"에서 바로 사라지면서
    //   동시에 배지/TV의 다른배치 드롭다운에서도 그 배치번호가 안 보이던 게 아니라
    //   (그건 그대로 남아있음) — 오히려 이 목록에서만 조용히 빠져서 "번호는
    //   남아있는데 목록에서만 갑자기 사라진다"는 일관성 문제가 있었음.
    //   이제 완료된 지 1시간이 안 된 배치는 "완료됨"으로 표시해서 그대로 보여주고,
    //   1시간이 지나야 목록에서 완전히 빠짐 — 완료 트리거 자체(스캔 100%)는
    //   그대로 유지하고, 화면 표시만 1시간 유예를 둠.
    const RECENT_COMPLETE_GRACE_MS = 60 * 60 * 1000; // 1시간
    // ★ 2026-09-28 신규 — "2차 검수 대기" 화면 목록에서만 오래된 미검증 배치를
    //   빼는 기준(일). 시트 데이터에는 전혀 영향 없음(위 주석 참고).
    const PENDING_VERIFY_HIDE_AFTER_DAYS = 14;
    const nowMs = Date.now();
    rows.forEach(r => {
      // ★ 2026-09-28 신규 — H열(HiddenFromList)이 TRUE로 표시된 배치는 상태·기간과
      //   무관하게 무조건 화면 목록에서 제외. batch.html의 "✕ 목록에서 숨기기"가
      //   이제 이 값을 TRUE로 세팅함(setBatchHiddenFlag) — 시트의 다른 컬럼이나
      //   BatchCustomers/ScanLog 등 다른 시트는 전혀 건드리지 않음.
      const _hiddenFlag = r[7];
      if (_hiddenFlag === true || String(_hiddenFlag).trim().toUpperCase() === 'TRUE') return;
      const status = String(r[2] || '');
      let recentlyCompleted = false, completedMinutesAgo = null, pendingTakeOut = 0;
      if (status === 'completed') {
        const completedAtRaw = r[6];
        if (!completedAtRaw) return; // 완료시각 기록 자체가 없는 오래된 배치는 제외
        // ★ 2026-08-25 재수정(2차 버그) — 위에서 "시간 무관하게 계속 보임"으로
        //   고쳤더니, 이번엔 정반대 사고가 남: 2차 검증(Pack Verify) 기능 자체가
        //   8/24에 처음 생겼기 때문에, 그 이전에 완료된 배치들(7월 것들까지 전부)은
        //   애초에 "검증"이라는 개념 자체가 없어서 전부 "검증 0/N"으로 걸려서
        //   무한정 살아나버렸음(실제로 7월 배치까지 전부 목록에 되살아난 사고
        //   발생). 이런 오래된 배치는 이미 몇 주 전에 정상적으로 출고 완료된
        //   것들이라 재검증이 필요 없음 — 그래서 "2차 검증 기능이 실제로 생긴
        //   시점(PACK_VERIFY_LAUNCH_MS) 이후에 완료된 배치"에만 이 규칙을 적용함.
        //   그 전에 완료된 배치는 예전 그대로 "완료 후 1시간"만 보여주고 사라짐.
        const _cMs = parseBatchTs_(completedAtRaw);
        const _vi = verifiedInfo[String(r[0] || '').trim()];
        const _isPostVerifyLaunch = !isNaN(_cMs) && _cMs >= PACK_VERIFY_LAUNCH_MS;
        if (_isPostVerifyLaunch && _vi && _vi.total > 0 && _vi.verified < _vi.total) {
          // ★ 2026-08-24 수정 — "아직 안 가져간 고객사" 대신 "아직 2차 검증 안 된
          //   고객사"가 남아 있으면 시간과 무관하게 계속 보임(파랑까지만 되고
          //   검증 전인 경우도 여기 포함됨 — 정확히 매니저가 지적한 부분).
          //
          // ★ 2026-09-28 신규 — 이 규칙 때문에 2차 검증이 끝내 안 된 배치가
          //   "2차 검수 대기" 목록에 계속 쌓이는 문제가 실제로 발생함(8월 배치
          //   21건이 계속 남아있었음). 사장님 요청: 구글시트 원본 데이터는
          //   "절대" 지우거나 옮기면 안 되고, 화면(웹브라우저)에서만 안 보이게
          //   해야 함. 그래서 Batches/BatchCustomers/... 시트는 전혀 건드리지
          //   않고, 이 함수가 화면에 "보여줄 목록"을 만들 때만 아래 조건으로
          //   걸러냄 — 완료된 지 PENDING_VERIFY_HIDE_AFTER_DAYS일이 지나도록
          //   2차 검증이 안 끝난 배치는(이미 정상 출고됐고 검증만 누락된 것으로
          //   간주) 이 목록에서만 빠짐. 원본 시트 데이터·PackVerified 값 등은
          //   전혀 수정되지 않으므로, 필요하면 시트에서 언제든 그대로 확인 가능함.
          const _completedDaysAgo = (nowMs - _cMs) / (24 * 60 * 60 * 1000);
          if (_completedDaysAgo > PENDING_VERIFY_HIDE_AFTER_DAYS) return;
          recentlyCompleted = true;
          completedMinutesAgo = null;
          pendingTakeOut = _vi.total - _vi.verified;
          const b0 = { batchId: String(r[0]), date: r[1], status: status, totalSku: r[3], totalQty: r[4], createdAt: r[5], recentlyCompleted: true, completedMinutesAgo: null, pendingTakeOut: pendingTakeOut };
          open.push(b0); openIds[b0.batchId] = true; return;
        }
        // 전부 검증 완료됐다면 마지막으로 검증된 시각부터 1시간을 셀
        const _lastVerifyMs = (_vi && _vi.lastMs) ? _vi.lastMs : 0;
        const completedMs = (_lastVerifyMs && !isNaN(_cMs)) ? Math.max(_lastVerifyMs, _cMs) : (_lastVerifyMs || _cMs);
        // ★ 2026-08-06 긴급 수정 — 1시간 유예가 처음부터 한 번도 작동하지 않던 버그.
        //   완료시각을 batchNow_()가 'yyyy-MM-dd HH:mm:ss' 문자열로 저장하지만,
        //   구글시트가 이를 날짜 값으로 자동 변환해서 getValues()는 Date 객체를 돌려줌.
        //   그런데 예전 코드는 문자열이라고 가정하고 String(raw).replace(' ','T')를 했고,
        //   Date 객체의 문자열은 "Thu Aug 06 2026 13:01:48 ..." 형태라 첫 공백이 바뀌어
        //   "ThuTAug 06 ..."라는 깨진 값이 되어 파싱이 항상 실패(NaN)했음.
        //   그리고 NaN이면 곧바로 return으로 목록에서 제외해버려서, 완료 즉시
        //   배치가 사라지는(=매니저가 "자동 삭제됐다"고 느낀) 현상이 생겼음.
        //   이제 Date 객체·문자열 양쪽을 모두 제대로 읽고, 혹시 못 읽더라도
        //   조용히 숨기지 않고 "완료됨"으로 계속 보여줌(숨기는 쪽이 훨씬 위험).
        if (isNaN(completedMs)) {
          recentlyCompleted = true;
          completedMinutesAgo = null;
        } else {
          if ((nowMs - completedMs) > RECENT_COMPLETE_GRACE_MS) return; // 1시간 지나면 목록에서 제외
          recentlyCompleted = true;
          completedMinutesAgo = Math.max(0, Math.round((nowMs - completedMs) / 60000));
        }
      }
      const b = { batchId: String(r[0]), date: r[1], status: status, totalSku: r[3], totalQty: r[4], createdAt: r[5], recentlyCompleted: recentlyCompleted, completedMinutesAgo: completedMinutesAgo };
      open.push(b);
      openIds[b.batchId] = true;
    });
    if (!open.length) return { ok: true, batches: [] };

    // ★ 2026-11-11 v44(속도·정확성 유지) — 배치별 진행 숫자 재사용. 그 배치의 '변경 번호'가 모두 그대로일 때만 직전 숫자를 씀:
    //   bVer_(스캔·이동·슬롯·검증 때마다 바뀜) + 배치 사본 번호(IssueLog·BatchItems·BatchCustomers, 손수정 포함) + 스캔 저장소 설정·세대.
    //   하나라도 바뀌었거나, 번호가 없거나, 배치 사본이 꺼져 있으면 예전처럼 새로 계산 → 숫자가 늦게 보이는 일 없음.
    //   배치 목록(어떤 배치가 열려 있는지)은 매번 시트로 새로 판단(위). 실측: 5개 배치 매번 다시 읽기 8~60초 → 바뀐 배치만.
    const _obParts = {}, _obSig = {};
    try {
      const _canReuse = (typeof bsOn_ === 'function') && bsOn_('il') && bsOn_('bi') && bsOn_('bc');
      if (_canReuse) {
        let _extra = '';
        // 스캔이 Firestore 방식('fs')일 때만 재사용 — 시트 방식·전환 중('drain')은 예전처럼 매번 계산(시트 손수정이 번호를 안 바꾸는 경로가 있음)
        try { const _cf = (typeof ssCfg_ === 'function') ? ssCfg_() : {}; if (_cf['03'] === 'fs') _extra = 'fs:' + ((typeof ssEpochIn_ === 'function') ? ssEpochIn_(_cf, 3) : '') + ':' + ((typeof ss3Gen_ === 'function') ? ss3Gen_() : ''); } catch (eX) { _extra = ''; }
        if (_extra) {
          const _ids = open.map(b => String(b.batchId)).filter(id => id !== STANDALONE_BATCH_ID);
          let _keys = ['bsVA_il', 'bsVA_bi', 'bsVA_bc', 'ss3VerAll'];
          _ids.forEach(id => { _keys = _keys.concat(['bVer_' + id, 'bsV_il_' + id, 'bsV_bi_' + id, 'bsV_bc_' + id, 'obPart_v1_' + id]); });
          const _got = CacheService.getScriptCache().getAll(_keys) || {};
          // ss3VerAll = 스캔 시트 핵심 칸 손수정(세대 변경) 때마다 바뀌는 번호(캐시, 실행 중에도 최신). 없으면 만들고 이번엔 재사용 안 함
          if (!_got.ss3VerAll) { try { if (typeof ss3BumpVerAll_ === 'function') ss3BumpVerAll_(); } catch (eA) { /* 무시 */ } _ids.length = 0; }
          const _all = [_got.bsVA_il, _got.bsVA_bi, _got.bsVA_bc, _got.ss3VerAll];
          _ids.forEach(id => {
            let _vs = _all.concat([_got['bVer_' + id], _got['bsV_il_' + id], _got['bsV_bi_' + id], _got['bsV_bc_' + id]]);
            if (_vs.some(v => !v)) { // 번호가 없음(캐시 밀림 등) → 지금 만들고(계산 '전') 이번엔 새로 계산
              try {
                const _vi = bsVerNow_('il', id), _vb = bsVerNow_('bi', id), _vc = bsVerNow_('bc', id);
                _vs = [_vi.a, _vb.a, _vc.a, _got.ss3VerAll, (typeof _batchVerNow_ === 'function') ? _batchVerNow_(id) : '', _vi.b, _vb.b, _vc.b];
              } catch (eV) { return; }
            }
            if (_vs.some(v => !v || String(v).charAt(0) === 'x')) return; // 캐시 장애 → 재사용·저장 안 함
            const sig = _vs.join('|') + '|' + _extra;
            _obSig[id] = sig;
            const raw = _got['obPart_v1_' + id];
            if (raw) { try { const o = JSON.parse(raw); if (o && o.s === sig) _obParts[id] = o; } catch (eP) { /* 새로 계산 */ } }
          });
        }
      }
    } catch (eR) { Object.keys(_obParts).forEach(k => delete _obParts[k]); Object.keys(_obSig).forEach(k => delete _obSig[k]); }
    const needIds = {};
    open.forEach(b => { if (!_obParts[String(b.batchId)]) needIds[String(b.batchId)] = true; });
    const _needList = Object.keys(needIds);
    __obM('reuse(' + (open.length - _needList.length) + ')');

    // 배치별 대략적인 진행률(통과 스캔 수량 합계) 계산 — 얼마나 진행됐는지 매니저가 판단할 수 있게
    // ★ v26 — Step 03 Firestore 방식이면 열린 배치마다 문서에서(배치 수만큼 쿼리), 아니면 예전처럼 ScanLog 전체
    let _fs3Rows = null;
    if (typeof ss3IsFs_ === 'function' && ss3IsFs_()) {
      _fs3Rows = [];
      open.forEach(b => {
        if (!needIds[String(b.batchId)]) return; // ★ v44 — 바뀌지 않은 배치는 다시 읽지 않음
        if (String(b.batchId) === STANDALONE_BATCH_ID) { // 단독 오더는 시트 방식 그대로(이 배치 행만 시트에서)
          const _sl0 = scanlogSheet_(); const _l0 = _sl0.getLastRow();
          if (_l0 >= 2) _vals_(_sl0, _l0 - 1, 12).forEach(r => { if (String(r[0]) === STANDALONE_BATCH_ID) _fs3Rows.push(r); });
          return;
        }
        let _rb = null;
        try { _rb = ss3RowsForBatch_(b.batchId, !!_obSig[String(b.batchId)]); } catch (eRb) { _rb = null; } // ★ v44 — 숫자를 저장할 배치는 실행 내 메모 없이 새로 읽음(번호보다 먼저 읽은 행이 섞이지 않게) // 한 배치 읽기 실패로 목록 전체가 비지 않게 — 그 배치만 시트 값
        if (!_rb) { const _sl1 = scanlogSheet_(); const _l1 = _sl1.getLastRow(); _rb = _l1 >= 2 ? _vals_(_sl1, _l1 - 1, 12).filter(r => String(r[0]) === String(b.batchId)) : []; }
        _rb.forEach(r => _fs3Rows.push(r));
      });
    }
    __obM('scanRows(' + open.length + ')');
    const sl = _fs3Rows ? null : scanlogSheet_();
    const slLast = _fs3Rows ? _fs3Rows.length + 1 : sl.getLastRow();
    const passByBatch = {};
    // ★ 2026-08-03 신규 — SKU 줄 단위 완료 계산용: "batchId|invoice|barcode|sku" 키로
    //   스캔량 집계(오늘 다른 함수들과 동일한 원칙 — 초과분은 그 줄 자체 몫만 인정)
    const scannedByKey = {};
    if (slLast >= 2) {
      (_fs3Rows || (_needList.length ? _vals_(sl, slLast - 1, 12) : [])).forEach(r => {
        const bid = String(r[0]);
        if (!needIds[bid]) return;
        if (r[10] === 'undone') return;
        if (r[9] !== 'pass') return;
        const qty = Number(r[11]) || 1;
        passByBatch[bid] = (passByBatch[bid] || 0) + qty;
        const key = bid + '|' + r[8] + '|' + normBarcode_(r[4]) + '|' + String(r[5]); // ★ 2026-08-05: normBarcode_ 적용
        scannedByKey[key] = (scannedByKey[key] || 0) + qty;
      });
    }
    Object.keys(scannedByKey).forEach(k => { if (scannedByKey[k] < 0) scannedByKey[k] = 0; });
    open.forEach(b => { b.scannedPass = passByBatch[b.batchId] || 0; });

    // ★ 2026-08-03 신규 — 요청: "이어서 작업하기" 목록에서 고객사 몇 건 중 몇 건
    //   완료, SKU 몇 건 중 몇 건 완료인지 한눈에 보이게. BatchItems(필요수량 줄)
    //   + IssueLog(이슈 수량) + 위 scannedByKey로 계산.
    __obM('scanAgg');
    const _bs_ilRows = (_needList.length ? _bsRM_('il', _needList, 13) : []); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    const ilLast = _bs_ilRows.length + 1;
    const issueByKey = {};
    if (ilLast >= 2) {
      _bs_ilRows.forEach(r => {
        const bid = String(r[0]);
        if (!needIds[bid]) return;
        if (r[12] === 'undone') return;
        const qty = Number(r[10]) || 0;
        const key = bid + '|' + r[7] + '|' + normBarcode_(r[4]) + '|' + String(r[5]); // ★ 2026-08-05: normBarcode_ 적용
        issueByKey[key] = (issueByKey[key] || 0) + qty;
      });
    }

    __obM('il');
    const _bs_biRows = (_needList.length ? _bsRM_('bi', _needList, 7) : []); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    const biLast = _bs_biRows.length + 1;
    const skuLinesByKey = {}; // "batchId|invoice|barcode|sku" -> reqQty(합산)
    const linesByInvoiceKey = {}; // "batchId|invoice" -> [key,...] (고객사별 완료판정용)
    if (biLast >= 2) {
      _bs_biRows.forEach(r => {
        const bid = String(r[0]);
        if (!needIds[bid]) return;
        const inv = r[1];
        if (!inv) return; // 총량 행(Invoice 빈값) 제외 — 고객사 행만 집계
        const key = bid + '|' + inv + '|' + normBarcode_(r[4]) + '|' + String(r[2]); // ★ 2026-08-05: normBarcode_ 적용
        if (!skuLinesByKey[key]) {
          skuLinesByKey[key] = 0;
          const ik = bid + '|' + inv;
          if (!linesByInvoiceKey[ik]) linesByInvoiceKey[ik] = [];
          linesByInvoiceKey[ik].push(key);
        }
        skuLinesByKey[key] += Number(r[5]) || 0;
      });
    }

    // SKU 줄 완료 개수 (배치 전체 기준)
    const doneSkuByBatch = {}, totalSkuByBatch = {};
    Object.entries(skuLinesByKey).forEach(([key, reqQty]) => {
      const bid = key.split('|')[0];
      totalSkuByBatch[bid] = (totalSkuByBatch[bid] || 0) + 1;
      const scanned = scannedByKey[key] || 0;
      const issue = issueByKey[key] || 0;
      if (scanned + issue >= reqQty) doneSkuByBatch[bid] = (doneSkuByBatch[bid] || 0) + 1;
    });

    // 고객사 단위 완료 개수 (그 고객사 소속 모든 SKU줄이 다 채워졌는지)
    __obM('bi');
    const _bs_bcRows = (_needList.length ? _bsRM_('bc', _needList, 6) : []); // ★ v30 — 배치 사본(BatchSnap.gs). 꺼져 있으면 예전처럼 시트 전체
    const bcLast = _bs_bcRows.length + 1;
    const doneCustByBatch = {}, totalCustByBatch = {};
    if (bcLast >= 2) {
      _bs_bcRows.forEach(r => {
        const bid = String(r[0]);
        if (!needIds[bid]) return;
        const inv = String(r[1]);
        totalCustByBatch[bid] = (totalCustByBatch[bid] || 0) + 1;
        const ik = bid + '|' + inv;
        const lines = linesByInvoiceKey[ik] || [];
        const allLinesDone = lines.length > 0 && lines.every(key => {
          const reqQty = skuLinesByKey[key] || 0;
          const scanned = scannedByKey[key] || 0;
          const issue = issueByKey[key] || 0;
          return (scanned + issue) >= reqQty;
        });
        if (allLinesDone) doneCustByBatch[bid] = (doneCustByBatch[bid] || 0) + 1;
      });
    }

    open.forEach(b => {
      b.doneSku = doneSkuByBatch[b.batchId] || 0;
      b.totalSkuActual = totalSkuByBatch[b.batchId] || b.totalSku;
      b.totalCustomers = totalCustByBatch[b.batchId] || 0;
      b.doneCustomers = doneCustByBatch[b.batchId] || 0;
    });
    // ★ v44 — 재사용한 배치는 직전 숫자로, 새로 계산한 배치는 숫자를 번호와 함께 저장(10분 — 그 안에도 번호가 바뀌면 바로 새로 계산)
    try {
      const _put = {};
      open.forEach(b => {
        const id = String(b.batchId), p = _obParts[id];
        if (p) {
          b.scannedPass = p.sp; b.doneSku = p.ds; b.totalSkuActual = p.tsb || b.totalSku; b.totalCustomers = p.tc; b.doneCustomers = p.dc;
        } else if (_obSig[id]) {
          _put['obPart_v1_' + id] = JSON.stringify({ s: _obSig[id], sp: b.scannedPass, ds: b.doneSku, tsb: totalSkuByBatch[b.batchId] || 0, tc: b.totalCustomers, dc: b.doneCustomers });
        }
      });
      if (Object.keys(_put).length) CacheService.getScriptCache().putAll(_put, 600);
    } catch (eS) { /* 저장 실패 = 다음에 새로 계산 */ }

    // ★ 2026-09-11 버그 수정(현장 발견) — createdAt이 시트에 따라 실제 Date
    //   객체로 저장돼 있으면 String(dateObj)가 "Thu Aug 25 2026 10:32:15..."처럼
    //   요일 이름부터 시작하는 문자열이 되고, 이걸 localeCompare로 비교하면
    //   요일 이름 알파벳 순서(Fri/Mon/Sat/Sun/Thu/Tue/Wed)로 뒤섞여서 실제
    //   생성 시각과 무관하게 최신순 정렬이 완전히 뒤죽박죽됨(TV "⇄ 다른 배치"
    //   드롭다운에서 실제로 확인됨). getBatchHistoryList()에서 9/4에 이미 고친
    //   것과 똑같은 원인 — new Date()로 실제 시각값 비교하도록 동일하게 수정.
    open.sort((a, b) => {
      let ta = new Date(a.createdAt).getTime();
      if (isNaN(ta)) ta = new Date(a.date).getTime() || 0;
      let tb = new Date(b.createdAt).getTime();
      if (isNaN(tb)) tb = new Date(b.date).getTime() || 0;
      return tb - ta;
    });

    const _result = { ok: true, batches: open };
    try {
      const _payload = JSON.stringify(_result);
      // ★ 2026-08-25 수정(속도 개선) — 6초→20초로 확대.
      // ★ 2026-09-28 재수정(안정성 강화) — 20초→60초로 재확대. 2026-09-28 실제
      //   장애로 확인됨: 이 계산 자체가 무거운 배치에서는 20~30초 넘게 걸릴 수
      //   있는데, 캐시 TTL(20초)이 계산 시간보다 짧으면 "캐시가 채워지자마자
      //   곧 다시 만료"되어 사실상 항상 미스가 나는 것과 다름없어짐 — 20초
      //   TTL로는 이 함수의 계산 비용을 제대로 못 가려줬던 게 실제 원인.
      //   1분 동기화 트리거 주기와 맞춰 60초로 늘려서, 계산이 아무리 오래
      //   걸려도 다음 동기화 전까지는 확실히 캐시로 가려지게 함. 이 목록은
      //   "훑어보고 고르는" 용도라 최대 1분 정도 오래된 숫자가 보여도 안전에
      //   전혀 영향 없음 — 실제로 "전환"을 누르는 순간에는 항상 getBatch/
      //   getScanState로 100% 최신 데이터를 다시 받아오므로(안전장치 그대로
      //   유지) 여기서는 순수하게 "목록 훑어보기" 속도만 좌우함.
      __obM('end');
      if (Date.now() - __obT0 > 3000) Logger.log('[openBatchesTiming] ' + __obP.join(' '));
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, 60); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시)
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ===================== ⑬ archiveOldBatches (★ 2026-07-22 신규) =====================
 * 목적: 메인 시트(Batches/BatchCustomers/BatchItems/ScanLog/PickTiming/IssueLog)가
 *       계속 쌓여서 느려지는 걸 막기 위해, "완료(completed)된 지 daysOld일이
 *       지난 배치"의 데이터를 삭제하는 대신 Archive_ 접두사가 붙은 별도 시트로
 *       옮김. 기록은 하나도 안 없어지고(Archive_ 시트에 그대로 있음), 매일
 *       쓰는 메인 시트만 가벼워짐.
 *
 * 사용법 1) 수동 실행: Apps Script 에디터에서 함수 목록 archiveOldBatches 선택
 *          → ▶ 실행 (기본 14일 지난 완료 배치를 옮김)
 * 사용법 2) 자동 실행(매일 새벽): 함수 목록에서 setupArchiveTrigger 선택
 *          → ▶ 실행 (한 번만 하면 그 뒤로 매일 새벽 자동으로 정리됨)
 *          끄고 싶으면 removeArchiveTrigger 실행
 * ===================================================================== */
// ★ 2026-09-28 신규 — archiveOldBatches()가 "Service Spreadsheets timed out"
//   같은 일시적 오류(대용량 시트 read/write 중 구글 인프라 쪽에서 가끔 발생)로
//   중간에 멈춰버리는 사고가 실제로 발생함(Batches 시트는 42행 보관 이동까지
//   끝냈는데 바로 다음 BatchCustomers 시트 처리 중 타임아웃으로 전체 함수가
//   예외를 던지며 중단됨). 이런 일시적 오류는 대부분 몇 초 후 재시도하면
//   성공하므로, 재시도 로직으로 감싸서 어지간한 타임아웃은 자동으로 극복하게 함.
function _sheetOpWithRetry_(fn, label) {
  const maxTries = 3;
  let lastErr;
  for (let i = 0; i < maxTries; i++) {
    try {
      return fn();
    } catch (e) {
      lastErr = e;
      const msg = String(e && e.message || e);
      // 타임아웃류가 아닌 오류(예: 잘못된 인자)는 재시도해도 의미 없으므로 바로 던짐
      if (!/timed out|timeout|internal error|시간이 초과|일시적/i.test(msg)) throw e;
      Logger.log('⚠️ ' + (label || '시트 작업') + ' 일시적 오류(재시도 ' + (i + 1) + '/' + maxTries + '): ' + msg);
      if (i < maxTries - 1) Utilities.sleep(2000 * (i + 1)); // 2초, 4초 대기 후 재시도
    }
  }
  throw lastErr;
}

// ★ 2026-09-28 추가 수정 — 재시도만으로는 부족했음: 실제 실행 로그를 보면
//   BatchCustomers(1406행)는 한 번에 성공했지만, BatchItems/ScanLog/PickTiming/
//   IssueLog는 3번 재시도까지 전부 실패했다. 이건 "가끔 있는 일시적 지연"이
//   아니라, 이 시트들 자체가 너무 커서(스캔·이슈 로그는 매 작업마다 쌓이는
//   구조라 수만 행 이상 누적됐을 가능성이 큼) 한 번의 getRange().getValues()/
//   setValues() 호출 자체가 구글 스프레드시트 서비스의 내부 처리 한도를 넘는
//   것으로 보인다. 그래서 이제 큰 시트는 한 번에 통째로 읽고/쓰지 않고,
//   행 단위로 잘게 나눠서(청크) 여러 번에 걸쳐 처리한다 — 각 청크는 여전히
//   재시도로 감싸져 있어서, 청크 하나가 일시적으로 실패해도 자동 회복된다.
const _ARCHIVE_CHUNK_SIZE_ = 2000;

function _readRangeChunked_(sh, startRow, numRows, numCols, label) {
  const out = [];
  let row = startRow, remaining = numRows;
  while (remaining > 0) {
    const take = Math.min(_ARCHIVE_CHUNK_SIZE_, remaining);
    const chunk = _sheetOpWithRetry_(() => sh.getRange(row, 1, take, numCols).getValues(), label + ' 읽기(행 ' + row + '~' + (row + take - 1) + ')');
    for (let i = 0; i < chunk.length; i++) out.push(chunk[i]);
    row += take;
    remaining -= take;
  }
  return out;
}

function _writeRowsChunked_(sh, startRow, rows, numCols, label) {
  let offset = 0;
  while (offset < rows.length) {
    const take = Math.min(_ARCHIVE_CHUNK_SIZE_, rows.length - offset);
    const chunk = rows.slice(offset, offset + take);
    const atRow = startRow + offset;
    _sheetOpWithRetry_(() => sh.getRange(atRow, 1, chunk.length, numCols).setValues(chunk), label + ' 쓰기(행 ' + atRow + '~' + (atRow + chunk.length - 1) + ')');
    offset += take;
  }
}

function _clearRangeChunked_(sh, startRow, numRows, numCols, label) {
  let row = startRow, remaining = numRows;
  while (remaining > 0) {
    const take = Math.min(_ARCHIVE_CHUNK_SIZE_, remaining);
    _sheetOpWithRetry_(() => sh.getRange(row, 1, take, numCols).clearContent(), label + ' 비우기(행 ' + row + '~' + (row + take - 1) + ')');
    row += take;
    remaining -= take;
  }
}

// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 archiveOldBatches_bsCore_
function archiveOldBatches(daysOld) { return _bsWA_(null, function () { return archiveOldBatches_bsCore_(daysOld); }); }
function archiveOldBatches_bsCore_(daysOld) {
  daysOld = daysOld || BATCH_ARCHIVE_DAYS; // ★ 2026-10-05 — 60일 → 14일(상단 BATCH_ARCHIVE_DAYS). (2026-09-28: 90일→60일) 완료+검증까지 다 끝난 지 60일 지난 배치만 대상.
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(20000);
  const _slGate = (typeof ssSheetWriteGate_ === 'function' ? ssSheetWriteGate_(15000) : { ok: true, release: function () {} }); // ★ v56(11-20) — ScanLog·PackScanLog 줄을 붙이거나 지우거나 옮기므로 시트 동기화 게이트도 쥠(ScanStore v9g — 동기화가 문서 잠금 대신 이 게이트만 쥠)
  if (!_slGate.ok) { lock.releaseLock(); return { ok: false, error: '시트 동기화가 진행 중 — 다음 회차에 다시(아무것도 안 바뀜)' }; }
  _bcRowIdxClear_(); // ★ v70 — 잠금 안에서 줄 번호 목록 지움(보관이 중간에 실패해 아래쪽에 옛 줄이 남아도, 이 잠금이 풀린 뒤 첫 저장이 전체를 다시 읽음)
  try {
    const cutoffMs = Date.now() - daysOld * 24 * 60 * 60 * 1000;

    // ★ 2026-09-28 신규(사장님 요청) — "완료된 지 오래됐다"는 것만으로는 보관
    //   대상으로 삼지 않음. 2차 검증(PackVerify)이 안 끝난 배치는 절대 여기서
    //   시트를 옮기지 않고(화면 숨김은 H열 HiddenFromList로 별도 처리),
    //   "완료 + 오래됨 + 2차 검증까지 완전히 끝난" 배치만 대상으로 삼음.
    //   _computeOpenBatches_와 동일한 방식으로 BatchCustomers를 미리 집계.
    const verifiedInfo = {}; // batchId -> { total, verified }
    try {
      const bc = bcustSheetSafe_();
      const bcLast = bc.getLastRow();
      if (bcLast >= 2) {
        const bcRows = _readRangeChunked_(bc, 2, bcLast - 1, 13, 'BatchCustomers(검증 집계)');
        bcRows.forEach(r2 => {
          const bid = String(r2[0] || '').trim();
          if (!bid) return;
          if (!verifiedInfo[bid]) verifiedInfo[bid] = { total: 0, verified: 0 };
          verifiedInfo[bid].total++;
          if (r2[12]) verifiedInfo[bid].verified++; // M열: PackVerified
        });
      }
    } catch (eVi) {
      Logger.log('⚠️ 검증 현황 집계 실패 — 안전하게 이번 실행은 아무 배치도 보관하지 않음: ' + String(eVi && eVi.message || eVi));
      return { ok: false, error: '검증 현황 집계 실패, 안전하게 중단함: ' + String(eVi && eVi.message || eVi) };
    }

    // 1) 옮길 대상 배치ID 목록 뽑기 — 완료 상태 + CompletedAt이 기준일보다 오래됨 + 2차 검증 완료
    const bSh = batchesSheet_();
    const bLast = bSh.getLastRow();
    if (bLast < 2) { Logger.log('Batches: 데이터 없음'); return { ok: true, archived: [] }; }
    const bRows = _sheetOpWithRetry_(() => bSh.getRange(2, 1, bLast - 1, 7).getValues(), 'Batches 읽기');
    const targetBatchIds = [];
    const keepBatchRows = [];
    bRows.forEach(r => {
      const status = String(r[2] || '');
      const completedAt = r[6];
      const isDate = Object.prototype.toString.call(completedAt) === '[object Date]' && !isNaN(completedAt);
      if (status === 'completed' && isDate && completedAt.getTime() < cutoffMs) {
        const bid = String(r[0]);
        const _cMs = completedAt.getTime();
        const _isPostVerifyLaunch = _cMs >= PACK_VERIFY_LAUNCH_MS;
        const _vi = verifiedInfo[bid];
        // 2차 검증 기능 자체가 없던 시절(post-launch 이전)에 완료된 배치, 또는
        // BatchCustomers 기록이 아예 없는 배치, 또는 전부 검증된 배치만 대상.
        const _fullyVerified = !_isPostVerifyLaunch || !_vi || _vi.total === 0 || _vi.verified >= _vi.total;
        if (_fullyVerified) {
          targetBatchIds.push(bid);
        } else {
          keepBatchRows.push(r); // 검증 미완료 — 이번엔 보관하지 않고 시트에 그대로 유지
        }
      } else {
        keepBatchRows.push(r);
      }
    });

    // ★ 2026-09-28 수정 — 예전에는 여기서 targetBatchIds가 0건이면 바로 종료했는데,
    //   그러면 "Batches 시트에서는 이미 지워졌지만 BatchCustomers 등 하위 시트에는
    //   아직 안 지워진 고아 데이터"(예: 이번에 실제로 발생한 타임아웃 중단 상황)가
    //   있어도 재실행 시 영원히 정리가 안 되는 문제가 있었음. 이제는 Batches에 새
    //   대상이 없어도, 하위 시트 정리(자가치유)는 항상 시도함 — 단, Batches 시트
    //   자체를 다시 읽고 쓰는 불필요한 재작업은 생략해서 헛수고를 줄임.
    if (targetBatchIds.length === 0) {
      Logger.log('Batches 시트 기준 신규 보관 대상은 없음 — 하위 시트 고아 데이터 정리만 진행');
    }

    // ★ 2026-09-28 수정 — Batches 시트를 기준으로 "현재도 살아있는 배치ID" 집합을
    //   먼저 확정해두고, 하위 시트(BatchCustomers 등)에서는 이 집합에 "없는"
    //   행을 전부 정리 대상으로 잡음. 이렇게 하면 예전에 타임아웃으로 도중에
    //   멈춘 적이 있어서 Batches 시트에서는 이미 지워졌는데 하위 시트에는 그대로
    //   남아있던 "고아 행(orphan)"까지 이번 실행에서 같이 자동으로 정리되고,
    //   재실행해도 항상 같은 결과로 수렴하는(자가치유) 안전한 방식이 됨.
    const activeBatchIdSet = {};
    keepBatchRows.forEach(r => { activeBatchIdSet[String(r[0])] = true; });
    // ★ 2026-10-05 긴급 수정 — 단독 오더(STANDALONE_ORDERS)는 Batches 시트에 행이 없는 "가상 배치"라서,
    //   위 규칙대로면 매일 새벽 이 정리 작업이 단독 오더 전부를 "고아 행"으로 오인해 Archive_ 시트로 옮겨버렸음
    //   (그 결과 하루 지나면 아직 끝나지 않은 단독 오더가 목록에서 사라짐). 항상 "살아있는 배치"로 취급.
    activeBatchIdSet[STANDALONE_BATCH_ID] = true;
    // ★ 단, "완료된" 단독 오더(2차 검증 PackVerified 끝남 + 등록 후 STANDALONE_ARCHIVE_DAYS일 지남)만 보관 대상으로 따로 뽑음.
    //   미완료 단독 오더는 며칠이 지나도 절대 옮기지 않음. 등록시각(CreatedAt)이 비어있는 옛 건은 완료만 되었으면 대상.
    const soCutoffMs = Date.now() - STANDALONE_ARCHIVE_DAYS * 24 * 60 * 60 * 1000;
    const standaloneDoneOld = {}; // invoice -> true
    // ★ 2026-10-27 신규 — 지금 BatchCustomers 에 "살아있는" 단독 오더 인보이스 집합. PackScanLog 의 단독 오더 기록 중
    //   BatchCustomers 에서 이미 보관돼 사라진 인보이스(=고아 기록)를 찾는 데만 쓰임(다른 시트 규칙은 그대로).
    //   집계가 한 번이라도 실패하면 standaloneLiveOk=false → 고아 판정을 아예 하지 않음(전부 고아로 오인하는 사고 방지).
    const standaloneLive = {};
    let standaloneLiveOk = false;
    try {
      const bcS = bcustSheetSafe_();
      const bcSLast = bcS.getLastRow();
      if (bcSLast >= 2) {
        const sRows = _readRangeChunked_(bcS, 2, bcSLast - 1, 14, 'BatchCustomers(단독 오더 완료 집계)');
        sRows.forEach(r3 => {
          if (String(r3[0]) !== STANDALONE_BATCH_ID) return;
          const inv3 = String(r3[1] || '').trim();
          if (inv3) standaloneLive[inv3] = true;
          if (!inv3 || !r3[12]) return; // M열 PackVerified가 아니면 미완료 → 절대 대상 아님
          const cr = r3[13];
          let createdMs = 0;
          if (Object.prototype.toString.call(cr) === '[object Date]' && !isNaN(cr)) createdMs = cr.getTime();
          else if (cr) { const t = new Date(String(cr).replace(' ', 'T')).getTime(); if (!isNaN(t)) createdMs = t; }
          if (!createdMs || createdMs < soCutoffMs) standaloneDoneOld[inv3] = true;
        });
      }
      standaloneLiveOk = true; // 여기까지 예외 없이 도달 = BatchCustomers 를 끝까지 정상 집계함(행이 0개여도 정상)
    } catch (eSo) {
      Logger.log('⚠️ 단독 오더 완료 집계 실패 — 이번 실행은 단독 오더를 건드리지 않음: ' + String(eSo && eSo.message || eSo));
    }
    const SO_INV_IDX = {}; // 시트별 인보이스 열 위치(0부터) — 단독 오더 행을 인보이스로 판정하기 위함
    SO_INV_IDX[BCUST_SHEET] = 1; SO_INV_IDX[BITEMS_SHEET] = 1; SO_INV_IDX[SCANLOG_SHEET] = 8; SO_INV_IDX[ISSUELOG_SHEET] = 7; SO_INV_IDX[PACKSCAN_SHEET] = 6; // ★ 2026-10-27 PackScanLog(Invoice=G열)

    // 2) 시트 6개 각각에 대해: 대상 배치 행은 Archive_ 시트로 복사 후 메인에서 제거
    const sheetsToArchive = [
      { name: BATCHES_SHEET,  get: batchesSheet_,  headers: ['BatchId','Date','Status','TotalSku','TotalQty','CreatedAt','CompletedAt'] },
      { name: BCUST_SHEET,    get: bcustSheet_,     headers: ['BatchId','Invoice','Customer','ShipDate','ShipVia','TotalQty','TotalSku','SlotNum','SlotSize','Cleared','MovedToPacking','TakenOut'] }, // ★ 2026-08-04: TakenOut 추가
      { name: BITEMS_SHEET,   get: bitemsSheet_,    headers: ['BatchId','Invoice','SKU','Name','Barcode','ReqQty','Rack'] },
      { name: SCANLOG_SHEET,  get: scanlogSheet_,   headers: ['BatchId','ScanId','Timestamp','Worker','Barcode','SKU','Slot','Customer','Invoice','Result','Status','Qty'] },
      { name: PICKTIME_SHEET, get: picktimeSheet_,  headers: ['BatchId','Worker','PageRange','PickStart','PickEnd','DurationMinutes'] },
      { name: ISSUELOG_SHEET, get: issuelogSheet_,  headers: ['BatchId','IssueId','Timestamp','Worker','Barcode','SKU','Name','Invoice','Customer','Reason','Qty','Note','Status'] },
      // ★ 2026-10-28 — PackScanLog 는 4만 행이라 이 일괄(통째 읽기/쓰기) 방식이 'Spreadsheets timed out' 으로 실패함(새벽 2:16 실행 로그로 확인).
      //   아래 compactPackScanLog_ (작은 구간 단위·이어서 처리) 가 따로 담당함.
    ];

    const summary = [];
    const failedSheets = [];
    sheetsToArchive.forEach(({ name, get, headers }) => {
      try {
        // ★ 2026-09-28 신규 — Batches 시트는 위에서 이미 새 대상이 없다고 확인됐다면
        //   (targetBatchIds 0건) activeBatchIdSet과 내용이 100% 동일하므로, 굳이
        //   다시 읽고/지우고/쓰는 불필요한 재작업(및 그로 인한 타임아웃 위험)을
        //   피하기 위해 건너뜀. 하위 시트들(BatchCustomers 등)은 고아 데이터가
        //   있을 수 있으므로 targetBatchIds가 0건이어도 항상 검사함.
        if (name === BATCHES_SHEET && targetBatchIds.length === 0) {
          summary.push(name + ': 변경 없음(이미 정리됨)');
          return;
        }
        const sh = get();
        const last = sh.getLastRow();
        const lastCol = sh.getLastColumn();
        if (last < 2) { summary.push(name + ': 데이터 없음'); return; }
        const totalRows = last - 1;

        // ★ 2026-09-28 수정 — 실제 실행에서 BatchItems/ScanLog/PickTiming/IssueLog가
        //   한 번의 통짜 읽기로는 재시도 3번까지도 계속 타임아웃났다(로그로 확인).
        //   시트가 너무 커서 단일 호출 자체가 무리인 것으로 보고, 이제 청크 단위로
        //   나눠서 읽는다 — 청크 하나가 실패해도 그 청크만 재시도되므로 훨씬 안전함.
        const allRows = _readRangeChunked_(sh, 2, totalRows, lastCol, name);
        const _isArch = function (r) {
          const bid0 = String(r[0]);
          if (bid0 === STANDALONE_BATCH_ID) {
            const ix = SO_INV_IDX[name];
            if (ix === undefined) return false;
            const invS = String(r[ix] || '').trim();
            if (standaloneDoneOld[invS]) return true;
            // ★ 2026-10-27 — PackScanLog 한정: 이미 BatchCustomers 에서 보관돼 사라진 단독 오더의 고아 스캔 기록도 정리(이전엔 이 시트가
            //   보관 대상이 아니라 완료된 단독 오더 기록 2만6천 행이 그대로 쌓여 있었음). 살아있는(미완료 포함) 오더는 절대 이동 안 함.
            if (name === PACKSCAN_SHEET && standaloneLiveOk && invS && !standaloneLive[invS]) return true;
            return false;
          }
          return !activeBatchIdSet[bid0];
        };
        const toArchive = allRows.filter(r => _isArch(r));
        const toKeep = allRows.filter(r => !_isArch(r));

        // 보관 시트에 먼저 씀(메인 시트는 아직 전혀 건드리지 않으므로, 여기서
        // 중간에 실패해도 메인 데이터는 100% 안전함).
        if (toArchive.length > 0) {
          const archiveSh = (typeof arcEnsureSheet_ === 'function' ? arcEnsureSheet_(ARCHIVE_PREFIX + name, headers) : _arcMainOrThrow_(null, ARCHIVE_PREFIX + name, headers)); // ★ v35 — 보관용 파일 전환 시 그쪽에(꺼져 있으면 예전과 같음, ArchiveStore.gs)
          _writeRowsChunked_(archiveSh, archiveSh.getLastRow() + 1, toArchive, lastCol, name + ' 보관 시트');
        }

        // ★ 2026-09-28 수정(안전 순서 변경) — 예전엔 "먼저 통째로 비우고 → 유지할
        //   행을 다시 씀" 순서였는데, 그 사이에 실패하면 유지해야 할 데이터까지
        //   빈 채로 남는 위험한 구간이 있었음. 이제는 순서를 바꿔서: 유지할 행을
        //   맨 위(2행부터)에 먼저 겹쳐씀(덮어쓰기 실패해도 원본이 그 자리에 그대로
        //   있으므로 안전) → 그 다음 남은 꼬리 부분(유지 행 개수를 넘어선 나머지,
        //   즉 이미 위로 옮겨졌거나 보관된 옛 행들의 잔재)만 비움. 이렇게 하면
        //   어느 단계에서 실패하더라도 "유지해야 할 데이터가 사라지는" 경우는
        //   생기지 않고, 최악의 경우에도 잠깐 중복 행이 꼬리에 남는 정도(다음 재실행 시
        //   자동으로 정리됨)에 그침.
        if (toKeep.length > 0) {
          _writeRowsChunked_(sh, 2, toKeep, lastCol, name + ' 유지 행 재기록');
        }
        const tailStart = 2 + toKeep.length;
        const tailCount = totalRows - toKeep.length; // = toArchive.length
        if (tailCount > 0) {
          _clearRangeChunked_(sh, tailStart, tailCount, lastCol, name + ' 꼬리');
        }

        summary.push(name + ': ' + toArchive.length + '행 보관 이동, ' + toKeep.length + '행 유지');
        Logger.log(name + ': ' + toArchive.length + '행 보관 이동, ' + toKeep.length + '행 유지');
      } catch (eSheet) {
        // ★ 2026-09-28 신규 — 시트 하나가 재시도까지 다 실패해도 전체를 중단하지
        //   않고 다음 시트는 계속 진행함(예전엔 여기서 예외가 통째로 함수를 빠져나가
        //   나머지 시트들이 아예 손도 못 대는 문제가 있었음). 실패한 시트는
        //   failedSheets에 기록해서 결과에 남기고, 다음 archiveOldBatches 재실행 때
        //   activeBatchIdSet 기준으로 자동으로 다시 정리됨.
        const msg = name + ': 실패 — ' + String(eSheet && eSheet.message || eSheet);
        summary.push(msg);
        failedSheets.push(name);
        Logger.log('❌ ' + msg);
      }
    });

    Logger.log('✅ 보관 완료 — 배치 ' + targetBatchIds.length + '개 (' + targetBatchIds.join(', ') + ')' +
      (failedSheets.length ? (' / ⚠️ 실패한 시트: ' + failedSheets.join(', ') + ' — 잠시 후 archiveOldBatches를 한 번 더 실행하면 자동으로 이어서 정리됨') : ''));
    return { ok: failedSheets.length === 0, archived: targetBatchIds, summary: summary, failedSheets: failedSheets };
  } catch (e) {
    Logger.log('❌ archiveOldBatches 오류: ' + String(e && e.message || e));
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    try { _slGate.release(); } catch (eG) { /* 무시 */ }
    lock.releaseLock();
  }
}

/* ★ 2026-10-05 신규 — 일회성 복구 함수: 새벽 보관 작업이 잘못 Archive_ 시트로 옮겨버린 "단독 오더(STANDALONE_ORDERS)"를
 * 되돌림. 사용법: Apps Script 에디터에서 함수 목록 restoreStandaloneFromArchive 선택 → ▶ 실행 → 실행 로그 확인.
 * - 아직 끝나지 않은 것(2차 검증 PackVerified가 아닌 것)만 복구. 이미 현재 BatchCustomers에 있는 인보이스는 건너뜀(중복 방지).
 * - Archive_ 시트의 원본은 지우지 않고 그대로 둠(복사만) — 여러 번 실행해도 안전함.
 * - 대상 시트: BatchCustomers / BatchItems / ScanLog / IssueLog (인보이스 기준으로 같이 복구). */
// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 restoreStandaloneFromArchive_bsCore_
function restoreStandaloneFromArchive() { return _bsWA_(null, function () { return restoreStandaloneFromArchive_bsCore_(); }, [STANDALONE_BATCH_ID]); }
function restoreStandaloneFromArchive_bsCore_() {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(20000);
  const _slGate = (typeof ssSheetWriteGate_ === 'function' ? ssSheetWriteGate_(10000) : { ok: true, release: function () {} }); // ★ v56(11-20) — ScanLog·PackScanLog 줄을 붙이거나 지우거나 옮기므로 시트 동기화 게이트도 쥠(ScanStore v9g — 동기화가 문서 잠금 대신 이 게이트만 쥠)
  if (!_slGate.ok) { lock.releaseLock(); return { ok: false, error: '시트 동기화가 진행 중 — 1분 뒤 다시 실행해 주세요(아무것도 안 바뀜)' }; }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const out = [];
    // 1) BatchCustomers: 복구 대상 인보이스 결정
    const arcBc = (typeof arcSheet_ === 'function' ? arcSheet_(ARCHIVE_PREFIX + BCUST_SHEET) : _arcMainOrThrow_(ss, ARCHIVE_PREFIX + BCUST_SHEET)); // ★ v35
    if (!arcBc || arcBc.getLastRow() < 2) { Logger.log('Archive_BatchCustomers 데이터 없음 — 복구할 것이 없습니다'); return { ok: true, restored: 0 }; }
    const bc = bcustSheetSafe_();
    const bcLast = bc.getLastRow();
    const have = {};
    if (bcLast >= 2) bc.getRange(2, 1, bcLast - 1, 2).getValues().forEach(r => { if (String(r[0]) === STANDALONE_BATCH_ID) have[String(r[1])] = true; });
    const arcRows = arcBc.getRange(2, 1, arcBc.getLastRow() - 1, arcBc.getLastColumn()).getValues();
    const bcCols = bc.getLastColumn();
    const pick = {};           // invoice -> true (복구 대상)
    const pickSku = {};        // ★ v51 — invoice -> 보관본 TotalSku
    const bcRestore = [];
    arcRows.forEach(r => {
      if (String(r[0]) !== STANDALONE_BATCH_ID) return;
      const inv = String(r[1] || '').trim();
      if (!inv || have[inv] || pick[inv]) return;
      if (r[12]) return; // M열 PackVerified — 이미 끝난 오더는 복구 안 함
      pick[inv] = true;
      pickSku[inv] = Number(r[6]) || 0; // ★ v51 — 보관본 품목이 두 벌이면 한 벌만 복구하려고(아래)
      const row = r.slice(0, bcCols); while (row.length < bcCols) row.push('');
      bcRestore.push(row);
    });
    if (bcRestore.length) bc.getRange(bc.getLastRow() + 1, 1, bcRestore.length, bcCols).setValues(bcRestore);
    out.push('BatchCustomers: ' + bcRestore.length + '건 복구');

    // 2) 나머지 시트: 위 인보이스에 해당하는 행만 복구 (인보이스 열 위치가 시트마다 다름)
    [ { name: BITEMS_SHEET, get: bitemsSheet_, invIdx: 1 },
      { name: SCANLOG_SHEET, get: scanlogSheet_, invIdx: 8 },
      { name: ISSUELOG_SHEET, get: issuelogSheet_, invIdx: 7 } ].forEach(cfg => {
      try {
        const arc = (typeof arcSheet_ === 'function' ? arcSheet_(ARCHIVE_PREFIX + cfg.name) : _arcMainOrThrow_(ss, ARCHIVE_PREFIX + cfg.name)); // ★ v35
        if (!arc || arc.getLastRow() < 2) { out.push(cfg.name + ': 보관 데이터 없음'); return; }
        const main = cfg.get();
        const cols = main.getLastColumn();
        const rows = arc.getRange(2, 1, arc.getLastRow() - 1, arc.getLastColumn()).getValues();
        // ★ 2026-11-18 v51(재발 방지) — 이미 있는 것을 한 번 더 붙이지 않음(예전엔 그대로 다시 붙여서
        //   품목이 '두 번 등록'되고 필요수량이 2배가 됨 — IN00480096 등. 테스트로 재현 확인).
        //   · 품목(BatchItems): 그 인보이스 품목이 이미 하나라도 있으면 그 인보이스는 통째로 건너뜀(품목 목록은 한 벌만 있어야 함)
        //   · 스캔·이슈 기록: 이미 있는 줄과 글자 그대로 같은 줄만 건너뜀(일부만 남아 있는 경우에도 빠진 기록은 복구)
        // 스캔·이슈 기록은 B열 고유번호(ScanId·IssueId)로 같은 기록인지 판단(숫자·글자 형식 차이에 영향 없음). 번호가 비어 있으면 줄 전체로.
        const _rowKey = row => { const id = String(row[1] == null ? '' : row[1]).trim(); return id ? 'ID:' + id : JSON.stringify(row.map(x => x instanceof Date ? 'D' + x.getTime() : x)); };
        const _isItems = (cfg.name === BITEMS_SHEET);
        const mainHas = {}, seenRow = {};
        const mLast = main.getLastRow();
        if (mLast >= 2) main.getRange(2, 1, mLast - 1, cols).getValues().forEach(r => {
          if (String(r[0]) !== STANDALONE_BATCH_ID) return;
          const _i0 = String(r[cfg.invIdx] || '').trim();
          if (!pick[_i0]) return;
          mainHas[_i0] = true;
          if (!_isItems) seenRow[_rowKey(r.slice(0, cols))] = true;
        });
        let skippedHave = 0, skippedDup = 0;
        const add = [];
        rows.forEach(r => {
          if (String(r[0]) !== STANDALONE_BATCH_ID) return;
          const _inv = String(r[cfg.invIdx] || '').trim();
          if (!pick[_inv]) return;
          if (_isItems && mainHas[_inv]) { skippedHave++; return; }
          const row = r.slice(0, cols); while (row.length < cols) row.push('');
          if (!_isItems) { // 스캔·이슈 기록만 같은 줄 건너뜀(품목은 진짜 주문에 같은 줄이 두 번 있을 수 있어 그대로 둠)
            const _k = _rowKey(row);
            if (seenRow[_k]) { skippedDup++; return; }
            seenRow[_k] = true;
          }
          add.push(row);
        });
        if (skippedHave || skippedDup) out.push(cfg.name + ': 이미 있는 인보이스 품목 ' + skippedHave + '행 · 이미 있는(같은) 줄 ' + skippedDup + '행 건너뜀');
        // ★ v51 — 보관본 안에 한 인보이스 품목이 정확히 두 벌(줄 수 = 보관된 TotalSku×2, 같은 줄끼리 모두 짝수)이면 앞쪽 한 벌만 복구
        //   (보관이 중간에 실패해 같은 줄이 보관본에 두 번 들어간 경우 — 예전 '두 번 등록'의 원인 후보)
        let halved = 0;
        if (_isItems && add.length) {
          const byInv = {};
          add.forEach((row, k) => { const iv = String(row[cfg.invIdx] || '').trim(); (byInv[iv] = byInv[iv] || []).push(k); });
          const drop = {};
          Object.keys(byInv).forEach(iv => {
            const ks = byInv[iv];
            if (!pickSku[iv] || ks.length !== pickSku[iv] * 2) return;
            const grp = {};
            ks.forEach(k => { const r0 = add[k]; const key = JSON.stringify([String(r0[2]), String(r0[3]), normBarcode_(r0[4]), String(r0[5]), String(r0[6])]); (grp[key] = grp[key] || []).push(k); });
            if (!Object.keys(grp).every(g => grp[g].length % 2 === 0)) return;
            Object.keys(grp).forEach(g => grp[g].slice(grp[g].length / 2).forEach(k => { drop[k] = true; halved++; }));
          });
          if (halved) for (let k = add.length - 1; k >= 0; k--) if (drop[k]) add.splice(k, 1);
        }
        if (halved) out.push(cfg.name + ': 보관본에 두 벌 있던 품목 ' + halved + '행은 한 벌만 복구');
        if (add.length) {
          const _st = main.getLastRow() + 1;
          if (_isItems) main.getRange(_st, 5, add.length, 1).setNumberFormat('@'); // 바코드 텍스트 고정(앞자리 0·긴 번호 보존 — 등록 때와 같게)
          main.getRange(_st, 1, add.length, cols).setValues(add);
        }
        out.push(cfg.name + ': ' + add.length + '행 복구');
      } catch (eS) { out.push(cfg.name + ': 실패 — ' + String(eS && eS.message || eS)); }
    });
    try { bumpVersionKeepRowIdx_(); } catch (eB) {}
    // ★ v24 — 복구한 인보이스는 캐시를 비우고, Firestore 방식이면 문서를 시트 기준으로 다시 만들게 표시
    Object.keys(pick).forEach(inv => {
      try { clearInvoiceCache_(STANDALONE_BATCH_ID, inv); } catch (eC) { /* 무시 */ }
      try { if (typeof ssForgetInvoice_ === 'function' && ssAnyFs_()) ssForgetInvoice_(STANDALONE_BATCH_ID, inv); } catch (eS) { /* 무시 */ }
    });
    Logger.log('✅ 단독 오더 복구 완료 — ' + out.join(' / '));
    return { ok: true, restored: bcRestore.length, summary: out };
  } catch (e) {
    Logger.log('❌ restoreStandaloneFromArchive 오류: ' + String(e && e.message || e));
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    try { _slGate.release(); } catch (eG) { /* 무시 */ }
    lock.releaseLock();
  }
}

/* ===================== 단독 오더 품목 '두 번 등록' 점검·정리 (★ 2026-11-18 v51 신규) =====================
 * [문제] 일부 단독 오더(예: IN00480096)의 품목이 BatchItems 에 똑같이 두 번 들어가 있어 필요수량이 2배로 보임
 *   (1차 검수를 다 해도 모든 줄이 정확히 절반에서 멈춤). 예전 '보관 복구'가 이미 있는 줄을 한 번 더 붙인 것으로 보임(위 복구 함수에서 재발 방지).
 * [판정 — 아래 4가지가 모두 맞을 때만 '두 번 등록'으로 봄]
 *   ① 그 인보이스의 품목 줄(SKU·이름·바코드·수량·랙 5칸이 같은 줄끼리 묶음 — 바코드는 앞자리 0·형식 차이 무시)이 모두 짝수 개
 *   ② 줄 수의 절반 = BatchCustomers 의 TotalSku   ③ 수량 합의 절반 = BatchCustomers 의 TotalQty   ④ BatchCustomers 에 그 단독 오더가 1줄 있음
 * [정리] 같은 줄끼리 중 '뒤쪽 절반'(아래쪽 행)만 지움. 지우기 전에 그 줄들을 'Backup_StandaloneDupItems' 시트에 그대로 복사(원래 행 번호 포함) — 되돌릴 수 있음.
 *   스캔 기록(ScanLog·PackScanLog·Firestore)은 전혀 건드리지 않음. 필요수량만 원래대로 돌아옴.
 * 사용: 편집기에서 checkStandaloneDuplicates ▶ Run(읽기만) → 목록 확인 → fixStandaloneDuplicateItems ▶ Run(정리) */
function _sdupAnalyze_() {
  const bc = bcustSheetSafe_();
  const bcLast = bc.getLastRow();
  const bcInfo = {}, bcCount = {};
  if (bcLast >= 2) bc.getRange(2, 1, bcLast - 1, 13).getValues().forEach(r => {
    if (String(r[0]) !== STANDALONE_BATCH_ID) return;
    const inv = String(r[1] || '').trim();
    bcCount[inv] = (bcCount[inv] || 0) + 1;
    bcInfo[inv] = { qty: Number(r[5]) || 0, sku: Number(r[6]) || 0, customer: String(r[2] || ''),
      moved: String(r[10] == null ? '' : r[10]).trim() !== '', verified: String(r[12] == null ? '' : r[12]).trim() !== '' };
  });
  const bi = bitemsSheet_();
  const last = bi.getLastRow();
  const rows = last >= 2 ? bi.getRange(2, 1, last - 1, 7).getValues() : [];
  const by = {};
  rows.forEach((r, i) => {
    if (String(r[0]) !== STANDALONE_BATCH_ID) return;
    const inv = String(r[1] || '').trim();
    const key = JSON.stringify([String(r[2]), String(r[3]), normBarcode_(r[4]), String(r[5]), String(r[6])]); // 바코드는 숫자·글자 형식 차이 무시
    (by[inv] = by[inv] || []).push({ row: i + 2, key: key, qty: Number(r[5]) || 0, vals: r });
  });
  const found = [];
  Object.keys(by).forEach(inv => {
    const list = by[inv];
    const groups = {};
    list.forEach(x => { (groups[x.key] = groups[x.key] || []).push(x); });
    const allEven = Object.keys(groups).every(k => groups[k].length % 2 === 0);
    if (!allEven || list.length < 2) return;
    const info = bcInfo[inv];
    const total = list.reduce((a, x) => a + x.qty, 0);
    const ok = !!info && bcCount[inv] === 1 && list.length / 2 === info.sku && total / 2 === info.qty;
    const del = [];
    Object.keys(groups).forEach(k => { const g = groups[k].slice().sort((a, b) => a.row - b.row); g.slice(g.length / 2).forEach(x => del.push(x)); });
    del.sort((a, b) => a.row - b.row);
    found.push({ invoice: inv, ok: ok, rows: list.length, delRows: del, total: total, info: info || null, bcCount: bcCount[inv] || 0 });
  });
  found.sort((a, b) => a.invoice < b.invoice ? -1 : 1);
  return found;
}

function checkStandaloneDuplicates() {
  const found = _sdupAnalyze_();
  const lines = ['=== 단독 오더 품목 "두 번 등록" 점검(읽기만 — 바꾸는 것 없음) ==='];
  if (!found.length) lines.push('두 번 등록된 단독 오더 없음 ✅');
  found.forEach(f => {
    const i = f.info;
    lines.push((f.ok ? '🔧 정리 대상  ' : '⚠ 확인 필요(자동 정리 안 함)  ') + f.invoice + (i ? ' · ' + i.customer : '') +
      ' — 품목 줄 ' + f.rows + '개(지울 줄 ' + f.delRows.length + '개: ' + _sdupRanges_(f.delRows) + ')' +
      ' · 수량 합 ' + f.total + ' → ' + (f.total / 2) +
      (i ? ' · 오더 정보 TotalSku ' + i.sku + ' / TotalQty ' + i.qty + (i.verified ? ' · 2차 검증 끝남' : '') : ' · 오더 정보 없음') +
      (f.bcCount > 1 ? ' · 오더 정보 줄이 ' + f.bcCount + '개' : ''));
  });
  lines.push('정리하려면: fixStandaloneDuplicateItems ▶ Run (🔧 표시만 정리 · 지우는 줄은 Backup_StandaloneDupItems 시트에 먼저 복사)');
  Logger.log(lines.join('\n'));
  return lines.join('\n');
}

function _sdupRanges_(del) {
  const out = []; let s = null, p = null;
  del.forEach(x => { if (s === null) { s = p = x.row; } else if (x.row === p + 1) { p = x.row; } else { out.push(s === p ? String(s) : s + '~' + p); s = p = x.row; } });
  if (s !== null) out.push(s === p ? String(s) : s + '~' + p);
  return out.join(', ') + '행';
}

function fixStandaloneDuplicateItems() {
  return _bsWA_(['bi'], function () { return fixStandaloneDuplicateItems_core_(); }, [STANDALONE_BATCH_ID]);
}
function fixStandaloneDuplicateItems_core_() {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(30000);
  const fixed = [];
  let found = [];
  const deletedRows = []; // 실제로 지운 원래 행 번호(중간 실패 시 기록용)
  try {
    found = _sdupAnalyze_().filter(f => f.ok); // 잠금 안에서 다시 판정(그 사이 바뀐 것 반영)
    if (!found.length) { Logger.log('정리할 단독 오더 없음 ✅'); return { ok: true, fixed: [] }; }
    const bi = bitemsSheet_();
    // 1) 지울 줄을 먼저 백업 시트에 복사
    const bk = ensureBatchSheet_('Backup_StandaloneDupItems', ['BackedUpAt', 'OriginalRow', 'BatchId', 'Invoice', 'SKU', 'Name', 'Barcode', 'ReqQty', 'Rack']);
    const now = batchNow_();
    const bkRows = [];
    found.forEach(f => f.delRows.forEach(x => { const v = x.vals.slice(0, 7); while (v.length < 7) v.push(''); bkRows.push([now, x.row].concat(v)); }));
    const bkStart = bk.getLastRow() + 1;
    bk.getRange(bkStart, 7, bkRows.length, 1).setNumberFormat('@'); // 바코드 텍스트 유지
    bk.getRange(bkStart, 1, bkRows.length, 9).setValues(bkRows);
    SpreadsheetApp.flush(); // 백업이 확실히 저장된 뒤에만 지움
    // 2) 아래쪽 행부터 지움(위쪽 행 번호가 밀리지 않게) — 붙어 있는 줄은 한 번에
    const all = [];
    found.forEach(f => f.delRows.forEach(x => all.push(x.row)));
    all.sort((a, b) => b - a);
    let i = 0;
    while (i < all.length) {
      let j = i;
      while (j + 1 < all.length && all[j + 1] === all[j] - 1) j++;
      const top = all[j], cnt = j - i + 1;
      bi.deleteRows(top, cnt);
      for (let q = 0; q < cnt; q++) deletedRows.push(top + q);
      i = j + 1;
    }
    found.forEach(f => fixed.push(f.invoice + '(' + f.delRows.length + '줄)'));
    const msg = '✅ 단독 오더 품목 중복 정리 완료 — ' + fixed.join(', ') + ' · 지운 줄은 Backup_StandaloneDupItems 시트 ' + bkStart + '행부터 복사돼 있음';
    try { PropertiesService.getScriptProperties().setProperty('standaloneDupFixLog', (now + ' ' + msg).slice(0, 8000)); } catch (eP) { /* 무시 */ }
    Logger.log(msg);
    return { ok: true, fixed: fixed, backupFromRow: bkStart };
  } catch (e) {
    const _m = '❌ 정리 실패: ' + String(e && e.message || e) + ' · 이미 지운 원래 행: ' + (deletedRows.length ? deletedRows.sort((a, b) => a - b).join(',') : '없음') +
      ' (지운 줄은 모두 Backup_StandaloneDupItems 시트에 복사돼 있음 — 다시 실행하기 전에 알려 주세요)';
    try { PropertiesService.getScriptProperties().setProperty('standaloneDupFixLog', (batchNow_() + ' ' + _m).slice(0, 8000)); } catch (eP) { /* 무시 */ }
    Logger.log(_m);
    return { ok: false, error: String(e && e.message || e), deletedRows: deletedRows };
  } finally {
    // 3) 성공·실패 모두 — 하나라도 지웠으면 캐시·사본·Firestore 필요수량 다시 읽기 표시(스캔 기록은 그대로)
    if (deletedRows.length) {
      try { if (typeof bsDirtyAll_ === 'function') bsDirtyAll_('bi'); } catch (eBs) { /* 무시 — _bsWA_ 에서도 표시 */ }
      found.forEach(f => { try { clearInvoiceCache_(STANDALONE_BATCH_ID, f.invoice); } catch (eC) { /* 무시 */ } });
      try { bumpVersionKeepRowIdx_(); } catch (eV) { /* 무시 */ }
    }
    lock.releaseLock();
  }
}

/* ===================== 단독 오더 1차 검수(Step 04) 스캔 전체 취소 (★ 2026-11-18 v52 신규, 현장 요청) =====================
 * 화면의 스캔 기록 'Undo'를 그 인보이스의 1차 검수 스캔 전부에 한 번에 하는 것과 같음(지우지 않고 '취소(undone)' 표시 — 기록은 남음).
 *   · 2차 검증(Step 05) 스캔은 건드리지 않음(문서가 따로 — round 2).  · 이슈 기록·품목 목록도 그대로.
 *   · 1차 검수 완료(패킹존 이동)를 이미 눌렀거나 2차 검증이 끝난 오더는 거절(그 표시를 먼저 되돌려야 함).
 * 사용: 아래 RESET_R1_INVOICE_ 에 인보이스를 적고 저장 → 함수 선택 칸에서 resetStandaloneRound1Scans ▶ Run → Execution log 확인. */
var RESET_R1_INVOICE_ = 'IN00480096';
function resetStandaloneRound1Scans() { return resetStandaloneRound1_(RESET_R1_INVOICE_); }
function resetStandaloneRound1_(invoiceIn) {
  const invoice = String(invoiceIn || '').trim();
  const say = function (m) { Logger.log(m); try { PropertiesService.getScriptProperties().setProperty('standaloneR1ResetLog', (batchNow_() + ' ' + m).slice(0, 4000)); } catch (e) { /* 무시 */ } return m; };
  if (!invoice) return { ok: false, error: say('❌ 인보이스가 비어 있음 — RESET_R1_INVOICE_ 값을 확인하세요') };
  // 1) 오더 정보 확인 — 단독 오더인지, 1차 완료·2차 검증 전인지
  const bc = bcustSheetSafe_();
  const bcLast = bc.getLastRow();
  let found = null;
  if (bcLast >= 2) bc.getRange(2, 1, bcLast - 1, 13).getValues().forEach(function (r) {
    if (String(r[0]) === STANDALONE_BATCH_ID && String(r[1] || '').trim() === invoice) found = r;
  });
  if (!found) return { ok: false, error: say('❌ ' + invoice + ' — 단독 오더 목록(BatchCustomers)에 없음. 인보이스 번호를 확인하세요') };
  const filled = function (v) { return String(v == null ? '' : v).trim() !== ''; };
  if (filled(found[12])) return { ok: false, error: say('❌ ' + invoice + ' — 이미 2차 검증 완료된 오더라 취소하지 않음') };
  if (filled(found[10])) return { ok: false, error: say('❌ ' + invoice + ' — 이미 "1차 검수 완료 · 패킹존 이동"이 눌린 오더라 취소하지 않음(그 표시를 먼저 되돌려야 함 — 알려 주세요)') };
  // 2) Firestore 방식(지금 운영 중)일 때만 — 시트 방식이면 1차·2차 기록 구분 위험이 있어 하지 않음
  if (!(typeof ssIsFs_ === 'function' && ssIsFs_(1))) return { ok: false, error: say('❌ 지금 1차 검수가 Firestore 방식이 아님 — 자동 취소하지 않음(알려 주세요)') };
  const res = ssTxn_(STANDALONE_BATCH_ID, invoice, 1, function (st) {
    let n = 0, qty = 0;
    st.rows.forEach(function (row) {
      if (String(row[8]) === 'undone') return;
      row[8] = 'undone';
      ssTouch_(row); // 1분 동기화 때 PackScanLog 시트에도 '취소'로 반영(화면 Undo 와 같은 방식)
      n++; if (String(row[7]) === 'pass') qty += Number(row[9]) || 0;
    });
    return { res: { ok: true, undone: n, qty: qty }, changed: n > 0 };
  });
  if (!res || !res.ok) return { ok: false, error: say('❌ ' + invoice + ' — 취소 실패: ' + (res && (res.error + (res.detail ? ' / ' + res.detail : '')) || '알 수 없음') + ' — 1분 뒤 다시 실행해 주세요') };
  try { ssPackBump_(); } catch (eB) { /* 무시 */ }
  try { invalidatePackScanCache_(STANDALONE_BATCH_ID); } catch (eC) { /* 무시 */ }
  const msg = res.undone
    ? '✅ ' + invoice + ' 1차 검수 스캔 ' + res.undone + '건(수량 ' + res.qty + ') 모두 취소 — 화면은 0부터 다시 시작(기록은 "취소"로 남음 · 2차 검증 기록은 그대로)'
    : 'ℹ ' + invoice + ' — 취소할 1차 검수 스캔이 없음(이미 0)';
  say(msg);
  return { ok: true, undone: res.undone, qty: res.qty };
}

/* ★ 2026-11-18 v53 — batch.html Step 04 "↺ 처음부터 다시 (관리자)" 버튼에서 부르는 서버 함수(op=resetStandaloneRound1).
 *   ① 로그인 확인(validateSession_) ② 관리자 확인(_bulkAdminOk_ — sales Bulk Update 와 같은 기준, BULK_ADMINS)
 *   ③ 확인 번호(인보이스 끝 4자리) 확인 ④ resetStandaloneRound1_ 그대로(1차 완료·2차 완료 오더 거절 등 같은 안전장치) ⑤ BulkLog 시트에 기록 */
function resetStandaloneRound1Web(data) {
  const info = (typeof validateSession_ === 'function') ? validateSession_(data && data.token) : null;
  if (!info) return { ok: false, error: '로그인이 만료되었습니다 — 다시 로그인해 주세요' };
  if (!(typeof _bulkAdminOk_ === 'function' && _bulkAdminOk_(info))) return { ok: false, error: '관리자만 사용할 수 있습니다' };
  const inv = String((data && data.invoice) || '').trim();
  if (!inv) return { ok: false, error: '인보이스가 비어 있습니다' };
  if (String((data && data.confirm) || '').trim() !== inv.slice(-4)) return { ok: false, error: '확인 번호(인보이스 끝 4자리)가 맞지 않습니다' };
  const by = String(info.name || info.id || '');
  let r;
  try { r = resetStandaloneRound1_(inv); } catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
  try {
    if (typeof _bulkLog_ === 'function') _bulkLog_([batchNow_(), by, inv, 'Step04 1차 검수 처음부터 다시', '', '', '',
      r && r.ok ? ('취소 ' + (r.undone || 0) + '건 · 수량 ' + (r.qty || 0)) : ('실패: ' + (r && r.error || ''))]);
  } catch (eL) { /* 기록 실패는 결과에 영향 없음 */ }
  return r;
}

/* ★ 2026-11-18 v54 — batch.html Step 04 "⚡ 전체 일괄 처리 (관리자)" (op=bulkFillStandaloneRound1)
 *   단독 오더 1차 검수의 '남은 수량'을 스캔 없이 모두 검수됨(pass)으로 기록 — 이미 스캔한 수량·이슈 차감은 그대로 두고 남은 것만.
 *   실제 기록은 Step 05 'Manager Force Confirm' 이 쓰는 forceCompletePackScan 을 1차(round 1)로 그대로 사용(Firestore·시트 방식 모두).
 *   ① 로그인 ② 관리자(_bulkAdminOk_) ③ 확인 번호(끝 4자리) ④ 단독 오더 · 1차 완료(K)·2차 완료(M) 전인지 ⑤ 처리자 '관리자 이름 (일괄)' ⑥ BulkLog 기록
 *   '1차 검수 완료 · 패킹존 이동' 표시는 여기서 하지 않음(화면이 결과를 다시 확인한 뒤 기존 완료 버튼 경로로 처리). */
function bulkFillStandaloneRound1Web(data) {
  const info = (typeof validateSession_ === 'function') ? validateSession_(data && data.token) : null;
  if (!info) return { ok: false, error: '로그인이 만료되었습니다 — 다시 로그인해 주세요' };
  if (!(typeof _bulkAdminOk_ === 'function' && _bulkAdminOk_(info))) return { ok: false, error: '관리자만 사용할 수 있습니다' };
  const inv = String((data && data.invoice) || '').trim();
  if (!inv) return { ok: false, error: '인보이스가 비어 있습니다' };
  if (String((data && data.confirm) || '').trim() !== inv.slice(-4)) return { ok: false, error: '확인 번호(인보이스 끝 4자리)가 맞지 않습니다' };
  const by = String(info.name || info.id || '관리자');
  let r;
  try {
    const bc = bcustSheetSafe_();
    const bcLast = bc.getLastRow();
    let found = null;
    if (bcLast >= 2) bc.getRange(2, 1, bcLast - 1, 13).getValues().forEach(function (row) {
      if (String(row[0]) === STANDALONE_BATCH_ID && String(row[1] || '').trim() === inv) found = row;
    });
    const filled = function (v) { return String(v == null ? '' : v).trim() !== ''; };
    if (!found) r = { ok: false, error: inv + ' — 단독 오더 목록에 없습니다' };
    else if (filled(found[12])) r = { ok: false, error: inv + ' — 이미 2차 검증 완료된 오더입니다' };
    else if (filled(found[10])) r = { ok: false, error: inv + ' — 이미 1차 검수 완료(패킹존 이동)된 오더입니다' };
    else {
      const f = forceCompletePackScan({ batchId: STANDALONE_BATCH_ID, invoice: inv, worker: by + ' (일괄)', round: 1, reqId: data && data.reqId });
      r = (f && f.ok) ? { ok: true, filledLines: Number(f.filledLines) || 0 } : { ok: false, error: (f && (f.error + (f.detail ? ' / ' + f.detail : ''))) || '알 수 없는 오류' };
      if (r.ok) { try { invalidatePackScanCache_(STANDALONE_BATCH_ID); } catch (eC) { /* 무시 */ } }
    }
  } catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
  try {
    if (typeof _bulkLog_ === 'function') _bulkLog_([batchNow_(), by, inv, 'Step04 1차 검수 전체 일괄 처리', '', '', '',
      r.ok ? ('남은 ' + r.filledLines + '개 SKU 채움') : ('실패: ' + r.error)]);
  } catch (eL) { /* 기록 실패는 결과에 영향 없음 */ }
  return r;
}

// 트리거는 인자를 못 넘기므로, 기본값(14일)으로 실행하는 래퍼 함수
function archiveOldBatchesDaily() {
  const t0 = Date.now();
  // ★ 2026-10-29 v24 — 보관 전에 Firestore 에만 있는 기록을 먼저 PackScanLog 에 다 씀(시트 방식이면 할 일 없음 — 즉시 끝남)
  try { if (typeof ss3FlushAll_ === 'function') ss3FlushAll_(60000); } catch (eS3) { Logger.log('ScanStore(03) 동기화(보관 전) 실패: ' + String(eS3 && eS3.message || eS3)); }
  try { if (typeof ssFlushAll_ === 'function') ssFlushAll_(60000); } catch (eSs) { Logger.log('ScanStore 동기화(보관 전) 실패: ' + String(eSs && eSs.message || eSs)); }
  try { archiveOldBatches(BATCH_ARCHIVE_DAYS); } catch (e) { Logger.log('❌ archiveOldBatches 예외: ' + String(e && e.message || e)); } // ★ 2026-10-05 — 상단 BATCH_ARCHIVE_DAYS(14일)
  // ★ 2026-10-28 — PackScanLog 는 별도로, 작은 구간씩 이어서 정리(남으면 자동으로 몇 분 뒤 다시 실행됨 — 손댈 것 없음)
  const left = 330000 - (Date.now() - t0) - 40000;
  _pkCompactRun_(true, Math.max(0, Math.min(220000, left)));
  // ★ v35 — 매일 밤 쓰는 시트의 남는 빈 행·열 정리(보관으로 비워진 꼬리. 데이터는 안 건드림, 실패해도 무시 — ArchiveStore.gs)
  // ★ v56 — 빈 꼬리 행 정리가 ScanLog·PackScanLog 끝을 지우므로 시트 동기화 게이트를 쥐고(그 사이 동기화가 새 줄을 붙이지 않게). 못 얻으면 오늘은 건너뜀(데이터 영향 없음)
  try {
    if (typeof arcNightlyTrim_ === 'function') {
      const _g = (typeof ssSheetWriteGate_ === 'function' ? ssSheetWriteGate_(60000) : { ok: true, release: function () {} });
      if (!_g.ok) Logger.log('nightlyTrim: 시트 동기화 진행 중 — 오늘은 건너뜀');
      else { try { arcNightlyTrim_(); } finally { try { _g.release(); } catch (eG) { /* 무시 */ } } }
    }
  } catch (eT) { Logger.log('nightlyTrim 실패(무시): ' + String(eT && eT.message || eT)); }
}

/* ===================== PackScanLog 자동 정리 (★ 2026-10-28 신규) =====================
 * [배경] PackScanLog 가 4만 행 넘게 쌓여 getSlotProgress/logPackScan/동기화가 느려짐. 기존 일괄 방식은
 *        한 번에 통째로 읽고 다시 써서 'Spreadsheets timed out' 으로 실패(새벽 2:16 로그). 이제는:
 *  - 2,500행짜리 작은 구간을 위에서부터 읽고 → 보관 대상은 Archive_PackScanLog 에 먼저 복사 → 그 행만 deleteRows 로 제거
 *  - 구간마다 DocumentLock 을 잡았다가 바로 풀어서 스캔 저장을 오래 막지 않음(한 구간 수 초)
 *  - 매 순간 시트가 일관됨(유지 행을 옮겨 쓰지 않으므로 중복/유실 구간이 없음). 중간에 끊겨도 다음 실행이 이어서 처리
 *  - 시간이 모자라거나 실패하면 3분 뒤 자동 재실행(최대 12회, 끝나면 트리거 자동 삭제)
 * [규칙] Batches 시트에 없는 배치 = 이미 보관된 배치 → 이동. 단독오더(STANDALONE)는 BatchCustomers 에 살아있는 인보이스만 유지(나머지 이동).
 *        BatchId 가 비어있고 완전히 빈 행은 삭제, 내용이 있으면 유지.
 * 지금 바로 한 번 돌리고 싶으면 편집기에서 compactPackScanLogNow 실행(선택 사항, 안 해도 밤에 자동). */
const PK_COMPACT_WINDOW_ = 2500;
const PK_COLS_ = 13;
const PK_HEADERS_ = ['BatchId','PackScanId','Timestamp','Worker','Barcode','SKU','Invoice','Result','Status','Qty','Round','Box','Pallet'];

// 순수 판정 함수: 0=유지, 1=보관 이동, 2=빈 행 삭제
function _pkClassifyRow_(r, aliveBatch, standaloneLive) {
  const bid = String(r[0] == null ? '' : r[0]).trim();
  if (!bid) {
    let empty = true;
    for (let i = 0; i < r.length; i++) { if (r[i] !== '' && r[i] != null) { empty = false; break; } }
    return empty ? 2 : 0;
  }
  if (bid === STANDALONE_BATCH_ID) {
    const inv = String(r[6] == null ? '' : r[6]).trim();
    if (!inv) return 0;
    return standaloneLive[inv] ? 0 : 1;
  }
  return aliveBatch[bid] ? 0 : 1;
}

// 순수 판정 함수: 구간 안에서 연속된 보관/삭제 행 묶음(run)과 유지 행 수 계산. start 는 구간 안 0부터.
function _pkBuildRuns_(rows, aliveBatch, standaloneLive) {
  const runs = []; const archRows = []; let kept = 0; let cur = null;
  for (let i = 0; i < rows.length; i++) {
    const c = _pkClassifyRow_(rows[i], aliveBatch, standaloneLive);
    if (c === 0) { kept++; cur = null; continue; }
    if (c === 1) archRows.push(rows[i]);
    if (cur) cur.count++; else { cur = { start: i, count: 1 }; runs.push(cur); }
  }
  return { runs: runs, archRows: archRows, kept: kept };
}

function compactPackScanLog_(budgetMs) {
  const t0 = Date.now();
  const res = { done: false, moved: 0, dropped: 0, windows: 0, note: '' };
  const sp = PropertiesService.getScriptProperties();
  const sh = packscanSheetSafe_();

  // 판정에 쓰는 집합 — 읽기 실패하면 예외로 중단(아무것도 옮기지 않음)
  const bSh = batchesSheet_();
  const bLast = bSh.getLastRow();
  if (bLast < 2) { res.done = true; res.note = 'Batches 시트가 비어 있어 안전상 건너뜀'; return res; }
  const aliveBatch = {};
  _readRangeChunked_(bSh, 2, bLast - 1, 1, 'Batches(PackScanLog 정리용)').forEach(r => { const k = String(r[0] || '').trim(); if (k) aliveBatch[k] = true; });
  const standaloneLive = {};
  const bcSh = bcustSheetSafe_();
  const bcLast = bcSh.getLastRow();
  if (bcLast >= 2) {
    _readRangeChunked_(bcSh, 2, bcLast - 1, 2, 'BatchCustomers(PackScanLog 정리용)').forEach(r => {
      if (String(r[0]) === STANDALONE_BATCH_ID) { const iv = String(r[1] || '').trim(); if (iv) standaloneLive[iv] = true; }
    });
  }

  let pos = Number(sp.getProperty('pkCompactPos')) || 2;
  if (pos < 2) pos = 2;
  const touchedBatches = {};
  while (true) {
    if (Date.now() - t0 > budgetMs) { res.note = '시간 예산 소진 — 이어서 처리 예정'; break; }
    const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
    if (!lock.tryLock(20000)) { res.note = '잠금 대기 초과 — 이어서 처리 예정'; break; }
    const _slGate = (typeof ssSheetWriteGate_ === 'function' ? ssSheetWriteGate_(3000) : { ok: true, release: function () {} }); // ★ v56(11-20) — ScanLog·PackScanLog 줄을 붙이거나 지우거나 옮기므로 시트 동기화 게이트도 쥠(ScanStore v9g — 동기화가 문서 잠금 대신 이 게이트만 쥠)
    if (!_slGate.ok) { try { lock.releaseLock(); } catch (eR) { /* 무시 */ } res.note = '시트 동기화 진행 중 — 이어서 처리 예정'; break; }
    try {
      const last = sh.getLastRow();
      if (pos > last) { res.done = true; break; }
      const take = Math.min(PK_COMPACT_WINDOW_, last - pos + 1);
      const rows = _sheetOpWithRetry_(() => sh.getRange(pos, 1, take, PK_COLS_).getValues(), 'PackScanLog 읽기(행 ' + pos + '~' + (pos + take - 1) + ')');
      const b = _pkBuildRuns_(rows, aliveBatch, standaloneLive);
      res.windows++;
      if (b.runs.length === 0) { pos += take; sp.setProperty('pkCompactPos', String(pos)); continue; }
      if (b.archRows.length > 0) {
        const arc = (typeof arcEnsureSheet_ === 'function' ? arcEnsureSheet_(ARCHIVE_PREFIX + PACKSCAN_SHEET, PK_HEADERS_) : _arcMainOrThrow_(null, ARCHIVE_PREFIX + PACKSCAN_SHEET, PK_HEADERS_)); // ★ v35
        _writeRowsChunked_(arc, arc.getLastRow() + 1, b.archRows, PK_COLS_, 'Archive_PackScanLog 쓰기');
        b.archRows.forEach(r => { touchedBatches[String(r[0])] = true; });
      }
      // 아래쪽 묶음부터 지움(위쪽 행 번호가 안 밀리게). 각 deleteRows 는 한 번에 원자적으로 적용됨.
      for (let k = b.runs.length - 1; k >= 0; k--) {
        const run = b.runs[k];
        _sheetOpWithRetry_(() => {
          // 시트에 '고정 행 제외 전부 삭제' 는 불가 → 지우고 나면 일반 행이 0개가 되는 경우 빈 행을 먼저 보충
          if (sh.getMaxRows() - run.count <= sh.getFrozenRows()) sh.insertRowsAfter(sh.getMaxRows(), 50);
          sh.deleteRows(pos + run.start, run.count);
        }, 'PackScanLog 삭제(행 ' + (pos + run.start) + ' x' + run.count + ')');
        res.moved += run.count;
      }
      res.dropped += (b.runs.reduce((a, x) => a + x.count, 0) - b.archRows.length);
      pos += b.kept; // 지운 만큼 아래 행이 올라왔으므로 유지된 행 수만큼만 전진
      sp.setProperty('pkCompactPos', String(pos));
    } finally {
      try { _slGate.release(); } catch (eG) { /* 무시 */ }
      try { lock.releaseLock(); } catch (eRel) { /* 무시 */ }
    }
    Utilities.sleep(300); // 스캔 저장 쪽에 잠금 양보
  }
  if (res.moved > 0) {
    try { Object.keys(touchedBatches).forEach(k => invalidatePackScanCache_(k)); } catch (eC) { /* 무시 */ }
    try { bumpVersionKeepRowIdx_(); } catch (eV) { /* 무시 */ }
  }
  return res;
}

function _pkDeleteCompactTriggers_() {
  try {
    ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'compactPackScanLogAuto') { try { ScriptApp.deleteTrigger(t); } catch (e) { /* 무시 */ } } });
  } catch (e) { /* 무시 */ }
}

function _pkCompactRun_(first, budgetMs) {
  const sp = PropertiesService.getScriptProperties();
  // ★ 2026-10-29 v24 — 정리 전에 Firestore 에만 있는 기록을 먼저 시트에 씀(재실행 회차 포함)
  const _tFl = Date.now();
  try { if (typeof ssFlushAll_ === 'function') ssFlushAll_(Math.min(30000, Math.max(0, budgetMs - 60000))); } catch (eSs) { /* 다음 회차/1분 동기화가 처리 */ }
  budgetMs = Math.max(0, budgetMs - (Date.now() - _tFl)); // 동기화에 쓴 시간만큼 정리 예산을 줄여 6분 한도를 넘지 않게
  _pkDeleteCompactTriggers_();
  if (first) { sp.deleteProperty('pkCompactPos'); sp.setProperty('pkCompactTries', '0'); }
  const tries = (Number(sp.getProperty('pkCompactTries')) || 0) + 1;
  if (tries > 12) { Logger.log('⚠️ PackScanLog 자동 정리: 12회 시도 후에도 끝나지 않아 오늘은 중단(내일 새벽 다시 시도)'); sp.deleteProperty('pkCompactTries'); sp.deleteProperty('pkCompactPos'); return; }
  sp.setProperty('pkCompactTries', String(tries));
  let r;
  if (budgetMs < 15000) r = { done: false, moved: 0, note: '이번 실행에는 시간 여유가 없어 다음 실행으로 넘김' };
  else {
    try { r = compactPackScanLog_(budgetMs); }
    catch (e) { r = { done: false, moved: 0, note: '오류: ' + String(e && e.message || e) }; }
  }
  let rowsNow = '?';
  try { rowsNow = Math.max(0, packscanSheet_().getLastRow() - 1); } catch (e) { /* 무시 */ }
  Logger.log('PackScanLog 자동 정리 ' + tries + '회차: ' + (r.done ? '✅ 완료' : '⏳ 진행 중') + ' — 보관 이동/삭제 ' + (r.moved || 0) + '행, 현재 ' + rowsNow + '행' + (r.note ? ' (' + r.note + ')' : ''));
  if (r.done) { sp.deleteProperty('pkCompactTries'); sp.deleteProperty('pkCompactPos'); return; }
  try { ScriptApp.newTrigger('compactPackScanLogAuto').timeBased().after(3 * 60 * 1000).create(); }
  catch (e) { Logger.log('⚠️ 재실행 예약 실패(내일 새벽 다시 시도됨): ' + String(e && e.message || e)); }
}

// 자동 재실행용(시간 트리거가 호출) — 직접 실행할 필요 없음
function compactPackScanLogAuto() { _pkCompactRun_(false, 240000); }
// 지금 바로 한 번 돌리고 싶을 때만(선택): 끝나지 않으면 알아서 이어서 실행됨
function compactPackScanLogNow() { _pkCompactRun_(true, 240000); }

/* ★ 2026-10-27 신규 — 읽기 전용 점검(아무것도 옮기거나 지우지 않음). PackScanLog 가 배치별로 몇 행인지,
 * 그 배치가 현재 Batches 시트에 살아있는지(=유지) 아닌지(=보관 대상 후보)를 실행 로그에 보여줌. */
function dryRunPackScanLogArchive() {
  const pl = packscanSheet_();
  const last = pl.getLastRow();
  if (last < 2) { Logger.log('PackScanLog 데이터 없음'); return; }
  const ids = pl.getRange(2, 1, last - 1, 1).getValues();
  const cnt = {};
  ids.forEach(r => { const b = String(r[0] || '(빈값)'); cnt[b] = (cnt[b] || 0) + 1; });
  const bSh = batchesSheet_(); const bLast = bSh.getLastRow();
  const alive = {};
  if (bLast >= 2) bSh.getRange(2, 1, bLast - 1, 3).getValues().forEach(r => { alive[String(r[0])] = String(r[2] || ''); });
  let keep = 0, move = 0;
  const lines = [];
  Object.keys(cnt).sort().forEach(b => {
    const isAlive = (b in alive) || b === STANDALONE_BATCH_ID;
    if (isAlive) keep += cnt[b]; else move += cnt[b];
    lines.push(b + ': ' + cnt[b] + '행 — ' + (b === STANDALONE_BATCH_ID ? '단독오더(완료+기간경과분만 이동)' : (isAlive ? ('유지(Batches에 있음, 상태=' + alive[b] + ')') : '이미 보관된 배치 → 이동 대상')));
  });
  // 단독 오더: BatchCustomers 에 살아있는 인보이스는 유지, 사라진(이미 보관된) 인보이스는 이동 대상으로 추정
  let soKeep = 0, soMove = 0, soBlank = 0;
  try {
    const bcDry = bcustSheetSafe_(); const bcL = bcDry.getLastRow();
    const live = {};
    if (bcL >= 2) bcDry.getRange(2, 1, bcL - 1, 2).getValues().forEach(r => { if (String(r[0]) === STANDALONE_BATCH_ID) { const iv = String(r[1] || '').trim(); if (iv) live[iv] = true; } });
    const soRows = pl.getRange(2, 1, last - 1, 7).getValues();
    soRows.forEach(r => {
      if (String(r[0]) !== STANDALONE_BATCH_ID) return;
      const iv = String(r[6] || '').trim();
      if (!iv) soBlank++; else if (live[iv]) soKeep++; else soMove++;
    });
    Logger.log('단독오더 PackScanLog: 유지(BatchCustomers에 살아있음) ' + soKeep + '행 / 이동 대상(이미 보관돼 사라진 오더) ' + soMove + '행 / 인보이스 빈값 ' + soBlank + '행(이동 안 함) — 살아있는 단독오더 인보이스 ' + Object.keys(live).length + '건');
  } catch (eSoDry) { Logger.log('단독오더 점검 실패: ' + eSoDry); }
  Logger.log('PackScanLog 총 ' + (last - 1) + '행 / 이미 Batches에서 빠진 배치 행(이동 대상 최소치) ' + move + '행 / 현재 배치 유지 ' + keep + '행(여기엔 단독오더 전체가 포함됨 — 위 단독오더 줄 참고)');
  Logger.log(lines.join('\n'));
}

function setupArchiveTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'archiveOldBatchesDaily') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('archiveOldBatchesDaily')
    .timeBased()
    .atHour(2) // 새벽 2시~3시 사이 자동 실행 (한산한 시간대)
    .everyDays(1)
    .create();
  Logger.log('✅ 트리거 설정 완료 — 매일 새벽 2시경, 완료된 지 14일 지난 배치를 Archive_ 시트로 자동 이동합니다.');
  SpreadsheetApp.getActiveSpreadsheet().toast(
    '매일 새벽 완료된 지 14일 지난 배치를 자동으로 보관 시트로 옮깁니다.',
    '✅ 자동 보관 트리거 설정 완료',
    5
  );
}

function removeArchiveTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'archiveOldBatchesDaily') {
      ScriptApp.deleteTrigger(t);
    }
  });
  Logger.log('자동 보관 트리거 삭제됨');
}

/* =====================================================
 * ★★★ 2026-07-10 신규 — 누적 테스트 데이터 정리 유틸리티 (v2, 고속) ★★★
 * ------------------------------------------------------
 * 이틀간 테스트하면서 배치를 5~6개나 만들었고, 그때마다 데이터가
 * Batches/BatchCustomers/BatchItems/ScanLog/PickTiming 같은 시트에
 * 계속 쌓여서 지금 수만 행까지 커진 상태다. getBatch()가 매번 이
 * 거대한 시트 전체를 읽어서 필터링하는데, 이 규모에서 가끔 데이터를
 * 놓치는 것으로 추정된다 (스캔하면 슬롯이 안 뜨는 문제의 유력 원인).
 *
 * ⚠ v1은 deleteRow()를 한 줄씩 반복 호출해서 행이 많으면(BatchItems
 *   수천~수만 행) 6분 실행시간 제한에 걸려 도중에 멈췄다. v2는 "지울
 *   행을 하나씩 지우기" 대신 "남길 행만 추려서 시트를 통째로 다시 쓰기"
 *   방식으로 바꿔서, 행이 몇만 개여도 몇 초 안에 끝난다.
 *
 * 사용법 (Apps Script 에디터에서 직접 실행, 웹앱 통해서 실행하는 게 아님):
 *   1) 아래 KEEP_BATCH_IDS 배열에 "남겨둘" 배치ID만 적는다
 *      (보통은 진짜로 지금 쓰고 있는 배치 1개만 남기면 됨)
 *   2) 함수 목록에서 cleanupOldBatchData 선택 → ▶ 실행
 *   3) 실행 후 Batches/BatchCustomers/BatchItems/ScanLog/PickTiming
 *      시트를 열어서, KEEP_BATCH_IDS에 없는 배치들의 행이 다 지워졌는지
 *      확인 (Logger.log에 몇 행 지웠는지 출력됨 — 실행 → 로그 보기)
 * ===================================================== */
// ★ v30 — 끝나면(성공·실패·예외 모두) 배치 사본에 "바뀜" 표시(BatchSnap.gs). 원래 내용은 아래 cleanupOldBatchData_bsCore_
function cleanupOldBatchData() { return _bsWA_(null, function () { return cleanupOldBatchData_bsCore_(); }); }
function cleanupOldBatchData_bsCore_() {
  const _slGate = (typeof ssSheetWriteGate_ === 'function' ? ssSheetWriteGate_(30000) : { ok: true, release: function () {} }); // ★ v56(11-20) — ScanLog·PackScanLog 줄을 붙이거나 지우거나 옮기므로 시트 동기화 게이트도 쥠(ScanStore v9g — 동기화가 문서 잠금 대신 이 게이트만 쥠)
  if (!_slGate.ok) { Logger.log('시트 동기화가 진행 중 — 1분 뒤 다시 실행해 주세요(아무것도 안 바뀜)'); return; }
  try { return cleanupOldBatchData_bsCore0_(); } finally { try { _slGate.release(); } catch (eG) { /* 무시 */ } }
}
function cleanupOldBatchData_bsCore0_() {
  // 🔴 여기에 남길 배치ID만 적으세요. 나머지는 전부 삭제됩니다.
  const KEEP_BATCH_IDS = ['B20260710-D6A879']; // ← 실제로 계속 쓸 배치ID로 바꿔서 실행하세요

  const sheetsToClean = [
    { name: BATCHES_SHEET, get: batchesSheet_ },
    { name: BCUST_SHEET,   get: bcustSheet_   },
    { name: BITEMS_SHEET,  get: bitemsSheet_  },
    { name: SCANLOG_SHEET, get: scanlogSheet_ },
    { name: PICKTIME_SHEET,get: picktimeSheet_},
  ];

  sheetsToClean.forEach(({ name, get }) => {
    const sh = get();
    const last = sh.getLastRow();
    const lastCol = sh.getLastColumn();
    if (last < 2) { Logger.log(name + ': 데이터 없음'); return; }

    const allRows = sh.getRange(2, 1, last - 1, lastCol).getValues();
    const keepRows = allRows.filter(r => KEEP_BATCH_IDS.indexOf(String(r[0])) !== -1);

    // 기존 데이터 영역을 통째로 비우고, 남길 행만 한 번에 다시 씀 (deleteRow 반복보다 훨씬 빠름)
    sh.getRange(2, 1, last - 1, lastCol).clearContent();
    if (keepRows.length > 0) {
      sh.getRange(2, 1, keepRows.length, lastCol).setValues(keepRows);
    }

    Logger.log(name + ': ' + (allRows.length - keepRows.length) + '행 삭제, ' + keepRows.length + '행 유지');
  });

  Logger.log('✅ 정리 완료 — 남긴 배치: ' + KEEP_BATCH_IDS.join(', '));
}

/* =====================================================
 * 테스트 함수 — 에디터에서 testBatchPickingFlow 선택 후 ▶ 실행
 * 시트 5개가 자동 생성되고, 더미 배치 1개가 만들어집니다.
 * ===================================================== */
/* ===================== ⑫ getBatchWorkers / setBatchWorkers (★ 2026-07-16 신규) =====================
 * 목적: "Workers" 탭에서 추가/수정/삭제한 작업자 명단이 브라우저 메모리에만
 *       있고 서버에 저장되지 않아, 새로고침하거나 다른 기기에서 열면 예전
 *       하드코딩된 목록으로 돌아가던 문제를 고침. 명단이 적어서(보통 5~10명)
 *       변경할 때마다 시트 전체를 지우고 다시 쓰는 단순한 방식 사용.
 * ================================================================== */
function getBatchWorkers() {
  try {
    // ★ 2026-08-19 신규(긴급) — 작업자 명단은 자주 안 바뀌므로 30초로 여유있게 캐싱.
    const _cache = CacheService.getScriptCache();
    const _cacheKey = 'batchWorkers_v1';
    const _cached = _cacheGetChunked_(_cache, _cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
    if (_cached) return JSON.parse(_cached);

    const sh = bworkersSheet_();
    const last = sh.getLastRow();
    if (last < 2) return { ok: true, workers: [] }; // 비어있으면 클라이언트가 기본값 사용
    const rows = sh.getRange(2, 1, last - 1, 3).getValues();
    const workers = rows
      .filter(r => r[1]) // 이름 없는 빈 행 제외
      .map(r => ({ id: Number(r[0]) || 0, name: String(r[1]), status: r[2] || 'active' }));
    const _result = { ok: true, workers: workers };
    try {
      const _payload = JSON.stringify(_result);
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, 30); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시)
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function setBatchWorkers(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  try {
    const workers = data.workers || [];
    const sh = bworkersSheet_();
    const last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, 3).clearContent();
    if (workers.length > 0) {
      const rows = workers.map(w => [w.id, w.name, w.status || 'active']);
      sh.getRange(2, 1, rows.length, 3).setValues(rows);
    }
    // ★ 2026-08-19 신규 — getBatchWorkers 캐시를 즉시 무효화(작업자 추가/수정이
    //   30초 캐시 때문에 늦게 반영되는 것 방지)
    try { CacheService.getScriptCache().remove('batchWorkers_v1_meta'); } catch (eCache) {} // ★ 2026-09-25 수정 — 청크 캐시는 메타 키만 지우면 됨
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

function testBatchPickingFlow() {
  const created = createBatch({
    sumItems: [
      { sku:'TEST-001', name:'테스트 상품 A', barcode:'8809999999991', req_qty: 30, rack:'SK-A-1-01' },
      { sku:'TEST-002', name:'테스트 상품 B', barcode:'8809999999992', req_qty: 10, rack:'SK-A-1-02' }
    ],
    customers: [
      { meta:{invoice_no:'TEST0001', customer:'Test Customer A', ship_date:'2026-07-10', ship_via:'UPS'},
        items:[{sku:'TEST-001', name:'테스트 상품 A', barcode:'8809999999991', req_qty:20, rack:'SK-A-1-01'}] },
      { meta:{invoice_no:'TEST0002', customer:'Test Customer B', ship_date:'2026-07-10', ship_via:'PU'},
        items:[{sku:'TEST-001', name:'테스트 상품 A', barcode:'8809999999991', req_qty:10, rack:'SK-A-1-01'},
               {sku:'TEST-002', name:'테스트 상품 B', barcode:'8809999999992', req_qty:10, rack:'SK-A-1-02'}] }
    ]
  });
  Logger.log('createBatch: ' + JSON.stringify(created));
  const batchId = created.batchId;

  Logger.log('assignSlots: ' + JSON.stringify(assignSlots({
    batchId: batchId,
    assignments: [{invoice:'TEST0001', slotNum:1}, {invoice:'TEST0002', slotNum:2}]
  })));

  Logger.log('logPickTiming(start): ' + JSON.stringify(logPickTiming({batchId, worker:'Ryan', action:'start', pageRange:'1-5'})));
  Logger.log('logPickTiming(end): ' + JSON.stringify(logPickTiming({batchId, worker:'Ryan', action:'end'})));

  const scan1 = logScan({batchId, worker:'Jane', barcode:'8809999999991', sku:'TEST-001', slot:1, customer:'Test Customer A', invoice:'TEST0001', result:'pass'});
  Logger.log('logScan: ' + JSON.stringify(scan1));
  Logger.log('getScanState: ' + JSON.stringify(getScanState(batchId)));
  Logger.log('undoScan: ' + JSON.stringify(undoScan({scanId: scan1.scanId})));

  Logger.log('getBatch: ' + JSON.stringify(getBatch(batchId)));
  Logger.log('getBatchKPI: ' + JSON.stringify(getBatchKPI(batchId)));
  Logger.log('completeBatch: ' + JSON.stringify(completeBatch({batchId})));

  Logger.log('★ 테스트 데이터 정리하려면 Batches/BatchCustomers/BatchItems/ScanLog/PickTiming 시트에서 batchId="' + batchId + '" 행들을 수동 삭제하세요.');
}

/* =====================================================================
 * ★★★ 영업 공유 — 오더 검수 상세 조회 + 배송 디멘션 (신규 추가) ★★★
 * 목적: 카톡(이슈 공유)+슬랙(디멘션 공유) 두 채널을 이 페이지 하나로 통합.
 * 이 블록 전체를 BatchPicking.gs 맨 끝에 붙여넣으세요.
 * ===================================================================== */

const DIMENSIONS_SHEET = 'Dimensions';
function dimensionsSheet_() {
  return ensureBatchSheet_(DIMENSIONS_SHEET, ['Invoice','BoxIndex','L','W','H','Weight','EnteredBy','EnteredAt']);
}

/* ---------------------------------------------------------------------
 * buildDimsExistsMap_() — Dimensions 시트를 한 번만 읽어서
 * {invoice: {count, totalWt}} 맵으로 만듦. 여러 인보이스를 한꺼번에
 * 조회할 때(오늘 목록, 시트 미리보기) 인보이스마다 따로 뒤지지 않도록.
 * ------------------------------------------------------------------- */
function buildDimsExistsMap_() {
  const map = {};
  try {
    const sh = dimensionsSheet_();
    const last = sh.getLastRow();
    if (last >= 2) {
      // ★ 2026-08-06 확장 — H컬럼(EnteredAt, 저장 시각)까지 읽어서 메인 대시보드
      //   (index.html)의 자동보관 규칙이 "디멘션 저장 시각 기준 영업일 2일"을
      //   판단할 수 있게 함. saveDimensions()는 한 인보이스의 모든 팔렛/박스 행에
      //   똑같은 저장 시각(now)을 쓰므로, 아무 행에서나 값을 가져오면 됨(최신값 유지).
      sh.getRange(2, 1, last - 1, 8).getValues().forEach(r => {
        const inv = String(r[0] || '').trim();
        if (!inv) return;
        if (!map[inv]) map[inv] = { count: 0, totalWt: 0, enteredAt: '' };
        map[inv].count++;
        map[inv].totalWt += Number(r[5]) || 0;
        const ea = String(r[7] || '').trim();
        if (ea && (!map[inv].enteredAt || ea > map[inv].enteredAt)) map[inv].enteredAt = ea;
      });
    }
  } catch (e) { /* best-effort */ }

  // ★ 2026-08-06 신규 — 디멘션 합산(대표 인보이스 + 포함 오더).
  //   DimLinks에 "추가오더 → 대표오더"로 묶여 있으면, 추가 오더도 대표의
  //   디멘션 건수/저장시각을 그대로 물려받게 함. 이 함수 하나만 고치면
  //   listJobs(메인 대시보드 자동보관) · getSalesTodayList · getSalesOverview가
  //   전부 같이 적용되므로, 한 그룹이 항상 같은 날 같이 보관 처리됨.
  try {
    const links = buildDimLinksMap_();
    Object.keys(links.childToPrimary).forEach(child => {
      const p = links.childToPrimary[child];
      const pd = map[p];
      if (pd && pd.count > 0) {
        map[child] = { count: pd.count, totalWt: pd.totalWt, enteredAt: pd.enteredAt, linkedTo: p, inherited: true };
      } else if (!map[child]) {
        map[child] = { count: 0, totalWt: 0, enteredAt: '', linkedTo: p, inherited: true };
      }
    });

    // ★ 2026-10-02 신규(현장 피드백) — "묶여 있다"는 표시가 LINKED(자식) 쪽
    //   인보이스에만 🔗 primary로 붙고, PRIMARY(대표) 쪽에는 아무 표시가 없어서
    //   영업팀이 리스트만 보고는 "이 오더도 묶여 있는 그룹이구나"를 알 수 없던
    //   문제 수정. PRIMARY 인보이스에 linkedCount(묶인 자식 수)를 달아줘서,
    //   Sales Sheet Preview / Order Detail Lookup 리스트에서도 PRIMARY 쪽에
    //   "🔗+N" 표시가 가능하게 함(상세 팝업에서만 보이던 "N LINKED"와 동일 정보).
    Object.keys(links.primaryToChildren).forEach(p => {
      const kids = links.primaryToChildren[p] || [];
      if (!kids.length) return;
      if (!map[p]) map[p] = { count: 0, totalWt: 0, enteredAt: '' };
      map[p].linkedCount = kids.length;
      // ★ 2026-10-02 신규(현장 요청) — "🔗 +N" 클릭 시 묶인 오더 전체를
      //   팝업으로 보여주려면 개수(linkedCount)만으론 부족하고 실제 자식
      //   인보이스 번호 목록이 필요함. Code.gs의 getSalesTodayList/
      //   getSalesOverview가 이 배열을 그대로 내려받아 고객명과 합쳐 보냄.
      map[p].linkedInvoices = kids.slice();
    });
  } catch (e) { /* best-effort — DimLinks 시트가 아직 없어도 정상 동작 */ }

  return map;
}

/* ---------------------------------------------------------------------
 * getDimensions_(invoice) — 내부 헬퍼. 인보이스 하나의 팔렛/박스 목록 조회.
 * ------------------------------------------------------------------- */
/* ★ 2026-09-03 신규(획기적 속도 개선) — Dimensions 시트도 인보이스 상세조회
 * 열 때마다 매번 전체(8컬럼 × 전체 행)를 다시 읽고 있었음. dimJobsSnapshot_와
 * 동일한 패턴으로 원본 행 전체를 20초 캐싱해서, 반복 조회 시 다시 안 읽음. */
function getAllDimensionsRowsCached_() {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'allDimsRows_v1';
  const cached = _cacheGetChunked_(cache, cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* 캐시 손상 시 새로 만듦 */ }
  }
  const sh = dimensionsSheet_();
  const last = sh.getLastRow();
  const rows = last >= 2 ? sh.getRange(2, 1, last - 1, 8).getValues() : [];
  try {
    const payload = JSON.stringify(rows);
    _cachePutChunked_(cache, cacheKey, payload, 30); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시, 이전: 20초→30초)
  } catch (e) { /* 캐시 저장 실패해도 계산 결과는 그대로 반환 */ }
  return rows;
}

function getDimensions_(invoice) {
  const rows = getAllDimensionsRowsCached_();
  const dims = [];
  let enteredBy = '', enteredAt = '';
  rows.forEach(r => {
    if (String(r[0]).trim() !== String(invoice).trim()) return;
    dims.push({ idx: Number(r[1]) || 0, l: r[2] || null, w: r[3] || null, h: r[4] || null, wt: Number(r[5]) || 0 });
    if (r[6]) enteredBy = String(r[6]);
    if (r[7]) enteredAt = String(r[7]);
  });
  dims.sort((a, b) => a.idx - b.idx);
  return { dims: dims, enteredBy: enteredBy, enteredAt: enteredAt };
}

/* ---------------------------------------------------------------------
 * saveDimensions(data) — 패킹 작업자가 팔렛/박스 치수+무게 저장.
 * data: { invoice, dims: [{l,w,h,wt}, ...], enteredBy }
 * 기존 이 인보이스의 행을 전부 지우고 새로 씀(전체 교체 방식 — 목록이
 * 짧아서 부분수정보다 통째로 다시 쓰는 게 더 단순하고 버그가 적음).
 * ------------------------------------------------------------------- */
function saveDimensions(data) {
  // ★ 2026-11-02 v29 — 'PU & TK' 팔렛 디멘션(박스 수량 + 팔렛별 L×W×H·무게)은 TK용 Dimensions 시트가 아니라
  //   그 오더의 Jobs 행 전용 칸에 저장(아래 savePuTkPalletDims_). Dimensions 시트에 넣으면 서버가 "디멘션 있음 = 패킹 이동 완료"로
  //   자동 판정해 PU & TK 진행 단계가 저절로 바뀌는 부작용이 있기 때문. 기존 TK/UPS 저장은 아래 그대로.
  if (data && data.puTkPallets === true) return savePuTkPalletDims_(data);
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  try {
    const invoice = String((data && data.invoice) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };
    const list = Array.isArray(data.dims) ? data.dims : [];
    const enteredBy = String((data && data.enteredBy) || '').trim();

    // ★ 2026-08-06 신규 — 다른 오더에 디멘션이 포함된(child) 인보이스에는
    //   직접 저장하지 못하게 막음. 안 막으면 대표 쪽과 추가 오더 쪽에 각각
    //   따로 숫자가 생겨서 어느 쪽이 진짜인지 알 수 없게 됨.
    try {
      const linkCheck = buildDimLinksMap_();
      const myPrimary = linkCheck.childToPrimary[invoice];
      if (myPrimary) {
        return { ok: false, error: '이 오더는 ' + myPrimary + ' 에 디멘션이 포함되어 있습니다. 대표 오더에서 수정하거나, 먼저 연결을 해제하세요.', linkedTo: myPrimary };
      }
    } catch (e) { /* DimLinks가 아직 없으면 예전과 동일하게 그냥 저장 */ }

    const sh = dimensionsSheet_();
    const last = sh.getLastRow();
    if (last >= 2) {
      const rows = sh.getRange(2, 1, last - 1, 1).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        if (String(rows[i][0]).trim() === invoice) sh.deleteRow(i + 2);
      }
    }
    const now = batchNow_();
    const newRows = list
      .filter(d => d && (Number(d.wt) > 0))
      .map((d, idx) => [invoice, idx + 1, d.l || '', d.w || '', d.h || '', Number(d.wt) || 0, enteredBy, now]);
    if (newRows.length) {
      sh.getRange(sh.getLastRow() + 1, 1, newRows.length, 8).setValues(newRows);
    }
    bumpVersionKeepRowIdx_();
    // ★ 세션A 신규 — 디멘션 합산 그룹(linkDimensions로 이 인보이스에 소속된
    //   다른 인보이스들)이 있으면, 이 인보이스의 디멘션 변경이 그 자식 인보이스
    //   전체의 상세조회 결과(dimsCount/movedToPacking 등)에도 영향을 주므로
    //   같이 갱신. 예전엔 이 함수가 salesInvDetail 캐시/미러를 전혀 안
    //   건드려서, 디멘션 저장 직후 상세조회를 열면 최대 6초간 예전 값이
    //   보일 수 있었던 잠복 버그를 여기서 같이 고침. best-effort — 여기서
    //   실패해도 디멘션 저장 자체는 이미 성공한 뒤이므로 무시.
    try {
      const linksMap = buildDimLinksMap_();
      const childInvoices = linksMap.primaryToChildren[invoice] || [];
      syncSalesInvoiceDetailMirror_([invoice].concat(childInvoices));
    } catch (eMirror) { /* best-effort */ }
    return { ok: true, count: newRows.length };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

/* ---------------------------------------------------------------------
 * ★ 2026-11-02 v29 신규(사용자 요청, 시뮬레이션 승인) — 'PU & TK' 팔렛 디멘션 저장.
 * 입력: { invoice, puTkPallets:true, qty(박스 수, 정수 0~9999), pallets:[{l,w,h,wt}, ...](팔렛마다 4칸 모두 0 초과), by }
 * 저장: Jobs 행의 PuTkBoxQty / PuTkBoxQtyAt / PuTkBoxQtyBy / PuTkPalletQty(= 팔렛 줄 수) / PuTkPalletDims(JSON) — 한 번에 같이 씀.
 *   (팔렛 수량 칸도 같이 맞춰 쓰므로 목록·Sales Confirm 잠금 등 기존 화면 로직은 그대로 동작)
 * 팔렛 칸(PuTkPalletDims)을 만들 수 없으면(시트 셀 한도 등) 팔렛이 있을 때는 아무것도 저장하지 않고 오류를 돌려줌(어중간한 저장 방지).
 * ------------------------------------------------------------------- */
function _scanPuTkPalletDimsCol_(headers) {
  for (let i = 0; i < headers.length; i++) if (String(headers[i]).trim().toLowerCase() === 'putkpalletdims') return i + 1;
  return 0;
}
function _ensurePuTkPalletDimsCol_(sh) {
  let col = _scanPuTkPalletDimsCol_(_hdrRow_(sh, sh.getLastColumn()));
  if (col) return col;
  const colLock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  colLock.waitLock(15000);
  try {
    const lastCol = sh.getLastColumn();
    col = _scanPuTkPalletDimsCol_(_hdrRow_(sh, lastCol)); // 다른 요청이 방금 만들었는지 다시 확인
    if (col) return col;
    sh.insertColumnsAfter(lastCol, 1);
    sh.getRange(1, lastCol + 1).setValue('PuTkPalletDims');
    try { __HDR_CACHE = null; } catch (eH) { /* 무시 */ }
    return lastCol + 1;
  } catch (eIns) {
    Logger.log('_ensurePuTkPalletDimsCol_: column insert skipped: ' + eIns);
    return 0;
  } finally {
    colLock.releaseLock();
  }
}
function _parsePuTkPalletDims_(v) {
  try {
    const arr = JSON.parse(String(v || '').trim() || '[]');
    if (!Array.isArray(arr)) return [];
    return arr.map(function (d) {
      const o = { l: Number(d.l) || 0, w: Number(d.w) || 0, h: Number(d.h) || 0, wt: Number(d.wt) || 0 };
      const bx = Math.round(Number(d.bx) || 0); if (bx > 0) o.bx = bx; // ★ v34 2026-11-03 — 팔렛별 박스 수(선택)
      return o;
    });
  } catch (e) { return []; }
}
function savePuTkPalletDims_(data) {
  try {
    const invoice = String((data && data.invoice) || '').trim();
    const by = String((data && data.by) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };
    let qty = Number(data && data.qty);
    if (!isFinite(qty) || qty < 0 || Math.round(qty) !== qty || qty > 9999) return { ok: false, error: 'Boxes must be a whole number from 0 to 9999' };
    const raw = Array.isArray(data && data.pallets) ? data.pallets : [];
    if (raw.length > 60) return { ok: false, error: 'Too many pallets (max 60)' };
    const pallets = [];
    for (let i = 0; i < raw.length; i++) {
      const d = raw[i] || {};
      const v = { l: Number(d.l), w: Number(d.w), h: Number(d.h), wt: Number(d.wt) };
      const ok = ['l', 'w', 'h', 'wt'].every(function (k) { return isFinite(v[k]) && v[k] > 0 && v[k] <= 9999; });
      if (!ok) return { ok: false, error: 'Pallet #' + (i + 1) + ': enter L, W, H and Weight (numbers greater than 0)' };
      ['l', 'w', 'h', 'wt'].forEach(function (k) { v[k] = Math.round(v[k] * 10) / 10; }); // 소수 첫째 자리까지
      // ★ v34 2026-11-03 — 팔렛별 박스 수(선택 입력). 비어 있으면 저장 안 함. 넣었으면 1~9999 정수.
      if (d.bx !== undefined && d.bx !== null && String(d.bx).trim() !== '') {
        const bx = Number(d.bx);
        if (!isFinite(bx) || Math.round(bx) !== bx || bx < 1 || bx > 9999) return { ok: false, error: 'Pallet #' + (i + 1) + ': Boxes must be a whole number from 1 to 9999 (or leave it empty)' };
        v.bx = bx;
      }
      pallets.push(v);
    }
    // ★ v34 — 모든 팔렛에 박스 수가 있으면 박스 총수량은 반드시 그 합계(화면 값과 어긋나지 않게 서버가 확정). 일부만/없으면 화면이 보낸 값(예전 총수량 유지 또는 0).
    if (pallets.length && pallets.every(function (p) { return p.bx > 0; })) {
      qty = pallets.reduce(function (a, p) { return a + p.bx; }, 0);
      if (qty > 9999) return { ok: false, error: 'Total boxes cannot exceed 9999' };
    }

    const sh = SHEET_();
    const norm = normalizeHeaderName_;
    let ctx = _readJobRowFast_(sh, invoice);
    if (ctx.error) return { ok: false, error: ctx.error };
    const iTruck = ctx.hm[norm('Trucking')];
    const method = iTruck ? String(ctx.rowVals[iTruck - 1] || '').trim().toUpperCase() : '';
    if (method !== 'PU & TK') return { ok: false, error: 'PU & TK 오더만 박스/팔렛 디멘션을 이 방식으로 저장합니다' };

    let cols = _scanPuTkBoxQtyCols_(sh, ctx.headers);
    let iDims = _scanPuTkPalletDimsCol_(ctx.headers);
    if (!cols.iQty || !cols.iAt || !cols.iBy || !cols.iPal || !iDims) {
      ensurePuTkBoxQtyCol_(sh);
      _ensurePuTkPalletDimsCol_(sh);
      ctx = _readJobRowFast_(sh, invoice);
      if (ctx.error) return { ok: false, error: ctx.error };
      cols = _scanPuTkBoxQtyCols_(sh, ctx.headers);
      iDims = _scanPuTkPalletDimsCol_(ctx.headers);
    }
    if (!cols.iQty || !cols.iAt || !cols.iBy) return { ok: false, error: 'PuTkBoxQty column unavailable (server setup) — please contact the administrator' };
    if (pallets.length && (!cols.iPal || !iDims)) return { ok: false, error: 'Pallet dimensions are not available yet (the sheet could not add the column) — nothing was saved. Please contact the administrator.' };

    const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
    lock.waitLock(15000);
    let atRaw = '';
    try {
      atRaw = nowLocal_();
      const cells = [
        { col: cols.iQty, value: qty, int: true },
        { col: cols.iAt, value: atRaw, text: true },
        { col: cols.iBy, value: by }
      ];
      if (cols.iPal) cells.push({ col: cols.iPal, value: pallets.length, int: true });
      if (iDims) cells.push({ col: iDims, value: JSON.stringify(pallets), text: true });
      _writeRowCells_(sh, ctx.row, cells);
    } finally {
      lock.releaseLock();
    }
    try { bumpVersionLite_(); } catch (eV) { /* 무시 */ }
    try { invalidateSalesInvoiceDetailMirror_(invoice); } catch (eMirror) { /* best-effort — 화면이 이어서 미러 재계산 요청 */ }
    try { if (typeof markSalesMirrorStale_ === 'function') markSalesMirrorStale_(); } catch (eSm) { /* 무시 — 3분 주기로 반영 */ } // ★ v50 — sales 미러 간격이 3분이 되어도(FirestoreSync v8u) PU & TK 저장(즉시 반영 패치가 없음)은 예전(v8t)과 같은 속도로 목록 반영
    return { ok: true, invoice: invoice, qty: qty, pallets: pallets.length, palletDims: pallets, qtyAt: fmtShortTs_(atRaw), qtyBy: by };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ---------------------------------------------------------------------
 * autoDeleteOldDimensions() — ★ 2026-08-04 신규, ★ 2026-09-25 전면 재설계
 *
 * ★★★ 2026-09-25 근본 원인 발견 및 재설계 ★★★
 * 예전 방식(입력 후 N일 경과 시 무조건 삭제, 최근엔 8일)은 실제로 심각한
 * 사고로 이어졌음: TK/UPS 오더의 자동 보관 처리(jobArchiveCheck_, Code.gs)는
 * "디멘션이 아직 남아있어야만" 판정 가능(디멘션 저장일로부터 영업일 3일
 * 경과했는지 계산해야 하므로). 그런데 이 함수가 그 디멘션을 시간 기준으로
 * 먼저 지워버리면, 보관 처리가 영영 "디멘션 미입력"으로 조건 불충족 상태에
 * 빠져서 그 오더는 다시는 자동 보관될 수 없게 됨 — sales.html의 OVERDUE
 * 카드가 "no dims" 오더로 계속 쌓이기만 하고 절대 줄지 않는 형태로 실제
 * 발견됨(80건 전부가 1~9일째 "no dims"로 막혀있었음).
 *
 * [새 규칙] 시간이 아니라 "그 오더가 이미 보관 처리(archived=true)됐는지,
 * 또는 Jobs 시트에서 이미 완전히 사라졌는지(30일 후 Archive_Jobs로 이동,
 * archiveOldJobs 참고)"만 보고 판단한다. 즉 오더 자체의 라이프사이클을
 * 그대로 따라가며, 그 오더가 보관 처리되어 더 이상 필요 없어진 바로 그
 * 시점에만 디멘션을 같이 정리한다 — 디멘션이 필요한 동안은 절대 먼저
 * 지워지지 않음이 구조적으로 보장됨(archived가 되려면 애초에 디멘션이
 * 있어야만 하므로).
 *
 * 트리거는 그대로 유지(매일 새벽 1시, setupDimensionsCleanupTrigger로 이미
 * 설치돼 있으면 별도 재설정 없이 이 새 규칙이 그대로 적용됨).
 * ------------------------------------------------------------------- */
function autoDeleteOldDimensions() {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(15000);
  try {
    const sh = dimensionsSheet_();
    const last = sh.getLastRow();
    if (last < 2) { Logger.log('Dimensions: 데이터 없음'); return { ok: true, deleted: 0 }; }

    // ★ 2026-09-25 신규 — Jobs 시트에서 "이 인보이스가 이미 보관 처리됐는지"를
    //   한 번에 조회할 수 있는 맵을 만듦. Jobs 시트에서 아예 찾을 수 없는
    //   인보이스(archiveOldJobs가 30일 후 Archive_Jobs로 이미 옮긴 경우)도
    //   "더 이상 필요 없음"으로 간주해 안전하게 정리 대상에 포함시킴.
    const jobsSh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const iInv = hdr[norm('Invoice')];
    const iArch = hdr[norm('archived')];
    // ★ 2026-09-25 긴급 수정(2차 최종점검에서 발견) — 아래에서 knownInvoiceSet이
    //   "Jobs 시트에 지금 존재하는 인보이스 전체"를 담는데, isSafeToDelete()는
    //   "knownInvoiceSet에 없으면 안전하게 지워도 된다"고 판단함. 그런데 Invoice
    //   컬럼을 못 찾거나(iInv가 falsy — 헤더 이름이 바뀌는 등) Jobs 시트가 일시적
    //   으로 비어있으면(jLast < 2) knownInvoiceSet이 통째로 빈 채로 남아서, 이
    //   함수가 "Dimensions에 있는 모든 인보이스가 Jobs엔 없다"고 잘못 판단하고
    //   Dimensions 시트 전체를 지워버릴 수 있었음(이 함수가 원래 막으려던 사고를
    //   다른 경로로 다시 만드는 셈). Invoice 컬럼을 못 찾거나 Jobs가 비어있으면
    //   "판단 불가"로 보고 아무것도 지우지 말고 그냥 중단(abort)하도록 안전장치 추가.
    const jLast = jobsSh.getLastRow();
    if (!iInv) {
      Logger.log('autoDeleteOldDimensions: Jobs 시트에서 Invoice 컬럼을 찾지 못해 중단(안전을 위해 아무것도 지우지 않음)');
      return { ok: false, error: 'Jobs 시트에서 Invoice 컬럼을 찾지 못함 — 안전을 위해 삭제를 건너뜀' };
    }
    if (jLast < 2) {
      Logger.log('autoDeleteOldDimensions: Jobs 시트에 데이터가 없어 중단(안전을 위해 아무것도 지우지 않음)');
      return { ok: false, error: 'Jobs 시트가 비어있음 — 안전을 위해 삭제를 건너뜀' };
    }
    const archivedSet = {}; // invoice → true (Jobs에 있고 archived=true인 것만)
    const knownInvoiceSet = {}; // invoice → true (Jobs에 지금 존재하는 것 전부, archived 여부 무관)
    {
      const n = jLast - 1;
      const invVals = jobsSh.getRange(2, iInv, n, 1).getValues();
      const archVals = iArch ? jobsSh.getRange(2, iArch, n, 1).getValues() : null;
      for (let i = 0; i < n; i++) {
        const inv = String(invVals[i][0] || '').trim();
        if (!inv) continue;
        knownInvoiceSet[inv] = true;
        const a = archVals ? String(archVals[i][0] || '').trim().toLowerCase() : '';
        if (a === 'true' || a === '1' || a === 'y' || a === 'yes') archivedSet[inv] = true;
      }
    }
    // ★ Jobs를 읽었는데도 알아낸 인보이스가 하나도 없다면(예: 전부 빈 셀)
    //   위와 같은 이유로 판단 불가 상태이므로 역시 중단.
    if (Object.keys(knownInvoiceSet).length === 0) {
      Logger.log('autoDeleteOldDimensions: Jobs 시트에서 유효한 인보이스를 하나도 찾지 못해 중단(안전을 위해 아무것도 지우지 않음)');
      return { ok: false, error: 'Jobs 시트에서 유효한 인보이스를 찾지 못함 — 안전을 위해 삭제를 건너뜀' };
    }
    // 정리 대상 판정: (a) Jobs에서 archived=true로 확인됐거나, (b) Jobs 시트에
    // 아예 없음(이미 더 먼 단계로 넘어간 것) — 그 외(아직 활성/보관 대기 중)는
    // 절대 건드리지 않음.
    function isSafeToDelete(invoice) {
      if (archivedSet[invoice]) return true;
      if (!knownInvoiceSet[invoice]) return true;
      return false;
    }

    const lastCol = sh.getLastColumn();
    const rows = sh.getRange(2, 1, last - 1, lastCol).getValues();
    const keepRows = [];
    let deletedCount = 0;
    rows.forEach(r => {
      const invoice = String(r[0] || '').trim();
      if (invoice && isSafeToDelete(invoice)) {
        deletedCount++;
      } else {
        keepRows.push(r);
      }
    });

    if (deletedCount > 0) {
      // ★ 2026-09-25 긴급 수정(2차 최종점검에서 발견) — 예전엔 clearContent()로
      //   기존 내용을 먼저 몽땅 지운 뒤에 남길 행을 다시 써넣었음. 그 사이에
      //   setValues()가 실패하면(용량 초과, 일시적 오류 등) 이미 지워진 원본은
      //   복구할 수 없고 새로 쓰지도 못해 시트 전체가 사라짐. 순서를 뒤집어서
      //   "남길 행을 먼저 써넣고, 그 다음에 남은 빈 자리만 지우는" 방식으로
      //   바꿔서, 쓰기가 실패해도 원본 데이터가 아직 그대로 남아있게 함.
      if (keepRows.length > 0) sh.getRange(2, 1, keepRows.length, lastCol).setValues(keepRows);
      const clearFromRow = 2 + keepRows.length;
      const clearRowCount = last - clearFromRow + 1;
      if (clearRowCount > 0) sh.getRange(clearFromRow, 1, clearRowCount, lastCol).clearContent();
      Logger.log('autoDeleteOldDimensions: ' + deletedCount + '건 삭제 (이미 보관 처리됐거나 Jobs에서 사라진 오더만), ' + keepRows.length + '건 유지');
      // ★ 2026-08-06 신규 — 대표 쪽 디멘션이 사라졌는데 연결 정보만 남는 것 정리
      cleanupOrphanDimLinks_();
    } else {
      Logger.log('autoDeleteOldDimensions: 삭제 대상 없음');
    }
    return { ok: true, deleted: deletedCount };
  } catch (e) {
    Logger.log('autoDeleteOldDimensions 오류: ' + String(e && e.message || e));
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
}

function setupDimensionsCleanupTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'autoDeleteOldDimensions') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('autoDeleteOldDimensions')
    .timeBased()
    .atHour(1) // 새벽 1시~2시 사이 자동 실행
    .everyDays(1)
    .create();
  Logger.log('✅ 트리거 설정 완료 — 매일 새벽 1시경, 입력한 지 2일 지난 디멘션을 자동 삭제합니다.');
}

function removeDimensionsCleanupTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'autoDeleteOldDimensions') {
      ScriptApp.deleteTrigger(t);
    }
  });
  Logger.log('디멘션 자동삭제 트리거 삭제됨');
}

/* ---------------------------------------------------------------------
 * getSalesInvoiceDetail(invoice) — 영업팀 상세조회 페이지 전용 API.
 * Jobs(검수결과) + BatchCustomers(패킹존이동) + IssueLog(빠진 상품 상세)
 * + Dimensions(치수)를 한 번에 묶어서 반환. 영업팀에게 필요 없는 정보
 * (작업자 실적, 다른 배치 현황 등)는 애초에 응답에 포함하지 않음.
 * ★ 2026-07-28 추가 — pickStart(작업/피킹 시작일) 필드 추가.
 * ------------------------------------------------------------------- */
/* ★ 2026-09-03 신규(획기적 속도 개선) — getJobsInvoiceRowIndex_(Code.gs)와
 * 완전히 같은 이유·같은 방식. BatchCustomers에서 인보이스로 행을 찾을 때마다
 * 매번 인보이스 컬럼 전체를 훑던 것을, 30초 캐시된 인덱스로 대체. 앞에서부터
 * 순서대로 채워서(뒤에 오는 값이 덮어씀) "가장 최근(마지막) 행"이 자연스럽게
 * 남게 함 — 기존 로직(뒤에서부터 찾아 첫 매치 사용)과 결과가 동일. */
var __BC_IDX_BUILT_AT_ = 0; // ★ v49
function getBatchCustomersInvoiceRowIndex_() {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'bcInvRowIdx_v1';
  // ★ 2026-09-24 수정(핵심) — getJobsInvoiceRowIndex_(Code.gs)와 완전히 동일한
  //   버그: BatchCustomers가 커진 지금은 이 인덱스 JSON도 95000자를 넘어서
  //   "크면 캐싱 건너뛰기" 조건 때문에 사실상 매번 캐시 미스 → 전체 재스캔이
  //   반복되고 있었음(getSalesInvoiceDetail이 이 함수를 호출하므로 영업 상세창
  //   느림의 원인 중 하나). 청크 저장/조회로 변경해 크기 제한 없이 항상 캐싱되게 함.
  const cached = _cacheGetChunked_(cache, cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* 캐시 손상 시 새로 만듦 */ }
  }
  const bc = bcustSheetSafe_();
  const bcLast = bc.getLastRow();
  const idx = {};
  if (bcLast >= 2) {
    const vals = bc.getRange(2, 2, bcLast - 1, 1).getValues();
    for (let i = 0; i < vals.length; i++) {
      const inv = String(vals[i][0]).trim();
      if (inv) idx[inv] = i + 2;
    }
  }
  try {
    const payload = JSON.stringify(idx);
    _cachePutChunked_(cache, cacheKey, payload, 45); // ★ 2026-09-03 30초→45초 (TTL 그대로, 저장 방식만 청크로)
  } catch (e) { /* 캐시 저장 실패해도 계산 결과는 그대로 반환 */ }
  __BC_IDX_BUILT_AT_ = Date.now(); // ★ v49 — 방금 시트에서 새로 만든 인덱스(캐시 아님)라는 표시
  return idx;
}

/* ★ 2026-09-03 신규(획기적 속도 개선) — Dimensions/DimLinks와 동일한 이유·
 * 동일한 패턴. ScanLog(hasBatchRecord 판정용 3개 컬럼)와 IssueLog(이슈 상세)를
 * 매번 통째로 다시 읽던 걸 15초 캐싱해서, 같은 화면에서 여러 오더를 연달아
 * 열어볼 때 반복해서 안 읽게 함. ScanLog/IssueLog는 이 세션 동안 스캔·이슈가
 * 계속 누적된 시트라 특히 효과가 큼. ★ CacheService는 값 1개당 100KB 제한이
 * 있어서, 이 두 시트가 커지면 그냥 한 덩어리로 캐싱하면 조용히 실패(캐싱
 * 자체가 무효화)할 수 있음 — 그래서 여러 조각(샤드)으로 나눠서 저장함. */
function getScanLogInvResultStatusCached_() {
  const cache = CacheService.getScriptCache();
  const metaKey = 'scanLogIRS_v2_meta';
  const meta = cache.get(metaKey);
  if (meta) {
    try {
      const shardCount = JSON.parse(meta).shards;
      let rows = [];
      let ok = true;
      for (let s = 0; s < shardCount; s++) {
        const shard = cache.get('scanLogIRS_v2_' + s);
        if (shard === null) { ok = false; break; } // 샤드 하나라도 만료됐으면 전체를 무효로 취급
        rows = rows.concat(JSON.parse(shard));
      }
      if (ok) return rows;
    } catch (e) { /* 손상 시 새로 만듦 */ }
  }
  const sl = scanlogSheet_();
  const slLast = sl.getLastRow();
  const rows = slLast >= 2 ? sl.getRange(2, 9, slLast - 1, 3).getValues() : []; // I:Invoice, J:Result, K:Status
  try {
    const CHUNK = 1500; // 3개 컬럼 기준 — 샤드 1개가 대략 50~60KB 이내로 유지되는 크기
    const shardCount = Math.max(1, Math.ceil(rows.length / CHUNK));
    for (let s = 0; s < shardCount; s++) {
      cache.put('scanLogIRS_v2_' + s, JSON.stringify(rows.slice(s * CHUNK, (s + 1) * CHUNK)), 20); // ★ 2026-09-03 15초→20초
    }
    cache.put(metaKey, JSON.stringify({ shards: shardCount }), 20); // ★ 2026-09-03 15초→20초
  } catch (e) { /* 캐시 저장 실패해도 계산 결과는 그대로 반환 */ }
  return rows;
}
function getIssueLogRowsCached_() {
  const cache = CacheService.getScriptCache();
  const metaKey = 'issueLogRows_v2_meta';
  const meta = cache.get(metaKey);
  if (meta) {
    try {
      const shardCount = JSON.parse(meta).shards;
      let rows = [];
      let ok = true;
      for (let s = 0; s < shardCount; s++) {
        const shard = cache.get('issueLogRows_v2_' + s);
        if (shard === null) { ok = false; break; }
        rows = rows.concat(JSON.parse(shard));
      }
      if (ok) return rows;
    } catch (e) { /* 손상 시 새로 만듦 */ }
  }
  const il = issuelogSheet_();
  const ilLast = il.getLastRow();
  const rows = ilLast >= 2 ? il.getRange(2, 1, ilLast - 1, 13).getValues() : [];
  try {
    const CHUNK = 400; // 13개 컬럼(사유·메모 등 텍스트 포함)이라 행이 커서 더 작게 나눔
    const shardCount = Math.max(1, Math.ceil(rows.length / CHUNK));
    for (let s = 0; s < shardCount; s++) {
      cache.put('issueLogRows_v2_' + s, JSON.stringify(rows.slice(s * CHUNK, (s + 1) * CHUNK)), 20); // ★ 2026-09-03 15초→20초
    }
    cache.put(metaKey, JSON.stringify({ shards: shardCount }), 20); // ★ 2026-09-03 15초→20초
  } catch (e) { /* 캐시 저장 실패해도 계산 결과는 그대로 반환 */ }
  return rows;
}

/* ★ 2026-10-07 신규 — Insp. End 값을 팝업용 짧은 표기('yyyy-MM-dd HH:mm')로. Date면 포맷, 문자열이면 앞 16자(초 제거). */
function _fmtInspEndShort_(v) {
  if (!v) return '';
  const tz = scriptTz_();
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return isNaN(v) ? '' : fmtDate_(v, tz, 'yyyy-MM-dd HH:mm');
  }
  const str = String(v).trim();
  const m = str.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
  return m ? (m[1] + ' ' + m[2]) : str;
}

function getSalesInvoiceDetail(invoice) {
  __DIAG__ = []; // ★ 2026-09-24 신규 — 이 호출 한 건의 진단 로그만 담기게 매번 리셋(board.html의 getInvoiceItemStatus와 동일한 방식)
  const _t0 = Date.now();
  try {
    invoice = String(invoice || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };

    // ★ 2026-08-19 신규(긴급) — "Too many simultaneous invocations: Spreadsheets"
    //   실제로 발생 확인됨. 이 함수도 여러 시트(Jobs/BatchItems/IssueLog/Dims)를
    //   조합해 계산하는 무거운 함수라, 6초 캐시로 스프레드시트 동시 접근 자체를 줄임.
    // ★ 2026-09-24 수정(핵심) — 이 캐시 자체도 "95000자 넘으면 저장 안 함" 버그가
    //   있었음(보통 작지만, 이슈·디멘션이 많은 인보이스는 넘을 수 있어 일관성 있게
    //   청크 방식으로 통일). 진짜 원인은 아래에서 이 함수가 내부적으로 부르는
    //   getJobsInvoiceRowIndex_/getBatchCustomersInvoiceRowIndex_ 쪽의 같은 버그였음
    //   (Jobs/BatchCustomers 전체 인덱스가 훨씬 커서 실제로 매번 걸리고 있었음) —
    //   그쪽도 같이 고쳤고, 아래 診 로그로 실제 어느 단계가 느렸는지 확인 가능.
    const _cache = CacheService.getScriptCache();
    const _cacheKey = 'salesInvDetail_v1_' + invoice;
    const _cached = _cacheGetChunked_(_cache, _cacheKey);
    if (_cached) {
      _diagPush_('전체 결과 캐시 HIT — ' + (Date.now() - _t0) + 'ms');
      const _hit = JSON.parse(_cached);
      _hit.diag = __DIAG__.slice();
      return _hit;
    }
    _diagPush_('전체 결과 캐시 MISS — 아래부터 새로 계산');

    // 1) Jobs 시트에서 기본 정보 + 검수결과
    // ★ 2026-08-03 성능 개선 — 예전엔 인보이스 하나 찾으려고 Jobs 시트 전체
    //   (모든 행 × 모든 컬럼)를 통째로 읽었음. 시트가 계속 커지면서 이게
    //   느려져서 상세조회가 무한 로딩처럼 보이는 원인이 됐음. 이제 인보이스
    //   컬럼 하나만 먼저 좁게 읽어서 행 위치를 찾고, 그 한 행만 읽도록 변경.
    // ★ 2026-09-03 재수정(획기적 속도 개선) — 그래도 매번 컬럼 전체를 훑는 건
    //   여전히 무거웠음. Code.gs의 getJobsInvoiceRowIndex_()(30초 캐시된
    //   인보이스→행번호 인덱스)를 그대로 재사용해서, 반복 조회 시 전체 스캔
    //   자체를 건너뜀 — "상세창 열기 30초" 지연의 핵심 원인.
    let sh = SHEET_();
    let hm = headerMapCached_();
    let lastRow = sh.getLastRow();
    if (lastRow < 2) return { ok: false, error: 'no jobs data' };
    const invCol = hm['invoice'];
    if (!invCol) return { ok: false, error: 'invoice column not found' };

    let jobRowIndex = -1;
    const _tBeforeIdx = Date.now();
    const _invIdx = getJobsInvoiceRowIndex_();
    _diagPush_('getJobsInvoiceRowIndex_ — ' + (Date.now() - _tBeforeIdx) + 'ms (인덱스 항목 ' + Object.keys(_invIdx).length + '개)');
    if (_invIdx[invoice]) {
      jobRowIndex = _invIdx[invoice];
    } else {
      // 인덱스에 없으면(캐시가 아직 못 따라간 경우) 안전하게 전체 스캔으로 한 번 더 확인
      const _tBeforeScan = Date.now();
      const invColVals = sh.getRange(2, invCol, lastRow - 1, 1).getValues();
      for (let i = 0; i < invColVals.length; i++) {
        if (String(invColVals[i][0]).trim() === invoice) { jobRowIndex = i + 2; break; }
      }
      _diagPush_('⚠ 인덱스에 없어서 Jobs 전체 재스캔함 — ' + (Date.now() - _tBeforeScan) + 'ms');
    }
    // ★ 2026-09-03 신규(매니저 요청) — 라이브 Jobs에서 못 찾으면(검수완료 후
    //   30일이 지나 Archive_Jobs로 옮겨졌을 수 있음) 보관함까지 자동으로 이어서
    //   확인함. sales.html 검색창에서 "옛날 오더는 못 찾는다"는 불편이 없도록,
    //   보관 기준(archiveOldJobs)을 짧게 잡아 속도를 확보하면서도 검색은 항상
    //   그대로 되게 함. Archive_Jobs는 archiveOldJobs가 만든 시점의 헤더를 그대로
    //   쓰므로, 라이브 헤더맵(hm)을 그대로 재사용하지 않고 보관함 자체 헤더를
    //   다시 읽어서 정확하게 매칭함.
    if (jobRowIndex < 0) {
      try {
        const archSh = (typeof arcSheet_ === 'function' ? arcSheet_(ARCHIVE_PREFIX + JOBS_SHEET) : _arcMainOrThrow_(ss_(), ARCHIVE_PREFIX + JOBS_SHEET)); // ★ v35
        if (archSh) {
          const archLast = archSh.getLastRow();
          if (archLast >= 2) {
            const archHeaders = archSh.getRange(1, 1, 1, archSh.getLastColumn()).getValues()[0];
            const archHm = {};
            archHeaders.forEach((h, i) => { archHm[normalizeHeaderName_(String(h))] = i + 1; });
            const archInvCol = archHm['invoice'];
            if (archInvCol) {
              const archInvVals = archSh.getRange(2, archInvCol, archLast - 1, 1).getValues();
              for (let i = 0; i < archInvVals.length; i++) {
                if (String(archInvVals[i][0]).trim() === invoice) {
                  jobRowIndex = i + 2;
                  sh = archSh;
                  hm = archHm;
                  break;
                }
              }
            }
          }
        }
      } catch (e) {
        // ★ v35 — 보관용 파일을 못 열면 "없는 오더"가 아니라 오류로 알림(구분)
        // ★ v35 — 보관용 파일 전환이 켜져 있을 때만: 보관함을 읽다 실패하면 "없는 오더"가 아니라 오류로(다시 시도하면 됨). 꺼져 있으면 예전과 똑같이 "찾을 수 없음"
        let _arcOnNow = false; try { _arcOnNow = (typeof arcOn_ === 'function') ? arcOn_() : false; } catch (eOn) { _arcOnNow = true; }
        if (_arcOnNow || /ArchiveStore|보관용 파일/.test(String(e && e.message || e))) return { ok: false, error: 'Archive lookup failed: ' + String(e && e.message || e) };
      }
    }
    if (jobRowIndex < 0) return { ok: false, error: 'Invoice not found: ' + invoice };
    // ★ 2026-11-17 v49(속도) — 헤더 행을 이 요청에서 한 번만 읽음. 예전엔 getFreshColIndex_ 를 11번 불러
    //   매번 '마지막 열 확인 + 헤더 행 읽기'(시트 호출 22번)를 했음 → 오후 시트가 붐빌 때 상세창 5~42초.
    //   여전히 '이 요청 시점의 시트 헤더'를 직접 읽으므로(캐시 아님) 쓰기 쪽과 같은 컬럼을 보는 원칙은 그대로.
    const _sidLc = sh.getLastColumn();
    const jobRow = sh.getRange(jobRowIndex, 1, 1, _sidLc).getValues()[0];
    let _sidHdr = null;
    const _sidCol = function (headerName) {
      if (!_sidHdr) _sidHdr = _sidLc > 0 ? sh.getRange(1, 1, 1, _sidLc).getValues()[0] : [];
      const target = String(headerName).trim().toLowerCase();
      for (let c = 0; c < _sidHdr.length; c++) { if (String(_sidHdr[c]).trim().toLowerCase() === target) return c + 1; }
      return 0;
    };

    function jv(name) { const c = hm[name]; return c ? jobRow[c - 1] : ''; }
    const customer = String(jv('remarks') || '');
    const shipDateRaw = jv('ship date');
    const shipDate = shipDateRaw instanceof Date
      ? fmtDate_(shipDateRaw, scriptTz_(), 'yyyy-MM-dd')
      : String(shipDateRaw || '');
    const method = String(jv('trucking') || '');
    const amount = jv('amount');
    const inspectionRaw = String(jv('inspection') || '').trim();
    const inspector = String(jv('inspector') || '').trim();
    const inspEndRaw = _fmtInspEndShort_(jv('insp end')); // ★ 2026-10-07 — 'Tue Oct 06 2026 16:51:57 GMT-0700 (...)' 같은 긴 표기 대신 'yyyy-MM-dd HH:mm'
    // ★ 2026-09-02 최종 수정 — hm(캐시)이 아니라 시트에서 매번 직접 새로 찾은
    //   컬럼 위치로 읽음. updatePaymentStatus(Code.gs)의 쓰기·getSalesTodayList의
    //   읽기와 전부 같은 함수(getFreshColIndex_)로 통일해서, "쓰기와 읽기가
    //   서로 다른 컬럼을 본다"는 사고 가능성을 구조적으로 없앰. 값이 없으면
    //   (옛날 오더, 또는 아직 아무도 입력 안 한 경우) 반드시 'unpaid'로 안전하게
    //   취급 — "확인 안 됐으면 미납으로 간주"하는 원칙.
    const iPayStatus = _sidCol('PaymentStatus');
    const iPayAt = _sidCol('PaymentStatusUpdatedAt');
    const iPayBy = _sidCol('PaymentStatusUpdatedBy');
    const paymentStatusRaw = iPayStatus ? String(jobRow[iPayStatus - 1] || '').trim().toLowerCase() : '';
    const paymentPaid = paymentStatusRaw === 'paid';
    const paymentUpdatedAt = iPayAt ? String(jobRow[iPayAt - 1] || '').trim() : '';
    const paymentUpdatedBy = iPayBy ? String(jobRow[iPayBy - 1] || '').trim() : '';
    // ★ 2026-10-03 신규(사용자 요청, 시뮬레이션 승인) — 'PU & TK' 전용 박스 수량
    //   (TK/UPS의 전체 Dims 대신 숫자 하나만). 같은 이유로 getFreshColIndex_로
    //   매번 새로 찾아서 쓰기(setPuTkBoxQty, Code.gs)와 항상 같은 컬럼을 보게 함.
    const iPuTkQty = _sidCol('PuTkBoxQty');
    const iPuTkAt = _sidCol('PuTkBoxQtyAt');
    const iPuTkBy = _sidCol('PuTkBoxQtyBy');
    const puTkBoxQty = iPuTkQty ? Number(jobRow[iPuTkQty - 1] || 0) : 0;
    const iPuTkPal = _sidCol('PuTkPalletQty'); // ★ 2026-10-08 — 팔레트 수량
    const puTkPalletQty = iPuTkPal ? Math.max(0, Math.round(Number(jobRow[iPuTkPal - 1]) || 0)) : 0;
    const iPuTkDims = _sidCol('PuTkPalletDims'); // ★ 2026-11-02 v29 — 팔렛별 L×W×H·무게(JSON)
    const puTkPalletDims = iPuTkDims ? _parsePuTkPalletDims_(jobRow[iPuTkDims - 1]) : [];
    // ★ 2026-10-02 긴급 수정 — fmtShortTs_(Code.gs)로 짧은 "MM/dd h:mm a" 형식
    //   통일(길게 찍히는 Date.toString() 버그 수정, fmtShortTs_ 주석 참고).
    const puTkBoxQtyAt = iPuTkAt ? fmtShortTs_(jobRow[iPuTkAt - 1]) : '';
    const puTkBoxQtyBy = iPuTkBy ? String(jobRow[iPuTkBy - 1] || '').trim() : '';
    // ★ 2026-10-07 신규 — 출고(Shipped) 정보. 묶인(LINKED) 오더는 대표(PRIMARY) 인보이스의 값을 그대로 보여줌(목록과 동일 규칙).
    let shippedFlag = false, shippedAtOut = '', shippedByOut = '';
    try {
      const iShp = _sidCol('Shipped');
      const iShpAt = _sidCol('ShippedAt');
      const iShpBy = _sidCol('ShippedBy');
      let srcRow = jobRow;
      try {
        const _lk = (buildDimLinksMap_().childToPrimary || {})[invoice] || '';
        if (_lk && sh.getName() === SHEET_().getName()) {
          const _pr = getJobsInvoiceRowIndex_()[_lk];
          if (_pr) srcRow = sh.getRange(_pr, 1, 1, _sidLc).getValues()[0]; // ★ v49 — 같은 시트라 열 개수 재사용
        }
      } catch (eLk) { /* 대표 조회 실패 시 자기 행 값 사용 */ }
      if (iShp) shippedFlag = !!srcRow[iShp - 1];
      if (shippedFlag) {
        shippedAtOut = iShpAt ? _tsToIso_(srcRow[iShpAt - 1]) : '';
        shippedByOut = iShpBy ? String(srcRow[iShpBy - 1] || '').trim() : '';
      }
    } catch (eShp) { /* 출고 컬럼이 없으면 미출고로 취급 */ }
    // ★ 2026-09-02 진단용 로그 — updatePaymentStatus(Code.gs)가 남기는
    //   [PaymentStatus WRITE] 로그와 이 [PaymentStatus READ] 로그를 Apps
    //   Script 실행 기록에서 나란히 비교하면, 쓰기와 읽기가 서로 다른
    //   row/컬럼을 보고 있는지(예: 같은 인보이스가 여러 행에 중복 존재하는
    //   경우) 바로 확인 가능.
    Logger.log('[PaymentStatus READ] invoice=%s jobRowIndex=%s col=%s rawValue=%s sheetName=%s',
      invoice, jobRowIndex, iPayStatus, paymentStatusRaw, sh.getName());
    // ★ 2026-07-28 신규 — 작업(피킹) 시작일. StartAtISO의 날짜 부분만 추출.
    const startISORaw = jv('startatiso');
    let pickStart = '';
    if (startISORaw instanceof Date && !isNaN(startISORaw)) {
      pickStart = fmtDate_(startISORaw, scriptTz_(), 'yyyy-MM-dd');
    } else {
      const s = String(startISORaw || '').trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) pickStart = s.slice(0, 10);
    }

    // 2) BatchCustomers에서 패킹존 이동 여부 (가장 최근 매치를 사용)
    // ★ 2026-08-03 성능 개선 — 11개 컬럼 전체 대신 인보이스 컬럼만 먼저 좁게 읽음
    // ★ 2026-09-03 재수정(획기적 속도 개선) — Jobs와 동일한 이유로, 인보이스
    //   컬럼 전체를 매번 다시 훑는 대신 30초 캐시된 인덱스를 먼저 확인함.
    //   앞에서부터 순서대로 덮어쓰며 인덱스를 만들어서, 같은 인보이스가 여러
    //   행에 걸쳐 있어도 "가장 마지막(최근) 행"이 자연스럽게 남음 — 기존
    //   "뒤에서부터 찾아서 첫 매치 사용"과 결과가 동일함.
    const bc = bcustSheetSafe_();
    let movedToPacking = false;
    let packStage = 'none'; // ★ 2026-08-24 신규 — none/moved/taken/verified (K/L/M 컬럼을 그대로 신뢰)
    const _tBeforeBcIdx = Date.now();
    const _bcIdx = getBatchCustomersInvoiceRowIndex_();
    _diagPush_('getBatchCustomersInvoiceRowIndex_ — ' + (Date.now() - _tBeforeBcIdx) + 'ms (인덱스 항목 ' + Object.keys(_bcIdx).length + '개)');
    let bcRow = _bcIdx[invoice] || 0;
    // ★ v49 — 인덱스에서 찾았거나, 인덱스를 '방금(이 요청에서) 시트에서 새로' 만들었는데도 없으면 다시 훑을 필요 없음(같은 내용을 또 읽는 것).
    //   캐시된(최대 45초 전) 인덱스에 없을 때만 예전처럼 전체 다시 확인(그 사이 새로 생긴 줄 대비).
    const _bcIdxJustBuilt = __BC_IDX_BUILT_AT_ > 0 && (Date.now() - __BC_IDX_BUILT_AT_) < 5000;
    const bcLast = (bcRow || _bcIdxJustBuilt) ? 0 : bc.getLastRow();
    if (!bcRow && bcLast >= 2) {
      // 인덱스에 없으면(캐시가 아직 못 따라간 경우) 안전하게 전체 스캔으로 한 번 더 확인
      const _tBeforeBcScan = Date.now();
      const bcInvVals = bc.getRange(2, 2, bcLast - 1, 1).getValues();
      for (let i = bcInvVals.length - 1; i >= 0; i--) {
        if (String(bcInvVals[i][0]).trim() === invoice) { bcRow = i + 2; break; }
      }
      _diagPush_('⚠ 인덱스에 없어서 BatchCustomers 전체 재스캔함 — ' + (Date.now() - _tBeforeBcScan) + 'ms');
    }
    if (bcRow) {
      // ★ 2026-08-05 수정(매니저 요청) — K컬럼(핑크, "이동 필요" 표시 시각) 대신
      //   L컬럼(TakenOut, 파랑 "이동 완료" 시각)을 기준으로 판단. 검수팀이
      //   핑크로 바꿔도 출고팀이 실제로 가져가기 전까지는 "이동 완료"가 아님.
      // ★ 2026-09-02 소소한 성능수정 — K/L/M을 각각 따로 부르던 것 3번을 1번으로.
      const klm = bc.getRange(bcRow, 11, 1, 3).getValues()[0];
      const kVal = klm[0], mVal = klm[2];
      movedToPacking = !!klm[1];
      if (mVal) packStage = 'verified';
      else if (movedToPacking) packStage = 'taken';
      else if (kVal) packStage = 'moved';
    }

    // ★ 2026-08-06 긴급 수정 — 예전엔 "BatchCustomers 고객사 명단에 이름이
    //   한 번이라도 올라간 적 있는가"로 hasBatchRecord를 판단했음. 그런데
    //   배치를 만들 때 업로드한 고객사 PDF 목록에는 있었지만, 실제로는 총량
    //   피킹으로 스캔되지 않고 나중에 개별로 처리된 오더도 많음(그런 오더는
    //   TV가 절대 관리 못 하는데도 "배치 소속"으로 잘못 분류돼서 수동 버튼을
    //   영원히 볼 수 없었음). 이제 "실제로 이 인보이스에 대한 스캔(pass) 기록이
    //   ScanLog에 있는가"로 기준을 바꿈 — 진짜 총량피킹으로 처리된 것만
    //   TV 전용으로 분류하고, 나머지는 전부 수동 버튼을 볼 수 있게 함.
    let hasBatchRecord = false;
    try {
      // ★ 2026-09-03 재수정(획기적 속도 개선) — 3개 컬럼으로 줄여도 매번 ScanLog
      //   전체를 다시 읽는 건 여전히 무거웠음(이 세션 동안 스캔이 많이 누적된
      //   시트라 더더욱). 15초 짧은 캐시로 원본 데이터를 담아두고, 반복 조회
      //   시(같은 화면에서 여러 오더를 연달아 열어볼 때 등) 다시 안 읽음.
      const _tBeforeSl = Date.now();
      const slRange = getScanLogInvResultStatusCached_();
      _diagPush_('getScanLogInvResultStatusCached_ — ' + (Date.now() - _tBeforeSl) + 'ms (' + slRange.length + '행)');
      for (let i = 0; i < slRange.length; i++) {
        if (String(slRange[i][0]).trim() !== invoice) continue;
        if (slRange[i][1] === 'pass' && slRange[i][2] !== 'undone') { hasBatchRecord = true; break; }
      }
      // ★ v26 — Step 03 Firestore 방식: 시트에 아직 안 옮겨진(1분 이내) 분류 스캔도 확인
      if (!hasBatchRecord && typeof ss3InvoiceHasPass_ === 'function') hasBatchRecord = ss3InvoiceHasPass_(invoice);
    } catch (e) { /* best-effort */ }

    // ★ 2026-08-06 신규(매니저 요청) — 디멘션이 저장됐다는 건 물리적으로 이미
    //   패킹존에서 박스를 재고 무게를 달았다는 뜻이므로, 논리적으로 "이동 완료"가
    //   당연히 전제됨. 별도 클릭 없이 디멘션 저장 자체를 이동완료의 증거로 인정함
    //   — "디멘션은 저장됐는데 Moved는 No"인 앞뒤 안 맞는 상태를 원천적으로 방지.
    //   (아래 dimsResult 계산이 이 시점엔 아직 안 끝났으므로, 여기선 우선
    //   BatchCustomers/수동표시만 반영하고 디멘션 반영은 함수 맨 끝에서 한 번 더 함)

    // ★ 2026-08-06 신규 — 단독 오더(=실제 스캔 기록 없는 오더)는 위에서 절대
    //   true가 될 수 없으므로, Jobs 시트의 수동 표시(PackingMovedManual)를
    //   OR로 합침.
    let manualMovedAt = '', manualMovedBy = '';
    let verifySkipAt = '', verifySkipBy = '', verifySkipReason = ''; // ★ 2026-10-09
    try {
      const hmManual = headerMapCached_();
      const iManualFlag = hmManual[normalizeHeaderName_('PackingMovedManual')];
      const iManualBy = hmManual[normalizeHeaderName_('PackingMovedManualBy')];
      if (iManualFlag) {
        const v = jobRow[iManualFlag - 1];
        if (v) { movedToPacking = true; manualMovedAt = String(v); if (packStage !== 'verified') packStage = 'taken'; } // ★ 2026-10-09: 이미 검증완료(verified)인 건 되돌리지 않음 // ★ 2026-08-24: 수동표시도 taken으로 취급(총량피킹 배치가 없는 단독오더라 검증스캔 대상 자체가 아님)
      }
      if (iManualBy) manualMovedBy = String(jobRow[iManualBy - 1] || '');
      // ★ 2026-10-09 신규 — 2차 검증 통과(Skip) 기록: 있으면 verified로 취급하고 누가/언제/왜를 함께 내려줌
      const iSkF = hmManual[normalizeHeaderName_('VerifySkipped')];
      const iSkB = hmManual[normalizeHeaderName_('VerifySkippedBy')];
      const iSkR = hmManual[normalizeHeaderName_('VerifySkipReason')];
      if (iSkF && jobRow[iSkF - 1]) {
        verifySkipAt = String(jobRow[iSkF - 1]);
        verifySkipBy = iSkB ? String(jobRow[iSkB - 1] || '') : '';
        verifySkipReason = iSkR ? String(jobRow[iSkR - 1] || '') : '';
        movedToPacking = true; packStage = 'verified';
      }
    } catch (e) { /* best-effort */ }

    // 3) IssueLog에서 이 인보이스의 활성 이슈 상세 (SKU/상품명/바코드/사유/수량)
    // ★ 2026-08-03 성능 개선 — 13개 컬럼 전체를 모든 행에서 읽던 것을, 인보이스
    //   컬럼(H, 8번째)만 먼저 좁게 스캔해서 매칭 행 위치를 찾고, 그 몇 안 되는
    //   매칭 행만 전체 컬럼으로 읽도록 변경 (보통 한 인보이스당 이슈는 몇 건 안 됨).
    // ★ 2026-09-03 재수정(획기적 속도 개선) — 매칭 행만 전체 컬럼으로 읽어도
    //   여전히 IssueLog 전체를 매번 다시 훑고 있었음. 15초 짧은 캐시로 원본
    //   데이터를 담아두고, 반복 조회 시 다시 안 읽음.
    const items = [];
    const _tBeforeIl = Date.now();
    const _ilRows = getIssueLogRowsCached_();
    _diagPush_('getIssueLogRowsCached_ — ' + (Date.now() - _tBeforeIl) + 'ms (' + _ilRows.length + '행)');
    _ilRows.forEach(r => {
      if (String(r[7]).trim() !== invoice) return;
      if (r[12] === 'undone') return;
      items.push({
        sku: r[5] || '', name: r[6] || '', barcode: r[4] || '',
        reason: r[9] || '', qty: Number(r[10]) || 0, note: r[11] || ''
      });
    });
    // ★ 2026-07-28 신규 — IssueLog에서 못 찾았는데 검수결과는 "⚠ ISSUES"인 경우
    //   (archiveOldBatches로 오래된 배치의 IssueLog가 Archive_IssueLog로 옮겨진
    //   경우 등) — Jobs 시트 검수결과 셀에 남아있는 메모(saveInspection이 검수
    //   시점에 한 번 적어둔 것, 절대 안 지워짐)를 대신 파싱해서 최소한의 상세
    //   (사유/바코드/수량)라도 보여줌. SKU/상품명은 BatchItems에서 바코드로
    //   역으로 찾아봄(없으면 바코드만 표시).
    if (items.length === 0 && inspectionRaw.indexOf('ISSUES') >= 0 && jobRowIndex > 0) {
      try {
        const noteCol = hm['inspection'];
        const noteText = noteCol ? sh.getRange(jobRowIndex, noteCol).getNote() : '';
        if (noteText) {
          const lineRe = /^([A-Za-z]+):\s*Barcode\s+(\S+)\s+x\s+(\d+)\s*pcs/;
          noteText.split('\n').forEach(line => {
            const m = line.trim().match(lineRe);
            if (!m) return;
            const reason = m[1].toUpperCase();
            const barcode = m[2];
            const qty = Number(m[3]) || 0;
            items.push({ sku: '', name: '', barcode: barcode, reason: reason, qty: qty, note: '(reconstructed from the saved inspection note — this order was inspected via the manual screen, not total-picking)' });
          });
          // 바코드로 SKU/상품명 역추적. TV 현황판(board.html)도 결국 같은
          // BatchItems 원본을 보고 정확히 표시하므로, 이 인보이스 한정으로
          // 좁혀서 못 찾는 경우가 있어(다른 고객사 행에만 이름이 채워져
          // 있거나 하는 경우) 바코드 하나로 시트 전체에서 매칭하도록 넓힘.
          if (items.length) {
            const nameByBarcode = {};
            function scanForNames_(sh) {
              if (!sh) return;
              const last = sh.getLastRow();
              if (last < 2) return;
              sh.getRange(2, 1, last - 1, 7).getValues().forEach(r => {
                const bc = String(r[4] || '').trim();
                if (!bc) return;
                const existing = nameByBarcode[bc];
                const name = String(r[3] || '').trim();
                if (!existing || (!existing.name && name)) {
                  nameByBarcode[bc] = { sku: r[2], name: r[3] };
                }
              });
            }
            scanForNames_(bitemsSheet_());
            // ★ 2026-07-28 신규 — 라이브 시트에서 못 찾으면, archiveOldBatches로
            //   옮겨진 보관 시트(Archive_BatchItems)까지 같이 찾아봄. 이 이슈가
            //   붙은 오더의 원본 배치가 이미 정리(보관)됐을 경우를 대비.
            const stillMissing = items.some(it => !nameByBarcode[String(it.barcode).trim()]);
            if (stillMissing) {
              try {
                const archiveSh = (typeof arcSheet_ === 'function' ? arcSheet_(ARCHIVE_PREFIX + BITEMS_SHEET) : _arcMainOrThrow_(ss_(), ARCHIVE_PREFIX + BITEMS_SHEET)); // ★ v35
                scanForNames_(archiveSh);
              } catch (e) { /* 보관 시트가 없거나 읽기 실패해도 나머지 응답은 진행 */ }
            }
            items.forEach(it => {
              const found = nameByBarcode[String(it.barcode).trim()];
              if (found && (found.sku || found.name)) { it.sku = found.sku || it.barcode; it.name = found.name || '(no product name on file)'; }
              else { it.sku = it.barcode; it.name = '(product name not available — this issue was recorded through the manual inspection screen, before item detail tracking existed)'; }
            });
          }
        }
      } catch (e) { /* best-effort — 못 읽어도 나머지 응답은 그대로 진행 */ }
    }

    // 4) 디멘션
    // ★ 2026-08-06 신규 — 디멘션 합산. 이 오더가 다른 오더에 "포함"되어 있으면
    //   자기 디멘션이 아니라 대표 오더의 디멘션을 대신 보여줌(읽기 전용).
    const _tBeforeDims = Date.now();
    const dimGroup = getDimGroupDetail_(invoice);
    const dimsOwner = dimGroup.dimsLinkedTo || invoice;
    const dimsResult = getDimensions_(dimsOwner);
    _diagPush_('getDimGroupDetail_+getDimensions_ — ' + (Date.now() - _tBeforeDims) + 'ms');

    // ★ 2026-08-06 신규(매니저 요청) — "디멘션이 저장됐는데 Moved는 No"인
    //   앞뒤 안 맞는 상태를 원천 차단. 디멘션(치수/무게)이 하나라도 저장돼
    //   있다면, 물리적으로 이미 패킹존에서 측정된 것이므로 이동완료로 간주.
    if (dimsResult.dims.length > 0) { movedToPacking = true; if (packStage !== 'verified') packStage = 'taken'; } // ★ 2026-10-09: 더 진행된 단계는 되돌리지 않음

    const _result = {
      ok: true,
      invoice: invoice,
      customer: customer,
      shipDate: shipDate,
      pickStart: pickStart,
      method: method,
      amount: amount,
      inspectionRaw: inspectionRaw,
      inspector: inspector,
      inspEnd: inspEndRaw,
      movedToPacking: movedToPacking,
      packStage: packStage, // ★ 2026-08-24 신규 — none/moved/taken/verified
      hasBatchRecord: hasBatchRecord, // ★ 2026-08-06 신규 — false면 단독 오더(수동 버튼 노출 대상)
      manualMovedAt: manualMovedAt,
      manualMovedBy: manualMovedBy,
      verifySkipAt: verifySkipAt, verifySkipBy: verifySkipBy, verifySkipReason: verifySkipReason, // ★ 2026-10-09
      // ★ 2026-09-02 신규 — PU 결제확인(Order Detail Lookup 전용 표시·수정)
      paymentPaid: paymentPaid,
      paymentUpdatedAt: paymentUpdatedAt,
      paymentUpdatedBy: paymentUpdatedBy,
      // ★ 2026-10-03 신규 — 'PU & TK' 전용 박스 수량
      puTkBoxQty: puTkBoxQty,
      puTkPalletQty: puTkPalletQty, // ★ 2026-10-08
      puTkPalletDims: puTkPalletDims, // ★ 2026-11-02 v29
      shipped: shippedFlag,        // ★ 2026-10-07 — 출고 완료 여부(PU/UPS/PU & TK 팝업의 Shipped 칸)
      shippedAt: shippedAtOut,
      shippedBy: shippedByOut,
      puTkBoxQtyAt: puTkBoxQtyAt,
      puTkBoxQtyBy: puTkBoxQtyBy,
      items: items,
      dims: dimsResult.dims,
      dimsBy: dimsResult.enteredBy,
      dimsAt: dimsResult.enteredAt,
      dimsCount: dimsResult.dims.length,
      // ★ 2026-08-06 신규 — 디멘션 합산 관련 필드
      dimsOwner: dimsOwner,                                 // 실제로 디멘션이 저장된 인보이스(자기 자신이거나 대표)
      dimsLinkedTo: dimGroup.dimsLinkedTo,                  // 내가 포함된 대표 인보이스('' 이면 단독/대표)
      dimsLinkedToCustomer: '',                             // 화면이 getDimCandidates로 따로 채움
      dimsChildren: dimGroup.dimsChildren,                  // 내 디멘션에 포함된 추가 오더 목록
      dimsGroupMembers: _dimGroupMembersFast_(invoice, hm['remarks'], sh), // ★ 2026-10-06 — 묶음 명단(고객사명 포함)을 처음부터 내려줌
      dimsJoinTargets: null,                                // null = 아직 안 불러옴(화면이 비동기로 채움)
      dimsAddCandidates: null
    };
    _diagPush_('전체 서버 처리 완료 — ' + (Date.now() - _t0) + 'ms');
    _result.diag = __DIAG__.slice();
    try {
      const _payload = JSON.stringify(_result);
      // ★ 2026-09-03 신규 — 6초 → 20초로 늘림. 쓰기(updatePaymentStatus 등)가
      //   저장 즉시 이 캐시를 직접 지우도록 이미 돼 있어서(정확성은 보장됨),
      //   TTL을 늘려도 "수정했는데 옛날 값이 보이는" 문제는 안 생기고, 대신
      //   "열었다 닫고 다시 여는" 반복 조회가 훨씬 빨라짐.
      // ★ 2026-09-24 수정(핵심) — 95000자 넘으면 저장 안 하던 걸 청크 저장으로 변경(위와 동일한 이유).
      _cachePutChunked_(CacheService.getScriptCache(), _cacheKey, _payload, 30); // ★ 2026-09-03 20초→30초
    } catch (eCache) { /* 캐시 저장 실패해도 정상 응답은 그대로 나감 */ }
    return _result;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e), diag: __DIAG__.slice() };
  }
}

/* =====================================================================
 * ★★★ 2026-08-06 신규 — 디멘션 합산(대표 인보이스 + 포함 오더) ★★★
 *
 * [왜 필요한가]
 * 같은 고객사가 하루에 오더를 나눠서 내는 경우(원 오더 + 추가 오더)가 잦은데,
 * 실제 출고는 팔렛/박스에 같이 실려 나감. 그런데 예전 구조는 Dimensions 시트가
 * "인보이스 1개 = 디멘션 1세트"로만 묶여 있어서, 작업자가 같은 팔렛 정보를
 * 인보이스마다 중복 입력하거나 한쪽만 입력하고 빠뜨리는 문제가 있었음.
 *
 * [해결 방식]
 * Dimensions 시트는 그대로 두고(기존 로직 영향 0), DimLinks 시트를 새로 만들어
 * "추가 오더 → 대표 오더" 관계만 저장함. 디멘션 실물 데이터는 항상 대표
 * 인보이스 한 곳에만 저장되고, 추가 오더는 조회 시점에 대표 것을 물려받음.
 *
 * [중요 — 자동보관 규칙과의 연결]
 * buildDimsExistsMap_()에 상속 로직을 넣었기 때문에, listJobs(메인 대시보드
 * 자동보관), getSalesTodayList, getSalesOverview 전부 자동으로 같이 적용됨.
 * 즉 추가 오더도 대표 오더의 "디멘션 저장 시각"을 그대로 물려받아서, 한 그룹이
 * 같은 날 같이 보관 처리됨(한쪽만 남거나 한쪽만 사라지는 사고 방지).
 * ===================================================================== */

const DIMLINKS_SHEET = 'DimLinks';
function dimLinksSheet_() {
  return ensureBatchSheet_(DIMLINKS_SHEET, ['Invoice', 'PrimaryInvoice', 'LinkedBy', 'LinkedAt']);
}

/* ---------------------------------------------------------------------
 * dimMethodKey_(method) — 배송방법 정규화.
 * 매니저 확인 사항: "배송방법이 다른 오더끼리는 묶을 수 없음".
 * TRUCKING과 TK는 같은 것(팔렛)이므로 하나로 취급.
 * ------------------------------------------------------------------- */
function dimMethodKey_(method) {
  const m = String(method || '').trim().toUpperCase();
  if (m === 'TRUCKING' || m === 'TK') return 'TK';
  return m;
}

/* ---------------------------------------------------------------------
 * dimCustomerKey_(name) — 고객사명 비교용 정규화(대소문자/공백/쉼표·마침표 무시).
 * "Blooming Cosmetics"와 "BLOOMING COSMETICS,"를 같은 곳으로 보기 위함.
 * ------------------------------------------------------------------- */
function dimCustomerKey_(name) {
  return String(name || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/* ---------------------------------------------------------------------
 * buildDimLinksMap_() — DimLinks 시트를 한 번 읽어서 양방향 맵으로.
 * childToPrimary: { 추가오더: 대표오더 }
 * primaryToChildren: { 대표오더: [추가오더, ...] }
 * ------------------------------------------------------------------- */
// ★ 2026-09-03 신규(획기적 속도 개선) — DimLinks 전체를 매번 다시 훑는 대신 20초 캐싱
function buildDimLinksMap_() {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'dimLinksMap_v1';
  const cached = _cacheGetChunked_(cache, cacheKey); // ★ 2026-09-25 신규 — 95000자 가드 버그 일괄 수정(청크 캐시)
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* 캐시 손상 시 새로 만듦 */ }
  }
  const childToPrimary = {};
  const primaryToChildren = {};
  try {
    const sh = dimLinksSheet_();
    const last = sh.getLastRow();
    if (last >= 2) {
      sh.getRange(2, 1, last - 1, 4).getValues().forEach(r => {
        const child = String(r[0] || '').trim();
        const primary = String(r[1] || '').trim();
        if (!child || !primary || child === primary) return;
        childToPrimary[child] = primary;
        if (!primaryToChildren[primary]) primaryToChildren[primary] = [];
        if (primaryToChildren[primary].indexOf(child) < 0) primaryToChildren[primary].push(child);
      });
    }
  } catch (e) { /* best-effort */ }
  const result = { childToPrimary: childToPrimary, primaryToChildren: primaryToChildren };
  try {
    const payload = JSON.stringify(result);
    _cachePutChunked_(cache, cacheKey, payload, 30); // ★ 2026-09-25 신규 — 95000자 가드 제거(청크 캐시, 이전: 20초→30초)
  } catch (e) { /* 캐시 저장 실패해도 계산 결과는 그대로 반환 */ }
  return result;
}

/* ---------------------------------------------------------------------
 * resolveDimPrimary_(invoice, links) — 이 인보이스가 속한 그룹의 대표를 반환.
 * 단독이면 자기 자신. 2단 체인은 애초에 만들지 않지만, 혹시 생겨도
 * 무한루프 없이 끝까지 따라가도록 최대 5단계까지만 추적.
 * ------------------------------------------------------------------- */
function resolveDimPrimary_(invoice, links) {
  let cur = String(invoice || '').trim();
  for (let i = 0; i < 5; i++) {
    const next = links.childToPrimary[cur];
    if (!next || next === cur) break;
    cur = next;
  }
  return cur;
}

/* ---------------------------------------------------------------------
 * dimJobsSnapshot_() — Jobs 시트에서 후보 추천에 필요한 최소 필드만 읽음.
 * 인보이스 상세조회를 열 때마다 매번 전체를 다시 읽으면 느려지므로 60초 캐시.
 * ------------------------------------------------------------------- */
function dimJobsSnapshot_() {
  try {
    const cache = CacheService.getScriptCache();
    const cached = _cacheGetChunked_(cache, 'dimJobsSnapshot_v2'); // ★ 2026-09-25 신규 — 95000자류 가드 버그 일괄 수정(청크 캐시)
    if (cached) { try { return JSON.parse(cached); } catch (e) { /* 파싱 실패 시 새로 조회 */ } }
  } catch (e) { /* 캐시 없어도 계속 진행 */ }

  const out = [];
  try {
    const sh = SHEET_();
    const hdr = headerMapCached_();
    const norm = normalizeHeaderName_;
    const last = sh.getLastRow();
    if (last < 2) return out;
    const n = last - 1;
    // ★ 2026-11-24 v57(속도 — getDimCandidates 9~12초) — 예전엔 필요한 7칸을 칸마다 따로 읽었음(시트 호출 7번).
    //   이제 7칸을 덮는 한 덩어리를 한 번에 읽고 칸을 잘라 씀(시트 호출 1번). 읽는 값·결과는 같음.
    const _cols = ['Invoice', 'Remarks', 'Ship Date', 'Trucking', 'Inspection', 'Insp. End', 'archived'].map(h => hdr[norm(h)]).filter(c => c);
    let _blk = null, _minC = 0;
    if (_cols.length) {
      _minC = Math.min.apply(null, _cols);
      const _maxC = Math.max.apply(null, _cols);
      _blk = sh.getRange(2, _minC, n, _maxC - _minC + 1).getValues();
    }
    const col = c => (c && _blk ? _blk.map(r => [r[c - _minC]]) : null);

    const inv   = col(hdr[norm('Invoice')]);
    if (!inv) return out;
    const rem   = col(hdr[norm('Remarks')]);
    const ship  = col(hdr[norm('Ship Date')]);
    const truck = col(hdr[norm('Trucking')]);
    const insp  = col(hdr[norm('Inspection')]);
    const end   = col(hdr[norm('Insp. End')]);
    const arch  = col(hdr[norm('archived')]);
    const tz = scriptTz_();

    for (let i = 0; i < n; i++) {
      const invoice = String(inv[i][0] || '').trim();
      if (!invoice) continue;
      let archived = false;
      if (arch) {
        const a = String(arch[i][0] || '').trim().toLowerCase();
        archived = (a === 'true' || a === '1' || a === 'y' || a === 'yes');
      }
      const sRaw = ship ? ship[i][0] : '';
      const shipDate = (sRaw instanceof Date && !isNaN(sRaw))
        ? fmtDate_(sRaw, tz, 'yyyy-MM-dd')
        : String(sRaw || '').trim().slice(0, 10);
      let inspDate = '';
      const eRaw = end ? end[i][0] : '';
      if (eRaw instanceof Date && !isNaN(eRaw)) {
        inspDate = fmtDate_(eRaw, tz, 'yyyy-MM-dd');
      } else {
        const m = String(eRaw || '').match(/\d{4}-\d{2}-\d{2}/);
        if (m) inspDate = m[0];
      }
      // ★ 2026-08-06 성능 수정 — 예전엔 Jobs 시트의 모든 행(보관된 오래된 건 포함)을
      //   전부 담았음. 그 결과 배열이 수천 건으로 커지고, CacheService 1건당 100KB
      //   제한을 넘겨 캐시 저장이 조용히 실패해서, 상세조회를 열 때마다 시트 전체를
      //   처음부터 다시 읽는 상태가 됐음 → 25초 타임아웃의 직접 원인.
      //   후보는 "아직 살아있는(보관 안 된) 디멘션 필요 오더"만 대상이므로 미리 거름.
      if (archived) continue;
      const methodKey = dimMethodKey_(truck ? truck[i][0] : '');
      if (!methodKey || methodKey === 'PU') continue;
      out.push({
        invoice: invoice,
        customer: String(rem ? rem[i][0] : '').trim(),
        shipDate: shipDate,
        inspDate: inspDate,
        method: methodKey,
        archived: false,
        inspected: !!String(insp ? insp[i][0] : '').trim()
      });
    }
  } catch (e) { /* best-effort */ }

  // ★ 2026-09-25 수정 — "캐시가 넘칠 것 같으면 저장을 아예 안 함" 방식이었던 걸
  //   청크 캐시로 교체(다른 곳과 동일한 근본 수정). 이제 후보 수가 아무리 많아도
  //   항상 정상적으로 캐시됨.
  try {
    const payload = JSON.stringify(out);
    _cachePutChunked_(CacheService.getScriptCache(), 'dimJobsSnapshot_v2', payload, 120);
  } catch (e) { /* 무시 */ }
  return out;
}

/* ---------------------------------------------------------------------
 * findDimCandidates_(me, snapshot, dimsMap, links)
 *
 * 매니저 확인 사항 반영:
 *  - 추천 기준 = 같은 고객사 + (같은 검수일 또는 같은 출고일)
 *  - 둘 다 일치하면 최우선(score 2), 하나만 일치하면 그 다음(score 1)
 *  - 배송방법이 다르면 아예 후보에서 제외
 *
 * 반환:
 *  joinTargets   — "내가 저쪽에 들어갈 수 있는" 후보 (내가 디멘션 없을 때)
 *  addCandidates — "저쪽을 내 디멘션에 넣을 수 있는" 후보 (내가 대표일 때)
 * ------------------------------------------------------------------- */
function findDimCandidates_(me, snapshot, dimsMap, links) {
  const joinTargets = [];
  const addCandidates = [];
  if (!me || !me.invoice) return { joinTargets: joinTargets, addCandidates: addCandidates };

  const myKey = dimCustomerKey_(me.customer);
  const myMethod = dimMethodKey_(me.method);
  if (!myKey || !myMethod || myMethod === 'PU') return { joinTargets: joinTargets, addCandidates: addCandidates };

  const myOwnDims = ((dimsMap[me.invoice] || {}).inherited ? 0 : ((dimsMap[me.invoice] || {}).count || 0));
  const iAmChild = !!links.childToPrimary[me.invoice];

  snapshot.forEach(o => {
    if (o.invoice === me.invoice) return;
    if (o.archived) return;
    if (dimCustomerKey_(o.customer) !== myKey) return;
    if (dimMethodKey_(o.method) !== myMethod) return;

    const sameShip = !!(me.shipDate && o.shipDate && me.shipDate === o.shipDate);
    const sameInsp = !!(me.inspDate && o.inspDate && me.inspDate === o.inspDate);
    if (!sameShip && !sameInsp) return;

    const score = (sameShip ? 1 : 0) + (sameInsp ? 1 : 0);
    const theirPrimary = resolveDimPrimary_(o.invoice, links);
    const theirGroupDims = (dimsMap[theirPrimary] || {}).count || 0;
    const theirOwnDims = ((dimsMap[o.invoice] || {}).inherited ? 0 : ((dimsMap[o.invoice] || {}).count || 0));

    const base = {
      invoice: o.invoice, customer: o.customer, shipDate: o.shipDate, inspDate: o.inspDate,
      method: o.method, sameShip: sameShip, sameInsp: sameInsp, score: score,
      dimsCount: theirOwnDims, groupPrimary: theirPrimary,
      isChild: theirPrimary !== o.invoice, groupDimsCount: theirGroupDims
    };

    // 내가 아직 어디에도 안 묶였고 내 디멘션도 없을 때 → 저쪽에 들어갈 수 있음
    if (!iAmChild && myOwnDims === 0) joinTargets.push(base);

    // 내가 대표(내 디멘션이 있음)일 때 → 저쪽이 단독이고 디멘션이 없어야 넣을 수 있음
    if (!iAmChild && myOwnDims > 0 && !base.isChild && theirGroupDims === 0) addCandidates.push(base);
  });

  const sorter = (a, b) => (b.score - a.score) || String(a.invoice).localeCompare(String(b.invoice));
  joinTargets.sort((a, b) => (b.groupDimsCount > 0 ? 1 : 0) - (a.groupDimsCount > 0 ? 1 : 0) || sorter(a, b));
  addCandidates.sort(sorter);
  return { joinTargets: joinTargets.slice(0, 8), addCandidates: addCandidates.slice(0, 8) };
}

/* ---------------------------------------------------------------------
 * linkDimensions(data) — 두 오더를 하나의 디멘션 그룹으로 묶음.
 * data: { invoice, target, by }
 *
 * 대표(primary) 결정 규칙 — 매니저 확인 사항 반영:
 *  1) 한쪽에만 디멘션이 있으면 → 디멘션이 있는 쪽이 대표
 *  2) 양쪽 다 없으면 → 먼저 나온(인보이스 번호가 빠른) 쪽이 자동으로 대표
 *  3) 양쪽 다 디멘션이 있으면 → 거부(어느 쪽을 버릴지 시스템이 판단하면 안 됨)
 * 대표를 바꾸고 싶으면 setDimPrimary()를 쓰면 됨.
 * ------------------------------------------------------------------- */
function linkDimensions(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  let result;
  let mirrorArgs = null; // ★ 세션D 신규 — 락 밖에서 Firestore 처리하기 위해 스코프 확장
  let groupDocForFirestore = null;
  try {
    const invoice = String((data && data.invoice) || '').trim();
    const targetRaw = String((data && data.target) || '').trim();
    const by = String((data && data.by) || 'Packing').trim();
    if (!invoice || !targetRaw) return { ok: false, error: 'invoice and target are required' };
    if (invoice === targetRaw) return { ok: false, error: '같은 인보이스끼리는 묶을 수 없습니다.' };

    const snapshot = dimJobsSnapshot_();
    const byInv = {};
    snapshot.forEach(o => { byInv[o.invoice] = o; });
    const a = byInv[invoice];
    const b = byInv[targetRaw];
    if (!a) return { ok: false, error: '오더를 찾을 수 없습니다: ' + invoice };
    if (!b) return { ok: false, error: '오더를 찾을 수 없습니다: ' + targetRaw };

    // 배송방법이 다르면 거부 (팔렛과 박스는 단위가 달라 합산이 성립하지 않음)
    if (dimMethodKey_(a.method) !== dimMethodKey_(b.method)) {
      return { ok: false, error: '배송방법이 다릅니다 (' + a.method + ' vs ' + b.method + '). 같은 방법끼리만 묶을 수 있습니다.' };
    }
    if (dimMethodKey_(a.method) === 'PU') {
      return { ok: false, error: 'Pick Up(PU) 오더는 디멘션이 필요 없어 묶을 수 없습니다.' };
    }

    const links = buildDimLinksMap_();
    const dimsMap = buildDimsExistsMap_();

    const targetPrimary = resolveDimPrimary_(targetRaw, links);
    const myPrimary = resolveDimPrimary_(invoice, links);
    if (targetPrimary === myPrimary) return { ok: false, error: '이미 같은 그룹으로 묶여 있습니다.' };

    const ownDims = (inv) => {
      const d = dimsMap[inv] || {};
      return d.inherited ? 0 : (d.count || 0);
    };
    const myDims = ownDims(myPrimary);
    const targetDims = ownDims(targetPrimary);

    if (myDims > 0 && targetDims > 0) {
      return { ok: false, error: '양쪽 모두 디멘션이 입력되어 있습니다. 남길 쪽을 정하고 다른 쪽 디멘션을 먼저 삭제해 주세요.' };
    }

    let primary, child;
    if (targetDims > 0) { primary = targetPrimary; child = myPrimary; }
    else if (myDims > 0) { primary = myPrimary; child = targetPrimary; }
    else {
      // 둘 다 디멘션 없음 → 먼저 나온(번호가 빠른) 인보이스를 대표로
      const pair = [myPrimary, targetPrimary].sort((x, y) => String(x).localeCompare(String(y)));
      primary = pair[0]; child = pair[1];
    }

    // child 쪽에 딸린 기존 포함오더들도 통째로 새 대표에게 넘김
    const moving = [child].concat(links.primaryToChildren[child] || []);
    const sh = dimLinksSheet_();
    const last = sh.getLastRow();
    if (last >= 2) {
      const rows = sh.getRange(2, 1, last - 1, 2).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        const c = String(rows[i][0] || '').trim();
        if (moving.indexOf(c) >= 0) sh.deleteRow(i + 2);
      }
    }
    const now = batchNow_();
    const newRows = moving.map(c => [c, primary, by, now]);
    if (newRows.length) {
      sh.getRange(sh.getLastRow() + 1, 1, newRows.length, 4).setValues(newRows);
    }
    bumpVersionKeepRowIdx_();
    try { CacheService.getScriptCache().remove('salesToday_cache_v1_meta'); } catch (e) { /* 무시 */ } // ★ 2026-09-25 재검토 수정 — 청크 캐시는 메타 키만 지우면 됨
    mirrorArgs = [primary].concat(moving);
    // ★ 세션D 신규 — packTogether 그룹을 Firestore groups 컬렉션에 이중쓰기.
    //   groupId=대표 인보이스 번호(DimLinks와 동일한 자연키). best-effort —
    //   락 밖(아래)에서 처리해서 다른 작업자의 저장을 기다리게 하지 않음.
    groupDocForFirestore = {
      groupId: primary,
      doc: {
        type: 'packTogether', primary: primary, members: [primary].concat(moving),
        method: dimMethodKey_(a.method), updatedBy: by, updatedAt: now,
      },
    };
    result = { ok: true, primary: primary, linked: moving };
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
  // ★ 세션A 신규 — 대표(primary)와 새로 편입된 오더 전체(moving)의 상세조회
  //   미러를 갱신. 그룹 연결은 여러 인보이스의 dimsCount/movedToPacking 표시에
  //   동시에 영향을 주므로, 관련된 모든 인보이스를 한 번에 갱신해야 함.
  //   ★ 세션D 재수정 — 예전엔 락 안에서 실행했음(다른 작업자의 저장을 불필요
  //   하게 기다리게 함). logIssue 등과 동일한 원칙으로 락 해제 후로 이동.
  if (mirrorArgs) {
    try { syncSalesInvoiceDetailMirror_(mirrorArgs); } catch (eMirror) { /* best-effort */ }
  }
  if (groupDocForFirestore) {
    try { writeGroupDoc_(groupDocForFirestore.groupId, groupDocForFirestore.doc); } catch (eGroup) { /* best-effort */ }
  }
  return result;
}

/* ---------------------------------------------------------------------
 * unlinkDimensions(data) — 포함되어 있던 추가 오더를 다시 단독으로 되돌림.
 * 매니저 요청: "고객이 마음이 바뀌어서 별도로 보내달라는 경우가 있다."
 * data: { invoice, by }
 * 디멘션 실물은 대표 쪽에 그대로 남고, 이 오더만 그룹에서 빠짐
 * (= 디멘션 미입력 상태로 돌아감).
 * ------------------------------------------------------------------- */
function unlinkDimensions(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  let result;
  let mirrorArgs = null; // ★ 세션D 신규 — 락 밖에서 Firestore 처리하기 위해 스코프 확장
  let groupDocForFirestore = null;
  try {
    const invoice = String((data && data.invoice) || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };
    // ★ 세션A 신규 — 행을 지우기 전에 "지금까지 속해 있던 대표"를 먼저
    //   파악해둠. 삭제 후에는 DimLinks에서 이 관계가 사라져서 알아낼 수 없음 —
    //   그리고 그 대표 쪽 상세조회도 이 오더가 빠졌다는 걸 반영해야 함.
    let oldPrimary = invoice;
    try { oldPrimary = resolveDimPrimary_(invoice, buildDimLinksMap_()); } catch (eResolve) { /* best-effort */ }
    const sh = dimLinksSheet_();
    const last = sh.getLastRow();
    let removed = 0;
    if (last >= 2) {
      const rows = sh.getRange(2, 1, last - 1, 1).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        if (String(rows[i][0] || '').trim() === invoice) { sh.deleteRow(i + 2); removed++; }
      }
    }
    if (!removed) return { ok: false, error: '이 오더는 어디에도 포함되어 있지 않습니다.' };
    bumpVersionKeepRowIdx_();
    // ★ 세션D 버그 수정 — 예전엔 방금 바뀐 DimLinks를 다시 읽을 때 이 캐시를
    //   전혀 안 지워서, 최대 30초간 예전(끊기기 전) 관계가 그대로 보일 수
    //   있는 잠재 버그가 있었음(이번에 groups 갱신 로직을 만들면서 발견).
    //   linkDimensions/setDimPrimary도 동일하게 지금 이 세션에서 같이 고침.
    try { CacheService.getScriptCache().remove('dimLinksMap_v1_meta'); } catch (e) { /* 무시 */ } // ★ 2026-09-25 수정 — 청크 캐시는 메타 키만 지우면 됨
    try { CacheService.getScriptCache().remove('salesToday_cache_v1_meta'); } catch (e) { /* 무시 */ } // ★ 2026-09-25 재검토 수정 — 청크 캐시는 메타 키만 지우면 됨
    mirrorArgs = [invoice, oldPrimary];
    // ★ 세션D 신규 — 그룹에서 빠진 뒤의 최신 구성원으로 groups 컬렉션 갱신.
    //   방금 캐시를 지웠으므로 이 조회는 항상 최신 DimLinks 상태를 반영함.
    try {
      const freshLinks = buildDimLinksMap_();
      const remainingMembers = [oldPrimary].concat(freshLinks.primaryToChildren[oldPrimary] || []);
      groupDocForFirestore = {
        groupId: oldPrimary,
        doc: { type: 'packTogether', primary: oldPrimary, members: remainingMembers, updatedBy: '', updatedAt: batchNow_() },
      };
    } catch (eGroupBuild) { /* best-effort — groups 갱신 실패해도 unlink 자체는 이미 성공 */ }
    result = { ok: true, removed: removed };
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
  // ★ 세션A 신규 — 관계가 끊어진 이 오더 자신과, 예전 대표(oldPrimary)의
  //   상세조회를 함께 갱신. best-effort — 실패해도 unlink 자체는 이미 성공.
  //   ★ 세션D 재수정 — 락 해제 후로 이동(logIssue 등과 동일한 원칙).
  if (mirrorArgs) {
    try { syncSalesInvoiceDetailMirror_(mirrorArgs); } catch (eMirror) { /* best-effort */ }
  }
  if (groupDocForFirestore) {
    try { writeGroupDoc_(groupDocForFirestore.groupId, groupDocForFirestore.doc); } catch (eGroup) { /* best-effort */ }
  }
  return result;
}

/* ---------------------------------------------------------------------
 * setDimPrimary(data) — 그룹의 대표 인보이스를 바꿈.
 * 매니저 요청: "먼저 나온 인보이스 자동 지정이고, 그 다음에 작업자가
 * 선택할 수 있는 기능도 있으면 좋겠다."
 * data: { invoice, by }  ← invoice가 새 대표가 됨
 * 디멘션 실물 행(Dimensions 시트)의 Invoice 값을 새 대표로 옮기고,
 * DimLinks를 새 대표 기준으로 다시 씀. 그룹 구성원은 그대로 유지됨.
 * ------------------------------------------------------------------- */
function setDimPrimary(data) {
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  lock.waitLock(10000);
  let result;
  let mirrorArgs = null; // ★ 세션D 신규 — 락 밖에서 Firestore 처리하기 위해 스코프 확장
  let groupDocForFirestore = null;
  try {
    const invoice = String((data && data.invoice) || '').trim();
    const by = String((data && data.by) || 'Packing').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };

    const links = buildDimLinksMap_();
    const oldPrimary = resolveDimPrimary_(invoice, links);
    if (oldPrimary === invoice) return { ok: false, error: '이미 대표 인보이스입니다.' };

    const members = [oldPrimary].concat(links.primaryToChildren[oldPrimary] || []);
    if (members.indexOf(invoice) < 0) return { ok: false, error: '같은 그룹이 아닙니다.' };

    // 1) 디멘션 실물 행을 새 대표 이름으로 옮김
    const dsh = dimensionsSheet_();
    const dLast = dsh.getLastRow();
    if (dLast >= 2) {
      const invCol = dsh.getRange(2, 1, dLast - 1, 1).getValues();
      for (let i = 0; i < invCol.length; i++) {
        if (String(invCol[i][0] || '').trim() === oldPrimary) dsh.getRange(i + 2, 1).setValue(invoice);
      }
    }

    // 2) DimLinks를 새 대표 기준으로 다시 씀
    const sh = dimLinksSheet_();
    const last = sh.getLastRow();
    if (last >= 2) {
      const rows = sh.getRange(2, 1, last - 1, 1).getValues();
      for (let i = rows.length - 1; i >= 0; i--) {
        if (members.indexOf(String(rows[i][0] || '').trim()) >= 0) sh.deleteRow(i + 2);
      }
    }
    const now = batchNow_();
    const newRows = members.filter(m => m !== invoice).map(m => [m, invoice, by, now]);
    if (newRows.length) {
      sh.getRange(sh.getLastRow() + 1, 1, newRows.length, 4).setValues(newRows);
    }
    bumpVersionKeepRowIdx_();
    // ★ 세션D 버그 수정 — linkDimensions/unlinkDimensions와 동일한 이유로
    //   추가(예전엔 방금 바뀐 DimLinks를 다시 읽을 때 이 캐시를 전혀 안 지웠음).
    try { CacheService.getScriptCache().remove('dimLinksMap_v1_meta'); } catch (e) { /* 무시 */ } // ★ 2026-09-25 수정 — 청크 캐시는 메타 키만 지우면 됨
    try { CacheService.getScriptCache().remove('salesToday_cache_v1_meta'); } catch (e) { /* 무시 */ } // ★ 2026-09-25 재검토 수정 — 청크 캐시는 메타 키만 지우면 됨
    mirrorArgs = members;
    // ★ 세션D 신규 — 대표가 바뀌었으므로 새 대표(invoice) ID로 groups 문서를
    //   씀. 예전 대표(oldPrimary) ID의 옛 문서는 그대로 남는데(고아 문서),
    //   지금은 "데이터를 쌓기 시작"하는 게 목적이라 완벽한 정리는 세션E로
    //   미룸(주석에 명시) — 최신 상태를 보려면 항상 현재 대표 ID로 조회하면 됨.
    groupDocForFirestore = {
      groupId: invoice,
      doc: { type: 'packTogether', primary: invoice, members: members, updatedBy: by, updatedAt: now },
    };
    result = { ok: true, primary: invoice, members: members };
  } catch (e) {
    result = { ok: false, error: String(e && e.message || e) };
  } finally {
    lock.releaseLock();
  }
  // ★ 세션A 신규 — 그룹 구성원 전체(members에 oldPrimary + 나머지 child 전부
  //   포함, invoice 자신도 이미 members 안에 들어있음)의 상세조회를 함께
  //   갱신. 대표 교체로 모든 구성원의 dimsOwner/dimsLinkedTo 표시가 바뀌므로
  //   한 명이라도 빠짐없이 갱신해야 함. best-effort.
  //   ★ 세션D 재수정 — 락 해제 후로 이동(logIssue 등과 동일한 원칙).
  if (mirrorArgs) {
    try { syncSalesInvoiceDetailMirror_(mirrorArgs); } catch (eMirror) { /* best-effort */ }
  }
  if (groupDocForFirestore) {
    try { writeGroupDoc_(groupDocForFirestore.groupId, groupDocForFirestore.doc); } catch (eGroup) { /* best-effort */ }
  }
  return result;
}

/* ---------------------------------------------------------------------
 * cleanupOrphanDimLinks_() — 대표 쪽 디멘션이 자동삭제(2일 경과)로 사라졌는데
 * 연결 정보만 남는 경우를 정리. autoDeleteOldDimensions() 끝에서 호출됨.
 * ------------------------------------------------------------------- */
function cleanupOrphanDimLinks_() {
  try {
    const sh = dimLinksSheet_();
    const last = sh.getLastRow();
    if (last < 2) return 0;
    const alive = {};
    const dsh = dimensionsSheet_();
    const dLast = dsh.getLastRow();
    if (dLast >= 2) {
      dsh.getRange(2, 1, dLast - 1, 1).getValues().forEach(r => {
        const v = String(r[0] || '').trim();
        if (v) alive[v] = true;
      });
    }
    const rows = sh.getRange(2, 1, last - 1, 2).getValues();
    let removed = 0;
    for (let i = rows.length - 1; i >= 0; i--) {
      const primary = String(rows[i][1] || '').trim();
      if (!alive[primary]) { sh.deleteRow(i + 2); removed++; }
    }
    if (removed) Logger.log('cleanupOrphanDimLinks_: ' + removed + '건 정리됨');
    return removed;
  } catch (e) {
    Logger.log('cleanupOrphanDimLinks_ 오류: ' + String(e && e.message || e));
    return 0;
  }
}

/* ★ 2026-10-06 신규 — 상세조회 응답에 "같은 팔렛에 묶인 오더 명단"을 바로 담음(팝업 상단 묶음 안내용).
 *   DimLinks(작은 시트)만 보고, 고객사명은 인보이스당 셀 1개만 읽음 → 느린 getDimCandidates를 기다릴 필요 없음.
 *   묶여 있지 않으면 [] 반환. 실패해도 [] (화면은 기존 방식으로 폴백). */
function _dimGroupMembersFast_(invoice, remarksCol, sh) {
  try {
    const links = buildDimLinksMap_();
    const primary = links.childToPrimary[invoice] || invoice;
    const kids = links.primaryToChildren[primary] || [];
    if (!kids.length) return [];
    const idx = getJobsInvoiceRowIndex_();
    return [primary].concat(kids).map(function (m) {
      let cust = '';
      try { if (remarksCol && idx[m]) cust = String(sh.getRange(idx[m], remarksCol).getValue() || ''); } catch (e) { /* 이름만 비움 */ }
      return { invoice: m, customer: cust, shipDate: '', isPrimary: m === primary };
    });
  } catch (e) { return []; }
}

/* ---------------------------------------------------------------------
 * getDimGroupDetail_(invoice) — ★ 2026-08-06 성능 재설계
 * 상세조회(getSalesInvoiceDetail)는 작업자가 매번 기다리는 화면이므로,
 * 여기서는 DimLinks 시트(아주 작음)만 읽어서 "묶여 있는가"만 즉시 판단함.
 * 후보 추천처럼 무거운 계산은 getDimCandidates()로 분리해서, 카드가 먼저
 * 뜬 다음에 화면이 따로 불러오게 함 (작업자 체감 대기시간 없음).
 * ------------------------------------------------------------------- */
function getDimGroupDetail_(invoice) {
  try {
    const links = buildDimLinksMap_();
    return {
      dimsLinkedTo: links.childToPrimary[invoice] || '',
      dimsChildren: (links.primaryToChildren[invoice] || []).map(c => ({ invoice: c, customer: '' }))
    };
  } catch (e) {
    return { dimsLinkedTo: '', dimsChildren: [] };
  }
}

/* ---------------------------------------------------------------------
 * getDimCandidates(invoice) — 화면이 카드를 띄운 뒤에 따로 호출하는 API.
 * 같은 고객사 + (같은 검수일 또는 같은 출고일) 오더를 찾아 추천 목록으로 반환.
 * 조금 느려도 화면이 멈추지 않음(그 영역만 "확인 중"으로 표시됨).
 * ------------------------------------------------------------------- */
function getDimCandidates(invoice) {
  const _t0 = Date.now(); // ★ v57 — 느린 호출(3초 넘음)만 시간 기록 → showDimCandTiming
  try { return getDimCandidates_impl_(invoice); }
  finally {
    try {
      const ms = Date.now() - _t0;
      if (ms > 3000) {
        const pr = PropertiesService.getScriptProperties();
        const arr = String(pr.getProperty('dimCandSlowLog') || '').split('\n').filter(Boolean);
        arr.push(batchNow_() + ' ' + String(invoice || '').trim() + ' ' + (ms / 1000).toFixed(1) + 's' + (__DIMCAND_T_ ? ' | ' + __DIMCAND_T_ : ''));
        pr.setProperty('dimCandSlowLog', arr.slice(-15).join('\n'));
      }
    } catch (eLog) { /* 무시 */ }
  }
}
var __DIMCAND_T_ = '';
/* 편집기 ▶ 실행: getDimCandidates 느린 호출(3초 초과) 최근 15건 — 구간: links=묶음표 · snap=Jobs 요약(캐시 hit/miss) · dims=디멘션표 · cand=후보 계산 */
function showDimCandTiming() {
  const s = String(PropertiesService.getScriptProperties().getProperty('dimCandSlowLog') || '(3초 넘은 호출 없음)');
  Logger.log(s); return s;
}
function getDimCandidates_impl_(invoice) {
  const _tA = Date.now(); const _mk = []; const _m = k => _mk.push(k + '=' + ((Date.now() - _tA) / 1000).toFixed(1));
  __DIMCAND_T_ = '';
  try {
    invoice = String(invoice || '').trim();
    if (!invoice) return { ok: false, error: 'invoice required' };

    const links = buildDimLinksMap_();
    _m('links');
    const _snapHit = (function () { try { return !!CacheService.getScriptCache().get('dimJobsSnapshot_v2_meta'); } catch (e) { return false; } })();
    const snapshot = dimJobsSnapshot_();
    _m('snap(' + (_snapHit ? 'hit' : 'miss') + ')'); __DIMCAND_T_ = _mk.join(' ');
    const byInv = {};
    snapshot.forEach(o => { byInv[o.invoice] = o; });

    const primary = links.childToPrimary[invoice] || '';
    const children = (links.primaryToChildren[invoice] || []).map(c => ({
      invoice: c,
      customer: (byInv[c] || {}).customer || '',
      shipDate: (byInv[c] || {}).shipDate || ''
    }));
    // ★ 2026-08-06 추가(매니저 요청) — 같은 팔렛에 실린 오더 전체 명단.
    //   추가 오더를 열었을 때도 대표가 누구인지, 함께 묶인 다른 오더가 무엇인지
    //   한 화면에서 다 보이게 하기 위함(대표 오더로 이동하지 않아도 됨).
    const groupPrimary = resolveDimPrimary_(invoice, links);
    const memberInvs = [groupPrimary].concat(links.primaryToChildren[groupPrimary] || []);
    const dimsGroupMembers = memberInvs.map(m => ({
      invoice: m,
      customer: (byInv[m] || {}).customer || '',
      shipDate: (byInv[m] || {}).shipDate || '',
      isPrimary: m === groupPrimary
    }));

    const base = {
      ok: true, invoice: invoice,
      dimsLinkedTo: primary,
      dimsLinkedToCustomer: primary ? ((byInv[primary] || {}).customer || '') : '',
      dimsChildren: children,
      dimsGroupPrimary: groupPrimary,
      dimsGroupMembers: dimsGroupMembers,
      dimsJoinTargets: [], dimsAddCandidates: []
    };

    const me = byInv[invoice];
    if (!me || primary) return base; // PU/보관됨이거나 이미 묶여 있으면 후보 계산 불필요

    const dimsMap = buildDimsExistsMap_();
    _m('dims');
    const cand = findDimCandidates_(me, snapshot, dimsMap, links);
    _m('cand'); __DIMCAND_T_ = _mk.join(' ');
    base.dimsJoinTargets = cand.joinTargets;
    base.dimsAddCandidates = cand.addCandidates;
    return base;
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ---------------------------------------------------------------------
 * getOrdersByItem(q) — ★ 2026-08-06 신규(매니저 요청)
 * 바코드 또는 SKU로 "그 상품이 들어있는 오더"를 찾아줌.
 * BatchItems 시트(BatchId·Invoice·SKU·Name·Barcode·ReqQty·Rack)에서
 * Invoice~Barcode 4개 컬럼만 좁게 읽어서 매칭. 바코드는 normBarcode_로
 * 정규화해서 비교하므로 앞자리 0이 있고 없고에 관계없이 찾아짐.
 *
 * [한계 — 매니저 안내 필요]
 * 총량피킹 배치로 처리된 오더만 BatchItems에 상품 목록이 남습니다.
 * 단독(개별) 검수만 거친 오더는 상품 단위 기록이 없어서 이 검색에
 * 잡히지 않습니다(인보이스·고객사명 검색은 그대로 됩니다).
 * ------------------------------------------------------------------- */
function getOrdersByItem(q) {
  try {
    q = String(q || '').trim();
    if (!q) return { ok: false, error: 'query required' };
    const qUp = q.toUpperCase();
    let qBar = qUp;
    try { qBar = normBarcode_(q); } catch (e) { /* 정규화 실패 시 원문 비교 */ }

    const sh = bitemsSheet_();
    const last = sh.getLastRow();
    const found = {};
    let count = 0;
    if (last >= 2) {
      const vals = sh.getRange(2, 2, last - 1, 4).getValues(); // B~E: Invoice, SKU, Name, Barcode
      for (let i = 0; i < vals.length; i++) {
        const inv = String(vals[i][0] || '').trim();
        if (!inv || found[inv]) continue;
        const sku = String(vals[i][1] || '').trim();
        const name = String(vals[i][2] || '').trim();
        const bar = String(vals[i][3] || '').trim();
        let barNorm = bar.toUpperCase();
        try { barNorm = normBarcode_(bar); } catch (e) { /* 원문 비교로 대체 */ }
        const hit = (bar && (barNorm === qBar || bar.toUpperCase().indexOf(qUp) >= 0)) ||
                    (sku && sku.toUpperCase().indexOf(qUp) >= 0);
        if (!hit) continue;
        found[inv] = { invoice: inv, sku: sku, name: name, barcode: bar };
        count++;
        if (count >= 40) break;
      }
    }
    return { ok: true, query: q, orders: Object.keys(found).map(k => found[k]) };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ---------------------------------------------------------------------
 * parseBatchTs_(raw) — ★ 2026-08-06 신규
 * 시트에서 읽은 시각 값을 밀리초로 바꿔줌. 구글시트는 같은 컬럼이라도
 * 상황에 따라 Date 객체를 주기도 하고 문자열을 주기도 하기 때문에
 * 양쪽을 모두 처리해야 함. (이걸 안 해서 1시간 유예가 통째로 고장났었음)
 * ------------------------------------------------------------------- */
function parseBatchTs_(raw) {
  if (!raw) return NaN;
  // 1) 이미 Date 객체인 경우 — 가장 흔함(시트가 날짜로 자동 변환해서 저장)
  if (Object.prototype.toString.call(raw) === '[object Date]') {
    return isNaN(raw.getTime()) ? NaN : raw.getTime();
  }
  const str = String(raw).trim();
  if (!str) return NaN;
  // 2) 'yyyy-MM-dd HH:mm:ss' 형태 — 가운데 공백만 T로 바꿔 ISO로 해석
  let m = str.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(:\d{2})?)/);
  if (m) {
    const t = new Date(m[1] + 'T' + m[2]).getTime();
    if (!isNaN(t)) return t;
  }
  // 3) 그 밖의 형태는 브라우저/GAS 기본 해석에 맡김
  const t2 = new Date(str).getTime();
  return isNaN(t2) ? NaN : t2;
}

/* =====================================================================
 * ★★★ 2026-08-06 신규 — 총량피킹 → Jobs 상태 자동 반영 ★★★
 *
 * [왜 필요한가]
 * 총량피킹은 "그날 나온 오더 전부를 전 인원이 한꺼번에 집는" 방식이라,
 * 고객사별로 누가 작업했는지가 존재하지 않음. 그런데 메인 대시보드는
 * "오더 1건 = 작업자 1명 + Start/Complete 버튼"을 전제로 만들어져 있어서,
 * 매니저가 배치 오더마다 수동으로 눌러줘야 했음. 빠뜨리면 IN00463486처럼
 * "검수는 PASS인데 피킹은 시작도 안 된" 어긋난 데이터가 생김.
 *
 * [시작 시점 — 매니저 확인 사항]
 * 스캔은 피킹이 아니라 "분류"임. 작업자는 이미 창고를 돌며 집고 있는데
 * 스캔이 아직 안 들어온 것뿐이므로, 스캔 유무로 시작을 판단하면 안 됨.
 * → 작업자가 batch.html에서 이름 선택하고 "▶ 피킹 시작"을 누르는 순간,
 *   그 배치에 속한 모든 오더를 한꺼번에 Started로 만든다.
 *
 * [종료 시점 — 매니저 확인 사항]
 * 작업자마다 끝나는 시점이 다르므로 일괄 종료로 묶지 않음.
 * → 고객사 슬롯이 100%(getSlotProgress의 status==='done')가 된 그 시각을
 *   그 오더의 종료로 기록한다. 이미 스캔 기록에 있는 값이라 추가 입력 없음.
 *
 * [작업자 이름]
 * 개인 이름을 알 수 없으므로 '총량 피킹'으로 고정. 모르는 것을 아는 척하지 않음.
 *
 * [절대 지키는 안전장치]
 *  1) 사람이 직접 한 작업은 덮지 않음 — 이미 실제 작업자 이름이 들어 있거나
 *     이미 completed면 건너뜀 (배치에 포함됐어도 개별로 처리한 오더가 있을 수 있음)
 *  2) 슬롯이 100%가 아니면 절대 완료로 만들지 않음 — 안 나간 물건을
 *     나갔다고 영업팀에 보여주는 것이 가장 위험함
 *  3) 이미 같은 값이면 시트에 다시 쓰지 않음 — 스캔은 초 단위로 들어오므로
 *     매번 쓰면 시트가 느려짐
 * ===================================================================== */

const BATCH_PICKER_NAME = '총량 피킹';

/* 배치에 속한 인보이스 목록 */
function batchInvoices_(batchId) {
  const out = [];
  try {
    const sh = bcustSheetSafe_();
    const last = sh.getLastRow();
    if (last < 2) return out;
    const rows = sh.getRange(2, 1, last - 1, 2).getValues();
    rows.forEach(r => {
      if (String(r[0]) !== String(batchId)) return;
      const inv = String(r[1] || '').trim();
      if (inv && out.indexOf(inv) < 0) out.push(inv);
    });
  } catch (e) { /* best-effort */ }
  return out;
}

/* Jobs 시트에서 필요한 컬럼 번호를 한 번에 확보 */
function jobsCols_() {
  const hdr = headerMapCached_();
  const norm = normalizeHeaderName_;
  return {
    inv:    hdr[norm('Invoice')],
    status: hdr[norm('Status')],
    picker: hdr[norm('Picker')],
    stTime: hdr[norm('Start Time')],
    enTime: hdr[norm('End Time')],
    stISO:  hdr[norm('StartAtISO')],
    enISO:  hdr[norm('EndAtISO')],
    insp:   hdr[norm('Inspection')] // ★ v67
  };
}

function fmtHHmm_(d)   { return fmtDate_(d, scriptTz_(), 'HH:mm'); }
function fmtLocalISO_(d) { return fmtDate_(d, scriptTz_(), "yyyy-MM-dd'T'HH:mm:ss"); }

/* ---------------------------------------------------------------------
 * syncBatchJobsStart(batchId) — "▶ 피킹 시작"을 누른 순간 호출됨.
 * 배치에 속한 모든 오더를 Started로. 스캔 유무와 무관 (스캔은 분류 단계이므로).
 * ------------------------------------------------------------------- */
function syncBatchJobsStart(batchId) {
  try {
    const invoices = batchInvoices_(batchId);
    if (!invoices.length) return { ok: true, started: 0 };

    const sh = SHEET_();
    const c = jobsCols_();
    if (!c.inv || !c.status) return { ok: false, error: 'Jobs 시트 컬럼을 찾을 수 없습니다' };
    const last = sh.getLastRow();
    if (last < 2) return { ok: true, started: 0 };

    const n = last - 1;
    const invCol    = sh.getRange(2, c.inv, n, 1).getValues();
    const statusCol = sh.getRange(2, c.status, n, 1).getValues();
    const pickerCol = c.picker ? sh.getRange(2, c.picker, n, 1).getValues() : null;

    const now = new Date();
    const hhmm = fmtHHmm_(now), iso = fmtLocalISO_(now);
    const want = {};
    invoices.forEach(v => { want[v] = true; });

    let started = 0;
    for (let i = 0; i < n; i++) {
      const inv = String(invCol[i][0] || '').trim();
      if (!inv || !want[inv]) continue;

      const st = String(statusCol[i][0] || '').trim().toLowerCase();
      // 안전장치 ①: 이미 진행중이거나 끝난 건 건드리지 않음
      if (st === 'started' || st === 'completed') continue;
      // 안전장치 ①: 사람이 직접 배정한 작업자가 있으면 건드리지 않음
      const pk = pickerCol ? String(pickerCol[i][0] || '').trim() : '';
      if (pk && pk !== BATCH_PICKER_NAME) continue;

      const row = i + 2;
      sh.getRange(row, c.status).setValue('started');
      if (c.picker) sh.getRange(row, c.picker).setValue(BATCH_PICKER_NAME);
      if (c.stTime) sh.getRange(row, c.stTime).setValue(hhmm);
      if (c.stISO)  sh.getRange(row, c.stISO).setValue(iso);
      started++;
    }
    if (started) { bumpVersionKeepRowIdx_(); Logger.log('syncBatchJobsStart: ' + started + '건 시작 처리 (' + batchId + ')'); }
    return { ok: true, started: started };
  } catch (e) {
    Logger.log('syncBatchJobsStart 오류: ' + String(e && e.message || e));
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ---------------------------------------------------------------------
 * syncBatchJobsDone(batchId, slots) — 슬롯이 100% 찬 오더를 완료 처리.
 * slots를 넘기면 그걸 쓰고, 안 넘기면 getSlotProgress로 직접 구함.
 * ------------------------------------------------------------------- */
function syncBatchJobsDone(batchId, slots) {
  try {
    if (!slots) {
      const prog = getSlotProgress(batchId);
      if (!prog || !prog.ok) return { ok: false, error: 'slot progress unavailable' };
      slots = prog.slots || [];
    }
    // 안전장치 ②: status가 'done'인 슬롯만 대상
    const doneInv = {};
    let doneCount = 0;
    slots.forEach(s => {
      if (s && s.status === 'done' && s.invoice) { doneInv[String(s.invoice).trim()] = true; doneCount++; }
    });
    if (!doneCount) return { ok: true, completed: 0 };

    const sh = SHEET_();
    const c = jobsCols_();
    if (!c.inv || !c.status) return { ok: false, error: 'Jobs 시트 컬럼을 찾을 수 없습니다' };
    const last = sh.getLastRow();
    if (last < 2) return { ok: true, completed: 0 };

    const n = last - 1;
    // ★ 2026-11-24 v58(속도 — TV 배치 사본이 한 번에 최대 97초, 그중 이 완료 처리 27.5초) — 예전엔 완료된 오더 1건만 있어도
    //   Jobs 시트 4개 열(약 5천 줄씩)을 통째로 읽었음(시트 호출 4번). 이제 먼저 '인보이스→줄 번호 목록'으로 그 오더들의 줄만 읽음
    //   (오더당 1번, 한 줄만). 그 줄의 인보이스 칸이 정말 같은지 확인하고, 목록에 없거나·다르거나·같은 인보이스가 두 줄 이상이면
    //   예전과 똑같이 4개 열 전체를 읽음. 무엇을 completed 로 쓰는지(안전장치 ①②③)는 예전과 100% 같음.
    let invCol = null, statusCol = null, pickerCol = null, stISOCol = null, inspCol = null, rowNums = null;
    const _fillOn = !!c.insp && String(batchId) !== String(STANDALONE_BATCH_ID) && _inspFillOn_(); // ★ v67 — 단독 오더(라운드별 판정)는 제외
    try {
      const _idx = (typeof getJobsInvoiceRowIndex_ === 'function') ? getJobsInvoiceRowIndex_() : null;
      if (_idx && !_idx['__skHasDup__']) {
        const _list = Object.keys(doneInv);
        const _cs = [c.inv, c.status, c.picker, c.stISO, _fillOn ? c.insp : 0].filter(Boolean); // ★ v67 Inspection 칸도
        const _minC = Math.min.apply(null, _cs), _w = Math.max.apply(null, _cs) - _minC + 1;
        const fInv = [], fSt = [], fPk = [], fIso = [], fRow = [], fIn = [];
        let ok = _list.length > 0;
        for (let k = 0; ok && k < _list.length; k++) {
          const r = Number(_idx[_list[k]]) || 0;
          if (r < 2 || r > last) { ok = false; break; }
          const v = sh.getRange(r, _minC, 1, _w).getValues()[0];
          if (String(v[c.inv - _minC] || '').trim() !== _list[k]) { ok = false; break; } // 목록이 낡음 → 예전 방식
          fInv.push([v[c.inv - _minC]]); fSt.push([v[c.status - _minC]]);
          fPk.push(c.picker ? [v[c.picker - _minC]] : ['']); fIso.push(c.stISO ? [v[c.stISO - _minC]] : ['']);
          fIn.push((_fillOn && c.insp) ? [v[c.insp - _minC]] : ['']);
          fRow.push(r);
        }
        if (ok) { invCol = fInv; statusCol = fSt; pickerCol = c.picker ? fPk : null; stISOCol = c.stISO ? fIso : null; inspCol = (_fillOn && c.insp) ? fIn : null; rowNums = fRow; }
      }
    } catch (eFast) { rowNums = null; }
    if (!rowNums) {
      invCol    = sh.getRange(2, c.inv, n, 1).getValues();
      statusCol = sh.getRange(2, c.status, n, 1).getValues();
      pickerCol = c.picker ? sh.getRange(2, c.picker, n, 1).getValues() : null;
      stISOCol  = c.stISO  ? sh.getRange(2, c.stISO,  n, 1).getValues() : null;
      inspCol   = _fillOn ? sh.getRange(2, c.insp, n, 1).getValues() : null; // ★ v67
    }
    const nRows = rowNums ? rowNums.length : n;

    const now = new Date();
    const hhmm = fmtHHmm_(now), iso = fmtLocalISO_(now);

    let completed = 0;
    const needInsp = []; // ★ v67 — [{inv,row}]
    const found = {}; // ★ v43 — Jobs에서 실제로 찾은 인보이스(완료됨/지금 완료/사람 배정)만 '처리됨'으로 기억
    for (let i = 0; i < nRows; i++) {
      const inv = String(invCol[i][0] || '').trim();
      if (!inv || !doneInv[inv]) continue;
      found[inv] = true;

      const st = String(statusCol[i][0] || '').trim().toLowerCase();
      // 안전장치 ③: 이미 완료면 다시 쓰지 않음
      if (st === 'completed') continue;
      // 안전장치 ①: 사람이 직접 배정한 작업자가 있으면 건드리지 않음
      const pk = pickerCol ? String(pickerCol[i][0] || '').trim() : '';
      if (pk && pk !== BATCH_PICKER_NAME) {
        // ★ v67 — 상태는 그대로 두지만, 슬롯이 다 찼는데 검수 칸이 비어 있으면 대기 목록 후보(스캔 경로도 작업자와 무관하게 씀)
        if (inspCol && !String(inspCol[i][0] || '').trim()) needInsp.push({ inv: inv, row: rowNums ? rowNums[i] : i + 2 });
        continue;
      }

      const row = rowNums ? rowNums[i] : i + 2;
      // 시작 기록이 없으면(피킹 시작을 안 누른 배치 등) 지금 시각으로 같이 채움 —
      // 종료만 있고 시작이 빈 어중간한 데이터를 남기지 않기 위함
      if (c.picker && !pk) sh.getRange(row, c.picker).setValue(BATCH_PICKER_NAME);
      const hasStart = stISOCol ? !!String(stISOCol[i][0] || '').trim() : false;
      if (!hasStart) {
        if (c.stTime) sh.getRange(row, c.stTime).setValue(hhmm);
        if (c.stISO)  sh.getRange(row, c.stISO).setValue(iso);
      }
      sh.getRange(row, c.status).setValue('completed');
      // ★ v67 — 지금 completed 로 바뀌는 줄인데 Inspection 이 비어 있으면 대기 목록 후보
      if (inspCol && !String(inspCol[i][0] || '').trim()) needInsp.push({ inv: inv, row: row });
      if (c.enTime) sh.getRange(row, c.enTime).setValue(hhmm);
      if (c.enISO)  sh.getRange(row, c.enISO).setValue(iso);
      completed++;
    }
    if (completed) { bumpVersionKeepRowIdx_(); Logger.log('syncBatchJobsDone: ' + completed + '건 완료 처리 (' + batchId + ')'); }
    // ★ v67 — 검수 빈 칸 대기 목록에 넣기(여기서는 시트·검수 계산 없음)
    if (needInsp.length) { try { _inspFillEnqueue_(batchId, needInsp); } catch (eQ) { Logger.log('검수 대기 목록 저장 실패: ' + String(eQ && eQ.message || eQ)); } }
    return { ok: true, completed: completed, inspQueued: needInsp.length, handled: Object.keys(found) };
  } catch (e) {
    Logger.log('syncBatchJobsDone 오류: ' + String(e && e.message || e));
    return { ok: false, error: String(e && e.message || e) };
  }
}

/* ---------------------------------------------------------------------
 * maybeSyncBatchJobsDone_(batchId, slots) — getSlotProgress가 호출될 때마다
 * 얹혀서 돌아가는 가벼운 자동 처리.
 *
 * getSlotProgress는 TV 현황판이 8초, batch.html이 5초마다 부르는 API라
 * 매번 Jobs 시트를 읽고 쓰면 감당이 안 됨. 그래서 "완료된 슬롯 목록"이
 * 지난번과 똑같으면 아무것도 하지 않고 즉시 빠져나옴(시트 접근 0회).
 * 새로 완료된 슬롯이 생겼을 때만 실제 동기화를 수행함.
 * ------------------------------------------------------------------- */
/* ★ v67 — 검수 빈 칸 대기 목록(모든 배치 공용 1개). 스크립트 속성 inspFillQ = {"배치|인보이스":{"b","i","t":넣은시각ms,"r":줄번호,"n":다시넣은횟수}}.
 *   캐시 inspFillDue = 가장 이른 확인 시각(빠른 확인용). 어느 배치의 슬롯 조회든(TV·batch·1분 사본) 때가 되면 목록 전체를 확인 →
 *   그 배치를 아무도 안 보고 있어도 다른 화면 조회로 처리됨. 동시 실행 겹침은 드묾 — 겹쳐도 같은 값을 쓰거나 한 건을 놓치는 정도(v66 과 같은 상태).
 */
const INSP_FILL_Q_KEY_ = 'inspFillQ';
const INSP_FILL_CHECK_MAX_ = 10; // 한 번 확인에서 칸을 읽어 보는 최대 건수
function _inspFillReadQ_(props) {
  try { const o = JSON.parse(props.getProperty(INSP_FILL_Q_KEY_) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
}
function _inspFillSetDue_(q, now) {
  const cache = CacheService.getScriptCache();
  const ks = Object.keys(q);
  if (!ks.length) { try { cache.remove('inspFillDue'); } catch (e) { /* 무시 */ } return; }
  let due = Infinity;
  ks.forEach(k => { due = Math.min(due, (Number(q[k].t) || 0) + INSP_FILL_DELAY_MS_); });
  try { cache.put('inspFillDue', String(Math.max(due, now + 5000)), 21600); } catch (e) { /* 무시 */ }
}
function _inspFillEnqueue_(batchId, items) {
  const props = PropertiesService.getScriptProperties();
  const q = _inspFillReadQ_(props);
  const now = Date.now();
  items.forEach(it => {
    if (!it || !it.inv) return;
    const k = String(batchId) + '|' + it.inv;
    if (!q[k]) q[k] = { b: String(batchId), i: it.inv, t: now, r: Number(it.row) || 0, n: 0 };
  });
  const val = JSON.stringify(q);
  if (val.length >= 8500) { Logger.log('검수 대기 목록이 가득 참 — 이번 ' + items.length + '건은 넣지 못함(스캔 경로·수동 재동기화로 처리)'); return; }
  props.setProperty(INSP_FILL_Q_KEY_, val);
  _inspFillSetDue_(q, now);
}
// 반환: 대기 목록에 남은 건수(-1 = 이번엔 확인 안 함)
function _inspFillDrain_() {
  if (!_inspFillOn_()) return -1;
  // 겹침 방지는 캐시 표시로만(스크립트 잠금은 1분 동기화가 쥔 채 이 함수가 불릴 수 있어 쓰지 않음). 겹쳐도 같은 값을 쓰므로 무해.
  const cache = CacheService.getScriptCache();
  const runKey = 'inspFillRun';
  if (cache.get(runKey)) return -1;
  cache.put(runKey, '1', 60);
  try {
    const props = PropertiesService.getScriptProperties();
    const q = _inspFillReadQ_(props);
    const now = Date.now();
    if (!Object.keys(q).length) { props.deleteProperty(INSP_FILL_Q_KEY_); _inspFillSetDue_(q, now); return 0; }
    let ran = 0, checked = 0;
    const removed = {}, requeue = {};
    const c = jobsCols_();
    const sh = SHEET_();
    let last = 0, idx = null, idxTried = false;
    Object.keys(q).sort((x, y) => (Number(q[x].t) || 0) - (Number(q[y].t) || 0)).forEach(k => {
      const it = q[k] || {};
      const t = Number(it.t) || 0;
      const inv = String(it.i || ''), b = String(it.b || '');
      if (!inv || !b || now - t > 86400000 || String(b) === String(STANDALONE_BATCH_ID)) { removed[k] = t; return; } // 하루 지남·이상한 항목은 버림
      if (now - t < INSP_FILL_DELAY_MS_ || ran >= INSP_FILL_MAX_ || checked >= INSP_FILL_CHECK_MAX_) return; // 아직 이르거나 이번 몫 끝
      checked++;
      removed[k] = t; // 기본은 한 번만 시도(아래 '줄을 못 찾음'만 한 번 더)
      if (!c.inv || !c.insp) return;
      if (!last) last = sh.getLastRow();
      // 줄 확인: 기억한 줄의 인보이스가 같으면 그 줄, 아니면 인보이스→줄 목록으로 다시 찾음(같은 인보이스 여러 줄이면 건너뜀 — 스캔 경로에 맡김)
      const same = r => r >= 2 && r <= last && String(sh.getRange(r, c.inv).getValue() || '').trim() === inv;
      let row = Number(it.r) || 0;
      if (!same(row)) {
        row = 0;
        if (!idxTried) { idxTried = true; try { idx = getJobsInvoiceRowIndex_(); } catch (e) { idx = null; } }
        if (idx && !idx['__skHasDup__'] && same(Number(idx[inv]) || 0)) row = Number(idx[inv]);
      }
      if (!row) { if (!(Number(it.n) >= 1)) requeue[k] = { b: b, i: inv, t: now, r: 0, n: 1 }; return; } // 줄 목록이 낡았을 수 있음 → 한 번만 다시
      if (String(sh.getRange(row, c.insp).getValue() || '').trim()) return; // 이미 채워짐(보통 흐름) → 끝
      ran++;
      __INSP_LATE_ = {};
      try { syncInspectionFromPicking_(b, inv, ''); Logger.log('검수 빈 칸 채우기 확인: ' + inv + ' (' + b + ')'); }
      catch (eS) { Logger.log('검수 빈 칸 채우기 실패 (' + inv + '): ' + String(eS && eS.message || eS)); }
      finally { __INSP_LATE_ = null; }
    });
    // 저장 직전에 다시 읽어 '이번에 지운 것'만 반영(그 사이 다른 실행이 넣은 항목을 잃지 않게)
    const cur = _inspFillReadQ_(props);
    Object.keys(removed).forEach(k => { if (cur[k] && (Number(cur[k].t) || 0) === removed[k]) delete cur[k]; });
    Object.keys(requeue).forEach(k => { if (!cur[k]) cur[k] = requeue[k]; });
    if (Object.keys(cur).length) props.setProperty(INSP_FILL_Q_KEY_, JSON.stringify(cur)); else props.deleteProperty(INSP_FILL_Q_KEY_);
    _inspFillSetDue_(cur, now);
    return Object.keys(cur).length;
  } finally { try { cache.remove(runKey); } catch (e) { /* 무시 — 60초 뒤 자동 해제 */ } }
}

function maybeSyncBatchJobsDone_(batchId, slots) {
  // ★ v67 — 검수 빈 칸 대기 목록 확인(때가 됐을 때만 — 캐시 1회 조회. 평소엔 아무것도 안 함)
  try {
    const due = Number(CacheService.getScriptCache().get('inspFillDue') || 0);
    if (due && Date.now() >= due) _inspFillDrain_();
  } catch (eD) { /* 무시 — 화면 조회를 막지 않음 */ }
  try {
    const doneList = (slots || [])
      .filter(s => s && s.status === 'done' && s.invoice)
      .map(s => String(s.invoice).trim())
      .sort();
    const sig = doneList.join(',');
    const key = 'jobsync_' + String(batchId);
    const cache = CacheService.getScriptCache();
    if (cache.get(key) === sig) return;      // 변화 없음 → 아무것도 안 함
    cache.put(key, sig, 900);                 // 15분 유지
    if (!doneList.length) return;
    // ★ 2026-11-11 v43(속도·핵심) — 실측: 위 캐시가 자주 밀려나서(대형 청크 캐시 압박) 오래된 배치도
    //   매번 Jobs 시트 4개 열을 다시 읽음 → 1회 10~17초(11-11 아침 [slotProgressTiming] jobsDone).
    //   이미 처리한 인보이스 목록을 스크립트 속성에 배치별로 기억해 두고, '새로 완료된' 인보이스가
    //   있을 때만 실제 동기화. 처리 결과(어느 행을 completed로 쓰는지)는 예전과 동일.
    const pKey = JOBSYNC_HANDLED_PREFIX_ + String(batchId);
    let props = null, handled = {};
    try {
      props = PropertiesService.getScriptProperties();
      const raw = props.getProperty(pKey);
      if (raw) { const o = JSON.parse(raw); (o && o.inv ? String(o.inv).split(',') : []).forEach(x => { if (x) handled[x] = true; }); }
    } catch (e) { handled = {}; }
    // ★ v67 — 캐시가 밀려 확인 시각을 잃었어도, 여기까지 오면 대기 목록을 한 번 봄
    try { if (props && props.getProperty(INSP_FILL_Q_KEY_) && !CacheService.getScriptCache().get('inspFillDue')) _inspFillDrain_(); } catch (eD2) { /* 무시 */ }
    if (!doneList.some(x => !handled[x])) return;  // 새로 완료된 인보이스 없음 → 시트 접근 0회
    const res = syncBatchJobsDone(batchId, slots);
    if (props && res && res.ok && res.handled && res.handled.length) {
      res.handled.forEach(x => { handled[x] = true; });  // Jobs 행을 못 찾은 인보이스는 기억하지 않음 → 다음에 다시 시도
      const val = JSON.stringify({ t: Date.now(), inv: Object.keys(handled).join(',') });
      try { if (val.length < 8500) props.setProperty(pKey, val); } catch (e) {}
      if (Math.random() < 0.05) _pruneJobsyncHandled_(props);
    }
  } catch (e) { /* 자동 처리 실패가 화면 조회를 막으면 안 되므로 조용히 무시 */ }
}
const JOBSYNC_HANDLED_PREFIX_ = 'jobsyncH_';
// 15일 지난 배치 기록 정리(열린 배치 기준 14일 + 여유 1일). 다른 속성은 절대 건드리지 않음.
function _pruneJobsyncHandled_(props) {
  try {
    const cut = Date.now() - 15 * 24 * 3600 * 1000;
    const all = props.getProperties();
    Object.keys(all).forEach(k => {
      if (k.indexOf(JOBSYNC_HANDLED_PREFIX_) !== 0) return;
      let o = null; try { o = JSON.parse(all[k] || '{}'); } catch (e) {}
      if (!o || !o.t || o.t < cut) { try { props.deleteProperty(k); } catch (e) {} }
    });
  } catch (e) {}
}

/* ---------------------------------------------------------------------
 * syncBatchJobsAll(batchId) — 매니저가 수동으로 한 번에 맞추고 싶을 때.
 * GAS 에디터에서 직접 실행하거나 ...exec?op=syncBatchJobs&batchId=... 로 호출.
 * ------------------------------------------------------------------- */
function syncBatchJobsAll(batchId) {
  batchId = String(batchId || '').trim();
  if (!batchId) return { ok: false, error: 'batchId required' };
  const a = syncBatchJobsStart(batchId);
  const b = syncBatchJobsDone(batchId, null);
  return { ok: true, started: (a && a.started) || 0, completed: (b && b.completed) || 0 };
}

/* ---------------------------------------------------------------------
 * fixPageRange_(raw) — ★ 2026-08-07 신규
 * 담당페이지가 구글시트에 의해 날짜로 변환돼 저장된 과거 기록을 원래대로 표시.
 *   "1-3" → 2026-01-03 (Date) → 다시 "1-3"
 * 앞으로 저장되는 값은 텍스트 서식으로 고정했으므로 변환되지 않음.
 * ------------------------------------------------------------------- */
// ★ 2026-10-29 v27 — 페이지 범위 "7-12" / "7" → { f: 7, t: 12 } (잘못된 값·빈 값이면 null)
function pickPagesOf_(range) {
  const str = fixPageRange_(range);
  if (!str) return null;
  const m = String(str).match(/^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/);
  if (!m) return null;
  const f = parseInt(m[1], 10);
  let t = m[2] ? parseInt(m[2], 10) : f;
  if (!f || f < 1) return null;
  if (!t || t < f) t = f;
  return { f: f, t: t };
}
function pickPagesOverlap_(a, b) { return !!(a && b && a.f <= b.t && b.f <= a.t); }
function pickHHmm_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v)) return fmtDate_(v, batchTz_(), 'HH:mm');
  const m = String(v || '').match(/(\d{2}):(\d{2})(?::\d{2})?\s*$/);
  return m ? m[1] + ':' + m[2] : '';
}
function fixPageRange_(raw) {
  if (raw === null || raw === undefined || raw === '') return '';
  if (Object.prototype.toString.call(raw) === '[object Date]' && !isNaN(raw)) {
    return (raw.getMonth() + 1) + '-' + raw.getDate();
  }
  const str = String(raw).trim();
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (m) return parseInt(m[2], 10) + '-' + parseInt(m[3], 10);
  return str;
}


// ★ 2026-10-15 신규(현장 요청) — 패킹슬립 "최종 출력 시각" 기록.
//   박스 분실 시 CCTV 확인용. 인보이스당 1행만 유지하고 출력할 때마다 같은 행을 덮어써서
//   항상 "마지막(최종) 출력 시각"만 남김. 서버 시간 기준(작업자 PC 시계와 무관).
//   Pack Verify 총량/단독 슬립 출력에서만 호출됨. 실패해도 인쇄에는 영향 없음(클라이언트가 무시).
// ★ v70 [C] — 공용 잠금(DocumentLock)을 쓰지 않음(12-17 15:41 이 기록이 잠금을 쥔 채 153.8초 멈춰 검수·패킹·오더 저장이 줄줄이 실패).
//   비상 스위치: 스크립트 속성 SLIP_LOG_LOCK=1 → 아래 logSlipPrintLocked_(v69 와 글자 하나까지 같은 방식).
function logSlipPrint(data) {
  let _old = false;
  try { _old = PropertiesService.getScriptProperties().getProperty('SLIP_LOG_LOCK') === '1'; } catch (e) { _old = false; }
  return _old ? logSlipPrintLocked_(data) : logSlipPrintNoLock_(data);
}
/* ★ v70 [C] 잠금 없는 기록 — 같은 시트·같은 칸·같은 값.
 *   있는 인보이스: 맨 아래부터 찾은 그 줄만 덮어씀(예전과 같은 3번의 쓰기). 같은 인보이스를 두 대가 동시에 찍으면 횟수가 1 덜 셀 수 있음(시각·작업자는 마지막 것).
 *   새 인보이스: appendRow 한 번 — 구글이 줄 자리를 하나씩 정하므로, 다른 인보이스와 동시에 와도 서로 덮어쓰지 않음(예전 '마지막 줄+1' 계산을 잠금 없이 하면 덮어쓸 수 있어서 바꿈).
 *     시각 앞의 ' 는 시트가 날짜로 바꾸지 않고 글자 그대로 두게 하는 표시(칸에는 보이지 않음 — 예전 '@' 서식과 같은 결과). 작업자 이름 맨 앞 = + - @ 처리는 예전과 같음.
 *     같은 새 인보이스를 두 대가 동시에 찍으면 줄이 2개 생길 수 있음 → 다음 기록부터는 맨 아래 줄을 씀(예전 찾기 방식 그대로).
 *   차례 지키기(검토 반영): 슬립 기록끼리만 캐시 표시(slipLogBusy_v1)로 한 번에 하나씩 — 앞 기록이 진행 중이면 최대 8초 기다리고, 그래도 안 끝나면
 *     예전처럼 'busy'(화면은 무시하고 인쇄는 이미 끝남). 시트가 멈춘 순간에 슬립 기록 요청이 수십 개 쌓여 실행 한도를 차지하지 않게(예전 8초 포기와 같은 효과).
 *     이 표시는 공용 잠금과 무관 → 검수·패킹·오더 저장을 막지 않음. 표시가 3분 넘게 남아 있으면 멈춘 것으로 보고 무시. 캐시 장애면 표시 없이 진행. */
var SLIP_BUSY_KEY_ = 'slipLogBusy_v1';
function logSlipPrintNoLock_(data) {
  const invoice = String((data && data.invoice) || '').trim();
  if (!invoice) return { ok: false, error: 'invoice required' };
  const type = (data.type === 'standalone') ? 'Standalone' : 'Total';
  const batchId = String(data.batchId || '');
  const worker = String(data.worker || '').replace(/^[=+\-@]/, "'$&").slice(0, 60);
  let _c = null, _stamp = '';
  try {
    _c = CacheService.getScriptCache();
    const _t0 = Date.now();
    for (;;) {
      const cur = _c.get(SLIP_BUSY_KEY_);
      const at = cur ? Number(String(cur).split('|')[0]) : 0;
      if (!cur || !(at > 0) || Date.now() - at > 180000) break;
      if (Date.now() - _t0 >= 8000) return { ok: false, error: 'busy' };
      Utilities.sleep(250);
    }
    _stamp = Date.now() + '|' + Math.random().toString(36).slice(2, 8);
    _c.put(SLIP_BUSY_KEY_, _stamp, 300);
  } catch (eB) { _stamp = ''; }
  try {
    const sh = ensureBatchSheet_('SlipPrintLog', ['Invoice', 'Type', 'BatchId', 'LastPrintedAt', 'PrintedBy', 'PrintCount']);
    const now = batchNow_();
    const last = sh.getLastRow();
    let row = 0, count = 0;
    if (last >= 2) {
      const inv = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
      for (let i = inv.length - 1; i >= 0; i--) {
        if (String(inv[i][0]).trim().replace(/^'/, '') === invoice) { row = i + 2; break; } // ' 가 글자로 남은 경우도 같은 인보이스로
      }
      if (row) count = Number(sh.getRange(row, 6).getValue()) || 0;
    }
    count += 1;
    if (row) {
      const rng = sh.getRange(row, 1, 1, 6);
      rng.setNumberFormat('@');
      rng.setValues([[invoice, type, batchId, now, worker, String(count)]]);
      sh.getRange(row, 6).setNumberFormat('0').setValue(count);
    } else {
      const _txt = function (v) { return v === '' ? '' : "'" + v; }; // 글자 그대로(빈 칸은 빈 칸)
      sh.appendRow([_txt(invoice), type, _txt(batchId), _txt(now), _txt(worker), count]);
    }
    return { ok: true, printedAt: now, count: count };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    if (_stamp) { try { if (_c.get(SLIP_BUSY_KEY_) === _stamp) _c.remove(SLIP_BUSY_KEY_); } catch (eR) { /* 무시 — 3분 뒤 자동으로 무시됨 */ } }
  }
}
// v69 그대로(비상 스위치 SLIP_LOG_LOCK=1 일 때만 사용)
function logSlipPrintLocked_(data) {
  const invoice = String((data && data.invoice) || '').trim();
  if (!invoice) return { ok: false, error: 'invoice required' };
  const type = (data.type === 'standalone') ? 'Standalone' : 'Total';
  const batchId = String(data.batchId || '');
  const worker = String(data.worker || '').replace(/^[=+\-@]/, "'$&").slice(0, 60);
  const lock = (typeof _docLock_ === 'function' ? _docLock_() : LockService.getDocumentLock());
  try { lock.waitLock(8000); } catch (e) { return { ok: false, error: 'busy' }; }
  try {
    const sh = ensureBatchSheet_('SlipPrintLog', ['Invoice', 'Type', 'BatchId', 'LastPrintedAt', 'PrintedBy', 'PrintCount']);
    const now = batchNow_();
    const last = sh.getLastRow();
    let row = 0, count = 0;
    if (last >= 2) {
      const inv = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
      for (let i = inv.length - 1; i >= 0; i--) {
        if (String(inv[i][0]).trim() === invoice) { row = i + 2; break; }
      }
      if (row) count = Number(sh.getRange(row, 6).getValue()) || 0;
    }
    count += 1;
    if (!row) { row = last + 1; ensureSheetRoom_(sh, row); }
    const rng = sh.getRange(row, 1, 1, 6);
    rng.setNumberFormat('@');
    rng.setValues([[invoice, type, batchId, now, worker, String(count)]]);
    sh.getRange(row, 6).setNumberFormat('0').setValue(count);
    return { ok: true, printedAt: now, count: count };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

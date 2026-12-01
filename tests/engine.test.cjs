/**
 * 계산 엔진 테스트 (node --test)
 * 기준 자료: 대전 지역 초등학교의 2026학년도 방과후 수업일지(엑셀)에서 손으로 셌던 분기별 수업 횟수
 */
const test = require('node:test');
const assert = require('node:assert/strict');
// src/engine.js는 브라우저용 스크립트라 vm으로 읽어 module.exports를 받음
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const sandbox = { module: { exports: {} } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/engine.js'), 'utf8'), sandbox);
const E = sandbox.module.exports;

const W = { 월: 1, 화: 2, 수: 3, 목: 4, 금: 5 };
function sample2026(overrides = {}) {
  const spec = {
    사이좋은: '월', 로봇: '화', 자원: '수', 치어리딩: '목', 연극: '금', 탁구: '목', 영어1부: '월수목금', 영어23부: '월화수목금', 놀이영어: '월수',
    수학: '화수목', 주산암산: '화목', 한자: '월수', 과학탐구: '화금', 만화: '화', 캘리: '금', 음악줄넘기: '수', 농구: '화금', 방송댄스: '월',
    요리: '수', 바둑: '월금', 보드게임: '목', 컴퓨터A: '월수', 컴퓨터B: '화목',
  };
  const early = new Set(['로봇', '자원', '치어리딩', '연극']);   // 3/3부터 운영한 기관매칭 부서
  const hol = E.holidaysInRange('2026-03-01', '2027-02-28').map((h) => ({ start: h.date, end: '', name: h.name, type: '공휴일' }));
  return {
    info: { school: '테스트', year: 2026, semester: '연간' },
    cal: {
      start: '2026-03-01', end: '2027-02-28', sem2Start: '2026-08-24', week5: true, weekMode: 'nth',
      vacations: [{ name: '여름방학', start: '2026-07-24', end: '2026-08-23', run: true }, { name: '겨울방학', start: '2027-01-08', end: '2027-02-28', run: true }],
      closures: [...hol, { start: '2026-07-24', end: '2026-07-30', name: '방과후 정비', type: '방과후 미운영' }],
      ...(overrides.cal || {}),
    },
    quarters: [
      { name: '1분기', start: '2026-03-01', end: '2026-05-31' }, { name: '2분기', start: '2026-06-01', end: '2026-08-31' },
      { name: '3분기', start: '2026-09-01', end: '2026-11-30' }, { name: '4분기', start: '2026-12-01', end: '2027-02-19' },
    ],
    depts: Object.entries(spec).map(([name, d]) => ({
      name, days: [...d].map((c) => W[c]), periods: 1, vacRun: 'inherit', week5: 'inherit',
      start: early.has(name) ? '' : '2026-03-09', end: '', except: '', extra: '',
      cancels: name === '주산암산' ? [{ d: '2026-10-27', note: '' }] : [], makeups: [],
    })),
  };
}
const EXPECTED = {
  사이좋은: [11, 12, 12, 10], 로봇: [12, 12, 13, 11], 자원: [13, 11, 13, 12], 치어리딩: [13, 12, 12, 12], 연극: [12, 11, 11, 10], 탁구: [12, 12, 12, 12],
  영어1부: [46, 46, 48, 44], 영어23부: [57, 58, 61, 55], 놀이영어: [23, 23, 25, 22], 수학: [35, 35, 38, 35], 주산암산: [23, 24, 24, 23], 한자: [23, 23, 25, 22],
  과학탐구: [22, 23, 24, 21], 만화: [11, 12, 13, 11], 캘리: [11, 11, 11, 10], 음악줄넘기: [12, 11, 13, 12], 농구: [22, 23, 24, 21], 방송댄스: [11, 12, 12, 10],
  요리: [12, 11, 13, 12], 바둑: [22, 23, 23, 20], 보드게임: [12, 12, 12, 12], 컴퓨터A: [23, 23, 25, 22], 컴퓨터B: [23, 24, 25, 23],
};

test('기존 엑셀 수업일지와 분기별 수업 횟수가 일치한다', () => {
  const st = E.computeStats(sample2026(), '연간');
  for (const r of st.depts) assert.deepEqual([...r.byQ], EXPECTED[r.dept.name], r.dept.name);   // vm 영역의 배열을 이쪽 배열로 복사해 비교
});

test('주차 계산: 그 달의 n번째 요일 / 달력 주', () => {
  const w = (d, m) => E.weekOfMonth(E.d2n(d), m);
  assert.equal(w('2026-03-07', 'nth'), 1); assert.equal(w('2026-03-08', 'nth'), 2); assert.equal(w('2026-03-29', 'nth'), 5);
  assert.equal(w('2026-03-01', 'cal'), 1); assert.equal(w('2026-03-02', 'cal'), 2); assert.equal(w('2026-03-30', 'cal'), 6);
});

test('5주차 미운영이면 29~31일 수업이 빠지고, 프로그램별로 다시 켤 수 있다', () => {
  const s = sample2026({ cal: { week5: false } });
  const on = E.computeStats(sample2026(), '연간').depts.reduce((a, r) => a + r.count, 0);
  const off = E.computeStats(s, '연간').depts.reduce((a, r) => a + r.count, 0);
  assert.ok(off < on);
  s.depts[0].week5 = 'yes';
  const r0 = E.computeStats(s, '연간').depts[0];
  assert.equal(r0.count, E.computeStats(sample2026(), '연간').depts[0].count);
});

test('휴강은 빠지고 보강은 더해진다 (예전 글자 입력과 목록 입력 모두)', () => {
  const s = sample2026();
  const robot = s.depts.find((d) => d.name === '로봇');
  const base = E.computeStats(s, '연간').depts.find((r) => r.dept.name === '로봇').count;
  robot.cancels = [{ d: '2026-03-03', note: '강사 사정' }];
  robot.makeups = [{ d: '2026-03-06', note: '' }];
  robot.except = '3/10';
  robot.extra = '3/13';
  const r = E.computeStats(s, '연간').depts.find((x) => x.dept.name === '로봇');
  assert.equal(r.count, base);            // -2 +2
  assert.ok(!r.dates.includes('2026-03-03') && !r.dates.includes('2026-03-10'));
  assert.ok(r.dates.includes('2026-03-06') && r.dates.includes('2026-03-13'));
});

test('방학 중 미운영·휴업일·학기 범위', () => {
  const s = sample2026({ cal: { vacations: [{ name: '여름방학', start: '2026-07-24', end: '2026-08-23', run: false }] } });
  const r = E.computeStats(s, '연간').depts.find((x) => x.dept.name === '로봇');
  assert.ok(!r.dates.some((d) => d >= '2026-07-24' && d <= '2026-08-23'));
  const sem1 = E.computeStats(sample2026(), '1학기').depts.find((x) => x.dept.name === '로봇');
  assert.ok(sem1.dates.every((d) => d < '2026-08-24'));
});

test('공휴일 자료: 2027년 대체공휴일(제헌절·성탄절) 포함', () => {
  const h = E.holidaysInRange('2027-01-01', '2027-12-31').map((x) => x.date);
  ['2027-02-09', '2027-05-03', '2027-07-19', '2027-08-16', '2027-10-04', '2027-10-11', '2027-12-27'].forEach((d) => assert.ok(h.includes(d), d));
});

test('날짜 목록 해석: 월/일·기간·학년도 넘김', () => {
  const s = E.parseDateList('10/27, 1/5, 11/2~11/4', 2026);
  assert.deepEqual([...s].sort(), ['2026-10-27', '2026-11-02', '2026-11-03', '2026-11-04', '2027-01-05']);
});

test('공휴일: 2029~2030년 표가 있고, 최고관리자 추가·제외가 반영된다', () => {
  const h29 = E.holidaysInRange('2029-01-01', '2029-12-31').map((h) => h.date);
  assert.ok(h29.includes('2029-02-13') && h29.includes('2029-09-24'), '2029 설날·추석 대체공휴일');
  assert.ok(E.holidaysInRange('2030-01-01', '2030-12-31').some((h) => h.date === '2030-02-05'), '2030 설날 대체공휴일');
  E.setHolidayOverrides([{ date: '2026-06-01', name: '임시공휴일' }, { date: '2026-05-05', name: '중복' }], ['2026-07-17']);
  const h26 = E.holidaysInRange('2026-05-01', '2026-07-31');
  assert.ok(h26.some((h) => h.date === '2026-06-01' && h.name === '임시공휴일' && h.custom), '추가한 공휴일');
  assert.equal(h26.filter((h) => h.date === '2026-05-05').length, 1, '기본 공휴일과 겹치면 한 번만');
  assert.ok(!h26.some((h) => h.date === '2026-07-17'), '제외한 공휴일');
  E.setHolidayOverrides([], []);
  assert.ok(E.holidaysInRange('2026-07-01', '2026-07-31').some((h) => h.date === '2026-07-17'), '설정을 비우면 원래대로');
});

test('5주차: 프로그램 설정 → 분류 설정 → 전체 설정 순서로 적용된다', () => {
  const st = { cal: { week5: true }, groups: [{ id: 'a', week5: 'no' }, { id: 'b', week5: 'inherit' }] };
  assert.equal(E.week5On(st, { group: 'a', week5: 'inherit' }), false, '분류 미운영');
  assert.equal(E.week5On(st, { group: 'a', week5: 'yes' }), true, '프로그램 개별 설정이 우선');
  assert.equal(E.week5On(st, { group: 'b', week5: 'inherit' }), true, '분류가 전체 따름');
  st.cal.week5 = false; st.groups[1].week5 = 'yes';
  assert.equal(E.week5On(st, { group: 'b', week5: 'inherit' }), true, '전체 미운영이어도 분류 운영');
  assert.equal(E.week5On(st, { group: 'zz', week5: 'inherit' }), false, '분류 정보 없으면 전체');
  assert.equal(E.week5On(st, null), false, '공통 운영일은 전체 설정');
});

test('5주차 보충: 휴업일로 빠진 달만, 빠진 횟수만큼 같은 달 5주차로 채운다', () => {
  const base = sample2026({ cal: { week5: false } });
  const yeon = (st) => st.depts.find((r) => r.dept.name === '연극');   // 금요일반, 3/3부터
  const off = yeon(E.computeStats(base, '연간'));
  assert.ok(!off.dates.includes('2026-05-29'), '보충 꺼짐: 5/29(5주차 금)는 빠짐');
  const on = yeon(E.computeStats(sample2026({ cal: { week5: false, week5Fill: true } }), '연간'));
  // 5월: 5/1 노동절(1주차 금) 휴업 → 5/29(5주차 금)로 1회 보충
  assert.ok(on.dates.includes('2026-05-29'), '5/1 휴업만큼 5/29 보충');
  assert.ok([...on.filled5].includes('2026-05-29'));
  const may = (r) => r.dates.filter((d) => d.startsWith('2026-05')).length;
  assert.equal(may(on), may(off) + 1, '5월 한 번만 늘어남');
  // 빠진 날이 없는 달의 5주차는 그대로 제외 (2027-01-29 금, 5주차이지만 1월 1~4주차 금요일에 휴업 없음 → 제외 유지)
  assert.ok(!on.dates.includes('2027-01-29') || [...on.filled5].includes('2027-01-29'));
  for (const iso of on.filled5) { const n = E.d2n(iso); assert.ok(E.weekOfMonth(n, 'nth') >= 5, '보충은 5주차 날만'); }
  // 휴강은 보충하지 않음: 5/8(금) 휴강을 넣어도 5월 보충은 여전히 1회
  const st3 = sample2026({ cal: { week5: false, week5Fill: true } });
  st3.depts.find((d) => d.name === '연극').cancels = [{ d: '2026-05-08', note: '' }];
  const c3 = yeon(E.computeStats(st3, '연간'));
  assert.equal([...c3.filled5].filter((d) => d.startsWith('2026-05')).length, 1);
  // 5주차 운영 중이면 보충 개념 없음
  const all = yeon(E.computeStats(sample2026({ cal: { week5: true, week5Fill: true } }), '연간'));
  assert.equal(all.filled5.length, 0);
});

test('분류별 운영 기간: 분기 밖 날도 계산하고 가까운 분기로 집계한다', () => {
  const mk = () => { const st = sample2026({}); st.groups = [{ id: 'a', name: '늘봄' }, { id: 'b', name: '방과후' }]; st.depts.forEach((d, i) => { d.group = i < 5 ? 'a' : 'b'; }); return st; };
  const sumG = (stats, g) => stats.depts.filter((r) => r.dept.group === g).reduce((a, r) => a + r.count, 0);
  const st0 = mk(), base = E.computeStats(st0, '연간');
  // 4분기는 2/19에 끝남 → 늘봄 분류만 학년도 끝(2/28)까지 운영
  const st1 = mk(); st1.groups[0].end = '2027-02-28';
  const s1 = E.computeStats(st1, '연간');
  const rowsA = s1.depts.filter((r) => r.dept.group === 'a');
  const after = rowsA.flatMap((r) => r.dates).filter((d) => d > '2027-02-19');
  assert.ok(after.length > 0, '분기 뒤(2/22~2/26) 수업일이 들어감');
  assert.ok(after.every((d) => d <= '2027-02-28'));
  assert.equal(sumG(s1, 'a'), sumG(base, 'a') + after.length, '늘어난 만큼만 증가');
  for (const r of rowsA) assert.equal(r.byQ.reduce((x, y) => x + y, 0), r.count, '분기 합계 = 전체(분기 뒤 날은 4분기로 집계)');
  assert.equal(sumG(s1, 'b'), sumG(base, 'b'), '다른 분류는 그대로');
  // 시작일만 늦추면 그 전 수업은 빠지고, 끝은 분기 전체의 끝(2/19)
  const st2 = mk(); st2.groups[0].start = '2026-04-01';
  const r2 = E.computeStats(st2, '연간').depts.filter((r) => r.dept.group === 'a');
  assert.ok(r2.every((r) => r.dates.every((d) => d >= '2026-04-01' && d <= '2027-02-19')));
  assert.equal(E.groupPeriod(mk(), 'a'), null, '비우면 분기 따름');
});

test('분류별 방학 중 운영: 프로그램 → 분류 → 학사일정 순서로 적용된다', () => {
  const mk = () => { const st = sample2026({}); st.groups = [{ id: 'a', name: '늘봄' }, { id: 'b', name: '방과후' }]; st.depts.forEach((d, i) => { d.group = i < 5 ? 'a' : 'b'; }); return st; };
  const inVac = (st, g) => E.computeStats(st, '연간').depts.filter((r) => r.dept.group === g).flatMap((r) => r.dates).filter((d) => (d >= '2026-07-24' && d <= '2026-08-23') || d >= '2027-01-08').length;
  const base = mk();
  assert.ok(inVac(base, 'a') > 0, '학사일정상 방학 운영(run:true)이면 방학 수업 있음');
  const off = mk(); off.groups[0].vacRun = 'no';
  assert.equal(inVac(off, 'a'), 0, '분류 미운영 → 방학 수업 없음');
  assert.equal(inVac(off, 'b'), inVac(base, 'b'), '다른 분류는 그대로');
  const one = mk(); one.groups[0].vacRun = 'no'; one.depts[0].vacRun = 'yes';
  const d0 = E.computeStats(one, '연간').depts.find((r) => r.dept.name === one.depts[0].name);
  assert.ok(d0.dates.some((d) => d >= '2027-01-08'), '프로그램 개별 운영이 분류보다 우선');
  const on = mk(); on.cal.vacations.forEach((v) => { v.run = false; }); on.groups[1].vacRun = 'yes';
  assert.ok(inVac(on, 'b') > 0, '학사일정 미운영이어도 분류 운영이면 방학 수업');
  assert.equal(inVac(on, 'a'), 0);
});

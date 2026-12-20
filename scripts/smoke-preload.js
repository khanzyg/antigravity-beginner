// 화면 자체 점검용 가짜 연결 (실제 agy를 부르지 않는다)
// 2026-12-20 agy 1.6.1 `agy usage --json` 실제 출력에서 한도 부분만 남긴 것 (초기화 시각만 점검 시점 기준으로 바꾼다)
window.__usage = { ok: true, raw: JSON.stringify({ status: 'SUCCESS', command: { name: 'usage', data: { groups: [
  { name: 'Gemini Models', buckets: [
    { id: 'gemini-weekly', name: 'Weekly Limit Remaining', window: 'weekly', remaining_fraction: 0.9678701162338257, reset_time: new Date(Date.now() + (6 * 24 + 21) * 3600000 - 30000).toISOString() },
    { id: 'gemini-5h', name: 'Five Hour Limit Remaining', window: '5h', remaining_fraction: 0.1214804768562317, reset_time: new Date(Date.now() + (4 * 60 + 32) * 60000 - 30000).toISOString() }] },
  { name: 'Claude and GPT models', buckets: [
    { id: '3p-weekly', name: 'Weekly Limit Remaining', window: 'weekly', remaining_fraction: 1 },
    { id: '3p-5h', name: 'Five Hour Limit Remaining', window: '5h', remaining_fraction: 1 }] }] } } }) };
window.__next = { ok: true, response: '끝' }; window.__delay = 100; window.__agy = { ok: true, state: 'ok', version: '9.9' };
// 다듬기 가짜 답: 6칸 + 질문 1개(보기 3개) + 바꾼 이유
window.__polishSample = ['[배경]', '사용자가 바탕화면 사진을 정리하고 싶어 해. 사진 개수는 확인 필요: 몇 장인지.',
  '[목표]', '사진이 날짜별 폴더로 나뉘어 있는 상태.',
  '[범위·금지]', '- 손댈 범위: 바탕화면 사진 파일', '- 하면 안 되는 것: 원본 삭제',
  '[단계별 할 일]', '1. 사진 목록을 만든다 → 목록이 남는다', '2. 폴더 계획을 보여준다 → 계획이 남는다',
  '3. 승인 뒤 옮긴다 → 폴더가 남는다', '4. 다시 센다 → 개수 비교가 남는다',
  '[검수 기준]', '- 옮기기 전과 후 사진 개수가 같다', '- 폴더 이름이 YYYY-MM 형식이다', '- 바탕화면에 사진이 남지 않는다',
  '[보고 형식]', '한 일, 바뀐 것, 검수 기준별 통과/실패, 남은 문제, 다음에 할 일',
  '[질문]', 'Q1. 날짜 기준은 무엇으로 할까요?', '- 찍은 날짜', '- 파일 만든 날짜', '- 잘 모르겠어요 (알아서 조사해줘)',
  '[이렇게 바꾼 이유]', '원문에는 끝 상태와 확인 방법이 없어서 채웠어요.'].join('\n');
window.__polish = { ok: true, text: window.__polishSample }; window.__polishDelay = 100;
window.cockpit = {
  copyText: async () => true, openWorkFolder: async () => ({ ok: true, path: '' }), savePromptFile: async () => ({ ok: true }),
  launchAntigravity: async () => ({ ok: true }), loadHistory: async () => [], saveHistory: async () => true,
  checkUpdate: async () => ({ ok: true }), appVersion: async () => '9.9.9',
  agyCheck: async () => window.__agy, agyUsage: async () => window.__usage, agyStop: async () => ({ ok: true }), agyLogin: async () => ({ ok: true }),
  agyPolish: () => new Promise(r => {
    window.__polishCalls = (window.__polishCalls || 0) + 1; window.__polishPending = r;
    setTimeout(() => r(window.__polish), window.__polishDelay);
  }),
  agyPolishStop: async () => { if (window.__polishPending) window.__polishPending({ ok: false, cancelled: true }); return { ok: true }; },
  agySend: (prompt) => new Promise(r => {
    window.__lastPrompt = prompt;
    if (window.__delta) window.__agyCb({ event: 'step_update', step_update: { text_delta: window.__delta } });
    setTimeout(() => r(window.__next), window.__delay);
  }),
  onAgyEvent: cb => { window.__agyCb = cb; }, onUpdate: cb => { window.__updCb = cb; }
};

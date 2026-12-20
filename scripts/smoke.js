// 화면 자체 점검: electron scripts/smoke.js [스크린샷.png]
const { app, BrowserWindow } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'agb-smoke-')));

async function pageTest() {
  const fail = [], ok = (c, m) => { if (!c) fail.push(m); }, sleep = ms => new Promise(r => setTimeout(r, ms));
  const toastText = () => document.getElementById('toast').textContent;
  const setAllow = on => { allowExec = on; localStorage.setItem('agy-allow', on ? '1' : '0'); paintAllow(); };
  await sleep(300);
  ok($('appVer').textContent === '지금 버전 9.9.9', '버전 표시');

  // 2. 승인 재요청
  setAllow(true); let p = buildPrompt();
  ok(!p.includes('승인을 기다려줘') && p.includes('다시 묻지 말고'), '허용 ON인데 승인 대기 문구가 남음');
  ok($('optDiagnoseDesc').textContent.includes('다시 묻지 않고'), '진단 먼저 설명이 토글을 안 따라감');
  setAllow(false); p = buildPrompt();
  ok(p.includes('내 승인을 기다려줘') && !p.includes('다시 묻지 말고'), '허용 OFF인데 승인 대기 문구가 없음');
  setAllow(true);

  // 1. 선택 버튼 잠금
  const Q = '골라주세요\n1. **A안 빠르게**\n2. **B안 꼼꼼히**';
  addChoiceBar(Q);
  let btn = [...document.querySelectorAll('.choiceBar')].pop().querySelector('.choiceBtn');
  const label = btn.textContent;
  chatBusy = true; btn.click(); await sleep(30);
  ok(!btn.disabled && btn.textContent === label, '작업 중에 눌렀는데 잠김'); chatBusy = false;
  window.__next = { ok: false, error: 'boom' }; btn.click(); await sleep(30);
  ok(btn.disabled, '전송 시작 뒤에 안 잠김'); await sleep(200);
  ok(!btn.disabled && btn.textContent === label, '실패 뒤 버튼이 안 풀림');
  window.__next = { ok: true, response: '끝났어요', conversationId: 'c1' }; btn.click(); await sleep(250);
  ok(btn.disabled && btn.textContent.startsWith('✓'), '성공 뒤 잠금 유지 안 됨');
  ok(conversationId === 'c1', '대화 번호 저장');

  // 6. 스트리밍 중 저장 / 저장 실패 알림 / 되살리기 / 새 대화
  window.__delta = '스트리밍중간'; window.__delay = 1800; window.__next = { ok: true, response: Q };
  const sending = sendToAgy('x', 'x'); await sleep(1300);
  ok((localStorage.getItem('agy-chat') || '').includes('스트리밍중간'), '스트리밍 중 저장 안 됨');
  ok([...document.querySelectorAll('#chatLog .msg.agent')].pop().innerText.includes('스트리밍중간'), '흘러나오는 답이 말풍선에 안 보임');
  await sending; window.__delta = ''; window.__delay = 100;
  const orig = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('quota'); };
  saveChat(); Storage.prototype.setItem = orig;
  ok(toastText().includes('저장하지 못했어요'), '저장 실패 알림 없음');
  saveChat(); $('chatLog').innerHTML = ''; loadChat();
  ok(document.querySelectorAll('.choiceBar .choiceBtn').length === 2, '다시 열었을 때 선택 버튼 복원 안 됨');
  window.confirm = () => true; $('btnNewChat').click();
  ok(localStorage.getItem('agy-chat') === null && conversationId === null && !document.querySelector('.choiceBar'), '새 대화가 안 비워짐');

  // 3. agy 상태 분리
  for (const [state, text, action] of [['missing', '설치', '설치 명령'], ['login', '로그인', '로그인하기'], ['ok', '연결됨', '']]) {
    window.__agy = { ok: state === 'ok', state, version: '9.9' }; await checkAgy();
    ok($('agyStatus').textContent.includes(text), 'agy 상태 글자: ' + state);
    ok(state === 'ok' ? $('agyAction').style.display === 'none' : $('agyAction').textContent.includes(action), 'agy 버튼: ' + state);
  }
  // 5. 업데이트 실패 알림
  window.__updCb('error', { message: '인터넷 끊김' });
  ok(toastText().includes('업데이트를 못 했어요'), '업데이트 실패 알림 없음');

  // 7. 지시문으로 다듬기
  const until = async (cond, ms = 2000) => { const t0 = Date.now(); while (!cond() && Date.now() - t0 < ms) await sleep(20); return cond(); };
  const ready = () => polish && polish.phase === 'ready';
  const RAW = '바탕화면 사진 날짜별로 정리해줘';
  window.__next = { ok: true, response: '끝' }; window.__delay = 80; window.__delta = '';
  ok(buildPrompt().endsWith('[금지사항]\n- ' + forbidLines().join('\n- ')), '금지사항 줄이 forbidLines와 다름');
  const tg = $('polishToggle');
  ok(polishOn && tg.getAttribute('aria-pressed') === 'true' && tg.textContent.includes('켜짐'), '다듬기 기본값이 켜짐이 아님');
  tg.click(); ok(localStorage.getItem('agy-polish') === '0' && tg.getAttribute('aria-pressed') === 'false', '다듬기 끄기가 저장 안 됨');
  tg.click(); ok(localStorage.getItem('agy-polish') === '1' && polishOn, '다듬기 켜기가 저장 안 됨');
  ok($('polishPanel').hidden, '처음부터 다듬기 칸이 보임');
  const mid = Polish.parsePolished(window.__polishSample.replace('2. 폴더 계획을', '2. [질문]의 답을 따라 폴더 계획을'));
  ok(mid.ok && mid.instruction.includes('[보고 형식]') && mid.questions.length === 1, '본문에 나온 [질문]에서 지시문이 잘림');
  ok(!Polish.parsePolished(window.__polishSample.replace('\n[검수 기준]\n', '\n검수 기준은 [검수 기준]에 적어.\n')).ok, '빠진 칸을 못 잡음');

  window.__lastPrompt = null; window.__polishDelay = 300;
  $('chatText').value = RAW; $('btnChatSend').click(); await sleep(60);
  ok(!$('polishPanel').hidden && $('polishLive').textContent.includes('다듬는 중') && !$('btnPolishCancel').hidden, '다듬는 중 표시 없음');
  $('task').dispatchEvent(new Event('input'));
  ok(document.body.dataset.state === 'thinking' && $('stateLabel').textContent === '다듬는 중', '다듬는 중 상태가 덮어써짐');
  ok(await until(ready), '다듬은 결과가 안 나옴');
  ok($('polishRaw').textContent === RAW, '왼쪽에 원문이 없음');
  ok(Polish.SECTIONS.every(s => $('polishEdit').value.includes('[' + s + ']')), '지시문 6칸이 다 안 들어감');
  ok(window.__lastPrompt === null, '미리보기 전에 보내짐');
  ok($('stateLabel').textContent === '지시문 준비됨', '준비됨 상태 표시 없음');
  ok($('polishWhy').textContent.includes('채웠어요') && $('polishRules').textContent.includes('토큰·비밀번호'), '바꾼 이유·약속 목록 없음');
  const opts = [...document.querySelectorAll('#polishQs .polishOpt')], pressed = () => opts.map(b => b.getAttribute('aria-pressed')).join();
  ok(opts.length === 3, '보기 버튼 수가 다름');
  opts[0].click(); ok(pressed() === 'true,false,false', '보기 고르기');
  opts[1].click(); ok(pressed() === 'false,true,false', '보기 바꾸기');
  opts[1].click(); ok(pressed() === 'false,false,false', '보기 풀기');
  chatBusy = true; opts[0].click();
  ok(pressed() === 'true,false,false' && opts.every(b => !b.disabled), '작업 중에 보기 버튼이 막힘'); chatBusy = false;
  $('btnPolishFold').click();
  ok($('btnPolishFold').getAttribute('aria-expanded') === 'false' && $('polishBody').hidden && !$('btnPolishSend').hidden
    && /준비됨 · [\d,]+자/.test($('polishLive').textContent), '접기가 안 됨');
  $('btnPolishFold').click(); ok($('btnPolishFold').getAttribute('aria-expanded') === 'true' && !$('polishBody').hidden, '펼치기가 안 됨');
  $('polishEdit').value += '\n- 고친 줄: 사진은 복사만 해줘';
  $('btnPolishSend').click(); await sleep(250);
  const lp = window.__lastPrompt || '';
  ok(lp.includes('고친 줄: 사진은 복사만') && lp.includes('[사용자가 답한 것]') && lp.includes('→ 찍은 날짜')
    && lp.includes('[앱이 항상 붙이는 약속]'), '다듬은 지시문이 제대로 안 보내짐');
  ok($('polishPanel').hidden, '보낸 뒤 다듬기 칸이 안 닫힘');
  const meText = d => d && d.childNodes[0].textContent, notePre = d => d && d.querySelector('details.polishedNote pre')?.textContent;
  let me = [...document.querySelectorAll('#chatLog .msg.me')].pop();
  ok(meText(me) === RAW && notePre(me) === lp, '말풍선에 원문·다듬은 글이 없음');
  const saved = localStorage.getItem('agy-chat') || '';
  ok(saved.includes(RAW) && saved.includes('polishedNote'), '다듬은 글이 저장 안 됨');
  $('chatLog').innerHTML = ''; loadChat();
  me = [...document.querySelectorAll('#chatLog .msg.me')].pop();
  ok(meText(me) === RAW && notePre(me) === lp, '다시 열었을 때 다듬은 글이 없음');

  // 취소: 늦게 온 성공 답도 버려야 한다 (취소 신호가 안 먹힌 경우를 흉내)
  const realStop = window.cockpit.agyPolishStop; let stops = 0;
  window.cockpit.agyPolishStop = async () => { stops++; return { ok: true }; };
  window.__lastPrompt = null; window.__polishDelay = 300;
  $('chatText').value = RAW; $('btnChatSend').click(); await sleep(60);
  $('btnPolishCancel').click(); await sleep(20);
  ok(stops === 1 && $('polishPanel').hidden && $('chatText').value === RAW && polish === null, '취소 뒤 정리가 안 됨');
  window.__polishDelay = 800; $('btnChatSend').click(); await sleep(450);   // 첫 번째의 늦은 답(300ms)이 이 사이에 도착
  ok(polish && polish.phase === 'working' && window.__lastPrompt === null, '취소한 다듬기의 늦은 답이 새 다듬기에 끼어듦');
  $('btnPolishCancel').click(); await sleep(450);
  ok($('polishPanel').hidden && polish === null && window.__lastPrompt === null, '두 번째 취소 뒤 늦은 답이 살아남');
  window.cockpit.agyPolishStop = realStop;

  // 원문 그대로 보내기 / 바로 시키기 원문 / 꺼짐·짧은 말은 바로
  window.__polishDelay = 40;
  $('btnChatSend').click(); await until(ready);
  $('btnPolishRaw').click(); await sleep(200);
  ok(window.__lastPrompt === RAW && $('polishPanel').hidden, '원문 그대로 보내기가 원문이 아님');
  $('task').value = '사진 정리해줘'; $('btnSendNow').click(); await until(ready);
  ok($('polishRaw').textContent === '사진 정리해줘', '바로 시키기가 다듬기를 안 거침');
  $('btnPolishRaw').click(); await sleep(200);
  ok(window.__lastPrompt === buildPrompt(), '바로 시키기 원문이 buildPrompt가 아님');
  $('task').value = ''; refresh();
  const calls = window.__polishCalls;
  $('chatText').value = '응'; $('btnChatSend').click(); await sleep(200);
  ok(window.__lastPrompt === '응' && window.__polishCalls === calls, '짧은 대답이 다듬기로 감');
  tg.click(); $('chatText').value = RAW; $('btnChatSend').click(); await sleep(200);
  ok(window.__lastPrompt === RAW && window.__polishCalls === calls && $('polishPanel').hidden, '꺼짐인데 다듬음'); tg.click();

  // 자동 모드: 질문이 없으면 미리보기 없이 바로
  $('polishAuto').click(); ok(localStorage.getItem('agy-polish-auto') === '1', '바로 보내기 설정이 저장 안 됨');
  window.__polish = { ok: true, text: window.__polishSample.replace(/\[질문\][\s\S]*?(?=\[이렇게)/, '[질문]\n없음\n') };
  window.__lastPrompt = null; $('chatText').value = RAW; $('btnChatSend').click(); await sleep(300);
  ok((window.__lastPrompt || '').startsWith('[배경]') && $('polishPanel').hidden, '자동 모드인데 미리보기를 거침');
  $('polishAuto').click();

  // 실패 → 오류 상태 → 다시 다듬기 → 닫기
  window.__polish = { ok: false, error: '다듬기 실패 예시' }; window.__lastPrompt = null;
  $('chatText').value = RAW; $('btnChatSend').click();
  ok(await until(() => polish && polish.phase === 'error'), '실패했는데 오류 상태가 아님');
  ok(!$('btnPolishRetry').hidden && !$('btnPolishRaw').hidden && $('polishMsg').textContent.includes('다듬기 실패 예시')
    && $('btnPolishSend').hidden && window.__lastPrompt === null, '오류 상태 화면이 다름');
  window.__polish = { ok: true, text: window.__polishSample };
  $('btnPolishRetry').click(); ok(await until(ready), '다시 다듬기가 안 됨');
  $('btnPolishClose').click(); ok($('polishPanel').hidden && window.__lastPrompt === null, '닫기가 안 됨');
  return fail;
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1240, height: 1500,
    webPreferences: { preload: path.join(__dirname, 'smoke-preload.js'), contextIsolation: false } });
  setTimeout(() => { console.log('시간 초과'); app.exit(2); }, 30000);
  await win.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  let fail;
  try { fail = await win.webContents.executeJavaScript(`(${pageTest.toString()})()`); }
  catch (e) { fail = ['점검 중 오류: ' + e.message]; }
  const shot = process.argv[2];
  if (shot) {
    await win.webContents.executeJavaScript(`document.getElementById('chatCard').scrollIntoView()`);
    await new Promise(r => setTimeout(r, 400));
    fs.writeFileSync(shot, (await win.webContents.capturePage()).toPNG());
  }
  console.log(fail.length ? '실패:\n- ' + fail.join('\n- ') : '화면 점검 통과');
  app.exit(fail.length ? 1 : 0);
});

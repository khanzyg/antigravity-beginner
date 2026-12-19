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

const { app, BrowserWindow, ipcMain, shell, clipboard, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

function historyFile() { return path.join(app.getPath('userData'), 'history.json'); }
function workDir() {
  const dir = path.join(app.getPath('documents'), '초짜운전석 작업');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function createWindow() {
  const win = new BrowserWindow({
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    width: 1240, height: 860, minWidth: 980, minHeight: 700,
    backgroundColor: '#070a18',
    autoHideMenuBar: true,
    title: '안티그래비티 초짜 운전석',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

ipcMain.handle('copy-text', (_e, text) => { clipboard.writeText(String(text || '')); return true; });

ipcMain.handle('open-work-folder', async () => {
  const dir = workDir();
  const err = await shell.openPath(dir);
  return { ok: !err, path: dir, error: err || '' };
});

ipcMain.handle('save-prompt-file', (_e, payload) => {
  const dir = workDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const file = path.join(dir, `작업지시-${stamp}.md`);
  fs.writeFileSync(file, String(payload?.text || ''), 'utf8');
  return { ok: true, path: file };
});

function antigravityCandidates() {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const home = os.homedir();
  const list = [
    // Antigravity IDE (텍스트창 있는 쪽) 우선
    path.join(local, 'Programs', 'Antigravity IDE', 'Antigravity IDE.exe'),
    path.join(pf, 'Antigravity IDE', 'Antigravity IDE.exe'),
    path.join(pf86, 'Antigravity IDE', 'Antigravity IDE.exe'),
    // Antigravity 2.0 에이전트 앱
    path.join(local, 'Programs', 'antigravity', 'Antigravity.exe'),
    path.join(local, 'Programs', 'Antigravity', 'Antigravity.exe'),
    path.join(local, 'Programs', 'Antigravity 2', 'Antigravity.exe'),
    path.join(local, 'Antigravity', 'Antigravity.exe'),
    path.join(local, 'antigravity', 'Antigravity.exe'),
    path.join(pf, 'Antigravity', 'Antigravity.exe'),
    path.join(pf, 'Antigravity 2', 'Antigravity.exe'),
    path.join(pf86, 'Antigravity', 'Antigravity.exe'),
    // CLI agy
    path.join(local, 'agy', 'bin', 'agy.exe'),
    path.join(home, '.local', 'bin', 'agy.exe')
  ];
  // 저장된 사용자 지정 경로 (파일 선택으로 한 번 찾으면 기억)
  try {
    const saved = fs.readFileSync(path.join(app.getPath('userData'), 'antigravity-path.txt'), 'utf8').trim();
    if (saved) list.unshift(saved);
  } catch {}
  return list;
}

function rememberAntigravity(p) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(path.join(app.getPath('userData'), 'antigravity-path.txt'), p, 'utf8');
  } catch {}
}

ipcMain.handle('launch-antigravity', async () => {
  let found = antigravityCandidates().find(p => { try { return fs.existsSync(p); } catch { return false; } });
  if (!found) {
    // 못 찾으면 파일 선택창으로 직접 고르게 한다 (초짜도 한 번만 고르면 다음부터 자동)
    const r = await dialog.showOpenDialog({
      title: '안티그래비티 실행 파일을 골라주세요',
      message: '안티그래비티(또는 Antigravity IDE) 실행 파일(.exe)을 골라주세요. 한 번만 고르면 다음부터 자동으로 열어요.',
      properties: ['openFile'],
      filters: [{ name: '실행 파일', extensions: ['exe'] }]
    });
    if (r.canceled || !r.filePaths.length) {
      return { ok: false, error: '안티그래비티를 찾지 못했어요. 바탕화면 안티그래비티 아이콘을 우클릭 → 파일 위치 열기로 실행 파일을 확인한 뒤 다시 눌러 골라주세요. 프롬프트는 복사해둘 수 있어요.' };
    }
    found = r.filePaths[0];
    rememberAntigravity(found);
  }
  try {
    const child = spawn(found, [workDir()], { detached: true, stdio: 'ignore' });
    child.unref();
    return { ok: true, path: found };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

ipcMain.handle('load-history', () => {
  try { return JSON.parse(fs.readFileSync(historyFile(), 'utf8')); } catch { return []; }
});
ipcMain.handle('save-history', (_e, items) => {
  fs.mkdirSync(path.dirname(historyFile()), { recursive: true });
  fs.writeFileSync(historyFile(), JSON.stringify(Array.isArray(items) ? items.slice(0, 100) : [], null, 2), 'utf8');
  return true;
});

/* ===== 자동 업데이트 (GitHub Releases) =====
   앱 켤 때 khanzyg/antigravity-beginner 최신 릴리스를 확인하고,
   새 버전이면 설치 파일을 받아 조용히 업데이트한 뒤 다시 실행한다.
   electron-updater 없이 https만으로 동작 (의존성 없음). */
const https = require('https');
const UPDATE_REPO = 'khanzyg/antigravity-beginner';

function cmpVer(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if (pa[i] !== pb[i]) return pa[i] - pb[i]; }
  return 0;
}
function httpsJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'antigravity-beginner', 'Accept': 'application/vnd.github+json' } }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }).on('error', reject).setTimeout(15000, function () { this.destroy(new Error('응답이 너무 늦어요')); });
  });
}
function downloadFile(url, dest, redirects) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'antigravity-beginner' } }, res => {
      if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && (redirects || 0) < 5) {
        res.resume();
        return resolve(downloadFile(res.headers.location, dest, (redirects || 0) + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      const out = fs.createWriteStream(dest);
      res.pipe(out);
      // 받다가 끊기면 영영 안 끝나서 다음 업데이트 확인까지 막히므로 반드시 실패로 끝낸다
      res.on('aborted', () => { out.destroy(); reject(new Error('받는 중에 연결이 끊겼어요')); });
      res.on('error', reject);
      out.on('finish', () => out.close(() => resolve(dest)));
      out.on('error', reject);
    }).on('error', reject).setTimeout(30000, function () { this.destroy(new Error('받는 중에 응답이 멈췄어요')); });
  });
}
let updateBusy = false;
// manual=true(버튼으로 확인)면 결과를 전부 알리고, 자동 확인은 '확인 단계' 실패만 조용히 넘긴다(오프라인이 흔해서).
async function checkForUpdate(win, manual) {
  if (updateBusy) return;
  updateBusy = true;
  const say = (kind, info) => { if (win && !win.isDestroyed()) win.webContents.send('update-' + kind, info || {}); };
  let stage = 'check', dest = '';
  try {
    if (manual) say('checking');
    const rel = await httpsJson(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`);
    if (!rel || !rel.tag_name) throw new Error((rel && rel.message) || '새 버전 정보를 읽지 못했어요');
    const latest = rel.tag_name.replace(/^v/, '');
    const current = app.getVersion();
    if (cmpVer(latest, current) <= 0) { if (manual) say('none', { version: current }); return; }
    const asset = (rel.assets || []).find(a => /Setup.*\.exe$/i.test(a.name));
    if (!asset) throw new Error(`새 버전 ${latest}에 설치 파일이 아직 없어요`);
    stage = 'download';
    say('available', { version: latest });
    dest = path.join(app.getPath('temp'), asset.name);
    await downloadFile(asset.browser_download_url, dest);
    if (asset.size && fs.statSync(dest).size !== asset.size) throw new Error('내려받은 설치 파일이 온전하지 않아요');
    say('downloaded', { version: latest });
    const choice = await dialog.showMessageBox(win, {
      type: 'info',
      title: '새 버전이 나왔어요',
      message: `초짜 운전석 ${latest} 버전이 준비됐어요. (지금 ${current})`,
      detail: '지금 업데이트하면 설치가 끝난 뒤 앱이 저절로 다시 열려요. 대화 기록과 테마는 그대로 남아요.',
      buttons: ['지금 업데이트', '나중에'],
      defaultId: 0, cancelId: 1
    });
    if (choice.response === 0) {
      stage = 'install';
      // NSIS 조용히 설치(/S) + 끝나면 앱 다시 실행(--force-run)
      let failed = false;
      const child = spawn(dest, ['/S', '--force-run'], { detached: true, stdio: 'ignore' });
      child.on('error', err => { failed = true; say('error', { message: '설치 파일을 실행하지 못했어요: ' + err.message }); });
      child.unref();
      setTimeout(() => { if (!failed) app.quit(); }, 800);
    }
  } catch (e) {
    if (dest && stage === 'download') { try { fs.unlinkSync(dest); } catch {} }
    if (manual || stage !== 'check') say('error', { message: String(e && e.message || e) });
  } finally { updateBusy = false; }
}
app.whenReady().then(() => {
  const win = BrowserWindow.getAllWindows()[0];
  setTimeout(() => checkForUpdate(win, false), 4000);
});
ipcMain.handle('check-update', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  await checkForUpdate(win, true);
  return { ok: true, version: app.getVersion() };
});
ipcMain.handle('app-version', () => app.getVersion());

/* ===== 안티그래비티 채팅 내장 (agy CLI 헤드리스) =====
   우리 앱이 안티그래비티인 것처럼: 명령은 여기서 보내고,
   agy -p --output-format stream-json 결과를 실시간으로 긁어온다.
   대화 이어가기는 conversation_id 로. */
let agyProc = null;
function findAgy() {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    path.join(local, 'agy', 'bin', 'agy.exe'),
    path.join(local, 'Programs', 'agy', 'agy.exe'),
    path.join(os.homedir(), '.local', 'bin', 'agy.exe'),
    path.join(os.homedir(), '.local', 'bin', 'agy'),
  ];
  for (const c of candidates) { try { if (fs.existsSync(c)) return c; } catch (e) {} }
  return 'agy'; // PATH에 있으면 이걸로 실행된다
}
function runAgy(args, ms) {
  return new Promise(resolve => {
    let out = '', err = '', settled = false, timer;
    const done = r => { if (!settled) { settled = true; clearTimeout(timer); resolve(Object.assign({ out, err }, r)); } };
    let p;
    try { p = spawn(findAgy(), args, { windowsHide: true }); } catch (e) { return done({ missing: true }); }
    timer = setTimeout(() => { try { p.kill(); } catch (e) {} done({ timedOut: true }); }, ms);
    p.stdout.on('data', d => out += d);
    p.stderr.on('data', d => err += d);
    p.on('error', e => done({ missing: e.code === 'ENOENT' }));
    p.on('close', code => done({ code }));
  });
}
// state: missing(설치 없음) / login(로그인 필요) / ok(연결됨) / unknown(확인 못 함)
ipcMain.handle('agy-check', async () => {
  const v = await runAgy(['--version'], 8000);
  if (v.missing) return { ok: false, state: 'missing' };
  if (v.code !== 0) return { ok: false, state: 'unknown' };
  const version = v.out.trim();
  // 로그인 여부는 계정 사용량 조회가 되는지로 본다 (agy에 별도 상태 명령이 없음)
  const u = await runAgy(['usage'], 25000);
  if (u.code === 0) return { ok: true, state: 'ok', version };
  if (u.timedOut || /network|ENOTFOUND|ECONN|timed? ?out|dial tcp|offline|no such host/i.test(u.err + u.out)) return { ok: false, state: 'unknown', version };
  return { ok: false, state: 'login', version };
});
// 사용량 위젯: agy가 준 글자를 그대로 넘기고 계산은 화면에서 한다
ipcMain.handle('agy-usage', async () => {
  const u = await runAgy(['usage', '--json'], 25000);
  if (u.missing) return { ok: false, reason: 'missing' };
  if (u.timedOut) return { ok: false, reason: 'timeout' };
  if (u.code !== 0) return { ok: false, reason: 'failed' };
  return { ok: true, raw: u.out };
});
let agyStopped=false;
ipcMain.handle('agy-stop', () => {
  if (agyProc) { agyStopped=true; try { agyProc.kill(); } catch (e) {} return { ok: true }; }
  return { ok: false };
});
ipcMain.handle('agy-send', async (e, payload) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const prompt = String(payload?.prompt || '').trim();
  if (!prompt) return { ok: false, error: '보낼 내용이 비어 있어요.' };
  if (agyProc) return { ok: false, error: '이미 작업 중이에요. 끝나면 보내주세요.' };
  const args = ['-p', prompt, '--output-format', 'stream-json'];
  if (payload?.allow !== false) args.push('--dangerously-skip-permissions');
  if (payload?.conversationId) args.push('--conversation', String(payload.conversationId));
  agyStopped=false;
  return new Promise(resolve => {
    let buf = '', stderr = '', final = null, settled = false;
    const done = (r) => { if (!settled) { settled = true; agyProc = null; resolve(r); } };
    try {
      agyProc = spawn(findAgy(), args, { cwd: workDir(), windowsHide: true });
    } catch (err) {
      return done({ ok: false, error: 'agy를 실행하지 못했어요: ' + err.message, notFound: true });
    }
    agyProc.stdout.setEncoding('utf8');
    agyProc.stdout.on('data', chunk => {
      buf += chunk;
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
        if (!line) continue;
        try {
          const ev = JSON.parse(line);
          if (win && !win.isDestroyed()) win.webContents.send('agy-event', ev);
          if (ev.event === 'result') final = ev.result;
        } catch (err) {
          if (win && !win.isDestroyed()) win.webContents.send('agy-event', { event: 'raw', text: line });
        }
      }
    });
    agyProc.stderr.setEncoding('utf8');
    agyProc.stderr.on('data', d => { stderr += d; });
    agyProc.on('error', err => {
      done({ ok: false, notFound: err.code === 'ENOENT',
        error: err.code === 'ENOENT'
          ? '안티그래비티 CLI(agy)가 아직 설치 안 돼 있어요.'
          : '실행 오류: ' + err.message });
    });
    agyProc.on('close', code => {
      if (agyStopped) { done({ ok: true, stopped: true, response: '멈췄어요. 하던 작업은 여기서 중단했어요.' }); }
      else if (final) {
        done({ ok: final.status === 'SUCCESS', conversationId: final.conversation_id,
               response: final.response || '', error: final.error || '' });
      } else {
        const auth = /auth|sign.?in|login/i.test(stderr);
        done({ ok: false, auth,
          error: auth
            ? '안티그래비티 로그인이 필요해요. 한 번만 로그인하면 그다음부터는 바로 돼요.'
            : (stderr.trim().slice(-400) || ('작업이 끝났는데 결과가 없어요 (코드 ' + code + ')')) });
      }
    });
  });
});
/* ===== 지시문 다듬기 — 작업용 agy와 따로 도는 한 번짜리 호출 =====
   계획 모드 + 빈 임시 폴더에서 돌려 파일을 건드리지 않게 하고,
   중간 이벤트는 채팅창에 흘려보내지 않는다(결과 글만 돌려준다). */
const POLISH_TIMEOUT_MS = 120000;
let polishProc = null, polishFinish = null;
ipcMain.handle('agy-polish', (_e, payload) => {
  const prompt = String(payload?.prompt || '').trim();
  if (!prompt) return { ok: false, error: '다듬을 내용이 비어 있어요.' };
  // Windows 명령줄 한도(32,767자)를 넘으면 실행 자체가 안 된다
  if (prompt.length > 30000) return { ok: false, error: '쓴 말이 너무 길어서 다듬을 수 없어요. 조금 줄이거나 “원문 그대로 보내기”를 눌러주세요.' };
  if (polishProc) return { ok: false, error: '이미 지시문을 다듬는 중이에요. 끝나면 다시 해주세요.' };
  return new Promise(resolve => {
    let buf = '', stderr = '', final = null, settled = false, dir = '', p = null, timer = null;
    const done = r => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      if (polishProc === p) { polishProc = null; polishFinish = null; }
      try { if (dir) fs.rmSync(dir, { recursive: true, force: true }); } catch (err) {}
      resolve(r);
    };
    try {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agb-polish-'));
      p = spawn(findAgy(), ['-p', prompt, '--output-format', 'stream-json', '--mode', 'plan', '--effort', 'low'],
        { cwd: dir, windowsHide: true });
    } catch (err) {
      return done({ ok: false, error: 'agy를 실행하지 못했어요: ' + err.message, notFound: err.code === 'ENOENT' });
    }
    polishProc = p; polishFinish = done;
    timer = setTimeout(() => {
      try { p.kill(); } catch (err) {}
      done({ ok: false, timedOut: true, error: '다듬는 데 2분이 넘게 걸려서 멈췄어요. 다시 다듬거나, 쓴 말을 그대로 보내주세요.' });
    }, POLISH_TIMEOUT_MS);
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', chunk => {
      buf += chunk;
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
        if (!line) continue;
        try { const ev = JSON.parse(line); if (ev.event === 'result') final = ev.result; } catch (err) {}
      }
    });
    p.stderr.setEncoding('utf8');
    p.stderr.on('data', d => { stderr += d; });
    p.on('error', err => {
      done({ ok: false, notFound: err.code === 'ENOENT',
        error: err.code === 'ENOENT' ? '안티그래비티 CLI(agy)가 아직 설치 안 돼 있어요.' : '실행 오류: ' + err.message });
    });
    p.on('close', code => {
      if (final && final.status === 'SUCCESS') return done({ ok: true, text: String(final.response || '') });
      if (final) return done({ ok: false, error: final.error || '지시문을 다듬지 못했어요.' });
      const auth = /auth|sign.?in|login/i.test(stderr);
      done({ ok: false, auth,
        error: auth
          ? '안티그래비티 로그인이 필요해요. 한 번만 로그인하면 그다음부터는 바로 돼요.'
          : (stderr.trim().slice(-400) || ('다듬기가 끝났는데 결과가 없어요 (코드 ' + code + ')')) });
    });
  });
});
ipcMain.handle('agy-polish-stop', () => {
  if (!polishProc) return { ok: false };
  try { polishProc.kill(); } catch (e) {}
  if (polishFinish) polishFinish({ ok: false, cancelled: true, error: '다듬기를 취소했어요.' });
  return { ok: true };
});
ipcMain.handle('agy-login', async () => {
  // 터미널에서 agy login 을 열어준다 (사용자가 직접 로그인)
  try {
    spawn('cmd.exe', ['/c', 'start', '', 'cmd', '/k', findAgy(), 'login'], { detached: true, windowsHide: false });
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});

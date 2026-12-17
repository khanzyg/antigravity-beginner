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
    }).on('error', reject);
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
      out.on('finish', () => out.close(() => resolve(dest)));
      out.on('error', reject);
    }).on('error', reject);
  });
}
async function checkForUpdate(win) {
  try {
    const rel = await httpsJson(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`);
    if (!rel || !rel.tag_name) return;
    const latest = rel.tag_name.replace(/^v/, '');
    const current = app.getVersion();
    if (cmpVer(latest, current) <= 0) return;
    const asset = (rel.assets || []).find(a => /Setup.*\.exe$/i.test(a.name));
    if (!asset) return;
    if (win && !win.isDestroyed()) win.webContents.send('update-available', { version: latest });
    const dest = path.join(app.getPath('temp'), asset.name);
    await downloadFile(asset.browser_download_url, dest);
    if (win && !win.isDestroyed()) win.webContents.send('update-downloaded', { version: latest });
    const choice = await dialog.showMessageBox(win, {
      type: 'info',
      title: '새 버전이 나왔어요',
      message: `초짜 운전석 ${latest} 버전이 준비됐어요.`,
      detail: '지금 업데이트하고 다시 열까요? 작업 기록과 테마는 그대로 남아요.',
      buttons: ['지금 업데이트', '나중에'],
      defaultId: 0, cancelId: 1
    });
    if (choice.response === 0) {
      // NSIS 조용히 설치(/S) 후 앱 다시 실행
      const child = spawn(dest, ['/S'], { detached: true, stdio: 'ignore' });
      child.unref();
      setTimeout(() => app.quit(), 800);
    }
  } catch (e) { /* 업데이트 확인 실패는 조용히 넘어간다 */ }
}
app.whenReady().then(() => {
  const win = BrowserWindow.getAllWindows()[0];
  setTimeout(() => checkForUpdate(win), 4000);
});
ipcMain.handle('check-update', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  await checkForUpdate(win);
  return { ok: true, version: app.getVersion() };
});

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
ipcMain.handle('agy-check', async () => {
  return new Promise(resolve => {
    const p = spawn(findAgy(), ['--version'], { windowsHide: true });
    let out = '';
    p.stdout.on('data', d => out += d);
    p.on('error', () => resolve({ ok: false }));
    p.on('close', code => resolve({ ok: code === 0, version: out.trim() }));
    setTimeout(() => { try { p.kill(); } catch (e) {} resolve({ ok: false }); }, 8000);
  });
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
ipcMain.handle('agy-login', async () => {
  // 로그인용으로 agy를 터미널에서 한 번 열어준다 (사용자가 직접 로그인)
  try {
    spawn('cmd.exe', ['/c', 'start', 'cmd', '/k', findAgy()], { detached: true, windowsHide: false });
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});

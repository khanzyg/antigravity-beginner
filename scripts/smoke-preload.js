// 화면 자체 점검용 가짜 연결 (실제 agy를 부르지 않는다)
window.__next = { ok: true, response: '끝' }; window.__delay = 100; window.__agy = { ok: true, state: 'ok', version: '9.9' };
window.cockpit = {
  copyText: async () => true, openWorkFolder: async () => ({ ok: true, path: '' }), savePromptFile: async () => ({ ok: true }),
  launchAntigravity: async () => ({ ok: true }), loadHistory: async () => [], saveHistory: async () => true,
  checkUpdate: async () => ({ ok: true }), appVersion: async () => '9.9.9',
  agyCheck: async () => window.__agy, agyStop: async () => ({ ok: true }), agyLogin: async () => ({ ok: true }),
  agySend: () => new Promise(r => {
    if (window.__delta) window.__agyCb({ event: 'step_update', step_update: { text_delta: window.__delta } });
    setTimeout(() => r(window.__next), window.__delay);
  }),
  onAgyEvent: cb => { window.__agyCb = cb; }, onUpdate: cb => { window.__updCb = cb; }
};

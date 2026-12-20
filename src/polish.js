/* 지시문 다듬기 — 편하게 적은 말을 전문가 지시문으로 바꾸는 프롬프트와 결과 해석.
   화면(<script>)과 점검 스크립트(require) 양쪽에서 쓴다. */
(function (root) {
  const SECTIONS = ['배경', '목표', '범위·금지', '단계별 할 일', '검수 기준', '보고 형식'];

  function buildPolishPrompt(raw, ctx) {
    ctx = ctx || {};
    const recent = (ctx.recent || []).map(m => `- ${m.who}: ${m.text}`).join('\n') || '- (이전 대화 없음)';
    return [
      '너는 "작업 지시문 편집자"야. 아래 [원문]은 초보 사용자가 AI 작업 에이전트(안티그래비티)에게 시키려고 편하게 적은 말이야.',
      '이 말을, 그 분야 10년 차 실무자가 후배에게 일을 맡길 때 쓰는 수준의 작업 지시문으로 다시 써줘.',
      '너는 지금 그 작업을 하지 않는다. 파일을 열거나 명령을 실행하거나 폴더를 살펴보지 말고, 글만 써서 바로 답해.',
      '',
      '[반드시 지킬 것]',
      '1. 원문과 [앱이 아는 맥락]에 없는 사실(파일·화면·프로그램 이름, 기술, 숫자, 원인)을 지어내지 마. 모르는 자리는 "확인 필요: <무엇을>"이라고 적어.',
      '2. "확인 필요"로 끝내지 마. 에이전트가 직접 조사해서 알아낼 수 있는 것은 [단계별 할 일]의 앞 단계에 "무엇을 어떻게 찾아서 무엇을 보여줄지"로 적어.',
      '3. 사용자만 답할 수 있고, 답에 따라 결과가 크게 달라지는 것만 [질문]에 최대 3개 적어. 질문마다 보기 2~4개를 주고, 마지막 보기는 항상 "잘 모르겠어요 (알아서 조사해줘)"로 해.',
      '4. 원문이 어떤 일인지 보고 그 일의 전문가 관점을 넣어.',
      '   - 고장·버그: 증상을 다시 일으키는 순서 → 원인 후보를 좁히는 방법 → 원인을 확인한 뒤 가장 작은 수정 → 고친 뒤 같은 순서로 재확인 → 주변 기능이 안 깨졌는지 확인.',
      '   - 새 기능·만들기: 누가 언제 어떤 순서로 쓰는지 → 이미 있는 것 재사용 → 잘못 쓰거나 비어 있을 때의 처리 → "다 됐다"고 볼 수 있는 끝 상태.',
      '   - 디자인·꾸미기: "예쁘게" 같은 말을 눈으로 확인할 수 있는 기준(여백, 글자 크기 차이, 색 대비, 움직임의 길이와 때, 누름·대기·오류 상태의 모습)으로 바꾸고, 바꾸기 전·후 화면을 남기고, 기존 기능은 건드리지 않게.',
      '   - 정리·조사·글쓰기: 대상 범위, 분류·판단 기준, 원본 보존, 결과물의 형태와 분량, 출처.',
      '5. [단계별 할 일]은 번호를 매긴 4~8단계. 각 단계는 "무엇을 한다 → 그 결과 무엇이 남는다"가 드러나게 적어. 되돌리기 어려운 단계 앞에는 멈추고 확인받는 단계를 넣어.',
      '6. [검수 기준]에는 "잘 된다", "문제없다" 같은 말을 쓰지 마. 누가 봐도 통과·실패를 가를 수 있는 관찰 가능한 조건을 3~6개 적어.',
      '7. [보고 형식]은 에이전트가 끝나고 답할 틀이야: 한 일, 바뀐 것(어디), 검수 기준별 통과/실패/확인 못 함, 남은 문제, 사용자가 다음에 할 일.',
      '8. [범위·금지]에는 이번에 손댈 범위, 손대지 않을 것, 하면 안 되는 것을 나눠 적어.',
      '9. 쉬운 한국어로 써. 전문용어를 쓰면 괄호 안에 한마디로 풀이해. 에이전트에게 말하듯 "~해줘" 말투로.',
      '10. 아래 [출력 형식]의 제목과 순서를 그대로 지켜. 인사말, 머리말, 코드블록(```), 굵은 글씨(**)는 쓰지 마.',
      '',
      '[출력 형식]',
      '[배경]',
      '(지금 상황과 작업 맥락 2~4줄. 모르는 것은 확인 필요로)',
      '[목표]',
      '(이 작업이 끝났을 때의 상태 1~3줄)',
      '[범위·금지]',
      '[단계별 할 일]',
      '[검수 기준]',
      '[보고 형식]',
      '[질문]',
      'Q1. (질문)',
      '- (보기)',
      '- (보기)',
      '(질문이 없으면 "없음" 한 줄만)',
      '[이렇게 바꾼 이유]',
      '(초보 사용자에게: 원문에서 무엇이 빠져 있었고 왜 채웠는지 2~3줄. 다음에 직접 시킬 때 써먹을 요령으로)',
      '',
      '[앱이 아는 맥락]',
      `- 사용자가 고른 작업 종류: ${ctx.type || '고르지 않음 (원문으로 판단해줘)'}`,
      `- 에이전트가 일하는 폴더: ${ctx.workDir || '문서 › 초짜운전석 작업'}`,
      `- 실행 허용: ${ctx.allow ? '켜짐 (명령·파일 작업을 묻지 않고 진행)' : '꺼짐 (실행 전에 승인받아야 함)'}`,
      `- 진단 먼저: ${!ctx.diagnose ? '꺼짐' : ctx.allow
        ? '켜짐 (먼저 살펴보고 계획을 짧게 알린 뒤 승인을 기다리지 않고 이어서 진행. 삭제처럼 되돌리기 어려운 일 앞에서만 멈추고 확인)'
        : '켜짐 (먼저 살펴보고 계획을 보여준 뒤 승인받고 진행)'}`,
      `- 결과 파일로 저장: ${ctx.save ? '켜짐 (결과물은 위 폴더에 저장하고 경로를 알려줘야 함)' : '꺼짐'}`,
      '- 방금까지의 대화:',
      recent,
      '',
      '[원문]',
      String(raw || '').trim()
    ].join('\n');
  }

  // agy가 돌려준 글을 지시문·질문·바꾼 이유로 나눈다
  function parsePolished(text) {
    const t = String(text || '').replace(/```[a-z]*\n?/gi, '').replace(/\*\*/g, '').trim();
    // 제목은 줄 머리에 있는 것만 친다 (본문에 "[질문]의 답을 따라"처럼 나온 말에서 자르지 않게)
    const head = (s, name) => { const m = s.match(new RegExp('^\\[' + name + '\\]', 'm')); return m ? m.index : -1; };
    const start = head(t, '배경');
    const missing = SECTIONS.filter(s => head(t, s) < 0);
    if (start < 0 || missing.length) return { ok: false, missing, instruction: '', questions: [], why: '' };
    const body = t.slice(start);
    const qAt = head(body, '질문'), wAt = head(body, '이렇게 바꾼 이유');
    const cut = [qAt, wAt].filter(i => i >= 0);
    const instruction = body.slice(0, cut.length ? Math.min(...cut) : body.length).trim();
    const qText = qAt >= 0 ? body.slice(qAt + 4, wAt > qAt ? wAt : body.length) : '';
    const questions = [];
    for (const line of qText.split('\n').map(l => l.trim()).filter(Boolean)) {
      const q = line.match(/^Q\d+[.)]\s*(.+)$/);
      if (q) { questions.push({ q: q[1], options: [] }); continue; }
      const o = line.match(/^[-•]\s*(.+)$/);
      if (o && questions.length) questions[questions.length - 1].options.push(o[1]);
    }
    const why = wAt >= 0 ? body.slice(wAt + '[이렇게 바꾼 이유]'.length, qAt > wAt ? qAt : body.length).trim() : '';
    return { ok: true, missing: [], instruction, questions: questions.filter(q => q.options.length >= 2).slice(0, 3), why };
  }

  // 실제로 보내는 글 = 다듬은 지시문 + 사용자가 고른 답 + 앱이 항상 붙이는 약속
  function finalPrompt(instruction, answers, rules) {
    const parts = [String(instruction || '').trim()];
    const a = (answers || []).filter(x => x && x.a);
    if (a.length) parts.push('[사용자가 답한 것]\n' + a.map(x => `- ${x.q} → ${x.a}`).join('\n')
      + '\n- 위에 "확인 필요"로 적힌 것 중 여기 답이 있으면 이 답을 따르고, 답이 없는 것은 추측하지 말고 먼저 조사하거나 물어봐줘.');
    if (rules && rules.length) parts.push('[앱이 항상 붙이는 약속]\n' + rules.map(r => '- ' + r).join('\n'));
    return parts.join('\n\n');
  }

  const api = { SECTIONS, buildPolishPrompt, parsePolished, finalPrompt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Polish = api;
})(typeof window !== 'undefined' ? window : globalThis);

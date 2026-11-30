// 효과음. 파일 없이 Web Audio 로 그 자리에서 짧은 소리를 만든다(오프라인·단일 HTML 에서도 그대로).
// 소리가 안 나도 수업은 계속된다 — 모든 실패는 조용히 넘어간다.
//
// 소리 목록
//   tap       단추 누름(아주 작게)            select   첫 화면에서 고르기
//   start     수업 시작 징글                   go       활동 [시작]·[1분 시작]
//   whoosh    다음 순서로 넘어감               pop      확인 창 열림
//   pause / resume                             reveal   정답 보기(반짝)
//   hint      힌트·예시 생각                   page     다음 단계·다음 문제
//   dice      번호 뽑기(또르르)                star     별이 칩에 닿음(띵)
//   unstar    별 빼기·되돌리기                 correct  맞혔어요
//   pass      넘기기(가볍게)                   tick     남은 3·2·1초
//   timeUp    시간 끝                          fanfare  목표 달성·축하
//   countTick 축하 숫자 세기

export function createSfx() {
  let ctx = null;
  let master = null;
  let echo = null;

  function audio() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume?.().catch?.(() => {});
      return ctx;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      // 갑자기 큰 소리가 겹쳐도 찢어지지 않게
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      master.connect(comp).connect(ctx.destination);
      // 살짝 울리는 메아리(반짝이는 소리에만 보낸다)
      echo = ctx.createDelay(0.5);
      echo.delayTime.value = 0.13;
      const fb = ctx.createGain();
      fb.gain.value = 0.28;
      const wet = ctx.createGain();
      wet.gain.value = 0.35;
      echo.connect(fb).connect(echo);
      echo.connect(wet).connect(master);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  /** 음 하나. glide 를 주면 그 높이로 미끄러진다. */
  function tone(freq, start, dur, { type = 'sine', gain = 0.18, glide = 0, attack = 0.01, wet = false } = {}) {
    const ac = audio();
    if (!ac) return;
    try {
      const t = ac.currentTime + start;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (glide) osc.frequency.exponentialRampToValueAtTime(glide, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(master);
      if (wet && echo) g.connect(echo);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch {
      /* 소리가 안 나도 수업은 계속된다 */
    }
  }

  /** 맑은 종소리(기본음 + 배음) */
  function bell(freq, start, dur = 0.5, gain = 0.14) {
    tone(freq, start, dur, { type: 'sine', gain, wet: true, attack: 0.005 });
    tone(freq * 2, start, dur * 0.6, { type: 'sine', gain: gain * 0.35, wet: true, attack: 0.005 });
    tone(freq * 3.01, start, dur * 0.3, { type: 'sine', gain: gain * 0.12, attack: 0.005 });
  }

  /** 바람 소리(걸러 낸 잡음) — from→to 로 필터가 움직인다 */
  function noise(start, dur, { from = 400, to = 3000, gain = 0.12, q = 1.2 } = {}) {
    const ac = audio();
    if (!ac) return;
    try {
      const len = Math.ceil(ac.sampleRate * dur);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource();
      src.buffer = buf;
      const f = ac.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = q;
      const t = ac.currentTime + start;
      f.frequency.setValueAtTime(from, t);
      f.frequency.exponentialRampToValueAtTime(to, t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f).connect(g).connect(master);
      src.start(t);
      src.stop(t + dur + 0.05);
    } catch {
      /* 조용히 */
    }
  }

  // 별이 연달아 들어오면 음이 한 칸씩 올라간다(1초 안에 다시 오면 이어서)
  const STAR_STEPS = [1047, 1175, 1319, 1568, 1760, 2093];
  let starRun = 0;
  let starLast = 0;

  const sounds = {
    tap() {
      tone(1400, 0, 0.05, { type: 'triangle', gain: 0.05, glide: 900 });
    },
    select() {
      tone(700, 0, 0.08, { type: 'triangle', gain: 0.1 });
      tone(1050, 0.05, 0.12, { type: 'triangle', gain: 0.09 });
    },
    start() {
      // 솔-도-미-솔 위로 올라가며 반짝
      noise(0, 0.35, { from: 600, to: 5000, gain: 0.05 });
      [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.22, { type: 'triangle', gain: 0.14 }));
      bell(1568, 0.34, 0.7, 0.12);
    },
    go() {
      tone(523, 0, 0.12, { type: 'square', gain: 0.06 });
      tone(784, 0.1, 0.12, { type: 'square', gain: 0.06 });
      tone(1047, 0.2, 0.35, { type: 'triangle', gain: 0.15, wet: true });
    },
    whoosh() {
      noise(0, 0.4, { from: 300, to: 4000, gain: 0.14, q: 0.8 });
      tone(330, 0.12, 0.3, { type: 'sine', gain: 0.08, glide: 660 });
    },
    pop() {
      tone(500, 0, 0.1, { type: 'sine', gain: 0.16, glide: 1100 });
    },
    pause() {
      tone(660, 0, 0.12, { type: 'sine', gain: 0.12 });
      tone(440, 0.1, 0.2, { type: 'sine', gain: 0.12 });
    },
    resume() {
      tone(440, 0, 0.12, { type: 'sine', gain: 0.12 });
      tone(660, 0.1, 0.2, { type: 'sine', gain: 0.12 });
    },
    reveal() {
      // 두구두구… 짠!
      for (let i = 0; i < 6; i++) tone(180 + i * 20, i * 0.045, 0.05, { type: 'triangle', gain: 0.07 });
      noise(0.25, 0.3, { from: 2000, to: 8000, gain: 0.06 });
      [1319, 1568, 2093].forEach((f, i) => bell(f, 0.28 + i * 0.05, 0.6, 0.09));
    },
    hint() {
      bell(1319, 0, 0.35, 0.08);
      bell(1760, 0.08, 0.45, 0.07);
    },
    page() {
      noise(0, 0.16, { from: 1200, to: 3500, gain: 0.08, q: 2 });
      tone(880, 0.04, 0.1, { type: 'triangle', gain: 0.06 });
    },
    dice() {
      // 또르르 굴러가다가 띵
      for (let i = 0; i < 9; i++) tone(600 + Math.random() * 900, i * 0.055 + i * i * 0.004, 0.04, { type: 'square', gain: 0.04 });
      bell(1568, 0.75, 0.6, 0.12);
    },
    star() {
      const now = performance.now();
      starRun = now - starLast < 1000 ? Math.min(starRun + 1, STAR_STEPS.length - 1) : 0;
      starLast = now;
      const f = STAR_STEPS[starRun];
      bell(f, 0, 0.45, 0.12);
      tone(f * 1.5, 0.05, 0.25, { type: 'sine', gain: 0.05, wet: true });
    },
    unstar() {
      tone(700, 0, 0.18, { type: 'triangle', gain: 0.08, glide: 350 });
    },
    correct() {
      // 딩동댕
      tone(784, 0, 0.16, { type: 'triangle', gain: 0.16 });
      tone(988, 0.1, 0.16, { type: 'triangle', gain: 0.16 });
      tone(1319, 0.2, 0.4, { type: 'triangle', gain: 0.17, wet: true });
      tone(1319 * 2, 0.2, 0.25, { type: 'sine', gain: 0.04 });
    },
    timeUp() {
      tone(784, 0, 0.3, { type: 'triangle', gain: 0.14 });
      tone(587, 0.28, 0.3, { type: 'triangle', gain: 0.14 });
      tone(392, 0.56, 0.6, { type: 'triangle', gain: 0.15, wet: true });
    },
    tick() {
      tone(1500, 0, 0.05, { type: 'square', gain: 0.05 });
      tone(750, 0, 0.08, { type: 'sine', gain: 0.08 });
    },
    // 넘기기·다음 모둠에게 — 아쉬움을 짧고 가볍게(혼내는 소리가 아니게)
    pass() {
      tone(587, 0, 0.12, { type: 'sine', gain: 0.1 });
      tone(440, 0.1, 0.22, { type: 'sine', gain: 0.1, glide: 400 });
    },
    // 별 목표 달성·축하 — 빠밤빠밤 빠~
    fanfare() {
      noise(0, 0.6, { from: 800, to: 7000, gain: 0.05 });
      const notes = [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.3], [784, 0.62, 0.12], [1047, 0.74, 0.9]];
      notes.forEach(([f, s, d]) => {
        tone(f, s, d, { type: 'triangle', gain: 0.15, wet: true });
        tone(f * 1.25, s, d, { type: 'sine', gain: 0.05 });
      });
      [2093, 2637, 3136].forEach((f, i) => bell(f, 0.8 + i * 0.09, 0.8, 0.05));
    },
    countTick() {
      tone(1800 + Math.random() * 400, 0, 0.03, { type: 'sine', gain: 0.04 });
    },
  };

  const sfx = {
    muted: false,
    play(name) {
      if (sfx.muted) return;
      sounds[name]?.();
    },
    toggle() {
      sfx.muted = !sfx.muted;
      return sfx.muted;
    },
  };
  // 예전처럼 sfx.correct() 로도 부를 수 있게
  for (const name of Object.keys(sounds)) sfx[name] = () => sfx.play(name);
  return sfx;
}

// 단추의 data-act 로 고르는 누름 소리. null 은 '활동이 따로 소리를 낸다'는 뜻(겹치지 않게).
const ACT_SOUND = [
  [/^(grade|teams)-/, 'select'],
  [/^flow-/, 'select'],
  [/^start$/, null], // 수업 시작은 runner 가 낸다
  [/^(start-step|show-word)$/, 'go'],
  [/^(next-step|goto-)/, null], // 순서가 바뀌면 runner 가 whoosh
  [/^(correct|pass|all-correct|award-and-next|award-all|star-add-|star-remove-|undo|end-round)/, null],
  [/^(pause|mute)$/, null],
  [/^reveal$/, 'reveal'],
  [/^(hint|ideas)$/, 'hint'],
  [/^(next-item|stage-next|stage-prev|greet-next)$/, 'page'],
  [/^pick-number$/, 'dice'],
  [/^(exit|restart)/, null],
];

/** root 안의 모든 단추에 누름 소리를 단다(활동 파일마다 따로 넣지 않게). */
export function wireButtonSounds(root, sfx) {
  // 잡는 단계(capture)에서 듣는다: 단추가 눌리자마자 화면을 새로 그려 자기 자신을 지우는 경우가 많아서
  root.addEventListener('click', (e) => {
    const btn = e.target.closest?.('button');
    if (!btn || btn.disabled) return;
    const act = btn.getAttribute('data-act') || '';
    const hit = ACT_SOUND.find(([re]) => re.test(act));
    const name = hit ? hit[1] : 'tap';
    if (name) sfx.play(name);
  }, true);
}

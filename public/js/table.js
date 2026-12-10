// A table screen: the game's stage, the pick, live odds from Deriv, stake, Play and Auto-play.
import { ns } from './ns.js';
import { h, sleep, dur, buzz, burst } from './fx.js';
import { sfx, setSound, soundOn } from './sound.js';
import { odds, groupOdds, isDigit, digitChance, fmtMoney, fmtSigned, fmtPct, fmtRatio, contractLabel, lastDigit } from './odds.js';
import { playRound, AutoPlay } from './play.js';
import { MARKETS, marketName } from './markets.js';

const STAKES = [0.5, 1, 2, 5, 10, 25];

export function tableScreen(app, game) {
  const S = app.settings;
  let pick = { ...game.initial(), ...(S.picks[game.id] || {}) };
  let stake = Number(S.stakes[game.id] || 1);
  let symbol = S.markets[game.id] || game.market;
  let busy = false, auto = null, quoteSeq = 0, lastOdds = null, stageApi = null, unTick = null;
  let quoted = null; // the exact spec the shown odds are for: {key, spec}

  const ctx = {
    recent: () => app.deriv.ticks[symbol] || [],
    pip: () => app.deriv.pip(symbol),
    setPick: (patch) => { if (!busy) setPick({ ...pick, ...patch }); },
  };

  // ---- layout ----
  const marketBtn = h('button', { class: 'chip', type: 'button', 'aria-label': 'Change market', onclick: () => chooseMarket() }, marketName(symbol));
  const muteBtn = h('button', { class: 'mute', type: 'button', onclick: () => {
    S.sound = !soundOn(); app.saveSettings(); setSound(S.sound); paintMute(); if (S.sound) sfx('tap');
  } });
  const paintMute = () => {
    const live = soundOn();
    muteBtn.setAttribute('aria-pressed', String(!live));
    muteBtn.setAttribute('aria-label', live ? 'Mute table sounds' : 'Turn table sounds on');
    muteBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>${live
      ? '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
      : '<path d="M16.5 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`;
  };
  paintMute();
  const bar = h('header', { class: 'gbar' },
    h('a', { class: 'back', href: '#/', 'aria-label': 'Back to tables' }, h('span', { 'aria-hidden': 'true' }, '‹')),
    h('h1', {}, game.name), muteBtn, marketBtn);
  const stage = h('div', { class: `stage tone-${game.tone}`, 'data-game': game.id });
  const banner = h('div', { class: 'banner', role: 'status', 'aria-live': 'polite' });
  const liveDigit = h('span', { class: 'live-digit' }, '–');
  // stage-box: on phones the table is one screen tall and the animation shrinks to the room left (see fitStage)
  const stageBox = h('div', { class: 'stage-box' }, stage);
  const stageWrap = h('section', { class: 'stage-wrap' }, stageBox, banner, h('div', { class: 'tick-chip', title: 'Latest tick' }, 'last digit ', liveDigit));

  const controls = h('div', { class: 'controls' });
  const oddsBox = h('div', { class: 'odds', 'aria-live': 'polite' });
  const cost = h('p', { class: 'cost' });
  const stakeVal = h('input', { class: 'stake-input', type: 'number', inputmode: 'decimal', min: '0.35', step: '0.01', value: stake.toFixed(2), 'aria-label': 'Stake' });
  const stakeRow = h('div', { class: 'stake' },
    h('button', { class: 'pm', type: 'button', 'aria-label': 'Lower stake', onclick: () => stepStake(-1) }, '−'),
    h('label', { class: 'amt' }, h('small', {}, 'Stake'), h('span', { class: 'cur' }, app.currency() === 'USD' ? '$' : ''), stakeVal),
    h('button', { class: 'pm', type: 'button', 'aria-label': 'Raise stake', onclick: () => stepStake(1) }, '+'));
  const playBtn = h('button', { class: 'play', type: 'button', onclick: () => playOnce() }, game.verb);
  const autoBtn = h('button', { class: 'auto', type: 'button', onclick: () => openAuto() }, 'Auto');
  // 24-hour run: the same button starts it and stops it.
  const dayLabel = h('b', {}, '24h'), dayLeft = h('small', {}, 'run');
  const dayBtn = game.marathon ? h('button', { class: 'day', type: 'button', 'aria-label': 'Start a 24-hour run', onclick: () => toggleDay() }, dayLabel, dayLeft) : null;
  // Admin run (Sunset Spin, turned on in Settings): auto-trades until stopped; the same button starts and stops it.
  const adminLabel = h('b', {}, 'Admin'), adminTime = h('small', {}, 'run');
  const adminBtn = game.adminPicker && S.admin ? h('button', { class: 'admin', type: 'button', 'aria-label': 'Start the admin run', onclick: () => toggleAdmin() }, adminLabel, adminTime) : null;
  const gate = h('p', { class: 'gate', hidden: true });
  const slip = h('section', { class: 'slip' }, controls, oddsBox, cost, stakeRow, h('div', { class: 'actions' }, playBtn, autoBtn, dayBtn, adminBtn), gate);
  const autoBar = h('div', { class: 'autobar', hidden: true });
  // Running total for this table: net profit or loss of the rounds played here, kept per account for this tab.
  // Separate from the account balance in the header.
  const runNet = h('b', { class: 'run-net' }), runSub = h('small', { class: 'run-sub' });
  const runReset = h('button', { class: 'run-reset', type: 'button', onclick: () => { saveRun({ net: 0, n: 0, won: 0, staked: 0 }); paintRun(); } }, 'Reset');
  const run = h('section', { class: 'run', 'aria-live': 'polite', 'aria-label': 'This table’s running total' },
    h('div', {}, h('small', { class: 'run-label' }, 'This table'), runNet), runSub, runReset);
  const runKey = () => ns(`${app.mock ? 'decima.test.run.' : 'decima.run.'}${app.account?.account_id || 'none'}.${game.id}`);
  const loadRun = () => { try { return { net: 0, n: 0, won: 0, staked: 0, ...JSON.parse(sessionStorage.getItem(runKey()) || '{}') }; } catch { return { net: 0, n: 0, won: 0, staked: 0 }; } };
  const saveRun = (v) => sessionStorage.setItem(runKey(), JSON.stringify(v));
  function addRun(r) {
    const v = loadRun();
    v.net = Math.round((v.net + Number(r.profit)) * 100) / 100; v.n += 1; v.won += r.status === 'won' ? 1 : 0;
    v.staked = Math.round((v.staked + Number(r.stake)) * 100) / 100;
    saveRun(v); paintRun(true);
  }
  function paintRun(bump = false) {
    const v = loadRun(), cur = app.currency();
    run.hidden = !app.account;
    run.dataset.sign = v.net > 0 ? 'up' : v.net < 0 ? 'down' : 'flat';
    runNet.textContent = v.n ? fmtSigned(v.net, cur) : fmtMoney(0, cur);
    runSub.textContent = v.n
      ? `${v.n} round${v.n === 1 ? '' : 's'}, ${v.won} won, ${fmtMoney(v.staked, cur)} staked`
      : 'No rounds yet. Your profit or loss here shows after each round.';
    runReset.hidden = !v.n;
    if (bump) { runNet.classList.remove('bump'); void runNet.offsetWidth; runNet.classList.add('bump'); }
  }
  paintRun();
  const root = h('main', { class: 'screen table', 'data-table': game.id }, bar, stageWrap, run, autoBar, slip);

  stageApi = game.mount(stage, ctx);

  // Phones: scale the animation down (never up) so stage, slip and Spin button all fit on one screen.
  // Only applies when CSS lays the stage out absolutely (the phone layout); elsewhere it stays natural size.
  function fitStage() {
    if (getComputedStyle(stage).position !== 'absolute') { stage.style.transform = ''; stageBox.style.height = ''; return; }
    const natH = stage.offsetHeight, room = stageBox.clientHeight; // offsetHeight ignores the transform
    const k = natH ? Math.max(0.5, Math.min(1, room / natH)) : 1;
    stage.style.transform = k < 1 ? `scale(${k.toFixed(3)})` : '';
  }
  const fitObs = new ResizeObserver(() => fitStage());
  fitObs.observe(stageBox); fitObs.observe(stage);

  function save() {
    S.picks[game.id] = pick; S.stakes[game.id] = stake; S.markets[game.id] = symbol;
    app.saveSettings();
  }
  function setPick(p) {
    pick = p; save();
    controls.replaceChildren(...game.controls(pick, setPick));
    stageApi.pick(pick);
    playBtn.textContent = `${game.verb} for ${fmtMoney(stake, app.currency())}`;
    requote();
  }
  function stepStake(dir) {
    // Next preset up or down; above the top preset "+" keeps your stake, "−" drops to the top preset.
    const up = STAKES.find((v) => v > stake + 1e-9);
    const down = [...STAKES].reverse().find((v) => v < stake - 1e-9);
    setStake(dir > 0 ? (up ?? stake) : (down ?? STAKES[0]));
  }
  function setStake(v) {
    stake = Math.max(0.35, Math.round(Number(v) * 100) / 100 || 1);
    stakeVal.value = stake.toFixed(2); save();
    playBtn.textContent = `${game.verb} for ${fmtMoney(stake, app.currency())}`;
    requote();
  }
  stakeVal.addEventListener('change', () => setStake(stakeVal.value));

  // ---- odds from a live Deriv quote ----
  let qTimer = 0;
  function requote() { clearTimeout(qTimer); qTimer = setTimeout(quote, 120); }
  async function quote() {
    const my = ++quoteSeq;
    const spec = { ...game.spec(pick, ctx), symbol, stake, currency: app.currency() };
    const key = JSON.stringify([pick, symbol]);
    oddsBox.classList.add('loading');
    try {
      let o;
      if (isDigit(spec.contract_type)) {
        const q = await app.deriv.quote(spec);
        o = odds({ stake, payout: q.payout, chance: digitChance(spec.contract_type, spec.barrier) });
      } else {
        // Every way to bet on the same event (e.g. ticks 1–5), priced at this stake; one of them is yours.
        const all = game.options(pick, ctx).map((x) => ({ ...x, symbol, stake, currency: app.currency() }));
        const qs = await Promise.all(all.map((x) => app.deriv.quote(x)));
        const mine = qs[all.findIndex((x) => x.selected_tick === spec.selected_tick && x.contract_type === spec.contract_type)];
        o = groupOdds({ stake, payout: mine.payout, allPayouts: qs.map((q) => q.payout) });
      }
      if (my !== quoteSeq) return;
      lastOdds = o ? { ...o, stake } : null;
      quoted = { key, barrier: spec.barrier };
      if (o) renderOdds(o);
    } catch (e) {
      if (my !== quoteSeq) return;
      lastOdds = null;
      oddsBox.replaceChildren(h('p', { class: 'odds-error' }, `No price: ${e.message}`));
      cost.textContent = '';
    } finally { if (my === quoteSeq) oddsBox.classList.remove('loading'); }
  }
  function renderOdds(o) {
    const cur = app.currency();
    oddsBox.replaceChildren(
      h('div', {}, h('b', { 'data-k': 'chance' }, fmtPct(o.chance)), h('span', {}, o.exact ? 'win chance' : 'fair chance (est.)')),
      h('div', {}, h('b', { 'data-k': 'payout' }, fmtRatio(o.ratio)), h('span', {}, `pays ${fmtMoney(stake * o.ratio, cur)}`)),
      h('div', {}, h('b', { 'data-k': 'breakeven' }, fmtPct(o.breakEven)), h('span', {}, 'break-even')));
    const per = fmtMoney(Math.abs(o.expected), cur);
    cost.replaceChildren(
      o.expected < 0 ? 'On average Deriv keeps ' : 'Average result ',
      h('b', {}, o.expected < 0 ? `${per} of every ${fmtMoney(stake, cur)}` : fmtSigned(o.expected, cur)),
      o.exact ? ' you stake here.' : ` here (Deriv's margin across all five picks: ${fmtPct(o.margin)}).`);
  }

  // ---- gating: signed in, real money allowed ----
  function gateReason() {
    if (!app.account) return 'Sign in with your Deriv account to play. Odds above are live.';
    if (app.account.account_type === 'real' && !app.realAllowed()) return 'Real-money play is off. Switch to your demo account, or turn real money on in Settings.';
    return '';
  }
  function refreshGate() {
    const why = gateReason();
    gate.hidden = !why; gate.textContent = why;
    const long = auto?.day || auto?.admin; // a 24h or admin run owns the table until its own button stops it
    playBtn.disabled = !!why || busy; autoBtn.disabled = !!why || (busy && !auto) || !!long;
    if (dayBtn) dayBtn.disabled = (!!why && !auto?.day) || (busy && !auto?.day);
    if (adminBtn) adminBtn.disabled = (!!why && !auto?.admin) || (busy && !auto?.admin);
    if (!why) gate.textContent = '';
    if (why && !app.account) {
      gate.replaceChildren(why, ' ', h('button', { class: 'link', type: 'button', onclick: () => app.openSignIn() }, 'Sign in'));
    }
  }

  // ---- one round, animated ----
  async function round() {
    const spec = { ...game.spec(pick, ctx), symbol, stake, currency: app.currency() };
    if (quoted?.key === JSON.stringify([pick, symbol])) spec.barrier = quoted.barrier; // buy what was priced
    const expected = lastOdds ? Math.round(lastOdds.expected * (spec.stake / lastOdds.stake) * 100) / 100 : null;
    banner.className = 'banner'; banner.textContent = '';
    sfx('bet');
    stageApi.wait(spec);
    buzz(10);
    let watching = false;
    const off = app.deriv.on(`tick:${symbol}`, (t) => { if (watching) stageApi.live?.(t); });
    let r;
    try {
      r = await playRound(app.deriv, spec, { onBought: () => { watching = true; } });
    } catch (e) {
      off(); stageApi.stop?.();
      banner.className = 'banner show err'; banner.textContent = e.message;
      throw e;
    }
    off();
    await stageApi.land(r);
    const cur = app.currency();
    banner.className = `banner show ${r.status}`;
    banner.replaceChildren(
      h('b', {}, r.status === 'won' ? `Won ${fmtMoney(r.profit, cur)}` : `Lost ${fmtMoney(-r.profit, cur)}`),
      h('span', {}, describe(r, spec)));
    buzz(r.status === 'won' ? [20, 40, 20] : 30);
    if (r.status === 'won') { sfx('win', r.payout / r.stake); burst(stageWrap, r.payout / r.stake); } else sfx('lose');
    addRun(r);
    app.recordRound({
      id: r.id, game: game.id, gameName: game.name, label: game.label(pick), contract_type: r.contract_type, barrier: spec.barrier,
      symbol, stake: r.stake, payout: r.payout, profit: r.profit, status: r.status, exitDigit: r.exitDigit, exitQuote: r.exitQuote,
      expected, at: Date.now(), account: app.account.account_type,
    });
    return r;
  }
  function describe(r, spec) {
    if (isDigit(spec.contract_type)) return `Exit digit ${r.exitDigit}. You played ${contractLabel(spec.contract_type, spec.barrier)}.`;
    if (spec.contract_type === 'TICKHIGH' || spec.contract_type === 'TICKLOW') return `You picked tick ${spec.selected_tick}. Contract ${r.id}.`;
    return `Exit ${r.exitQuote}. Contract ${r.id}.`;
  }

  async function playOnce() {
    if (busy || gateReason()) return;
    busy = true; refreshGate(); playBtn.classList.add('busy');
    try { await round(); } catch { /* shown in the banner */ }
    busy = false; playBtn.classList.remove('busy'); refreshGate();
  }

  // ---- auto-play ----
  function openAuto() {
    if (auto) { if (!auto.day && !auto.admin) auto.stop(); return; }
    if (gateReason()) return;
    const cur = app.currency();
    const f = (name, label, value, step = '0.01') => h('label', { class: 'field' }, h('small', {}, label), h('input', { name, type: 'number', inputmode: 'decimal', min: '0', step, value }));
    const o = lastOdds;
    const form = h('form', { class: 'auto-form' },
      h('p', { class: 'sub' }, `${game.label(pick)} on ${marketName(symbol)}.`, o ? ` Win chance ${fmtPct(o.chance)}, payout ${fmtRatio(o.ratio)}, break-even ${fmtPct(o.breakEven)}.` : ''),
      h('div', { class: 'fields' },
        f('stake', `Stake per round (${cur})`, stake.toFixed(2)),
        f('rounds', 'Rounds', '10', '1'),
        f('stopLoss', `Stop after losing (${cur})`, (stake * 5).toFixed(2)),
        f('takeProfit', `Stop after winning (${cur})`, (stake * 3).toFixed(2))),
      o ? h('p', { class: 'cost' }, 'Expected over these rounds: ', h('b', { 'data-exp': '' }, fmtMoney(o.expected * 10, cur)), '. Stops are checked between rounds.') : null,
      h('button', { class: 'play', type: 'submit' }, 'Start auto-play'));
    const upd = () => {
      const v = Object.fromEntries(new FormData(form));
      const b = form.querySelector('[data-exp]');
      if (b && o) b.textContent = fmtMoney(o.expected / stake * Number(v.stake || 0) * Math.max(1, Math.floor(v.rounds || 1)), cur);
    };
    form.addEventListener('input', upd);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(form));
      app.closeSheet();
      startAuto({ stake: Number(v.stake), rounds: Number(v.rounds), stopLoss: Number(v.stopLoss), takeProfit: Number(v.takeProfit) });
    });
    app.openSheet('Auto-play', form);
  }
  async function startAuto(cfg) {
    if (!(cfg.stake >= 0.35) || !(cfg.rounds >= 1)) { app.toast('Enter a stake of at least 0.35 and at least 1 round.'); return; }
    setStake(cfg.stake);
    busy = true; root.classList.add('auto-on'); playBtn.classList.add('busy');
    if (cfg.day) { dayBtn.classList.add('on'); dayBtn.setAttribute('aria-label', 'Stop the 24-hour run'); dayLabel.textContent = 'Stop'; }
    else if (cfg.admin) { adminBtn.classList.add('on'); adminBtn.setAttribute('aria-label', 'Stop the admin run'); adminLabel.textContent = 'Stop'; }
    else { autoBtn.textContent = 'Stop'; autoBtn.classList.add('stop'); }
    const cur = app.currency();
    let last = { round: 0, net: 0, won: 0, lost: 0, staked: 0, running: true, reason: '' };
    const paint = (st = last) => {
      last = st;
      autoBar.hidden = false;
      const timeBar = cfg.day ? Math.min(1, 1 - (cfg.until - Date.now()) / (cfg.until - cfg.from)) : cfg.admin ? null : st.round / cfg.rounds;
      const stopping = auto?.stopped && st.running;
      autoBar.replaceChildren(...[ // replaceChildren would print a null as the word "null"
        h('div', { class: 'row' },
          cfg.day ? h('span', {}, cfg.random ? 'Random 24h run, ' : '24-hour run, ', h('b', { class: 'left' }, timeLeft(cfg.until)), ' left')
            : cfg.admin ? h('span', {}, 'Admin run, ', h('b', { class: 'left' }, since(cfg.from)), ' running')
            : h('span', {}, 'Round ', h('b', {}, String(st.round)), ` of ${cfg.rounds}`),
          h('span', {}, 'Net ', h('b', { class: st.net < 0 ? 'neg' : st.net > 0 ? 'pos' : '' }, fmtSigned(st.net, cur)))),
        timeBar === null ? null : h('div', { class: 'bar' }, h('i', { style: { width: `${timeBar * 100}%` } })),
        cfg.random && st.running ? h('div', { class: 'row' }, h('span', {}, 'This spin: ', h('b', { class: 'spin-pick' }, game.label(pick)))) : null,
        cfg.picker && st.running ? h('div', { class: 'row' }, h('span', {}, 'This spin: ', h('b', { class: 'spin-pick' }, game.label(pick)), ` (${Math.min(cfg.picker.turn(), cfg.picker.repeat)} of ${cfg.picker.repeat})`)) : null,
        h('div', { class: 'row' }, h('span', {}, cfg.day || cfg.admin ? `${st.round} rounds, ${st.won} won, ${st.lost} lost` : `${st.won} won, ${st.lost} lost`),
          h('span', {}, st.retrying ? 'Connection dropped, trying again…' : stopping ? 'Stopping after this round…' : st.reason || `Staked ${fmtMoney(st.staked, cur)}`)),
        st.running && !cfg.day && !cfg.admin ? h('button', { class: 'stopnow', type: 'button', onclick: () => { auto?.stop(); paint(); } }, 'Stop after this round') : null,
      ].filter(Boolean));
      if (cfg.day) dayLeft.textContent = stopping ? 'stopping' : timeLeft(cfg.until, true);
      if (cfg.admin) adminTime.textContent = stopping ? 'stopping' : since(cfg.from, true);
    };
    const ownPick = pick;
    auto = new AutoPlay(cfg, {
      runOne: async () => {
        if (cfg.random) setPick(game.randomPick()); // a fresh random pick for this spin
        if (cfg.picker) setPick(cfg.picker.current()); // admin: the same pick for two spins, then the next
        const r = await round();
        cfg.picker?.played(); // only a settled round counts; a failed one is retried with the same pick
        await sleep(dur(700)); return r;
      },
      balance: () => app.balance,
      onProgress: paint,
    });
    auto.day = !!cfg.day; auto.admin = !!cfg.admin;
    auto.repaint = () => paint();
    const clock = cfg.day || cfg.admin ? setInterval(() => paint(), 1000) : 0;
    const lock = cfg.day || cfg.admin ? keepAwake() : null;
    refreshGate();
    const end = await auto.run();
    clearInterval(clock); lock?.release();
    if (cfg.random || cfg.picker) setPick(ownPick); // back to the pick you had before the run
    auto = null; busy = false;
    root.classList.remove('auto-on'); playBtn.classList.remove('busy');
    autoBtn.textContent = 'Auto'; autoBtn.classList.remove('stop');
    if (dayBtn) { dayBtn.classList.remove('on'); dayBtn.setAttribute('aria-label', 'Start a 24-hour run'); dayLabel.textContent = '24h'; dayLeft.textContent = 'run'; }
    if (adminBtn) { adminBtn.classList.remove('on'); adminBtn.setAttribute('aria-label', 'Start the admin run'); adminLabel.textContent = 'Admin'; adminTime.textContent = 'run'; }
    paint(end);
    refreshGate();
    app.toast(end.reason);
  }

  // ---- 24-hour run (Sunset Spin) ----
  const DAY = 24 * 60 * 60 * 1000;
  function timeLeft(until, short = false) {
    const ms = Math.max(0, until - Date.now()), hh = Math.floor(ms / 3.6e6), mm = Math.floor(ms / 6e4) % 60, ss = Math.floor(ms / 1000) % 60;
    if (short) return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    return hh ? `${hh}h ${mm}m` : mm ? `${mm}m ${ss}s` : `${ss}s`;
  }
  function toggleDay() {
    if (auto?.day) { auto.stop(); auto.repaint(); return; } // the contract already bought still settles; then it stops
    if (auto || busy || gateReason()) return;
    const cur = app.currency(), o = lastOdds;
    // rough round length: spin animation + Deriv settling (~2s) + the pause between rounds
    const secs = dur(4000) / 1000 + 2 + dur(700) / 1000;
    const rounds = Math.round(DAY / 1000 / secs);
    let mode = game.randomPick ? 'random' : 'mine';
    let mixPerDollar = null; // Deriv's average cut per $1 across every random pick, priced by Deriv
    const est = h('b', {}), cutTxt = h('span', {}), what = h('p', { class: 'sub' });
    const f = (name, label, value, placeholder = '') => h('label', { class: 'field' }, h('small', {}, label), h('input', { name, type: 'number', inputmode: 'decimal', min: '0', step: '0.01', value, placeholder }));
    const modeSeg = game.randomPick ? h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Pick for each spin' }, [['random', 'Random each spin'], ['mine', `Keep ${game.label(pick)}`]].map(([v, label]) => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(mode === v), class: mode === v ? 'on' : '',
      onclick: (e) => { mode = v; [...e.currentTarget.parentNode.children].forEach((x) => { const on = x === e.currentTarget; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); upd(); },
    }, label))) : null;
    const costP = h('p', { class: 'cost' }, `About ${rounds.toLocaleString('en-US')} rounds in 24 hours. `, cutTxt, ', so on average a run like this ends down about ', est, '. Luck moves it either way; nothing here makes it a winning bet.');
    const form = h('form', { class: 'auto-form' },
      what, modeSeg,
      h('div', { class: 'fields' }, f('stake', `Stake per round (${cur})`, stake.toFixed(2)), f('stopLoss', `Stop if down by (${cur}, optional)`, '', 'no limit')),
      costP,
      app.account?.account_type === 'real' ? h('p', { class: 'warn' }, 'This is your real-money account. Every round is a real trade.') : null,
      h('p', { class: 'sub' }, 'Keep this table open: the run stops if you leave the table or close the tab, and pauses while the phone is locked. RippleFX keeps the screen awake while it runs where the browser allows. The balance stop and connection retries stay on.'),
      h('button', { class: 'play', type: 'submit' }, 'Start 24-hour run'));
    function upd() {
      const v = Number(new FormData(form).get('stake') || 0);
      if (mode === 'random') {
        what.textContent = `Every spin picks Over or Under and a barrier at random (Over 0–8 or Under 1–9, all 18 equally likely) on ${marketName(symbol)}, round after round, until 24 hours have passed or you press Stop. The win chance swings from 10% to 90% from spin to spin, and the payout with it.`;
        costP.hidden = mixPerDollar === null && !o;
        if (mixPerDollar !== null) {
          cutTxt.textContent = `Across all 18 picks Deriv keeps on average ${fmtMoney(mixPerDollar, cur)} of every ${fmtMoney(1, cur)} staked`;
          est.textContent = fmtMoney(mixPerDollar * v * rounds, cur);
        } else { cutTxt.textContent = 'Pricing all 18 picks with Deriv…'; est.textContent = '…'; }
      } else {
        what.textContent = `${game.label(pick)} on ${marketName(symbol)}, round after round, until 24 hours have passed or you press Stop.`;
        costP.hidden = !o;
        if (o) { cutTxt.textContent = `Deriv keeps ${fmtMoney(o.cutPer100 / 100, cur)} of every ${fmtMoney(1, cur)} staked here`; est.textContent = fmtMoney(Math.abs(o.expected / o.stake * v * rounds), cur); }
      }
    }
    upd();
    form.addEventListener('input', upd);
    if (game.randomPick) priceMix().then((x) => { mixPerDollar = x; upd(); }).catch(() => { cutTxt.textContent = 'Deriv could not price every pick just now'; est.textContent = 'an unknown amount'; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(form));
      app.closeSheet();
      const from = Date.now();
      startAuto({ day: true, random: mode === 'random', from, until: from + DAY, rounds: Infinity, stake: Number(v.stake), stopLoss: Number(v.stopLoss) || 0, takeProfit: 0, retries: 20, retryMs: 5000 });
    });
    app.openSheet('Run for 24 hours', form);
  }
  // ---- admin run (Sunset Spin) ----
  function since(from, short = false) {
    const ms = Math.max(0, Date.now() - from), hh = Math.floor(ms / 3.6e6), mm = Math.floor(ms / 6e4) % 60, ss = Math.floor(ms / 1000) % 60;
    if (short) return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    return hh ? `${hh}h ${mm}m` : mm ? `${mm}m ${ss}s` : `${ss}s`;
  }
  function toggleAdmin() {
    if (auto?.admin) { auto.stop(); auto.repaint(); return; } // the contract already bought still settles; then it stops
    if (auto || busy || gateReason()) return;
    const cur = app.currency(), picker = game.adminPicker();
    const cutTxt = h('span', {}, `Pricing all ${picker.pool.length} picks with Deriv…`);
    const f = (name, label, value, placeholder = '') => h('label', { class: 'field' }, h('small', {}, label), h('input', { name, type: 'number', inputmode: 'decimal', min: '0', step: '0.01', value, placeholder }));
    const form = h('form', { class: 'auto-form' },
      h('p', { class: 'sub' }, `Auto-trades on ${marketName(symbol)} until you press Stop. Each pick plays two spins in a row, then it switches to another; a pick never comes back within three switches. Over 8, Under 9, Under 1 and Over 0 are never used, so ${picker.pool.length} picks remain (win chance 20% to 80%).`),
      h('div', { class: 'fields' }, f('stake', `Stake per round (${cur})`, stake.toFixed(2)), f('stopLoss', `Stop if down by (${cur}, optional)`, '', 'no limit')),
      h('p', { class: 'cost' }, cutTxt, '. Nothing here makes it a winning bet.'),
      app.account?.account_type === 'real' ? h('p', { class: 'warn' }, 'This is your real-money account. Every round is a real trade.') : null,
      h('p', { class: 'sub' }, 'Keep this table open: the run stops if you leave the table or close the tab. The balance stop and connection retries stay on.'),
      h('button', { class: 'play', type: 'submit' }, 'Start admin run'));
    priceMix(picker.pool).then((x) => { cutTxt.textContent = `Across these picks Deriv keeps on average ${fmtMoney(x, cur)} of every ${fmtMoney(1, cur)} staked`; })
      .catch(() => { cutTxt.textContent = 'Deriv could not price every pick just now'; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(form));
      app.closeSheet();
      startAuto({ admin: true, picker, from: Date.now(), rounds: Infinity, stake: Number(v.stake), stopLoss: Number(v.stopLoss) || 0, takeProfit: 0, retries: 20, retryMs: 5000 });
    });
    app.openSheet('Admin run', form);
  }

  // Deriv's average cut per $1 staked when every pick is equally likely: price each one at $1 and average.
  async function priceMix(picks = game.allPicks()) {
    const qs = await Promise.all(picks.map((p) => app.deriv.quote({ ...game.spec(p, ctx), symbol, stake: 1, currency: app.currency() })));
    const exp = qs.map((q, i) => odds({ stake: 1, payout: q.payout, chance: digitChance(picks[i].type, picks[i].barrier) }).expected);
    return Math.round(-exp.reduce((a, x) => a + x, 0) / exp.length * 10000) / 10000;
  }
  // Ask the browser to keep the screen on during a 24-hour run (not every browser supports it).
  function keepAwake() {
    let sentinel = null, done = false;
    const get = async () => { try { if (!done && document.visibilityState === 'visible') sentinel = await navigator.wakeLock?.request('screen'); } catch { /* not allowed or not supported */ } };
    const onVis = () => { if (document.visibilityState === 'visible') get(); };
    document.addEventListener('visibilitychange', onVis);
    get();
    return { release() { done = true; document.removeEventListener('visibilitychange', onVis); sentinel?.release?.().catch(() => {}); } };
  }

  // ---- market ----
  function chooseMarket() {
    if (busy) return;
    const list = h('div', { class: 'market-list' }, MARKETS.map((m) => h('button', {
      type: 'button', class: m.symbol === symbol ? 'on' : '',
      onclick: () => { app.closeSheet(); switchMarket(m.symbol); },
    }, h('b', {}, m.name), h('small', {}, m.note))));
    app.openSheet('Market', list);
  }
  async function switchMarket(sym) {
    symbol = sym; save(); marketBtn.textContent = marketName(sym);
    unTick?.(); unTick = await app.deriv.watchTicks(symbol, onTick);
    requote();
  }
  function onTick(t) { liveDigit.textContent = String(lastDigit(t.quote, app.deriv.pip(symbol))); }

  // ---- lifecycle ----
  setPick(pick);
  refreshGate();
  app.deriv.watchTicks(symbol, onTick).then((off) => { unTick = off; requote(); }).catch(() => {});
  const offAcct = app.onAccount(() => { refreshGate(); paintRun(); stakeRow.querySelector('.cur').textContent = app.currency() === 'USD' ? '$' : ''; requote(); });
  root.cleanup = () => { fitObs.disconnect(); auto?.stop(); unTick?.(); offAcct(); stageApi.stop?.(); stageApi.destroy?.(); clearTimeout(qTimer); };
  return root;
}

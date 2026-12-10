// demo.js — the demo player (?demo=1): it plays through the same input path as a person.
//
// It only looks at the rules' state and answers with the four inputs a player has
// (stomp = push, hop = ollie, spin, kick = flip) plus the lean. main.js turns those into
// SuperMotion.emit(...) / SuperMotion.setVirtual(...), exactly like the keyboard does.
// No three.js, no DOM: the Node checks use it to balance the score.

export function createDemo(sim, course, io, opts = {}) {
  const o = { push: true, tricks: 'pro', lines: true, targetV: 10.6, ...opts };
  let t = 0, lastPush = -1, foot = 0, n = 0;
  let queue = [];          // tricks waiting for their moment in the air: { at, kind, arg }
  let popOut = null;       // what to do when hopping off a rail

  const flat = [
    [['kick', 0]], [['spin', 1]], [['kick', 1]], [['spin', -1]], [['kick', 0], ['spin', 1]], [['kick', 1], ['spin', -1]],
  ];
  function plan(kind) {
    if (o.tricks === 'none') return [];
    const pro = o.tricks === 'pro';
    n++;
    if (kind === 'flat') return pro ? flat[n % flat.length] : n % 2 ? [['kick', 0]] : [];
    if (kind === 'stairs') return pro ? (n % 2 ? [['spin', 1], ['spin', 1], ['kick', 0]] : [['spin', -1], ['spin', -1]]) : [['spin', 1]];
    if (kind === 'boost') return pro ? [['spin', 1], ['spin', 1], ['kick', 0], ['kick', 0]] : [['kick', 0]];
    if (kind === 'out') return pro ? (n % 2 ? [['kick', 0]] : [['spin', -1]]) : [];
    return [];
  }
  function schedule(list, delay = 0.05) {
    queue = list.map(([kind, arg], i) => ({ at: delay + i * 0.11, kind, arg }));
  }

  function step(dt) {
    const st = sim.st;
    t += dt;
    if (st.phase !== 'run' || st.finished) { io.lean(0); return; }

    // push to hold the pace
    if (o.push && st.mode === 'ground' && st.v < o.targetV && t - lastPush > 0.4) { lastPush = t; foot ^= 1; io.stomp(foot); }

    // line: go to the rails and ledges, otherwise ride the middle
    let tx = 0;
    if (o.lines) {
      for (const ob of course.obstacles) {
        const end = ob.s1 ?? ob.s0;
        if (end < st.s - 0.5 || ob.kind === 'handrail') continue;
        if (ob.s0 - st.s > 24) break;
        if (ob.type === 'rail') tx = ob.x;
        else if (ob.type === 'stairs') tx = ob.railX ?? 0;
        else if (ob.type === 'kicker') tx = ob.x;
        break;
      }
    }

    if (st.mode === 'grind') {
      const g = st.grind;
      io.lean(Math.max(-1, Math.min(1, -(g.bal * 2.4 + g.balV * 0.9))));
      if (o.tricks !== 'none' && g.ob.s1 - st.s < 0.2 * st.v + 0.2 && g.t > 0.25) {
        io.hop();
        schedule(plan('out'));
      }
      return;
    }
    io.lean(Math.max(-1, Math.min(1, (tx - st.x) * 1.1 - st.xv * 0.2)));

    if (st.mode === 'ground') {
      const c = sim.cue();
      if (queue.length && !(c && c.kind === 'boost' && c.armed)) queue = [];   // left over from the last air
      if (c && c.kind === 'ollie') {
        const ob = c.ob;
        let go = false, kind = 'flat';
        if (ob.type === 'barrier') go = c.tti <= 0.4;
        else if (ob.type === 'rail') { go = c.tti <= 0.3; kind = 'rail'; }
        else if (ob.type === 'stairs') { go = c.dist <= 0.9; kind = ob.rail && Math.abs(st.x - ob.rail.x) < 0.8 ? 'rail' : 'stairs'; }
        if (go) { io.hop(); schedule(kind === 'rail' ? [] : plan(kind)); }
      } else if (c && c.kind === 'boost' && !c.armed && c.dist < 1.4) {
        io.hop();
        schedule(plan('boost'), 0.5);   // counted from now: the launch is a moment later
        queue.forEach((q) => { q.fromLip = true; });
      }
    } else if (st.mode === 'air' && queue.length) {
      const a = st.air;
      while (queue.length && a.t >= (queue[0].fromLip ? queue[0].at - 0.45 : queue[0].at)) {
        const q = queue.shift();
        if (q.kind === 'kick') io.kick(q.arg); else io.spin(q.arg);
      }
    }
  }
  return { step, reset() { t = 0; lastPush = -1; queue = []; n = 0; popOut = null; } };
}

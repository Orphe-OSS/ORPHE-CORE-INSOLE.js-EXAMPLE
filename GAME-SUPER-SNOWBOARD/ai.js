// ai.js — デモ（自動プレイ）用の AI。THREE にも DOM にも依存しない。
//
// think() は「いま足をどう傾けるか（lean）」と「このフレームで出すイベント（hop / spin）」を返すだけで、
// main.js がそれを SuperMotion.setVirtual / SuperMotion.emit に流す。つまりキーボードと同じ経路で遊ぶ。
import { clamp } from './course.js';
import { TUNE } from './sim.js';

export function createAI(course, sim, { skill = 0.92, seed = 7 } = {}) {
  let r = seed >>> 0;
  const rnd = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
  const st = sim.st;
  // キッカーごとに見せるトリック（半回転の数、向き、グラブ）
  const PLAN_FULL = [[2, 1, 'toe'], [4, -1, 'heel'], [3, 1, 'toe'], [6, -1, 'toe']];
  const PLAN_FAST = [[2, 1, 'toe'], [4, -1, 'heel']];
  const plans = course.fast ? PLAN_FAST : PLAN_FULL;
  let air = null;          // { T, spins, dir, grab, sent, nextAt }
  let hopped = -1;         // ホップ済みのキッカー番号
  let hopAt = 0.14;
  let aimJitter = 0, aimGate = -1;

  function target() {
    const g = course.gates[st.gateIdx];
    const k = sim.nextKicker();
    const useK = k && k.lip > st.s && (!g || k.app0 - 20 < g.s) && k.app0 - st.s < 120;
    if (useK) return { x: k.x, s: Math.max(k.app0, st.s + 6), kicker: k };
    if (g) {
      if (aimGate !== g.index) { aimGate = g.index; aimJitter = (rnd() - 0.5) * 2 * (1 - skill) * 6; }
      // 次のゲートに向けて、少し内側を狙う
      const g2 = course.gates[st.gateIdx + 1];
      const inside = g2 && g2.s - g.s < 60 ? Math.sign(g2.x - g.x) * 0.9 : 0;
      return { x: g.x + inside + aimJitter, s: g.s };
    }
    return { x: course.cx(st.s + 40), s: st.s + 40 };
  }

  /** 毎フレーム呼ぶ。返り値: { steer, tuck, events: [['hop'] | ['spin', dir]] } */
  function think(dt) {
    const out = { steer: 0, tuck: 0, events: [] };
    if (st.phase !== 'run' || st.crashT > 0) { air = null; return out; }
    if (!st.air) {
      air = null;
      const t = target();
      const ds = Math.max(5, t.s - st.s);
      const want = Math.atan2(t.x - st.x, ds);
      out.steer = clamp((want / TUNE.PSI_MAX) * 1.35 - (st.psi - st.edge * TUNE.PSI_MAX) * 0.6, -1, 1);
      if (Math.abs(out.steer) < 0.25) out.tuck = 0.8;
      const ap = sim.approach();
      if (ap) {
        out.tuck = 0;
        if (hopped !== ap.k.index && ap.t < hopAt) {
          hopped = ap.k.index; hopAt = 0.1 + rnd() * 0.16 * (1.6 - skill);
          out.events.push(['hop']);
        }
      }
    } else {
      const a = st.air;
      if (!air) {
        const T = sim.predictAir();
        const p = a.kicker ? plans[Math.min(a.kicker.index, plans.length - 1)] : [0, 1, null];
        const can = Math.max(0, Math.floor(((T - 0.42) * TUNE.SPIN_RATE) / 180));
        air = { T, spins: Math.min(p[0], can), dir: p[1], grab: p[2], sent: 0, nextAt: 0.03 };
      }
      if (air.sent < air.spins && a.t >= air.nextAt) { air.sent++; air.nextAt = a.t + 0.2; out.events.push(['spin', air.dir]); }
      const remain = air.T - a.t;
      if (air.grab && air.T > 0.9 && a.t > 0.16 && remain > 0.34) out.steer = air.grab === 'toe' ? 1 : -1;
    }
    return out;
  }
  return { think };
}

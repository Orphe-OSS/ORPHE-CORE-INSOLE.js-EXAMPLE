import { boot, $, tr } from '../common.js';

let takeoff = -1, height = 0, replay = -1, lastCount = -1;
const app = boot({
  game: 'ASSET-KIT-GYM-JUMP',
  venue: 'venue-gymnasium',
  options: { time: 'sunset', lines: 'basketball', seed: 2 },
  title: ['合図に合わせて、跳ぶ。', 'Wait for the light. Jump.'],
  help: [
    '3・2・1のあと、GOに合わせてSpaceか画面のボタンを押します。結果は横から見直せます。',
    'After 3, 2, 1, press Space or a pad on GO. Replay the jump from the side.',
  ],
  restart() {
    takeoff = replay = lastCount = -1; height = 0;
    athlete.object.position.set(0, 0, -1.5);
    athlete.play('idle'); bar.setState('knocked', false);
    $('replay').hidden = true;
    app.camera([5, 3.4, -10], [0, 1.4, .2]);
  },
  input(side, t) {
    if (t < 3 || t > 4.4 || takeoff >= 0) return;
    takeoff = t;
    height = .6 + .8 * Math.max(0, 1 - (t - 3) / 1.4);
    athlete.play('jump', { loop: false, fade: 0 });
  },
  frame(dt, t, active) {
    if (replay >= 0) {
      replay += dt; flight(replay);
      if (replay > 1.3) { replay = -1; athlete.play('idle'); }
      return;
    }
    if (!active) return;
    const count = Math.max(0, 3 - Math.floor(t));
    if (count !== lastCount) { signal.setState('count', count); lastCount = count; }
    app.hud(t < 3 ? String(count) : takeoff < 0 ? 'GO!' : `${height.toFixed(2)} M`);
    if (takeoff >= 0) {
      flight(t - takeoff);
      if (t - takeoff > 1.3) {
        athlete.play('idle');
        app.camera([4, 2.6, 8], [0, 1.5, 1]);
        app.finish({ heightM: +height.toFixed(2), reactionS: +(takeoff - 3).toFixed(3), durationS: +t.toFixed(2) });
        app.result(`${height.toFixed(2)} M`);
        $('replay').hidden = false;
      }
    } else if (t > 4.4) {
      app.finish({ heightM: 0, durationS: 4.4 }, 'timeout');
      app.result(tr('次はGOで跳んでみましょう', 'Try jumping on GO'));
    }
  },
});

const athlete = app.add('character-athlete', { build: 'jumper', presentation: 'female', height: 1.86, uniform: 'training', primary: '#ff795c', hair: 'tied' }, [0, 0, -1.5]);
athlete.play('idle');
const bar = app.add('prop-high-jump', { height: 1.05 }, [0, 0, 0]);
const signal = app.add('prop-countdown-lights', {}, [-3.5, 0, .6]);
signal.setState('count', 3);
app.add('prop-takeoff-board', {}, [0, 0, -1.3]);

function flight(t) {
  const phase = Math.max(0, Math.min(1, t / 1.15));
  athlete.object.position.set(0, Math.sin(phase * Math.PI) * height + Math.max(0, phase - .55) / .45 * .66, -1.5 + phase * 3);
  if (phase > .48 && height < 1.05) bar.setState('knocked', true);
}
$('replay').onclick = () => {
  replay = 0; bar.setState('knocked', false);
  athlete.play('jump', { loop: false, fade: 0 });
  app.camera([9, 3.4, -1], [0, 1.5, .5]);
};
app.camera([5, 3.4, -10], [0, 1.4, .2]);
window.__starter = { app, get state() { return { takeoff, height, replay, time: app.time, active: app.active }; } };

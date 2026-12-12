import { boot, tr } from '../common.js';

let distance = 0, speed = 0, stamps = 0, last = -1;
const app = boot({
  game: 'ASSET-KIT-SPRINT',
  venue: 'venue-athletics-stadium',
  options: { layout: 'straight100', time: 'night', seed: 7 },
  title: ['足踏みで、60 m。', 'Stamp your way to 60 m.'],
  help: [
    'A / D、左右の矢印、画面のボタンを交互に押して走ります。Spaceでも足踏みできます。',
    'Alternate A / D, arrow keys or the on-screen pads. Space also adds a step.',
  ],
  restart() {
    distance = speed = stamps = 0; last = -1;
    tape.setState('broken', false);
    runner.play('run'); rival.play('run'); board.setState('text', '60 M');
  },
  input(side, t) {
    if (t - last < .12) return;
    last = t; stamps++;
    speed = Math.min(10, speed + 1.65);
  },
  frame(dt, t, active) {
    if (!active) return;
    speed = Math.max(0, speed - dt * 1.65);
    distance = Math.min(60, distance + speed * dt);
    runner.object.position.z = start.z + distance;
    rival.object.position.z = start.z + Math.min(60, t * 4.5);
    runner.setState?.('cadence', Math.max(45, speed * 25));
    crowd.setState('excitement', speed / 10);
    const z = runner.object.position.z;
    app.stage.camera.position.set(start.x - (app.stage.camera.aspect < 1 ? 3.8 : 5.8), 2.7, z + (app.stage.camera.aspect < 1 ? 10 : 7));
    app.stage.controls.target.set(start.x + .7, runner.bounds.height * .48, z);
    app.stage.controls.update();
    app.hud(`${distance.toFixed(0)} / 60 M`);
    if (distance >= 60 || t >= 45) {
      const finished = distance >= 60, won = t < 60 / 4.5;
      runner.play(finished ? 'celebrate' : 'idle');
      app.camera([start.x - 3.8, 2.5, z + 9], [start.x + .5, runner.bounds.height * .52, z]);
      tape.setState('broken', finished);
      board.setState('text', `${t.toFixed(2)} S`);
      app.finish(
        { durationS: +t.toFixed(2), distanceM: +distance.toFixed(2), steps: stamps },
        finished ? (won ? 'win' : 'lose') : 'timeout',
      );
      app.result(finished
        ? `${t.toFixed(2)} S · ${tr(won ? '勝ちました' : 'フィニッシュ', won ? 'YOU WIN' : 'FINISH')}`
        : tr('タイムアップ', 'TIME UP'));
    }
  },
});

const start = app.field.anchors.startLine.clone(); start.z += 7;
const athleteOptions = { build: 'sprinter', presentation: 'male', height: 1.84, muscle: .8, primary: '#22e3ff', seed: 2 };
const runner = app.add('character-athlete', athleteOptions, [start.x, 0, start.z]);
const rival = app.add('character-rival-hologram', athleteOptions, [start.x + 1.4, 0, start.z]);
runner.play('idle'); rival.play('idle');
app.add('prop-starting-blocks', {}, [start.x, 0, start.z - .5]);
const tape = app.add('prop-finish-tape', { width: 5, text: '60 M' }, [start.x + .7, 0, start.z + 60]);
app.add('prop-timing-gate', { width: 5 }, [start.x + .7, 0, start.z + 60]);
const board = app.add('prop-scoreboard', { width: 4, text: '60 M' }, [start.x + .7, 3.3, start.z + 60]);
const seats = Array.from({ length: 60 }, (_, i) => [start.x + 8 + (i % 3) * .8, .2 + Math.floor(i % 3) * .5, start.z + Math.floor(i / 3) * 3]);
const crowd = app.add('env-crowd', { count: 60, seats, seed: 8, yaw: -Math.PI / 2 });
app.camera([start.x - 4, 2.4, start.z + 9], [start.x + .7, runner.bounds.height * .5, start.z]);
window.__starter = { app, get state() { return { distance, speed, stamps, time: app.time, active: app.active }; } };

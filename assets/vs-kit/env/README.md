# 空・照明・観客・演出 / Environment

会場に合わせた13の描画素材です。外部画像や後処理は使いません。 / Thirteen procedural environment descriptors without downloaded textures or post-processing.

| Module / ID | Options / 内容 |
|---|---|
| `sky.js` / `env-sky` | `style`: `day`, `golden-hour`, `dusk`, `night`, `aurora`, `city-glow`。`radius` と `seed`。 / Six sky palettes, seeded stars and aurora ribbons. |
| `light-stadium.js`, `light-gymnasium.js`, `light-future.js`, `light-boxing.js`, `light-training.js`, `light-street.js` | 会場と共通の照明関数を使います。`time`, `intensity`。 / Same rig implementation as each venue. |
| `crowd.js` / `env-crowd` | `count`（最大5,000 / max 5,000）, `theme`, `excitement`, `seed`。 / Instanced shirts and heads. |
| `particles.js` / `env-particles` | `style`: `confetti`, `sparks`, `dust`, `impact`, `motes`。`count`, `spread`, `color`, `seed`。 |
| `light-beams.js` / `env-light-beams` | `height`, `radius`, `targetX/Z`, `opacity`, `color`。 / Transparent beam volume and landing ring. |
| `ground-fog.js` / `env-ground-fog` | `width`, `density`, `color`, `seed`。 / Drifting canvas-textured ground wisps. |
| `camera-flashes.js` / `env-camera-flashes` | `radius`, `intensity`, `seed`。 / Seeded flashes around the stands. |
| `weather.js` / `env-weather` | `style`: `rain` / `snow`。`count`, `width`, `seed`。 |

```js
import crowd from './crowd.js';
const audience = crowd.create(THREE, {
  seed: 42, count: 1000, theme: 'orphe',
  rows: [{ x: -12, y: 0.5, z: -20, count: 100, dz: 0.58 },
         { x: -13, y: 1.1, z: -20, count: 100, dz: 0.58 }],
});
scene.add(audience.object);
audience.setState('wave', true);
audience.setState('excitement', 0.6);
audience.update(deltaSeconds, elapsedSeconds);
```

観客の配置は `seats: [[x,y,z], …]`（またはVector3）、`rows: [{ x,y,z,count,dx,dz }]`、`area: { width, depth }` の順で指定できます。座席の入力は書き換えません。人数は指定された座席数までです。 / Supply explicit seats, row definitions, or an area. Inputs are copied; crowd count is capped by available seats. Each figure is a simple shirt and head, not a detailed character. A wave lifts figures in a travelling pattern.

```js
import particles from './particles.js';
const dust = particles.create(THREE, { style: 'dust', count: 100, seed: 3 });
scene.add(dust.object);
dust.setState('burst', { x: 0, y: 0, z: 2 });
dust.update(deltaSeconds, elapsedSeconds);
```

| Asset | Live state / 操作 |
|---|---|
| Light rigs | `'intensity', 0..4` |
| Crowd | `'excitement', 0..1`; `'wave', boolean` |
| Particles | `'burst', {x,y,z}`（粒子バッファを再利用 / reuses the particle pool）; `'running', boolean` |
| Light beams | `'intensity', 0..0.25`（不透明度 / opacity） |
| Ground fog | `'density', 0..0.6` |
| Camera flashes | `'intensity', 0..1` |
| Weather | `'running', boolean` |

`dust`・`impact`・`sparks` は `burst` を呼ぶまで非表示です。`confetti`・`motes` は連続演出です。描画ループは呼び出し側が持ち、全素材が同じ秒単位の時刻を受け取ります。 / Burst styles remain dormant until triggered; confetti and motes are continuous. The caller owns the animation clock.

光の柱は半透明の形で表現しています。物理的な体積散乱ではありません。霧や空は `scene.fog` や `scene.background` を変更しません。 / Beams approximate a light volume with transparent geometry. Sky and fog do not modify scene-wide settings.

空の内側にカメラを置き、カメラの far を空の半径より大きくしてください。光だけの素材は、キャラクターや床と一緒に確認します。`prefers-reduced-motion` が有効なら装飾の `update()` を呼ばず、フラッシュも強さ0にしてください。 / Keep the camera inside the dome and far beyond its radius. Preview light-only assets with a subject. For reduced motion, pause decorative updates and set flash intensity to zero.

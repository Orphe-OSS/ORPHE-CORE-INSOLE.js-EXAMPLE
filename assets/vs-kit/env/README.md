# 空・照明・観客・演出 / Environment

会場に合わせた13の描画素材です。外部画像や後処理は使いません。 / Thirteen procedural environment descriptors without downloaded textures or post-processing.

| Module / ID | Options / 内容 |
|---|---|
| `sky.js` / `env-sky` | `style`: `day`, `golden-hour`, `dusk`, `night`, `aurora`, `city-glow`。`radius` と `seed`。 / Six sky palettes, seeded stars and aurora ribbons. |
| `light-stadium.js`, `light-gymnasium.js`, `light-future.js`, `light-boxing.js`, `light-training.js`, `light-street.js` | 会場と共通の照明関数を使います。`time`, `intensity`。 / Same rig implementation as each venue. |
| `crowd.js` / `env-crowd` | `count`（最大5,000 / max 5,000）, `theme`, `excitement`, `seed`。 / Instanced spectators with shirts, faces, natural hair and cheering arms. |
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

観客の配置は `seats: [[x,y,z], …]`（またはVector3）、`rows: [{ x,y,z,count,dx,dz }]`、`area: { width, depth }` の順で指定できます。座席の入力は書き換えません。人数は指定された座席数までです。 / Supply explicit seats, row definitions, or an area. Inputs are copied; crowd count is capped by available seats. Near figures use 110 triangles before optional flags; distant figures use 28. A wave raises arms and slightly lifts the torso. These are crowd silhouettes, not hero characters.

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

## アート調整 / Art pass

空は地平線の淡い帯から天頂へ暗くなる色を持ち、昼・夕方には太陽のにじみが付きます。照明は主光・補助光・背面光と半球光を組み合わせ、足元と顔が暗くつぶれないようにしています。 / Skies include a horizon haze band and daytime sun halos. Rigs combine key, fill, rim and hemisphere lighting; their implementation is also used by venues.

光の柱は縁をぼかした交差面と床の光だまりです。粒子は紙吹雪の面、柔らかい砂ぼこり、縦長の火花を使い分けます。霧は横長の柔らかい粒子なので、目の高さからも見えます。 / Feathered crossing sheets and a soft ground pool replace hard beam cones. Confetti uses tumbling facets; dust and sparks use soft canvas textures. Elliptical billboard wisps remain visible at eye level without intersecting sheets. These are inexpensive artistic approximations, not volumetric scattering or reflections.

### 足元の影 / Contact shadow helper

一覧の13素材に加え、任意の素材に付けられる影のヘルパーを公開しています。 / A reusable helper is exported alongside the existing 13 descriptors.

```js
import { createContactShadow } from './assets/vs-kit/env/index.js';
const shadow = createContactShadow(THREE, { width: 1.3, depth: 0.9, opacity: 0.4 });
scene.add(shadow.object);
shadow.object.position.copy(character.object.position);
// Update its position after moving the character. The helper owns its resources.
shadow.setState('opacity', 0.25);
// Remove and free the shadow separately from the character.
shadow.dispose();
```

影は地面y=0向けです。段差のある床では呼び出し側で高さを合わせてください。 / Match the shadow's height to the local ground on stepped surfaces. No scene settings, renderer settings or global lights are changed by the helper.


## 観客の距離と予算 / Crowd detail and budget

`pose` は `mixed` / `seated` / `standing`、`flags` は少数の応援旗、`detail` は `auto` / `distant` です。`auto` は1,200人までは立体、1,200人を超える場合は遠景向けの薄い形を使います。髪・肌・服・身長差はseedで決まり、更新時に色は変わりません。 `yaw` を数値で渡すと全員の向きを指定できます。省略すると原点へ向きます。

`auto` uses volumetric figures up to 1,200 people and thin distant figures above that count. `detail: 'distant'` selects the inexpensive version explicitly. Shirts, skin, natural hair and scale variation are seeded. Optional `yaw` faces a batch in one direction; the default faces the origin. Flags occur on roughly 4.5% of people and remain attached to a raised hand. Counts in `stats` include flags and all instances.

座席を渡したときのyは座面、立ち姿だけで使う場合は足元です。会場に配置するときは段や座面に合わせます。陸上スタジアムは近い客席と遠い客席を分け、最大設定でも会場の三角形・描画回数の予算を守ります。未来のアリーナも同じ人型の観客を使います。

With seats, y describes the seat surface; for a standing-only batch it describes the feet. Match it to the seating geometry. The stadium combines a small near batch and a distant batch to fit the venue budget; the future arena uses the same spectator family. The low-detail version is intentionally planar and should stay in distant rows.

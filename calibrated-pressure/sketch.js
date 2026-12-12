/**
 * ORPHE INSOLE — Calibrated Pressure [N]
 *
 * 校正済みの圧力値（荷重[N]）を 6ch の折れ線グラフで表示する最小サンプル。
 *
 *  - on('press')           : ADC 生値
 *  - on('converted_press') : 荷重[N]（このサンプルで使う）
 *
 * 校正値は begin() の中でデバイスから自動取得され、insole.profile.pressure_calibrations に入る
 * （orphe-core-insole.js の形式: 6ch ぶんの { func, coefficients } または null）。
 * 取得できない ch・デバイスは null になり、SDK 内蔵の既定式（全 ch 共通の指数関数。ADC ≤ 240 は 0）で換算される。
 * 接続中は insole.commands.fetchPressureCalibrations() で取り直せる（失敗しても例外は出ず null）。
 */

const HISTORY = 100; // グラフに表示するサンプル数
const U = OrpheCoreInsoleJS.OrpheInsoleUtils;
const DEFAULT_REVISION = 'INSL1.0';
const COLORS = ['#45e6e6', '#ff6040', '#ffffff', '#7f7f7f', '#ffcd56', '#9966ff'];

const charts = [];
const pending = [[], []]; // 受信したサンプルを描画まで溜めておく
const calibrationKeys = [];
const refetching = [false, false];
const revisions = [DEFAULT_REVISION, DEFAULT_REVISION]; // デバイスごとのハードウェア版（圧力センサーの配置）

// ch の表示名（番号 + 部位名）。④⑤ の位置はハードウェア版で変わる
function labelsFor(revision) {
  return U.pressureSensorLabelsFor(revision).map((label, index) => `${index + 1} ${label.ja}`);
}

// 接続後に判明したハードウェア版をグラフの凡例に反映する（begin() 前は null なので既定版）
function syncRevision(id) {
  const insole = insoles[id];
  const revision = (insole.isConnected() ? insole.profile.hardware_revision : null) ?? DEFAULT_REVISION;
  if (revisions[id] === revision) return false;
  revisions[id] = revision;
  const chart = charts[id];
  chart.data.labels.length = 0;
  labelsFor(revision).forEach((label, ch) => {
    const dataset = chart.data.datasets[ch];
    dataset.label = label;
    dataset.data.length = 0;
  });
  return true;
}

// insole.profile.pressure_calibrations を表示用の { sensor_index, func, coeffs } 配列にする（欠けた ch は null）
function pressureCalibrationOf(insole) {
  const list = insole.profile && insole.profile.pressure_calibrations;
  if (!Array.isArray(list) || list.every((c) => !c)) return null;
  return list.map((c, index) => c && { sensor_index: index, func: c.func, coeffs: c.coefficients });
}

// SDK の既定式を { func, coeffs } で返す。
// v0.4.0 以降は全 ch 共通の指数関数（DEFAULT_PRESSURE_CALIBRATION）、それより前は ch ごとの 4 次多項式。どちらも無ければ表に出さない
function defaultCalibrationOf(index) {
  const sdk = window.OrpheCoreInsoleJS || {};
  if (sdk.DEFAULT_PRESSURE_CALIBRATION) {
    return { func: sdk.DEFAULT_PRESSURE_CALIBRATION.func, coeffs: sdk.DEFAULT_PRESSURE_CALIBRATION.coefficients };
  }
  const table = sdk.DEFAULT_PRESSURE_COEFFICIENTS;
  return table && table[index] ? { func: 1, coeffs: table[index] } : null;
}

// 校正値の取り直し（SDK が対応していれば使える）
function canRefetch(insole) {
  return !!insole.commands && typeof insole.commands.fetchPressureCalibrations === 'function';
}

function renderCalibration(id) {
  const insole = insoles[id];
  const connected = insole.isConnected();
  const calibration = connected ? pressureCalibrationOf(insole) : null;
  const state = insole.connectionState;
  const fetching = refetching[id];
  const key = JSON.stringify([connected, state, fetching, calibration, revisions[id]]);
  if (calibrationKeys[id] === key) return false;
  calibrationKeys[id] = key;

  const calibrated = calibration ? calibration.filter(Boolean).length : 0;
  const source = calibrated === 6 ? 'デバイスの校正値'
    : calibrated > 0 ? '校正値 + 既定係数'
      : connected ? '既定係数' : '未取得';
  charts[id].options.plugins.title.text = `Pressure [N]（${source}）`;
  const status = document.getElementById(`calibration-status${id}`);
  status.textContent = fetching ? '校正値を取り直しています…'
    : state === 'connecting' || state === 'reconnecting' ? '接続中・校正値未取得'
      : !connected ? '未接続・校正値未取得'
        : calibrated === 6 ? 'デバイスから取得した6chの校正値'
          : calibrated > 0 ? `${calibrated}ch は校正値、残りは既定係数で換算`
            : '校正値未取得・荷重は既定係数で換算';

  const refetchButton = document.getElementById(`calibration-refetch${id}`);
  refetchButton.hidden = !canRefetch(insole);
  refetchButton.disabled = !connected || fetching;

  const body = document.getElementById(`calibration-body${id}`);
  body.replaceChildren();
  if (connected) {
    labelsFor(revisions[id]).forEach((label, index) => {
      const row = calibration && calibration[index];
      const source = row || defaultCalibrationOf(index);
      if (!source) return;
      const { func, coeffs } = source;
      const tr = document.createElement('tr');
      const values = [label, row ? '個体別' : '既定', func === 0 ? '指数関数 (0)' : '4次多項式 (1)',
        ...coeffs.map((value, i) => func === 0 && i > 2
          ? `${value.toExponential()}（未使用）` : value.toExponential())];
      values.forEach((value, i) => {
        const cell = document.createElement(i === 0 ? 'th' : 'td');
        if (i === 0) cell.scope = 'row';
        cell.textContent = value;
        tr.appendChild(cell);
      });
      body.appendChild(tr);
    });
  }
  document.getElementById(`calibration-table${id}`).hidden = body.childElementCount === 0;
  return true;
}

async function refetchCalibration(id) {
  const insole = insoles[id];
  if (!canRefetch(insole) || refetching[id]) return;
  refetching[id] = true;
  try {
    // 失敗しても例外は出ず null。そのときは既定係数で換算される
    await insole.commands.fetchPressureCalibrations();
    try { window.OrpheSite && OrpheSite.track('calibration-read', { mode: 'insole' }); } catch (_) {} // [site-kit]
  } finally {
    refetching[id] = false;
  }
}

function createChart(canvas) {
  return new Chart(canvas, {
    type: 'line',
    data: {
      labels: [],
      datasets: labelsFor(DEFAULT_REVISION).map((label, i) => ({
        label,
        data: [],
        borderColor: COLORS[i],
        backgroundColor: COLORS[i],
        borderWidth: 1.5,
        pointRadius: 0,
      })),
    },
    options: {
      animation: false,
      plugins: { title: { display: true, text: 'Pressure [N]' } },
      scales: { y: { min: 0 } },
    },
  });
}

window.onload = function () {
  for (let id = 0; id < 2; id++) {
    // 1. 接続 UI を作る
    buildInsoleToolkit(document.getElementById(`toolkit${id}`), `INSOLE 0${id + 1}`, id, {
      streamingMode: 4,
      autoReconnect: true,
    });
    charts[id] = createChart(document.getElementById(`chart${id}`));
    document.getElementById(`calibration-refetch${id}`)
      .addEventListener('click', () => refetchCalibration(id));

    // insoles[id] は toolkit が作った OrpheCoreInsole（自分で作り直さない）
    const insole = insoles[id];

    // 2. 荷重[N] を受け取る（100Hz で届くので、ここでは溜めるだけ）
    insole.on('converted_press', (press) => {
      pending[id].push(press.values);
    });
  }

  // 3. 描画は requestAnimationFrame でまとめて行う（毎サンプル update すると重い）
  function render() {
    charts.forEach((chart, id) => {
      // 圧力通知がなくても、校正値の取得・切断を表示に反映する。
      const revisionChanged = syncRevision(id);
      const calibrationChanged = renderCalibration(id);
      if (pending[id].length === 0 && !calibrationChanged && !revisionChanged) return;
      for (const values of pending[id].splice(0)) {
        chart.data.labels.push('');
        values.forEach((v, ch) => chart.data.datasets[ch].data.push(v));
      }
      const excess = chart.data.labels.length - HISTORY;
      if (excess > 0) {
        chart.data.labels.splice(0, excess);
        chart.data.datasets.forEach((ds) => ds.data.splice(0, excess));
      }
      chart.update();
    });
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
};

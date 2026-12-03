/**
 * 圧力セクションの可視化: 足型ヒートマップ + CoP + 6ch折れ線チャート（デバイスごとに1パネル）
 *
 * センサ座標はインソール画像内の白い十字マーカー（左足画像基準・0..1の比率）に合わせる。
 * 右足表示時は x を鏡像反転する。
 * センサ配置はハードウェア版（INSL1.0 / INSL1.1）で異なるため、座標と呼び名は
 * SDK（OrpheCoreInsoleJS.OrpheInsoleUtils）の版別関数から取り、setRevision() で切り替える。
 */
const DEFAULT_INSOLE_REVISION = 'INSL1.0';

function connectedInsoleRevision(insole) {
    return insole.sharedBridgeRole === 'secondary' ? null : insole.profile.hardware_revision;
}

/** 版と左右に合わせたインソール写真上のセンサ座標（0..1。右足は x を反転） */
function pressureImageLayout(rev, side) {
    const U = OrpheCoreInsoleJS.OrpheInsoleUtils;
    return U.sensorLayoutImageFor(rev).map(p => ({ x: side === 'R' ? 1 - p.x : p.x, y: p.y }));
}

/** 左右を並べた表示で x は画面右向き、y はつま先向き。 */
function computeFootPressureState(values, side, revision) {
    if (!Array.isArray(values)) return null;
    const utils = OrpheCoreInsoleJS.OrpheInsoleUtils;
    const layout = utils.sensorLayoutFor(revision);
    const { x, y, load } = utils.computeCoP(values, layout, { minLoad: Number.MIN_VALUE });
    // 左足写真と同じ x 軸で計算されるので、右足は写真に合わせて反転する。
    return { side, load, cop: { x: side === 'R' ? -x : x, y } };
}

/** 版に合った ch1〜6 の呼び名（表示言語に合わせて ja / en） */
function pressureSensorNames(rev) {
    const U = OrpheCoreInsoleJS.OrpheInsoleUtils;
    const lang = window.ShowcaseI18n?.getLanguage?.() || document.documentElement.lang || 'ja';
    return U.pressureSensorLabelsFor(rev).map(l => (lang === 'ja' ? l.ja : l.en));
}

function createPressurePanel(deviceId, defaultFoot) {
    let foot = defaultFoot;
    let rev = DEFAULT_INSOLE_REVISION;
    let layout = pressureImageLayout(rev, foot);
    let latest = null;
    let maxSeen = 1500;  // 色スケールの上限（観測値に追従して伸びる）
    let dots = [];
    let feed = null;
    let mapEl, copEl, totalEl;

    function layoutDots() {
        layout = pressureImageLayout(rev, foot);
        dots.forEach((dot, i) => {
            const p = layout[i];
            dot.style.left = `${p.x * 100}%`;
            dot.style.top = `${p.y * 100}%`;
        });
    }

    /** 点の tooltip とチャートの凡例を版・言語に合わせる（ラベルは ch 番号 1〜6） */
    function applyLabels() {
        const names = pressureSensorNames(rev);
        dots.forEach((dot, i) => { dot.title = `ch${i + 1} ${names[i]}`; });
        if (feed) {
            feed.chart.data.datasets.forEach((ds, i) => { ds.label = `${i + 1} ${names[i]}`; });
            feed.chart.update('none');
        }
    }

    function init() {
        mapEl = document.getElementById(`footmap${deviceId}`);
        copEl = document.getElementById(`cop_dot${deviceId}`);
        totalEl = document.getElementById(`press_total${deviceId}`);

        dots = layout.map((_, i) => {
            const dot = document.createElement('span');
            dot.className = 'sensor-dot';
            dot.innerHTML = `<span>${i + 1}</span>`;
            mapEl.appendChild(dot);
            return dot;
        });
        mapEl.dataset.rev = rev;
        setFoot(foot, true);

        const names = pressureSensorNames(rev);
        feed = new ChartFeed(makeLineChart(`chart_press${deviceId}`, 'chartPressureTitle',
            names.map((name, i) => `${i + 1} ${name}`)));
        applyLabels();
        window.addEventListener('showcase:languagechange', applyLabels);
    }

    function setFoot(side, force) {
        if (!force && side === foot) return;
        foot = side;
        mapEl.classList.toggle('is-left', side === 'L');
        mapEl.classList.toggle('is-right', side === 'R');
        layoutDots();
    }

    /** ハードウェア版（'INSL1.0' | 'INSL1.1'）を切り替え、配置・写真・呼び名を差し替える */
    function setRevision(nextRev) {
        const value = nextRev || DEFAULT_INSOLE_REVISION;
        if (value === rev) return false;
        rev = value;
        clearPressure(false);
        // 写真は CSS で切り替える（data-rev="INSL1.0" のときだけ旧写真）
        if (mapEl) mapEl.dataset.rev = rev;
        layoutDots();
        applyLabels();
        return true;
    }

    function clearPressure(updateChart = true) {
        latest = null;
        maxSeen = 1500;
        copEl.style.display = 'none';
        dots.forEach(dot => { dot.style.backgroundColor = ''; });
        totalEl.textContent = '0';
        feed.pending.length = 0;
        feed.chart.data.labels.length = 0;
        feed.chart.data.datasets.forEach(dataset => { dataset.data.length = 0; });
        if (updateChart) feed.chart.update('none');
    }

    function push(frame) {
        if (!frame.press) return;
        latest = frame.press;
        feed.push(frame.press);
    }

    function render() {
        if (feed.flush()) feed.chart.update();
        if (!latest) return;

        let total = 0, cx = 0, cy = 0;
        latest.forEach((v, i) => {
            maxSeen = Math.max(maxSeen, v);
            const r = Math.min(1, v / maxSeen);
            // 低荷重=暗い青 → 高荷重=赤
            dots[i].style.backgroundColor = `hsl(${210 * (1 - r)}, 85%, ${18 + 38 * r}%)`;
            const p = layout[i];
            total += v;
            cx += p.x * v;
            cy += p.y * v;
        });
        totalEl.textContent = `${total}`;

        // CoP は一定以上の荷重があるときだけ表示
        if (total > maxSeen * 0.2) {
            copEl.style.display = 'block';
            copEl.style.left = `${(cx / total) * 100}%`;
            copEl.style.top = `${(cy / total) * 100}%`;
        } else {
            copEl.style.display = 'none';
        }
    }

    return { init, setFoot, setRevision, getRevision: () => rev, push, render, clearPressure };
}

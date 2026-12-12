/**
 * 圧力セクションの可視化: 足型ヒートマップ + CoP + 6ch折れ線チャート（デバイスごとに1パネル）
 *
 * センサ座標はインソール画像内の白い十字マーカー（左足画像基準・0..1の比率）に合わせる。
 * 右足表示時は x を鏡像反転する。
 * センサ配置はハードウェア版（INSL1.0 / INSL1.1）で異なるため、座標と呼び名は
 * SDK（OrpheCoreInsoleJS.OrpheInsoleUtils）の版別関数から取り、setRevision() で切り替える。
 */
const DEFAULT_INSOLE_REVISION = 'INSL1.0';

/** 接続済みインソールのハードウェア版（begin() 前・不明時は既定の INSL1.0） */
function insoleRevisionOf(insole) {
    if (insole.sharedBridgeRole === 'secondary') return DEFAULT_INSOLE_REVISION;
    return insole.profile.hardware_revision ?? DEFAULT_INSOLE_REVISION;
}

function createPressurePanel(deviceId, defaultFoot) {
    const U = OrpheCoreInsoleJS.OrpheInsoleUtils;
    let foot = defaultFoot;
    let rev = DEFAULT_INSOLE_REVISION;
    let layout = U.sensorLayoutImageFor(rev);
    let latest = null;
    let maxSeen = 1500;  // 色スケールの上限（観測値に追従して伸びる）
    let dots = [];
    let feed = null;
    let mapEl, copEl;

    function position(i) {
        const p = layout[i];
        return { x: foot === 'R' ? 1 - p.x : p.x, y: p.y };
    }

    function layoutDots() {
        dots.forEach((dot, i) => {
            const p = position(i);
            dot.style.left = `${p.x * 100}%`;
            dot.style.top = `${p.y * 100}%`;
        });
    }

    function init() {
        mapEl = document.getElementById(`footmap${deviceId}`);
        copEl = document.getElementById(`cop_dot${deviceId}`);

        dots = layout.map((_, i) => {
            const dot = document.createElement('span');
            dot.className = 'sensor-dot';
            dot.innerHTML = `<span>p${i + 1}</span>`;  // 表示は 1 始まり（p1〜p6）
            mapEl.appendChild(dot);
            return dot;
        });
        mapEl.dataset.rev = rev;
        setFoot(foot, true);

        feed = new ChartFeed(makeLineChart(`chart_press${deviceId}`, 'ORPHE INSOLE pressure [ADC]',
            seriesLabels()));
        applyLabels();
    }

    /** 凡例・tooltip 用の「p1 Toe (medial)」形式のラベル（版ごとの呼び名。UI が英語なので en） */
    function seriesLabels() {
        return U.pressureSensorLabelsFor(rev).map((l, i) => `p${i + 1} ${l.en}`);
    }

    function applyLabels() {
        const labels = seriesLabels();
        dots.forEach((dot, i) => { dot.title = labels[i]; });
        if (feed) {
            feed.chart.data.datasets.forEach((ds, i) => { ds.label = labels[i]; });
            feed.chart.update('none');
        }
    }

    /** ハードウェア版（'INSL1.0' | 'INSL1.1'）を切り替え、配置・写真・呼び名を差し替える */
    function setRevision(nextRev) {
        const value = nextRev || DEFAULT_INSOLE_REVISION;
        if (value === rev) return false;
        rev = value;
        clearPressure(false);
        layout = U.sensorLayoutImageFor(rev);
        // 写真は CSS で切り替える（data-rev="INSL1.0" のときだけ旧写真）
        mapEl.dataset.rev = rev;
        layoutDots();
        applyLabels();
        return true;
    }

    function setFoot(side, force) {
        if (!force && side === foot) return;
        foot = side;
        mapEl.classList.toggle('is-left', side === 'L');
        mapEl.classList.toggle('is-right', side === 'R');
        layoutDots();
    }

    function clearPressure(updateChart = true) {
        latest = null;
        maxSeen = 1500;
        copEl.style.display = 'none';
        dots.forEach(dot => { dot.style.backgroundColor = ''; });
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
            const p = position(i);
            total += v;
            cx += p.x * v;
            cy += p.y * v;
        });

        // CoP は一定以上の荷重があるときだけ表示
        if (total > maxSeen * 0.2) {
            copEl.style.display = 'block';
            copEl.style.left = `${(cx / total) * 100}%`;
            copEl.style.top = `${(cy / total) * 100}%`;
        } else {
            copEl.style.display = 'none';
        }
    }

    return { init, setFoot, setRevision, push, render, clearPressure };
}

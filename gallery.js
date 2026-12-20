import { matchesSearch } from './play/search.js';
import { esc, pick, initialLanguage, language, bindFeedback, readJSON, isPublic, verification, levels, wearLabel, withoutDevice, deviceLabel, imageMarkup, track, countBucket, inputCheck } from './play/shared.js';

  const categoryLabels = {
    ja: {
      'getting-started': 'はじめる',
      'sensor-basics': 'センサー基礎',
      'gait-analysis': '歩容解析',
      'recording-analysis': '記録・解析',
      'virtual-sports': 'バーチャルスポーツ',
      'playable-app': '遊べるアプリ',
      'creative-coding': '音・映像の表現',
      'research-integration': '研究・連携',
      'workshop-archive': 'ワークショップ',
      'developer-tool': '開発ツール',
      'internal-test': '内部テスト'
    },
    en: {
      'getting-started': 'Getting Started',
      'sensor-basics': 'Sensor Basics',
      'gait-analysis': 'Gait Analysis',
      'recording-analysis': 'Recording and Analysis',
      'virtual-sports': 'Virtual Sports',
      'playable-app': 'Playable Apps',
      'creative-coding': 'Creative Coding',
      'research-integration': 'Research and Integrations',
      'workshop-archive': 'Workshops',
      'developer-tool': 'Developer Tools',
      'internal-test': 'Internal Tests'
    }
  };

  const categoryOrder = [
    'getting-started',
    'sensor-basics',
    'gait-analysis',
    'recording-analysis',
    'virtual-sports',
    'playable-app',
    'creative-coding',
    'research-integration',
    'developer-tool',
    'workshop-archive',
    'internal-test'
  ];

  const difficultyLabels = {
    ja: {
      beginner: '初級',
      intermediate: '中級',
      advanced: '上級'
    },
    en: {
      beginner: 'Beginner',
      intermediate: 'Intermediate',
      advanced: 'Advanced'
    }
  };

  const entryTextJa = {
    light: {
      title: 'LEDを制御する',
      value: 'ORPHE COREに接続し、LED制御を試す最初のExampleです。'
    },
    'coretoolkit-starter': {
      title: 'CoreToolkit Starter',
      value: 'CoreToolkit（orphe-core-insole-toolkit.js）で接続UIとセンサーモニターをすばやく立ち上げます。'
    },
    visualize: {
      title: 'センサー値の可視化',
      value: 'SENSOR_VALUESをシンプルな画面で可視化します。'
    },
    'foot-angle': {
      title: 'Foot Angle Visualizer',
      value: 'Gait Analysisから得られる足角度を可視化します。'
    },
    pronation: {
      title: 'Pronation Visualizer',
      value: 'プロネーションや接地に関わる歩行データを可視化します。'
    },
    airwalker: {
      title: 'Air Walker',
      value: '歩数や動き、アクティビティをダッシュボードで表示します。'
    },
    pose: {
      title: 'Pose + ORPHE CORE',
      value: 'MediaPipe PoseとORPHE COREのデータを組み合わせます。'
    },
    oh1: {
      title: 'OH1 Heart Rate',
      value: '外部BLE心拍センサーとORPHE COREを連携します。'
    },
    'sensor-calibration': {
      title: 'Sensor Calibration',
      value: 'キャリブレーション用にセンサーデータを記録・確認します。'
    },
    'gesture-demo': {
      title: 'Gesture Demo',
      value: 'ORPHE COREのデータからジェスチャー検出を試す起点です。'
    },
    'game-hurdle': {
      title: '110m ハードル走',
      value: 'Gait Analysisと足の動きで走る、Virtual Sportsの代表Exampleです。'
    },
    'connection-hub': {
      title: '接続ハブ',
      value: 'ORPHE COREを1回つなげば、ゲームを切り替えてもつなぎ直さずに遊べます。ゲームはハブの中で開き、ハブの接続を共有します。展示・体験会向け。'
    },
    'game-super-hurdle': {
      title: 'SUPER VIRTUAL HURDLE',
      value: '110mハードル走のスタジアム版です。3Dの夜のスタジアム、2人対戦、ORPHE INSOLE対応、ゴール後の分析つき。110mハードル走より動作が重めです。'
    },
    'game-super-start': {
      title: 'SUPER VIRTUAL START',
      value: '号砲リアクションです。ORPHE COREを1個手に持ち、「SET」で止まって号砲の瞬間に動かします。0.100秒より速い反応はフライングです。'
    },
    'game-super-relay': {
      title: 'SUPER VIRTUAL RELAY',
      value: 'バーチャル 4×100m リレーです。ORPHE CORE 1個をバトンにして、走る区間は全力で振り、ゾーンでは止めて次の人へ渡します。1〜4人で遊べます。'
    },
    'game-super-adventure': {
      title: 'SUPER VIRTUAL ADVENTURE',
      value: '横スクロールのアクションを自分の目線で走るゲームです。足ぶみで走り、つま先を上げてジャンプ。足ぶみを続けるほど速くなり、広い穴はダッシュで、小さな足場は減速して越えます。ミスするとスタートにもどります（やさしいモードあり）。ORPHE INSOLE対応。'
    },
    'game-super-jump': {
      title: 'SUPER VIRTUAL JUMP',
      value: '走り幅跳びと三段跳びです。足ぶみで助走し、踏み切り板の前でその場で本当にジャンプ。測った高さがそのまま飛距離になります。三段跳びは接地に合わせて3回跳びます。3回の試技で7人のライバルと順位を争います。ORPHE INSOLE対応。'
    },
    'motion-basics': {
      title: 'はじめてのモーションセンサ',
      value: 'モーションセンサを初めて触る人のための入門です。ORPHE COREを手で動かしながら、「加速度とは？ 角速度とは？」を14のレッスンでたしかめます。実機がなくてもデモで動きます。'
    },
    'game-super-boxing': {
      title: 'SUPER VIRTUAL BOXING',
      value: '一人称の3Dボクシングです。ORPHE COREを両手に1個ずつ握り、本当にパンチします。速さと角度を測るので、斜めに振り上げたフックはその角度のまま飛びます。相手のガードを見て空いた所を打ち、両手を止めてガード、体を倒してスリップ。対戦相手は3人。キーボードでも遊べます。防御の判定は実機で調整中のベータ版です。'
    },
    'game-super-skateboard': {
      title: 'SUPER VIRTUAL SKATEBOARD',
      value: '夕暮れの商店街の坂を下る3Dスケートボードです。ORPHE COREを両足の甲につけ、後ろ足の足踏みでプッシュ、両足ジャンプでオーリー、空中で体をひねって180・360、片足を振ってフリップ。つま先・かかとへの体重で曲がり、レールの上でバランスを取ります。技をつないでコンボを伸ばし、最後にS〜Dの評価が出ます。キーボードでも遊べます。'
    },
    'game-super-snowboard': {
      title: 'SUPER VIRTUAL SNOWBOARD',
      value: '晴れた雪山を滑り降りる3Dスノーボードです。ORPHE COREを両足の甲につけ、つま先・かかとへの体重移動でカービングして旗門を通り、両足ジャンプでキッカーから飛び、ひねってスピン、空中で踏んでグラブ。旗門を続けて通るほど得点が伸び、最後にS〜Dの評価が出ます。キーボードでも遊べます。'
    },
    'game-sprint-100m-vs': {
      title: '100m走 VS',
      value: '2台のORPHE COREで対戦するバーチャル短距離走です。'
    },
    'game-hurdle-400m-vs': {
      title: '400mハードル走 VS',
      value: '2台のORPHE COREで走りとジャンプを競う対戦Exampleです。'
    },
    'move-your-feet': {
      title: '足パタパタゲーム',
      value: '足を動かして遊ぶエクササイズ系ゲームです。'
    },
    'game-pingpong': {
      title: 'ピンポンゲーム',
      value: '2人で遊べるシンプルな対戦ゲームです。'
    },
    'game-super-pingpong': {
      title: 'スーパーピンポン',
      value: '足首の曲げ伸ばしや太もも上げで遊ぶ3Dの温泉卓球。キャラクターを選べて、試合後に動きの分析レポートが出ます。'
    },
    'drum-test': {
      title: 'ドラムゲーム',
      value: '身体の動きで音を鳴らすサウンドExampleです。'
    },
    'orphe-piano': {
      title: 'Orphe Piano',
      value: 'ORPHE COREの動き、StepSUM、PD由来の音階テーブルで元作品のピアノサンプルを鳴らすWeb版移植です。'
    },
    'game-boxing': {
      title: 'ボクシングゲーム',
      value: 'パンチ動作を使うアクションゲームです。'
    },
    'game-ddr': {
      title: 'ステップビート',
      value: '音楽と足の動きを組み合わせたリズムゲームです。'
    },
    'game-mario': {
      title: '2Dアクションゲーム',
      value: '足の動きでキャラクターを操作するアクションゲームです。'
    },
    'game-pk': {
      title: 'PKゲーム',
      value: 'キック動作を使ったゲームExampleです。'
    },
    'game-shooting': {
      title: 'シューティングゲーム',
      value: '身体動作を入力に使うシューティングゲームです。'
    },
    'game-shooting2': {
      title: '3Dシューティングゲーム',
      value: '3D表現と身体動作を組み合わせたゲームExampleです。'
    },
    'workshop-07': {
      title: 'Fourier / DFT Workshop',
      value: 'YouTubeのORPHE CORE WSで扱ったDFT/FFT教材です。'
    },
    'starter-light': {
      title: 'LED Starter',
      value: 'LED制御からORPHE COREの接続を試します。'
    },
    'starter-accelerometer': {
      title: 'Accelerometer Starter',
      value: '加速度データを取得する最小構成です。'
    },
    'starter-gyro': {
      title: 'Gyro Starter',
      value: '角速度データを取得する最小構成です。'
    },
    'starter-quaternion': {
      title: 'Quaternion Starter',
      value: '姿勢推定に使うクォータニオンを取得します。'
    },
    'starter-euler': {
      title: 'Euler Starter',
      value: 'ロール・ピッチ・ヨーの姿勢角を取得します。'
    },
    'starter-steps': {
      title: 'Steps Starter',
      value: '歩数などのGait Analysisデータを取得します。'
    },
    'starter-stride': {
      title: 'Stride Starter',
      value: 'ストライド関連のGait Analysisデータを確認します。'
    },
    'starter-pronation': {
      title: 'Pronation Starter',
      value: 'プロネーション関連のGait Analysisデータを確認します。'
    },
    'starter-analysis-and-sensor-values': {
      title: 'Step Analysis + Sensor Values Starter',
      value: 'STEP_ANALYSISとSENSOR_VALUESを同時に扱う起点です。'
    },
    'guide-p5': {
      title: 'p5.jsではじめる',
      value: 'p5.jsでORPHE COREを使う流れを確認します。'
    },
    'guide-vscode': {
      title: 'VSCodeではじめる',
      value: 'VSCodeとローカルサーバでExampleを動かす手順です。'
    },
    'guide-led': {
      title: 'LED制御ガイド',
      value: 'LEDの制御を通して接続と基本操作を学びます。'
    },
    'guide-coretoolkit': {
      title: 'CoreToolkit.jsガイド',
      value: 'CoreToolkit.jsで接続UIと設定UIを使う手順です。'
    },
    'guide-electron': {
      title: 'Electronガイド',
      value: 'Electronでデスクトップアプリ化する入口です。'
    },
    'ws-tmu2025': {
      title: 'TMU 2025 授業成果ギャラリー',
      value: '東京都立大学での授業・ワークショップ成果を参照できます。'
    },
    'app-orphe-terminal': {
      title: 'ORPHE TERMINAL',
      value: 'ORPHE COREのデータを扱う開発用ツールです。'
    }
  };

  // ORPHE INSOLE とマージ済み example の日本語表記
  Object.assign(entryTextJa, {
      "showcase": {
          "title": "Showcase",
          "value": "製品仕様・6ch圧力ヒートマップ・IMUチャート・クォータニオン3D・CSV記録・コード例を1ページで。実機なしでもデモ再生で動きます。"
      },
      "exhibition": {
          "title": "展示用一覧ページ",
          "value": "16:9のディスプレイで、圧力マップ・全体圧力ゲージ・IMU・姿勢3D・Step Analysisを1画面に表示します。未接続の間はデモデータで動きます。"
      },
      "calibrated-pressure": {
          "title": "校正済み圧力",
          "value": "接続時に各INSOLEから取得した校正値で、6chの圧力を荷重[N]に換算してグラフ表示する最小サンプルです。"
      },
      "step-analysis": {
          "title": "Step Analysis + RAW Data",
          "value": "左右の歩容解析結果を1歩ごとに可視化し、直近10歩の推移とRealtime Rawセンサーグラフを同時に確認できます。"
      },
      "gait-report": {
          "title": "歩行レポート",
          "value": "左右20歩を計測し、平均±SD・左右差・ばらつき・接地の内訳をまとめた歩行レポートを1歩ごとにライブ生成します。"
      },
      "fifo-guide": {
          "title": "FIFOガイド",
          "value": "FIFOの入口。Realtimeとの違い、端末内バッファが約30秒である理由、serialの連続性と欠損の読み方を確認できます。"
      },
      "fifo-vs-realtime": {
          "title": "FIFO vs Realtime",
          "value": "通常(push)とFIFO(pull)を実測比較します。欠損率・シリアル連続性マップ・droppedCountを確認できます。"
      },
      "lab-recorder": {
          "title": "Lab Recorder",
          "value": "研究室向けのFIFO収録機（実験的）。同期マーカー・インパルス候補・試行メタデータ・来歴列・欠損レポートを出力します。"
      },
      "insole-core-combo": {
          "title": "INSOLE + CORE 同時収録",
          "value": "INSOLE 2台とCORE 1台を同時接続し、同期したCSVを収録する研究用ツールです。"
      },
      "balance-sway": {
          "title": "重心動揺",
          "value": "圧力中心の軌跡・揺れ指標・左右荷重比をデモストリーム付きで可視化します。医療機器ではありません。"
      },
      "balance-tuner": {
          "title": "Balance Tuner",
          "value": "推定荷重中心と左右バランスを、音程・パン・協和・不協和へ変換します。"
      },
      "hula-motion-sonifier": {
          "title": "Hula Motion Sonifier",
          "value": "圧力とIMUの複合信号からフラのステップを検出し、状態遷移を音に変換します。"
      },
      "music-shoe": {
          "title": "Music Shoe",
          "value": "インソールを手に持って演奏するジェスチャ楽器。ループ録音とジェスチャ収録LAB付き。マウス/キーボードでも試奏できます。"
      },
      "device-test": {
          "title": "実機テスト",
          "value": "リリース前の実機チェックリスト。通知中のread/write、モード切替、自動判定を行います。"
      },
      "quaternion-validation": {
          "title": "クォータニオン検証",
          "value": "クォータニオンの長時間実機検証。norm・yawドリフト・欠損率をCSVと数値レポートで確認します。"
      },
      "data-modes": {
          "title": "Data Mode Inspector",
          "value": "データモードごとのprofile遷移と計測APIを検証するエンジニアリング用ツールです。"
      },
      "terminal": {
          "title": "ターミナル",
          "value": "ORPHE CORE / INSOLEのデバイス情報表示、BLE characteristicのread/write、生の通知バイトの監視ができます。"
      },
      "visualize": {
          "title": "VISUALIZE",
          "value": "最大2台のセンサー値をChart.jsで時系列表示。スロットごとにCORE/INSOLEを選べ、INSOLEでは6ch圧力も表示します。"
      },
      "sensor-dashboard": {
          "title": "センサーダッシュボード",
          "value": "2台のセンサー値・靴の3D表示・左右割当を確認できます。COREは歩容解析、INSOLEは圧力も表示します。"
      },
      "udon": {
          "title": "うどんふみふみゲーム",
          "value": "足踏みでうどんをこねて、のばして、きるゲームです。感度を選べるので、やさしい足踏みでも少しずつ進みます。ふみかたで12種類のうどんができあがり、リズムや左右バランスをレーダーチャートでふり返れます。ORPHE INSOLE でも遊べます。"
      },
      "game-hurdle-vs": {
          "title": "110mハードル 2人対戦",
          "value": "ORPHE COREで足踏みして2人で競うハードル走です。"
      },
      "game-hurdle-vs-advance": {
          "title": "110mハードル 2人対戦（発展版）",
          "value": "ORPHE COREで足踏みして2人で競うハードル走です。"
      },
      "game-hurdle-2d-vs": {
          "title": "2Dハードル 2人対戦",
          "value": "ORPHE COREで足踏みして2人で競うハードル走です。"
      }
  });


// Keep technical detail in each example; the gallery explains the first action.
Object.assign(entryTextJa, {
  'coretoolkit-starter': {title:'接続とデータの最初の一歩',value:'接続ボタンを使って、2 台のセンサーから届く値を見ます。'},
  'foot-angle': {title:'足の角度を見る',value:'歩容解析から得られる、足が地面に着くときの角度を表示します。'},
  pronation: {title:'足の傾きを見る',value:'接地するときの足の内外への傾きなど、歩容のデータを見ます。'},
  'gesture-demo': {title:'動きの見分け方を試す',value:'センサーの値を使って、動作を見分ける仕組みを試します。'},
  'sensor-calibration': {title:'センサーの調整用に記録する',value:'動きのデータを記録し、センサーの調整に使う値を確認します。'},
  showcase: {title:'INSOLE を体験する',value:'足うらの圧力・動き・姿勢を見ます。デバイスがなくても、デモの再生で試せます。'},
  exhibition: {title:'展示用ダッシュボード',value:'足うらの圧力・姿勢・歩容を 1 画面で見ます。未接続の間はデモデータを表示します。'},
  'calibrated-pressure': {title:'足うらの荷重を見る',value:'6 か所の圧力センサーの値を、力の単位 N（ニュートン）に換算して表示します。'},
  'step-analysis': {title:'1 歩ごとの歩容を見る',value:'左右の歩容解析の結果と、直近 10 歩の推移を見ます。センサーの値も同時に表示します。'},
  'gait-report': {title:'歩行レポート',value:'左右 20 歩を計測し、平均・左右差・ばらつき・接地の内訳をまとめます。'},
  'fifo-guide': {title:'まとめて受信する FIFO の入門',value:'デバイスにためたデータを取り出す FIFO 方式と、随時受信する方式の違いを見ます。'},
  'fifo-vs-realtime': {title:'2 つの受信方式を比べる',value:'随時受信する方式と、ためてから取り出す FIFO 方式で、データの欠け方を比べます。'},
  'lab-recorder': {title:'研究用レコーダー',value:'データをまとめて取り出す FIFO 方式で記録します。同期マーカーや欠損レポートを使える、実験的なツールです。'},
  'insole-core-combo': {title:'INSOLE + CORE 同時記録',value:'INSOLE 2 台と CORE 1 台のデータを、表計算で扱える CSV ファイルに記録します。'},
  'balance-sway': {title:'足うらのバランスを見る',value:'圧力の中心の軌跡や左右の荷重比を見ます。デモも試せます。医療機器ではありません。'},
  'balance-tuner': {title:'バランスを音にする',value:'足うらの圧力から見た左右バランスを、音の高さや響きに変えます。'},
  'hula-motion-sonifier': {title:'フラのステップを音にする',value:'足うらの圧力と動きからフラのステップを検出し、変化を音にします。'},
  'music-shoe': {title:'INSOLE を楽器にする',value:'インソールを手に持ち、動かして演奏します。マウスやキーボードでも試せます。'},
  terminal: {title:'デバイスの情報を見る',value:'デバイスの情報や、通信で届く値を見ます。設定の読み書きも試せます。'},
  visualize: {title:'センサーの値をグラフにする',value:'最大 2 台の動きや姿勢を、時間に沿ったグラフで見ます。INSOLE の圧力も表示できます。'},
  'sensor-dashboard': {title:'センサーダッシュボード',value:'2 台の値・靴の立体表示・左右の割り当てを見ます。CORE の歩容解析や INSOLE の圧力も確認できます。'}
});

const $ = selector => document.querySelector(selector);
let lang = initialLanguage();
let entries = [];
let extra = {};
let failed = false;
// Each of these READMEs explicitly documents a sensor-free demo or keyboard preview.
const demoEntries = new Set(['showcase','exhibition','balance-sway','motion-basics','music-shoe']);
const state = {device:'',category:'',difficulty:'',q:''};
const devices = [['','すべて','All'],['core-1','CORE 1 個','1 CORE'],['core-2','CORE 2 個','2 COREs'],['insole','INSOLE','INSOLE'],['none','デバイスなし','No device']];
const title = e => pick(extra[e.id]?.title,lang) || (lang === 'ja' ? entryTextJa[e.id]?.title : '') || e.title;
const description = e => pick(extra[e.id]?.summary,lang) || (lang === 'ja' ? entryTextJa[e.id]?.value : '') || e.value || '';
const category = e => e.category || 'research-integration';

function readFilters() {
  const p = new URLSearchParams(location.search);
  for (const key of Object.keys(state)) state[key] = p.get(key) || '';
  if (![...devices.map(d=>d[0]),'core','both'].includes(state.device)) state.device = '';
  if (!['','beginner','intermediate','advanced'].includes(state.difficulty)) state.difficulty = '';
  if (state.category && !entries.some(e=>category(e)===state.category)) state.category='';
  $('#searchFilter').value = state.q;
}
function updateURL(push = true) {
  const url = new URL(location.href);
  for (const [key,value] of Object.entries({...state,lang})) value ? url.searchParams.set(key,value) : url.searchParams.delete(key);
  if (url.href !== location.href) history[push?'pushState':'replaceState'](null,'',url);
}
function deviceMatches(e) {
  const m = extra[e.id];
  if (state.device === 'none') return withoutDevice(m) || demoEntries.has(e.id);
  if (state.device === 'core-1' || state.device === 'core-2') {
    if (!['core','both'].includes(e.device)) return false;
    if(m?.requirements?.core?.min===null)return state.device==='core-2';
    return (m?.requirements?.core?.min || e.device_count || e.devices || 1) <= (state.device === 'core-1' ? 1 : 2);
  }
  return !state.device || e.device === state.device || e.device === 'both';
}
function matches(e) {
  if (!deviceMatches(e) || (state.category && category(e)!==state.category) || (state.difficulty && e.difficulty!==state.difficulty)) return false;
  const m=extra[e.id];
  const multiplayer=m?.players&&m.players!=='unknown'&&m.players!=='1'?'ふたり 2人 二人 two players multiplayer':'';
  const fields=[e.title,e.value,e.id,entryTextJa[e.id]?.title,entryTextJa[e.id]?.value,m?.title?.ja,m?.title?.en,m?.summary?.ja,m?.summary?.en,m?.controls?.ja,m?.controls?.en,categoryLabels.ja[category(e)],categoryLabels.en[category(e)],multiplayer,...(m?.searchTerms||[]),...(e.topics||[]),...(e.data||[]),...(e.audience||[])];
  return matchesSearch(e, state.q, fields);
}
function link(e) {
  const url = new URL(e.links?.demo || e.path, location.href);
  url.searchParams.set('lang',lang);
  if (state.device === 'insole' && extra[e.id]?.requirements?.insole) url.searchParams.set('device','insole');
  return url.href;
}
function card(e) {
  const meta = extra[e.id];
  return `<a class="card" href="${esc(link(e))}" data-id="${esc(e.id)}">
    <div class="thumb">${imageMarkup(e,meta)}</div>
    <div class="card-body"><h3>${esc(title(e))}</h3><p>${esc(description(e))}</p>
      <div class="meta"><span class="device">${esc(deviceLabel(e,meta,lang))}</span>
        <span>${esc(levels[lang][e.difficulty] || e.difficulty)}</span><span>${esc(meta?.wear ? wearLabel(meta.wear,lang) : lang==='ja'?'装着は各ページで確認':'See page for mounting')}</span>
        ${demoEntries.has(e.id)?`<span class="check input-check">${lang==='ja'?'センサーなしのデモあり（README 記載）':'Sensor-free preview documented in README'}</span>`:withoutDevice(meta)?`<span class="check input-check">${esc(inputCheck(meta,lang))}</span>`:''}<span class="check">${esc(meta?.verificationNote?pick(meta.verificationNote,lang):verification(e,lang))}</span>${e.status!=='public'?`<span>${lang==='ja'?'公開候補・試作':'Candidate / prototype'}</span>`:''}
      </div>
    </div></a>`;
}
function renderFilters() {
  $('#deviceFilter').innerHTML = devices.map(([value,ja,en])=>`<button type="button" data-value="${value}" aria-pressed="${state.device===value || (value==='core-2' && state.device==='core')}">${esc(lang==='ja'?ja:en)}</button>`).join('');
  $('#difficultyFilter').innerHTML = ['','beginner','intermediate','advanced'].map(value=>`<button type="button" data-value="${value}" aria-pressed="${state.difficulty===value}">${esc(value?levels[lang][value]:lang==='ja'?'すべて':'All')}</button>`).join('');
  const cats=[...new Set(entries.map(category))].sort((a,b)=>categoryOrder.indexOf(a)-categoryOrder.indexOf(b));
  $('#categoryFilter').innerHTML = `<option value="">${lang==='ja'?'すべてのカテゴリー':'All categories'}</option>`+cats.map(c=>`<option value="${esc(c)}">${esc(categoryLabels[lang][c]||c)}</option>`).join('');
  $('#categoryFilter').value=state.category;
}
function render() {
  language(lang);
  $('#sdkLink').href = `https://orphe-oss.github.io/ORPHE-CORE-INSOLE.js/${lang === 'en' ? 'en/' : ''}`;
  document.title = lang==='ja'?'サンプルを探す | ORPHE Examples':'Explore examples | ORPHE';
  $('#pageTitle').textContent = lang==='ja'?'サンプルを探す。':'Find your next example.';
  $('#pageLead').textContent=lang==='ja'?'ORPHE CORE・ORPHE INSOLE で動くサンプル集です。ゲーム、音、センサーの可視化から、つくりたいものを見つけてください。':'Explore examples for ORPHE CORE and ORPHE INSOLE. Find your next idea in games, sound and sensor visualisations.';
  $('#searchFilter').placeholder=lang==='ja'?'フォルダ名・タイトル・説明':'Folder, title or description';
  renderFilters();
  const picks=['udon','game-super-start','game-super-hurdle'].map(id=>entries.find(e=>e.id===id)).filter(Boolean);
  $('#playPicks').innerHTML=picks.map((e,i)=>`<a class="pick" href="${esc(link(e))}" data-id="${esc(e.id)}">${imageMarkup(e,extra[e.id])}<span><span class="eyebrow">0${i+1} / ${['STEP','REACT','RACE'][i]}</span><strong>${esc(title(e))} ↗</strong><small>${esc(deviceLabel(e,extra[e.id],lang))}</small></span></a>`).join('');
  if (failed) { renderError(); return; }
  const filtered=entries.filter(matches);
  const all = new URLSearchParams(location.search).get('all')==='1';
  $('#stats').textContent=(lang==='ja'?`${entries.length} 件中 ${filtered.length} 件を表示`:`${filtered.length} of ${entries.length} examples`)+(all?(lang==='ja'?' · 内部向けも表示中':' · Including internal tools'):'');
  const groups = new Map();
  filtered.forEach(e=>{const c=category(e);if(!groups.has(c))groups.set(c,[]);groups.get(c).push(e);});
  $('#gallery').innerHTML=filtered.length?[...groups].sort(([a],[b])=>categoryOrder.indexOf(a)-categoryOrder.indexOf(b)).map(([c,es])=>`<section class="category"><h2>${esc(categoryLabels[lang][c]||c)} <small>${es.length}</small></h2><div class="grid">${es.map(card).join('')}</div></section>`).join(''):`<div class="empty"><h2>${lang==='ja'?'見つかりません。':'No examples match yet.'}</h2><p class="muted">${state.q ? (lang==='ja'?'検索語：':'Search: ') + esc(state.q) : (lang==='ja'?'現在の絞り込みに一致しません。':'No matches for the current filters.')}</p><p>${lang==='ja'?'キーワードを短くするか、絞り込みをリセットしてください。':'Try a shorter search or reset the filters.'}</p><button data-reset type="button">${lang==='ja'?'絞り込みをリセット':'Reset filters'}</button></div>`;
  $('#gallery').setAttribute('aria-busy','false');
}

function reset() { clearTimeout(searchTimer);  Object.keys(state).forEach(k=>state[k]=''); $('#searchFilter').value=''; updateURL(); render();track('gallery-filter',{filter:'reset',count:countBucket(entries.filter(matches).length)}); $('#searchFilter').focus(); }
function renderError() {
  $('#stats').textContent=lang==='ja'?'一覧を読み込めませんでした。':'The collection could not be loaded.';
  $('#gallery').setAttribute('aria-busy','false');
  $('#gallery').innerHTML=`<div class="error" role="alert"><h2>${lang==='ja'?'接続を確認して、もう一度。':'Check your connection and try again.'}</h2><p>${lang==='ja'?'ページのデータを取得できませんでした。':'The page data could not be retrieved.'}</p><button type="button" data-retry>${lang==='ja'?'再読み込み':'Try again'}</button></div>`;
}
async function load() {
  $('#gallery').setAttribute('aria-busy','true');
  try {
    const [catalog,playlist]=await Promise.all([readJSON('catalog.json'),readJSON('play/playlist.json')]);
    extra={...(playlist.entries||{})};
    // The hub exposes two slots, but its one-CORE games only require slot 01.
    extra['connection-hub']={requirements:{core:{min:1,max:2}},summary:{ja:'CORE 1〜2 個を接続し、対応する 6 ゲームを切り替えます。必要な数はゲームごとに異なります。接続を共有する展示用の入口です。',en:'Connect 1–2 COREs and switch between six supported games. Required sensors depend on the game. An event hub for sharing connections.'}};
    const all=new URLSearchParams(location.search).get('all')==='1';
    entries=catalog.entries.filter(e=>all||isPublic(e)).sort((a,b)=>(a.sort_order??10000)-(b.sort_order??10000));
    failed=false; readFilters(); render();
  } catch { failed=true; render(); }
}
$('#filters').addEventListener('submit',e=>e.preventDefault());
for (const [id,key] of [['deviceFilter','device'],['difficultyFilter','difficulty']]) {
  $('#'+id).addEventListener('click',e=>{const b=e.target.closest('button[data-value]');if(!b)return;clearTimeout(searchTimer);state[key]=b.dataset.value;updateURL();render();track('gallery-filter',{filter:key,value:state[key]||'all',count:countBucket(entries.filter(matches).length)});$('#'+id).querySelector(`[data-value="${state[key]}"]`)?.focus();});
}
$('#categoryFilter').addEventListener('change',e=>{clearTimeout(searchTimer);state.category=e.target.value;updateURL();render();track('gallery-filter',{filter:'category',value:state.category||'all',count:countBucket(entries.filter(matches).length)});});
let searchTimer;
$('#searchFilter').addEventListener('input',e=>{
  state.q=e.target.value;clearTimeout(searchTimer);
  searchTimer=setTimeout(()=>{updateURL();render();track('gallery-search',{count:countBucket(entries.filter(matches).length)});},300);
});
$('#resetFilters').addEventListener('click',reset);
$('#gallery').addEventListener('click',e=>{if(e.target.closest('[data-reset]'))reset();if(e.target.closest('[data-retry]'))load();});
$('#languageToggle').addEventListener('click',()=>{lang=lang==='ja'?'en':'ja';updateURL();render();track('gallery-language',{lang});});
window.addEventListener('popstate',()=>{clearTimeout(searchTimer);lang=initialLanguage();readFilters();render();});
document.addEventListener('click',event=>{const a=event.target.closest('a[data-id]');if(a)track('gallery-open',{id:a.dataset.id,source:a.classList.contains('pick')?'pick':'catalogue'});});
bindFeedback(()=>lang);
language(lang);
load();

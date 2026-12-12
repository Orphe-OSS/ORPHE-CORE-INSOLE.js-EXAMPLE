// Keep imported URLs and copied snippets within the descriptor's declared schema.
export function defaults(descriptor) {
  return Object.fromEntries((descriptor.options || []).map(o => [o.key, o.default]));
}
export function coerce(option, value) {
  if (option.type === 'boolean') return value === true || value === 'true';
  if (option.type === 'range' || option.type === 'seed') {
    let n = Number(value);
    if (!Number.isFinite(n)) return option.default;
    if (option.type === 'seed') return Math.trunc(n) >>> 0;
    n = Math.max(option.min, Math.min(option.max, n));
    if (option.step > 0) n = option.min + Math.round((n - option.min) / option.step) * option.step;
    return Math.max(option.min, Math.min(option.max, Number(n.toFixed(8))));
  }
  if (option.type === 'select') return option.choices.includes(value) ? value : option.default;
  if (option.type === 'color') return /^#[\da-f]{6}$/i.test(value) ? value : option.default;
  return String(value ?? '').slice(0, option.maxLength || 64);
}
export function normalizeOptions(descriptor, input = {}) {
  return Object.fromEntries((descriptor.options || []).map(o => [o.key,
    Object.hasOwn(input, o.key) ? coerce(o, input[o.key]) : o.default]));
}
export function optionsFromURL(descriptor, params) {
  const input = {};
  for (const o of descriptor.options || []) if (params.has(`opt.${o.key}`)) input[o.key] = params.get(`opt.${o.key}`);
  return normalizeOptions(descriptor, input);
}

const japaneseChoices = {
  auto:'自動', distant:'遠景向け', sprinter:'短距離型', distance:'長距離型', jumper:'跳躍型', thrower:'投てき型', swimmer:'水泳型', gymnast:'体操型', fighter:'格闘型', court:'球技型', female:'女性的', male:'男性的', mixed:'混ぜる', crop:'セパレート', throwing:'投てき', swim:'水泳', buzz:'丸刈り', fade:'フェード', ponytail:'ポニーテール', afro:'アフロ', highJump:'走り高跳び',
  slim: '細身', standard: '標準', power: '力強い体格', short: '短髪', swept: '流した髪', bob: 'ボブ', long: '長髪', tied: 'まとめ髪', braids: '編み込み', curly: '巻き髪', shaved: '短く刈る', cap: '帽子', none: 'なし', simple: 'シンプル', detailed: '細かく描く', neutral: '自然', focus: '集中', smile: '笑顔', effort: '力を込める', track: '陸上', team: 'チーム競技', boxing: 'ボクシング', training: '練習', futuristic: '未来風', standing: '立つ', seated: '座る', cheering: '応援', wave: '手を振る', referee: '審判', starter: 'スターター', coach: 'コーチ', wireframe: '線で表示', solid: '面で表示', straight100: '100 m直線', curve: 'カーブ', oval: '周回トラック', day: '昼', sunset: '夕方', night: '夜', small: '小', medium: '中', large: '大', red: '赤', blue: '青', mint: 'ミント', ring: 'リング', lane: 'レーン', court: '球技コート', orphe: 'ORPHE', ultraviolet: '紫', monochrome: '白黒', stars: '星空', skyline: '街の輪郭', all: 'すべて', basketball: 'バスケットボール', volleyball: 'バレーボール', badminton: 'バドミントン', morning: '朝', evening: '夕方', city: '街', park: '公園', seaside: '海辺', clear: '晴れ', rain: '雨', snow: '雪', left: '左', right: '右', warm: '暖色', confetti: '紙吹雪', sparks: '火花', dust: '砂ぼこり', impact: '衝撃', motes: '浮かぶ粒子', 'golden-hour': '夕日の空', dusk: '薄暮', aurora: 'オーロラ', 'city-glow': '街の明かり', idle: '待機', walk: '歩く', run: '走る', sprint: '全力で走る', jump: '跳ぶ', land: '着地', guard: '構える', jab: 'ジャブ', cross: 'ストレート', hook: 'フック', uppercut: 'アッパー', celebrate: '喜ぶ', victory: '勝利', defeat: '敗北', crouch: 'しゃがむ', kick: '蹴る', throw: '投げる', ready: '準備', start: 'スタート', hurdle: 'ハードルを越える', punch: 'パンチ', stretch: 'ストレッチ', waveFlag: '旗を振る', count: 'カウント', point: '指す', clap: '拍手', cheer: '応援'
};
export function choiceLabel(value, lang) {
  return lang === 'ja' && japaneseChoices[value] ? `${japaneseChoices[value]} / ${value}` : String(value);
}

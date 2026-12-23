import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesSearch, normalizeSearch } from '../../play/search.js';
const entry = { id: 'neutral-action', path: 'GAME-SHOOTING/', title: { ja: '2Dアクションゲーム', en: '2D Action Game' }, value: { ja: '足でジャンプします。', en: 'Jump using foot movement.' }, topics: ['play'] };
test('folder identifiers ignore case, hyphens, underscores, spaces and width', () => {
  for (const q of ['shooting','game shooting','GAME-SHOOTING','game_shooting','ＧＡＭＥ　ＳＨＯＯＴＩＮＧ','neutral_action']) assert.equal(matchesSearch(entry,q), true, q);
});
test('both titles and values are searchable regardless of UI language', () => {
  for (const q of ['2d action','2Dあくしょん','足で','foot movement']) assert.equal(matchesSearch(entry,q), true, q);
});
test('hiragana, katakana, half-width and combining dakuten are equivalent', () => {
  assert.equal(normalizeSearch('ｼﾞｬﾝﾌﾟ'), normalizeSearch('じゃんぷ'));
  assert.equal(normalizeSearch('ジャンプ'), normalizeSearch('ジャンプ'));
  for (const q of ['じゃんぷ','ｼﾞｬﾝﾌﾟ','ジャンプ']) assert.equal(matchesSearch(entry,q), true);
});
test('additional localized values and existing aliases are preserved', () => {
  assert.ok(matchesSearch({ title: 'Jump' }, 'ジャンプ'));
  assert.ok(matchesSearch({ id: 'test' }, 'ふたり', ['two players']));
  assert.ok(matchesSearch({ value: 'gait' }, '歩容'));
  assert.ok(matchesSearch(entry, 'dance', [{ en: 'dance', ja: '踊ります' }]));
});
test('empty, missing, punctuation and non-matches do not throw or create regexp matches', () => {
  assert.equal(matchesSearch({}, ''), true);
  for (const q of ['unfindable', '<script>', '.*', '[']) assert.equal(matchesSearch(entry,q), false);
  assert.equal(matchesSearch({ id: 'game', title: 'shooting' }, 'gameshooting'), false);
});

test('acronyms do not match word tails', () => {
  assert.equal(matchesSearch({ value: 'controlled by movement' }, 'LED'), false);
  assert.equal(matchesSearch({ value: 'Control the LED' }, 'LED'), true);
});

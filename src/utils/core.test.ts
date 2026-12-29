import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, groupFamilies, getFamilyVariants } from '../data/catalog';
import { parseBody, rowsOf } from '../data/parse';
import { endingStart, RHYTHMS, rhythmOf, rhythmRows, voiceFile } from '../data/rhythm';
import { audioEngine } from './audioEngine';
import { parseRoute } from './route';
import { cuesIn, playRange, RhythmPlayer } from './rhythmPlayer';
import { filterFamilyGroups } from './search';
import { loadPrefs, savePrefs } from './storage';
import {
  applyOshiName,
  buildGapIndices,
  buildOrderWindow,
  buildQuizQuestions,
  extractPhraseChunks,
  formatChantPlainText,
  hasOshiSlot,
  maskToken,
} from './practiceLogic';

test('catalog loads every MIX cleanly with valid sequences and readings', () => {
  assert.ok(CATALOG.length >= 180, `Expected at least 180 MIXes, got ${CATALOG.length}`);
  for (const mix of CATALOG) {
    assert.ok(mix.slug.length > 0);
    assert.equal(
      mix.sequence.length,
      mix.reading.length,
      `Reading length mismatch on ${mix.slug}`
    );
    assert.equal(
      mix.extension.length,
      mix.extReading.length,
      `Extension reading mismatch on ${mix.slug}`
    );
  }
  const tier1 = CATALOG.filter((m) => m.tier === 1).map((m) => m.slug);
  assert.deepEqual(tier1, ['standard', 'japanese', 'ainu-zenkyou']);
});

test('parseBody handles initiator, claps, repeats, baisoku, and extensions', () => {
  const parsed = parseBody(`【発動】あー、よっしゃ行くぞ！
タイガー ファイヤー
ワ×3 (クラップ)
[ファイボ ワイパー]`);
  assert.equal(parsed.initiator, 'あー、よっしゃ行くぞ！');
  assert.deepEqual(parsed.sequence, ['タイガー', 'ファイヤー', 'ワ', 'ワ', 'ワ', '👏']);
  assert.deepEqual(parsed.extension, ['ファイボ', 'ワイパー']);
  assert.deepEqual(rowsOf(parsed.sequence.length, parsed.layout), [
    [
      [0, 1],
      [2, 3, 4, 5],
    ],
  ]);
});

test('family grouping consolidates variants cleanly', () => {
  const groups = groupFamilies(CATALOG);
  assert.ok(groups.length < CATALOG.length);
  const stdVariants = getFamilyVariants('standard');
  assert.equal(stdVariants.length, 4);
  assert.equal(stdVariants[0].slug, 'standard');
  assert.equal(stdVariants[1].slug, 'standard-10');
});

test('search matches romaji, katakana, hiragana, kanji, and extracts chant snippets', () => {
  const groups = groupFamilies(CATALOG);
  const hitChape = filterFamilyGroups(groups, 'chape', 'all');
  assert.ok(hitChape.some((h) => h.group.primary.slug === 'ainu-zenkyou'));

  const hitKanji = filterFamilyGroups(groups, '混沌', 'all');
  assert.ok(hitKanji.some((h) => h.group.primary.slug === 'world-chaos'));

  const hitHiragana = filterFamilyGroups(groups, 'たいがー', 'all');
  assert.ok(hitHiragana.some((h) => h.group.primary.slug === 'standard'));
  const stdHit = hitHiragana.find((h) => h.group.primary.slug === 'standard');
  assert.ok(stdHit?.matchedSnippet?.ro.toLowerCase().includes('tiger'));
});

test('memory fade masking and gap indices preserve claps and mask ~50% of tokens', () => {
  assert.equal(maskToken('Tiger', 'read'), 'Tiger');
  assert.equal(maskToken('Tiger', 'hints'), 'T····');
  assert.equal(maskToken('タイガー', 'hints'), 'タ···');
  assert.equal(maskToken('Tiger', 'blind'), '•••');
  assert.equal(maskToken('👏', 'blind'), '👏');

  const gaps = buildGapIndices(['タイガー', 'ファイヤー', 'サイバー', 'ファイバー', '👏', 'ダイバー'], 3);
  assert.equal(gaps.has(4), false, 'Clap token should never be masked as a gap');
  assert.equal(gaps.size, 3);
});

test('oshi name substitution updates ○○ placeholders cleanly', () => {
  const gachikoi = CATALOG.find((m) => m.slug === 'gachikoi')!;
  assert.equal(hasOshiSlot(gachikoi), true);
  assert.equal(applyOshiName('やっぱり○○', 'みゆ'), 'やっぱりみゆ');
  assert.equal(applyOshiName('Yappari ○○', ''), 'Yappari ○○');
});

test('Order Builder window and multi-MIX Quick Quiz produce valid drills for any subset', () => {
  const std = CATALOG.find((m) => m.slug === 'standard')!;
  const jp = CATALOG.find((m) => m.slug === 'japanese')!;
  const ainu = CATALOG.find((m) => m.slug === 'ainu-zenkyou')!;

  // Order Builder sliding window always contains the next required token
  const win = buildOrderWindow(std.sequence, std.reading, 0, 6, () => 0.3);
  assert.equal(win.length, 6);
  assert.ok(win.some((c) => c.tokenIndex === 0 && c.jp === 'タイガー'));

  const tailWin = buildOrderWindow(std.sequence, std.reading, 5, 6, () => 0.5);
  assert.equal(tailWin.length, 2); // remaining tokens 5 & 6
  assert.ok(tailWin.some((c) => c.tokenIndex === 5));

  // Never two words that read the same in letters
  for (const mix of CATALOG) {
    mix.sequence.forEach((token, i) => {
      const choices = buildOrderWindow(mix.sequence, mix.reading, i);
      const letters = choices.map(({ ro }) => ro.toLowerCase());
      assert.equal(new Set(letters).size, letters.length, `${mix.slug} offers a word twice`);
      assert.ok(choices.some(({ jp }) => jp === token), `${mix.slug} hides the next word`);
    });
  }

  // Single-MIX quiz produces sequential chain questions
  const singleQ = buildQuizQuestions([std], CATALOG, 10, () => 0.4);
  assert.equal(singleQ.length, 4);
  assert.equal(singleQ[0].kind, 'next-phrase');
  for (const q of singleQ) {
    assert.equal(q.options.length, 4);
    assert.ok(q.options.some((o) => o.jp === q.answer.jp));
  }

  // Multi-MIX subset quiz blends next-phrase, which-mix, and mix-opener across the subset
  const subsetQ = buildQuizQuestions([std, jp, ainu], CATALOG, 12, () => 0.35);
  assert.ok(subsetQ.length >= 6);
  const kinds = new Set(subsetQ.map((q) => q.kind));
  assert.ok(kinds.has('next-phrase'));
  assert.ok(kinds.has('which-mix') || kinds.has('mix-opener'));
  for (const q of subsetQ) {
    assert.ok(['standard', 'japanese', 'ainu-zenkyou'].includes(q.mixSlug));
    assert.equal(q.options.length, 4);
  }

  const chunks = extractPhraseChunks(std);
  assert.equal(chunks.length, 4);

  const plain = formatChantPlainText(std, 'paired', '', true);
  assert.ok(plain.includes('タイガー'));
  assert.ok(plain.includes('Tiger'));
});

test('a phrase that is also the end of a longer one has one right answer in the quiz', () => {
  const eto = CATALOG.find((m) => m.slug === 'eto')!;
  const said = `・${eto.sequence.join('・')}・`;
  for (let round = 1; round < 400; round++) {
    let seed = round * 7919;
    const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (const { id, promptJp, answer, options } of buildQuizQuestions([eto], CATALOG, 20, rng)) {
      if (id.endsWith(':0')) continue;
      const right = options.filter(({ jp }) => said.includes(`・${promptJp}・${jp}・`));
      assert.deepEqual(right, [answer], `after ${promptJp}`);
    }
  }
});

test('a quiz question has one right answer, also when MIXes begin with the same words', () => {
  const starts = (long: string, short: string) => `${long}・`.startsWith(`${short}・`);
  for (const slug of ['japanese', 'jp-gyaku', 'jp-short', 'standard', 'pokemon', 'chikipa-3ren']) {
    const mix = CATALOG.find((m) => m.slug === slug)!;
    const phrases = extractPhraseChunks(mix).map(({ jp }) => jp);
    for (let round = 0; round < 200; round++) {
      let seed = round * 7919 + 1;
      const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
      const others = [mix, CATALOG[round % CATALOG.length]];
      const questions = buildQuizQuestions([...new Set(others)], CATALOG, 20, rng);
      for (const { id, kind, options, answer, mixSlug } of questions) {
        if (mixSlug !== slug) continue;
        const wrong = options.filter((option) => option !== answer);
        if (kind === 'which-mix') {
          for (const option of wrong) {
            const other = CATALOG.find((m) => m.slug === option.id)!;
            const begins = extractPhraseChunks(other).map(({ jp }) => jp).join('・');
            assert.ok(!starts(begins, phrases[0]), `${slug} begins like ${other.slug}`);
          }
        } else {
          const from = kind === 'mix-opener' ? 0 : Number(id.split(':').at(-1));
          const following = phrases.slice(from).join('・');
          for (const { jp } of wrong) assert.ok(!starts(following, jp), `${id}: ${jp} is right too`);
        }
      }
    }
  }
});

test('measured rhythms name real words, run forward in time and cover the whole MIX', () => {
  for (const [slug, rhythm] of Object.entries(RHYTHMS)) {
    const mix = CATALOG.find((m) => m.slug === slug);
    assert.ok(mix, `${slug} is not in the catalog`);
    const beats = rhythm.words.flatMap((word) => word.at);
    assert.deepEqual(beats, [...beats].sort((a, b) => a - b), `${slug} runs backwards`);
    assert.equal(new Set(beats).size, beats.length, `${slug} has two syllables on one beat`);
    const spoken = [...new Set(rhythm.words.map((word) => word.token))].filter((t) => t >= 0);
    const expected = mix.sequence.flatMap((token, i) => (token.trim() === '👏' ? [] : [i]));
    assert.deepEqual(spoken, expected, `${slug} misses a word`);
    const rows = rhythmRows(mix, rhythm);
    rows.forEach((row, i) => i > 0 && assert.equal(row.start, rows[i - 1].end, `${slug} skips time`));
    assert.equal(rows.flatMap((row) => row.words).length, rhythm.words.length);
    if (rhythm.takenFrom) {
      const source = RHYTHMS[rhythm.takenFrom];
      assert.ok(source && !source.takenFrom, `${slug} takes over a rhythm nobody measured`);
      assert.equal(rhythm.takes + rhythm.clips.length, 0, `${slug} claims a recording`);
      assert.match(rhythm.written ?? '', /^https:/, `${slug} has a rhythm nobody recorded or wrote down`);
    } else {
      assert.ok(rhythm.takes >= 1 && rhythm.clips.length >= 1, `${slug} has no recording behind it`);
    }
  }
});

test('a measured ending follows the MIX and only plays when it is switched on', () => {
  for (const mix of CATALOG.filter((m) => RHYTHMS[m.slug]?.ending)) {
    const plain = rhythmOf(mix)!;
    const whole = rhythmOf(mix, true)!;
    assert.equal(rhythmOf(mix, true), whole, `${mix.slug} makes a new rhythm on every render`);
    const beats = whole.words.flatMap((word) => word.at);
    assert.deepEqual(beats, [...beats].sort((a, b) => a - b), `${mix.slug} runs backwards`);
    const tokens = new Set(whole.words.map((word) => word.token).filter((token) => token >= 0));
    const all = [...mix.sequence, ...mix.extension].flatMap((t, i) => (t.trim() === '👏' ? [] : [i]));
    assert.deepEqual([...tokens], all, `${mix.slug} misses a word of its ending`);
    assert.equal(endingStart(whole), undefined);
    assert.ok(endingStart(plain)! > plain.words.at(-1)!.at.at(-1)!, `${mix.slug} ending cuts the MIX`);
    const rows = rhythmRows(mix, whole);
    assert.equal(rows.filter((row) => row.part === 'ending').length, 1, mix.slug);
    assert.ok(rows.at(-1)!.end <= whole.beats && rows.at(-1)!.words.length > 0, mix.slug);
  }
});

test('a repeated line calls its own words in full and nothing of the lines around it', () => {
  for (const mix of CATALOG) {
    for (const rhythm of new Set([rhythmOf(mix), rhythmOf(mix, true)])) {
      if (!rhythm) continue;
      const rows = rhythmRows(mix, rhythm);
      rows.forEach((row, i) => {
        const range = playRange(rhythm, rows, i);
        const name = `${mix.slug}, line ${i + 1}`;
        const called = cuesIn(rhythm, range).filter(({ kind }) => kind === 'word');
        assert.deepEqual(called.map(({ beat }) => beat), row.words.flatMap(({ at }) => at), name);
        if (row.words.length === 0) return;
        const last = row.words.at(-1)!;
        const index = rhythm.words.indexOf(last);
        const next = rhythm.words[index + 1]?.at[0] ?? Infinity;
        const before = rhythm.words[index - row.words.length]?.end ?? -Infinity;
        assert.ok(range.to + 0.001 >= Math.min((last.at.at(-1)! + last.end) / 2, next - 0.2), `${name} breaks off`);
        assert.ok(range.to < next, `${name} runs into the next line`);
        assert.ok(range.from >= Math.min(before, row.words[0].at[0] - 0.2), `${name} starts in the line before`);
        assert.ok(range.to - range.from < range.end - range.start + 0.001, `${name} talks over itself`);
        assert.ok(range.from + rhythm.lead >= 0, `${name} starts before its voice file`);
      });
      assert.ok(playRange(rhythm, rows).to >= rhythm.words.at(-1)!.end, `${mix.slug} stops too early`);
    }
  }
});

test('the voice and the beat stay together when the browser slows its timers down', () => {
  const standard = CATALOG.find(({ slug }) => slug === 'standard')!;
  const rhythm = rhythmOf(standard)!;
  const range = playRange(rhythm, rhythmRows(standard, rhythm), 2);
  let clock = 0;
  let tick = () => {};
  const voices: { time: number; offset: number }[] = [];
  const downs: number[] = [];
  Object.assign(globalThis, {
    window: { setInterval: (run: () => void) => ((tick = run), 1), clearInterval: () => {} },
  });
  Object.assign(audioEngine, {
    now: () => clock,
    cancelCues: () => {},
    cueAt: (kind: string, time: number) => kind === 'down' && downs.push(time),
    clipAt: (_: AudioBuffer, time: number, offset: number) => voices.push({ time, offset }),
  });
  try {
    const player = new RhythmPlayer();
    player.play(rhythm, range, 1, {} as AudioBuffer, () => {});
    for (clock = 1; clock < 12; clock++) tick();
    const spb = 60 / rhythm.bpm;
    const start = 0.12 + 4 * spb;
    const lap = (range.end - range.start) * spb;
    assert.ok(voices.length > 5);
    voices.forEach(({ time, offset }, i) => {
      const beat = offset / spb - rhythm.lead - range.start;
      assert.ok(Math.abs(time - (start + i * lap + beat * spb)) < 0.001, `the voice is off the beat in round ${i + 1}`);
    });
    downs.forEach((time, i) => assert.ok(Math.abs(time - (start + i * lap)) < 0.001, `beat 1 of round ${i + 1} is missing`));
    player.stop();
  } finally {
    for (const name of ['now', 'cancelCues', 'cueAt', 'clipAt'] as const) delete (audioEngine as Partial<typeof audioEngine>)[name];
    delete (globalThis as { window?: unknown }).window;
  }
});

test('the longer versions play the MIX with its ending from the same voice', () => {
  for (const mix of CATALOG.filter((m) => m.baseSlug)) {
    assert.equal(rhythmOf(mix)?.beats, RHYTHMS[mix.baseSlug!].ending?.beats, mix.slug);
    assert.ok(voiceFile(mix, '100').startsWith(`./voices/${mix.baseSlug}-100.m4a`));
  }
});

test('every MIX with a written start calls it before the first beat', () => {
  for (const mix of CATALOG.filter((m) => m.initiatorJp && rhythmOf(m))) {
    const [first] = rhythmRows(mix, rhythmOf(mix)!);
    assert.equal(first.part, 'starter', mix.slug);
    assert.ok(first.start < 0 && first.end <= 0, mix.slug);
    const early = first.start - first.head;
    assert.ok(early + rhythmOf(mix)!.lead >= 0, `${mix.slug} starts before its voice file`);
  }
});

test('a link that was cut off still opens', () => {
  assert.equal(parseRoute('#/mix/50%').mix, '50%');
  assert.equal(parseRoute('#/mix/%E3%82%A2').mix, 'ア');
});

test('savePrefs says when the browser is full and keeps what was saved before', () => {
  const entries = new Map<string, string>();
  let full = false;
  const localStorage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, text: string) => {
      if (full) throw new DOMException('full', 'QuotaExceededError');
      entries.set(key, text);
    },
  };
  Object.assign(globalThis, { window: { localStorage } });
  try {
    const prefs = loadPrefs();
    assert.equal(savePrefs({ ...prefs, progress: { standard: 'learned' } }), true);
    full = true;
    assert.equal(savePrefs({ ...prefs, progress: { japanese: 'learned' } }), false);
    assert.deepEqual(loadPrefs().progress, { standard: 'learned' });
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
});

test('the sound wakes up again after a phone call', () => {
  const woken: string[] = [];
  let state = 'running';
  class AudioContext {
    get state() {
      return state;
    }
    async resume() {
      woken.push(state);
      state = 'running';
    }
  }
  Object.assign(globalThis, { window: { AudioContext } });
  try {
    audioEngine.unlock();
    for (state of ['interrupted', 'suspended']) audioEngine.unlock();
    audioEngine.unlock();
    assert.deepEqual(woken, ['interrupted', 'suspended']);
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
});

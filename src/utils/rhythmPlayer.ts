import { endingStart, type MixRhythm, type RhythmRow } from '../data/rhythm';
import { audioEngine } from './audioEngine';

/** Browsers call a timer in a hidden tab only once a second. */
const LOOKAHEAD_SEC = 1.2;
const LATE_SEC = 0.16;
const TICK_MS = 30;
const LEAD_SEC = 0.12;
const COUNT_IN = 4;
const BEFORE_NEXT_WORD_SEC = 0.12;
const LAST_SOUND_SEC = 0.6;
/** A word is heard from this many beats ahead of its first beat. */
const ONSET = 0.2;

interface Cue {
  beat: number;
  kind: 'down' | 'beat' | 'word' | 'clap';
}

export interface PlayRange {
  start: number;
  end: number;
  /** The words between these beats are called. They may begin ahead of the line and ring on after it. */
  from: number;
  to: number;
  /** An ending that is switched off starts here, and the voice stops before it. */
  until: number;
  loop: boolean;
}

export const SILENCE: PlayRange = { start: 0, end: 0, from: 0, to: 0, until: 0, loop: false };

/** The whole MIX, or one line of it over and over: its own words in full and nothing of the lines around it. */
export function playRange(rhythm: MixRhythm, rows: RhythmRow[], line?: number): PlayRange {
  const row = line === undefined ? undefined : rows[line];
  if (!row) {
    const [first, last] = [rows[0], rows[rows.length - 1]];
    return {
      start: first.start,
      end: last.end,
      from: first.start - first.head,
      to: Math.max(last.end, rhythm.words[rhythm.words.length - 1].end),
      until: endingStart(rhythm) ?? Infinity,
      loop: false,
    };
  }
  const { start, words } = row;
  if (words.length === 0) return { ...SILENCE, start, end: row.end, loop: true };
  const first = rhythm.words.indexOf(words[0]);
  const before = rhythm.words[first - 1];
  const next = rhythm.words[first + words.length];
  const last = words[words.length - 1];
  const length = row.end - start;
  const to = Math.min(last.end + ONSET, next ? next.at[0] - ONSET : Infinity);
  const from = Math.min(
    words[0].at[0] - ONSET,
    Math.max(start - row.head, before?.end ?? -Infinity, to - length)
  );
  const lastHit = last.at[last.at.length - 1];
  const cut = from + length < (lastHit + last.end) / 2;
  const missing = cut ? to - from - length : 0;
  const end = row.end + Math.ceil(missing / 2) * 2;
  return {
    start,
    end,
    from,
    to: Math.min(to, from + end - start),
    until: endingStart(rhythm) ?? Infinity,
    loop: true,
  };
}

/** Plays the beat, the words and the claps of a MIX on the audio clock. */
export class RhythmPlayer {
  private timer: number | undefined;
  private startedAt = 0;
  private spb = 0.5;
  private range = SILENCE;
  private cues: Cue[] = [];
  private lap = 0;
  private nextCue = 0;
  private voice: AudioBuffer | null = null;
  private voicedLaps = 0;
  private voiceLead = 1;
  private onEnd: () => void = () => {};

  play(
    rhythm: MixRhythm,
    range: PlayRange,
    rate: number,
    voice: AudioBuffer | null,
    onEnd: () => void
  ): boolean {
    this.stop();
    const now = audioEngine.now();
    if (now === null) return false;
    this.range = range;
    this.onEnd = onEnd;
    this.spb = 60 / (rhythm.bpm * rate);
    this.voice = voice;
    this.voicedLaps = 0;
    this.voiceLead = rhythm.lead;
    this.cues = cuesIn(rhythm, range).filter((cue) => !voice || cue.kind !== 'word');
    this.lap = 0;
    this.nextCue = 0;
    this.startedAt = now + LEAD_SEC + COUNT_IN * this.spb;
    for (let i = 0; i < COUNT_IN; i++) {
      audioEngine.cueAt(i === 0 ? 'countFirst' : 'count', this.startedAt - (COUNT_IN - i) * this.spb);
    }
    this.timer = window.setInterval(this.schedule, TICK_MS);
    this.schedule();
    return true;
  }

  stop(): void {
    window.clearInterval(this.timer);
    this.timer = undefined;
    audioEngine.cancelCues();
  }

  get running(): boolean {
    return this.timer !== undefined;
  }

  /** Beat being heard now; below the range start while counting in. */
  beat(): number {
    const elapsed = ((audioEngine.now() ?? 0) - audioEngine.latency() - this.startedAt) / this.spb;
    const length = this.range.end - this.range.start;
    if (elapsed < 0 || !this.range.loop) return this.range.start + elapsed;
    return this.range.start + (elapsed % length);
  }

  private schedule = (): void => {
    const now = audioEngine.now() ?? 0;
    const length = this.range.end - this.range.start;
    this.scheduleVoice(now, length);
    for (;;) {
      if (this.nextCue >= this.cues.length) {
        if (!this.range.loop) break;
        this.nextCue = 0;
        this.lap += 1;
      }
      const cue = this.cues[this.nextCue];
      const time = this.startedAt + (cue.beat - this.range.start + this.lap * length) * this.spb;
      if (time > now + LOOKAHEAD_SEC) return;
      if (time > now - LATE_SEC) audioEngine.cueAt(cue.kind, time);
      this.nextCue += 1;
    }
    const { start, end, to } = this.range;
    if (now > this.startedAt + (Math.max(end, to) - start) * this.spb + 0.1) {
      this.stop();
      this.onEnd();
    }
  };

  private scheduleVoice(now: number, length: number): void {
    if (!this.voice || (this.voicedLaps > 0 && !this.range.loop)) return;
    const { start, from, to, until, loop } = this.range;
    if (to <= from) return;
    const time = this.startedAt + (this.voicedLaps * length + from - start) * this.spb;
    if (time > now + LOOKAHEAD_SEC) return;
    const offset = (from + this.voiceLead) * this.spb;
    const room = (until - from) * this.spb - BEFORE_NEXT_WORD_SEC;
    const seconds = Math.min((to - from) * this.spb + (loop ? 0 : LAST_SOUND_SEC), room);
    const late = Math.max(0, now - time);
    if (late < seconds) audioEngine.clipAt(this.voice, time + late, offset + late, seconds - late);
    this.voicedLaps += 1;
  }
}

export function cuesIn(rhythm: MixRhythm, { start, end, from, to }: PlayRange): Cue[] {
  const cues: Cue[] = [];
  for (let beat = Math.ceil(start); beat < end; beat++) {
    cues.push({ beat, kind: beat % 4 === 0 ? 'down' : 'beat' });
  }
  const words = rhythm.words.filter(({ at }) => at[0] >= from && at[0] < to);
  cues.push(...words.flatMap(({ at }) => at).map((beat): Cue => ({ beat, kind: 'word' })));
  const claps = rhythm.claps.filter((beat) => beat >= start && beat < end);
  cues.push(...claps.map((beat): Cue => ({ beat, kind: 'clap' })));
  return cues.sort((a, b) => a.beat - b.beat);
}

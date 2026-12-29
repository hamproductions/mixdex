import { useMemo } from 'react';
import { rhythmRows, voiceFile, type MixRhythm } from '../data/rhythm';
import { useDisplay } from '../display';
import { useRhythm } from '../hooks/useRhythm';
import type { MixItem, RhythmSpeed } from '../types';
import { playRange, SILENCE } from '../utils/rhythmPlayer';
import { cx, Segmented } from './ui';

export interface RhythmSettings {
  speed: RhythmSpeed;
  line: number | undefined;
  ending: boolean;
  onChange: (patch: { speed?: RhythmSpeed; line?: number | undefined; ending?: boolean }) => void;
}

export const SPEEDS: RhythmSpeed[] = ['50', '75', '100'];

export function useMixRhythm(
  mix: MixItem,
  rhythm: MixRhythm | undefined,
  { speed, line }: Pick<RhythmSettings, 'speed' | 'line'>
) {
  const range = useMemo(
    () => (rhythm ? playRange(rhythm, rhythmRows(mix, rhythm), line) : SILENCE),
    [mix, rhythm, line]
  );
  const voiceUrl = rhythm && voiceFile(mix, speed);
  return useRhythm(rhythm, range, Number(speed) / 100, voiceUrl);
}

export function SpeedControl({
  bpm,
  speed,
  onChange,
  compact = false,
}: {
  compact?: boolean;
  bpm: number;
  speed: RhythmSpeed;
  onChange: (speed: RhythmSpeed) => void;
}) {
  const { d } = useDisplay();
  return (
    <div className="flex items-center gap-2">
      <Segmented<RhythmSpeed>
        label={d.speedLabel}
        value={speed}
        onChange={onChange}
        options={SPEEDS.map((value) => ({ value, label: `${value}%` }))}
      />
      <span className={cx('text-xs tabular-nums text-ink-3', compact && 'max-sm:hidden')}>
        {d.bpm(Math.round((bpm * Number(speed)) / 100))}
      </span>
    </div>
  );
}

import { useRef, type ReactNode } from 'react';
import { useDisplay } from '../display';
import { useShortcuts } from '../hooks/useShortcuts';
import type { CodexDensity } from '../types';
import { DensityToggle, ScriptToggle } from './controls';
import { SearchField } from './ui';

export function LibraryToolbar({
  query,
  onChangeQuery,
  density,
  onChangeDensity,
  children,
}: {
  query: string;
  onChangeQuery: (query: string) => void;
  density: CodexDensity;
  onChangeDensity: (density: CodexDensity) => void;
  children?: ReactNode;
}) {
  const { d, shortcuts } = useDisplay();
  const searchRef = useRef<HTMLInputElement>(null);

  useShortcuts((e) => {
    if (e.key !== '/') return;
    e.preventDefault();
    searchRef.current?.focus();
  });

  return (
    <div data-library-toolbar className="contents md:sticky md:top-14 md:z-20 md:block md:border-b md:border-line md:bg-canvas">
      <div className="sticky top-0 z-20 mx-auto w-full max-w-6xl bg-canvas px-4 py-2 sm:px-6 md:static md:flex md:items-center md:gap-4 md:pb-1.5 md:pt-3">
        <div className="md:w-full md:max-w-md">
          <SearchField
            label={d.searchPlaceholder}
            value={query}
            onChange={onChangeQuery}
            inputRef={searchRef}
            shortcut={shortcuts ? '/' : undefined}
          />
        </div>
        <div className="ml-auto hidden gap-2 md:flex">
          <ScriptToggle />
          <DensityToggle value={density} onChange={onChangeDensity} />
        </div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 pb-1 sm:px-6 md:pb-2">
        {children}
        <div className="mt-1 flex flex-wrap justify-between gap-2 md:hidden">
          <ScriptToggle />
          <DensityToggle value={density} onChange={onChangeDensity} />
        </div>
      </div>
    </div>
  );
}

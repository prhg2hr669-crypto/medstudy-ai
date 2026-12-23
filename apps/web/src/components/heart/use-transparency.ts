import { useCallback, useState } from 'react';
import { STRUCTURE_BY_ID } from '@medstudy/content/anatomy';
import { INNER_LAYERS } from './views';

const anyInside = (ids: readonly string[]) => ids.some((id) => INNER_LAYERS.has(STRUCTURE_BY_ID.get(id)!.layer));

/** Solid walls or see-through ones: as the person chooses, or because what the page has been asked for is inside. */
export function useTransparency(first: readonly string[]) {
  const [chosen, setChosen] = useState(false);
  const [needed, setNeeded] = useState(() => anyInside(first));
  const set = useCallback((value: boolean) => {
    setChosen(value);
    setNeeded(false);
  }, []);
  /** Structures asked for from outside the scene, where the walls may hide them. */
  const reveal = useCallback((ids: readonly string[]) => setNeeded(anyInside(ids)), []);
  return { on: chosen || needed, set, reveal };
}

import { useState } from 'react';

/**
 * The controlled / uncontrolled pair every Ark root exposes, for a component
 * that is not built on one.
 *
 * The internal state is kept in both modes: when `controlled` is defined it is
 * simply never read, which costs one unused `useState` and saves the branch
 * around every write. Which mode is in play is decided by the caller at every
 * render and never announced — passing `value` on one render and dropping it on
 * the next silently switches back to the internal state, exactly as it does in
 * Ark and in React's own inputs.
 */
export function useControllableValue<T>(
  controlled: T | undefined,
  defaultValue: T,
  onChange?: (value: T) => void,
) {
  const [internal, setInternal] = useState(defaultValue);

  const value = controlled === undefined ? internal : controlled;

  const setValue = (next: T) => {
    setInternal(next);
    onChange?.(next);
  };

  return [value, setValue] as const;
}

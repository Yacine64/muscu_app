import { useEffect, useSyncExternalStore } from 'react'

/**
 * Mode « séance plein écran » : pendant une séance, la barre d'onglets du bas est cachée
 * (le bas du téléphone est souvent caché par le support des machines).
 */
let focus = false
const listeners = new Set<() => void>()

function setFocus(v: boolean) {
  focus = v
  listeners.forEach((l) => l())
}

export function useFocusMode(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => focus,
  )
}

/** À appeler dans l'écran de séance : active le plein écran tant que l'écran est affiché. */
export function useEnableFocusMode() {
  useEffect(() => {
    setFocus(true)
    return () => setFocus(false)
  }, [])
}

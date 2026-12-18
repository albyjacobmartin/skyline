import { useEffect, useRef } from "react"

/** Native modal <dialog> props: opens on mount, Escape and backdrop clicks call onClose. Focus returns to the opener on unmount. */
export function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return {
    ref,
    onCancel: (e: React.SyntheticEvent) => {
      e.preventDefault()
      onClose()
    },
    // The dialog has no padding; its content fills it, so a click that lands on the <dialog> itself is on the backdrop.
    onClick: (e: React.MouseEvent) => e.target === ref.current && onClose()
  }
}

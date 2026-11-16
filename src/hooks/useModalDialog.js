import { useEffect, useRef } from 'react'

// A native <dialog> is opened and closed through methods, not through a
// prop. This hook keeps the element in step with an `open` value:
//   const dialogRef = useModalDialog(open)
//   <dialog ref={dialogRef} onClose={...}>
// showModal() traps focus, dims the page and closes on Esc without extra code.
export function useModalDialog(open) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return dialogRef
}

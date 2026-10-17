// 열린 다이얼로그 안에 Tab 포커스를 가두고 ESC로 닫으며, 닫히면 이전 포커스를 되돌린다
import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

// 열린 순서대로 쌓는다. 드로어 안에서 확인 다이얼로그를 여는 것처럼 겹치면 맨 위만 키 입력을 처리한다
const openStack: HTMLElement[] = []

export function useFocusTrap(containerRef: RefObject<HTMLElement | null>, onEscape: () => void): void {
  // 부모가 렌더링마다 새 콜백을 넘겨도 트랩을 다시 걸지 않도록 ref로 최신 값만 읽는다
  const onEscapeRef = useRef(onEscape)
  useEffect(() => {
    onEscapeRef.current = onEscape
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusables = () => [...container.querySelectorAll<HTMLElement>(FOCUSABLE)]
    openStack.push(container)
    ;(focusables()[0] ?? container).focus()

    // 패널이 아니라 document에서 듣는다. 누른 버튼이 비활성화되면 포커스가 body로 빠지는데, 그때도 ESC와 Tab이 동작해야 한다
    function handleKeyDown(event: KeyboardEvent) {
      if (!container || openStack[openStack.length - 1] !== container) return
      if (event.key === 'Escape') {
        onEscapeRef.current()
        return
      }
      if (event.key !== 'Tab') return

      const items = focusables()
      if (items.length === 0) {
        event.preventDefault()
        container.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (!(active instanceof Node) || !container.contains(active)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      openStack.splice(openStack.indexOf(container), 1)
      previous?.focus()
    }
  }, [containerRef])
}

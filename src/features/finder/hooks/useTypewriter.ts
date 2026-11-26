// 이미 받은 문장을 한 글자씩 보여 주는 타자 효과 훅(길어도 TYPE_MAX_MS 안에 끝나고, 동작 줄이기 설정이면 바로 다 보인다)
import { useEffect, useState } from 'react'

const TYPE_TICK_MS = 30
const TYPE_MAX_MS = 1200

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/** animate는 처음 그릴 때 값만 쓴다. 끝까지 나오면 isDone이 true */
export function useTypewriter(text: string, animate: boolean) {
  // 이모지가 반쪽으로 잘리지 않게 글자 단위로 나눈다
  const [chars] = useState(() => Array.from(text))
  const [shouldAnimate] = useState(() => animate && !prefersReducedMotion())
  const [count, setCount] = useState(shouldAnimate ? 0 : chars.length)
  const isDone = count >= chars.length

  useEffect(() => {
    if (!shouldAnimate || isDone) return
    const step = Math.max(1, Math.ceil(chars.length / (TYPE_MAX_MS / TYPE_TICK_MS)))
    const timer = setInterval(() => setCount((c) => Math.min(chars.length, c + step)), TYPE_TICK_MS)
    return () => clearInterval(timer)
  }, [shouldAnimate, isDone, chars.length])

  return { shown: isDone ? text : chars.slice(0, count).join(''), isDone }
}

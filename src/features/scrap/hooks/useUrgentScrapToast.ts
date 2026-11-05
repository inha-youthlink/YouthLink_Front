// 앱에 들어왔을 때 마감 7일 이내 스크랩이 있으면 토스트로 한 번 알린다(같은 탭·같은 익명 ID에서는 다시 띄우지 않음)
import { useEffect, useRef } from 'react'
import { getClientId } from '../../../api/clientId'
import { policyDday } from '../../../shared/lib/dday'
import { showToast } from '../../../shared/ui/toastStore'
import { useScraps } from '../api/queries'

const STORAGE_PREFIX = 'youthlink.urgentScrapToast.'

// 저장소를 쓸 수 없는 환경(차단된 저장소 등)에서는 이번 화면에서만 한 번 띄운다
function wasShown(key: string): boolean {
  try {
    return sessionStorage.getItem(key) !== null
  } catch {
    return false
  }
}

function markShown(key: string): void {
  try {
    sessionStorage.setItem(key, '1')
  } catch {
    // 무시한다. ref로 이번 화면의 중복은 막는다
  }
}

export function useUrgentScrapToast(): void {
  const scraps = useScraps()
  // 처음 받은 목록으로만 판단한다. 이후 임박 정책을 새로 스크랩해도 '진입 시 안내'를 다시 띄우지 않는다
  const checked = useRef(false)

  useEffect(() => {
    if (checked.current || !scraps.isSuccess) return
    checked.current = true

    const key = `${STORAGE_PREFIX}${getClientId()}`
    if (wasShown(key)) return
    // 임박은 신청 중(OPEN)인 정책만이다. 예정·상시·마감은 policyDday가 임박으로 보지 않는다
    const urgent = scraps.data.filter((scrap) => policyDday(scrap.policy).isUrgent)
    if (urgent.length === 0) return

    markShown(key)
    const [first] = urgent
    showToast(
      urgent.length === 1
        ? `스크랩한 '${first.policy.title}' 신청 마감이 ${policyDday(first.policy).label}예요.`
        : `신청 마감이 7일 이내인 스크랩 정책이 ${urgent.length}건 있어요.`,
    )
  }, [scraps.isSuccess, scraps.data])
}

// 채팅방 프로필 보기: 세션 응답의 profile 8항목을 세션 생성 화면과 같은 한글 이름으로 보여 준다(수정 API는 없음)
import { useId } from 'react'
import type { Profile } from '../../../api/types'
import { Dialog } from '../../../shared/ui/Dialog'
import { CloseIcon } from '../../../shared/ui/icons'
import {
  EDUCATION_LABEL,
  EMPLOYMENT_STATUS_LABEL,
  MAJOR_LABEL,
  MARITAL_STATUS_LABEL,
  SPECIAL_FIELD_LABEL,
} from '../model/options'

interface SessionProfileDialogProps {
  open: boolean
  profile: Profile
  /** 지역 목록에서 찾은 이름. 목록을 받기 전이면 비어 있다 */
  regionLabel: string | undefined
  onClose: () => void
}

export function SessionProfileDialog({ open, profile, regionLabel, onClose }: SessionProfileDialogProps) {
  const titleId = useId()
  const rows: Array<[string, string]> = [
    ['지역', regionLabel || profile.region],
    ['나이', `만 ${profile.age}세`],
    ['혼인 여부', MARITAL_STATUS_LABEL[profile.maritalStatus]],
    ['연소득', `${profile.annualIncome.toLocaleString('ko-KR')}만원`],
    ['학력', EDUCATION_LABEL[profile.education]],
    ['전공', MAJOR_LABEL[profile.major]],
    ['취업 상태', EMPLOYMENT_STATUS_LABEL[profile.employmentStatus]],
    ['특화 분야', SPECIAL_FIELD_LABEL[profile.specialField]],
  ]

  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 id={titleId} className="text-lg font-semibold text-slate-900">
          이 대화의 프로필
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="프로필 닫기"
          className="rounded-xl p-1 text-slate-500 hover:bg-brand-50"
        >
          <CloseIcon />
        </button>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-500">{label}</dt>
            <dd className="font-medium text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 rounded-2xl bg-brand-50 px-3 py-2 text-xs text-brand-700">
        프로필은 바꿀 수 없어요. 다른 조건으로 찾으려면 새 채팅을 시작해 주세요.
      </p>
    </Dialog>
  )
}

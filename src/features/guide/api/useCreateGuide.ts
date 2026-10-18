// 신청 가이드 PDF 생성 mutation. 결과(presigned URL, 10분)를 패널 전환·새 답변 뒤에도 쓰도록 채팅 화면 수준에서 갖는다
import { useMutation } from '@tanstack/react-query'
import { ApiError } from '../../../api/client'
import { createGuide } from '../../../api/endpoints/guides'
import { showToast } from '../../../shared/ui/toastStore'

const GUIDE_FAILED = '신청 가이드를 만들지 못했어요. 다시 시도해 주세요.'

export function useCreateGuide(sessionId: string) {
  return useMutation({
    mutationFn: (policyId: string) => createGuide(sessionId, policyId),
    onError: (error) => showToast(error instanceof ApiError ? error.message : GUIDE_FAILED),
  })
}

export type CreateGuideMutation = ReturnType<typeof useCreateGuide>

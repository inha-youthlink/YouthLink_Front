// 정책 상세 안의 신청 가이드: 지금 채팅방과 이 정책으로 PDF를 만들고, 끝나면 'PDF 열기' 버튼을 보여 준다
import { useCreateGuide } from '../api/useCreateGuide'
import { GuideReady } from './GuideMaker'

interface PolicyGuideProps {
  sessionId: string
  policyId: string
}

export function PolicyGuide({ sessionId, policyId }: PolicyGuideProps) {
  const guide = useCreateGuide(sessionId)
  // 라이브 영역은 처음부터 두어야 문구가 바뀔 때 읽힌다
  const status = guide.isPending ? '신청 가이드를 만드는 중이에요.' : guide.isSuccess ? '신청 가이드가 준비됐어요.' : ''

  return (
    <section className="mt-5 rounded-3xl border border-brand-100 bg-brand-50 p-4 text-sm">
      <h3 className="mb-1 font-semibold text-slate-900">신청 가이드 PDF</h3>
      <p role="status" className="sr-only">
        {status}
      </p>
      {guide.isSuccess ? (
        <GuideReady result={guide.data} onReset={() => guide.reset()} />
      ) : (
        <>
          <p className="mb-3 text-slate-600">이 대화의 프로필로 신청 방법·제출 서류를 정리해 드려요. 10초쯤 걸려요.</p>
          <button
            type="button"
            onClick={() => guide.mutate(policyId)}
            disabled={guide.isPending}
            className="rounded-full bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-400"
          >
            {guide.isPending ? '가이드를 만드는 중…' : '신청 가이드 만들기'}
          </button>
        </>
      )}
    </section>
  )
}

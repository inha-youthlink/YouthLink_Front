// 프로필 8항목을 받아 새 채팅 세션을 만드는 모달(관심 분야는 질문마다 서버가 판단해 고르지 않음)
import { useId, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Dialog } from '../../../shared/ui/Dialog'
import { CloseIcon } from '../../../shared/ui/icons'
import { useUiStore } from '../../../shared/ui/uiStore'
import { RegionSelect } from '../../region/ui/RegionSelect'
import { useCreateSession } from '../api/queries'
import {
  AGE_MAX,
  AGE_MIN,
  ANNUAL_INCOME_MAX,
  EDUCATION_LABEL,
  EMPLOYMENT_STATUS_LABEL,
  MAJOR_LABEL,
  MARITAL_STATUS_LABEL,
  SPECIAL_FIELD_LABEL,
  toOptions,
  type Option,
} from '../model/options'
import { EMPTY_NEW_CHAT_FORM, newChatSchema, type NewChatField, type NewChatFormValues } from '../model/profileSchema'

const SELECT_FIELDS: Array<{ field: NewChatField; label: string; options: Option<string>[] }> = [
  { field: 'maritalStatus', label: '혼인 여부', options: toOptions(MARITAL_STATUS_LABEL) },
  { field: 'education', label: '학력', options: toOptions(EDUCATION_LABEL) },
  { field: 'major', label: '전공', options: toOptions(MAJOR_LABEL) },
  { field: 'employmentStatus', label: '취업 상태', options: toOptions(EMPLOYMENT_STATUS_LABEL) },
  { field: 'specialField', label: '특화 분야', options: toOptions(SPECIAL_FIELD_LABEL) },
]

const INPUT_CLASS =
  'w-full rounded-2xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200 aria-[invalid=true]:border-red-400 disabled:bg-brand-50 disabled:text-slate-400'
const LABEL_CLASS = 'mb-1 block text-sm font-medium text-slate-800'

export function NewChatModal() {
  const isOpen = useUiStore((state) => state.isNewChatOpen)
  const close = useUiStore((state) => state.closeNewChat)
  const titleId = useId()

  return (
    <Dialog open={isOpen} onClose={close} labelledBy={titleId} className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 id={titleId} className="text-lg font-semibold">
          새 채팅
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="닫기"
          className="rounded-xl p-1 text-slate-500 hover:bg-brand-50"
        >
          <CloseIcon />
        </button>
      </div>
      <NewChatForm onCreated={close} />
    </Dialog>
  )
}

function NewChatForm({ onCreated }: { onCreated: () => void }) {
  const navigate = useNavigate()
  const createSession = useCreateSession()
  const [values, setValues] = useState<NewChatFormValues>(EMPTY_NEW_CHAT_FORM)
  const [touched, setTouched] = useState<ReadonlySet<NewChatField>>(new Set())
  const idPrefix = useId()

  const result = newChatSchema.safeParse(values)
  const fieldErrors: Partial<Record<NewChatField, string>> = {}
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0] as NewChatField
      fieldErrors[field] ??= issue.message
    }
  }
  // 아직 건드리지 않은 칸까지 처음부터 빨갛게 보이지 않도록 손댄 칸의 오류만 보여 준다
  const visibleError = (field: NewChatField) => (touched.has(field) ? fieldErrors[field] : undefined)

  const update = (field: NewChatField, value: string) => setValues((prev) => ({ ...prev, [field]: value }))
  const touch = (field: NewChatField) => setTouched((prev) => new Set(prev).add(field))

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!result.success || createSession.isPending) return
    createSession.mutate(result.data, {
      onSuccess: (session) => {
        onCreated()
        // 모달을 연 버튼이 화면 전환으로 사라질 수 있어, 도착한 화면이 질문 입력창에 포커스를 주게 한다
        navigate(`/chat/${encodeURIComponent(session.id)}`, { state: { focusInput: true } })
      },
    })
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RegionSelect
          idPrefix={`${idPrefix}-region`}
          label="거주 지역"
          value={values.region}
          onChange={(code) => update('region', code)}
          onBlur={() => touch('region')}
          error={visibleError('region')}
          selectClassName={INPUT_CLASS}
          labelClassName={LABEL_CLASS}
        />
        <Field id={`${idPrefix}-age`} label={`나이 (만 ${AGE_MIN}~${AGE_MAX}세)`} error={visibleError('age')}>
          <input
            id={`${idPrefix}-age`}
            type="number"
            inputMode="numeric"
            min={AGE_MIN}
            max={AGE_MAX}
            value={values.age}
            onChange={(event) => update('age', event.target.value)}
            onBlur={() => touch('age')}
            aria-invalid={Boolean(visibleError('age'))}
            aria-describedby={visibleError('age') ? `${idPrefix}-age-error` : undefined}
            className={INPUT_CLASS}
          />
        </Field>
        <Field id={`${idPrefix}-annualIncome`} label="연소득 (만원)" error={visibleError('annualIncome')}>
          <input
            id={`${idPrefix}-annualIncome`}
            type="number"
            inputMode="numeric"
            min={0}
            max={ANNUAL_INCOME_MAX}
            value={values.annualIncome}
            onChange={(event) => update('annualIncome', event.target.value)}
            onBlur={() => touch('annualIncome')}
            aria-invalid={Boolean(visibleError('annualIncome'))}
            aria-describedby={visibleError('annualIncome') ? `${idPrefix}-annualIncome-error` : undefined}
            className={INPUT_CLASS}
          />
        </Field>
        {SELECT_FIELDS.map(({ field, label, options }) => {
          const id = `${idPrefix}-${field}`
          return (
            <Field key={field} id={id} label={label} error={visibleError(field)}>
              <select
                id={id}
                value={values[field]}
                onChange={(event) => update(field, event.target.value)}
                onBlur={() => touch(field)}
                aria-invalid={Boolean(visibleError(field))}
                aria-describedby={visibleError(field) ? `${id}-error` : undefined}
                className={INPUT_CLASS}
              >
                <option value="">선택하세요</option>
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          )
        })}
      </div>

      {createSession.isError && (
        <p role="alert" className="rounded-2xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {createSession.error.message}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={!result.success || createSession.isPending}
          aria-describedby={result.success ? undefined : `${idPrefix}-hint`}
          className="w-full rounded-full bg-brand-600 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {createSession.isPending ? '만드는 중…' : '대화 시작하기'}
        </button>
        {/* 버튼이 비활성인 이유를 알 수 있게 한다. 칸 오류는 손댄 칸에만 보이므로 전체 안내를 따로 둔다 */}
        {!result.success && (
          <p id={`${idPrefix}-hint`} className="mt-2 text-center text-xs text-slate-500">
            프로필 8개 항목을 모두 입력하면 시작할 수 있어요.
          </p>
        )}
      </div>
    </form>
  )
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

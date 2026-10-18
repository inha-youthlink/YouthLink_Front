// 관심 분야와 프로필 8항목을 받아 새 채팅 세션을 만드는 모달
import { useId, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Dialog } from '../../../shared/ui/Dialog'
import { CloseIcon } from '../../../shared/ui/icons'
import { useUiStore } from '../../../shared/ui/uiStore'
import { useCreateSession } from '../api/queries'
import {
  AGE_MAX,
  AGE_MIN,
  CATEGORY_LABEL,
  EDUCATION_LABEL,
  EMPLOYMENT_STATUS_LABEL,
  MAJOR_LABEL,
  MARITAL_STATUS_LABEL,
  REGION_LABEL,
  SPECIAL_FIELD_LABEL,
  toOptions,
  type Option,
} from '../model/options'
import { EMPTY_NEW_CHAT_FORM, newChatSchema, type NewChatField, type NewChatFormValues } from '../model/profileSchema'

const CATEGORY_OPTIONS = toOptions(CATEGORY_LABEL)

const SELECT_FIELDS: Array<{ field: NewChatField; label: string; options: Option<string>[] }> = [
  { field: 'region', label: '거주 지역', options: toOptions(REGION_LABEL) },
  { field: 'maritalStatus', label: '혼인 여부', options: toOptions(MARITAL_STATUS_LABEL) },
  { field: 'education', label: '학력', options: toOptions(EDUCATION_LABEL) },
  { field: 'major', label: '전공', options: toOptions(MAJOR_LABEL) },
  { field: 'employmentStatus', label: '취업 상태', options: toOptions(EMPLOYMENT_STATUS_LABEL) },
  { field: 'specialField', label: '특화 분야', options: toOptions(SPECIAL_FIELD_LABEL) },
]

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 aria-[invalid=true]:border-red-400'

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
          className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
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
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-800">관심 분야</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_OPTIONS.map((option) => (
            <label key={option.value} className="cursor-pointer">
              <input
                type="radio"
                name={`${idPrefix}-category`}
                value={option.value}
                checked={values.category === option.value}
                onChange={() => update('category', option.value)}
                className="peer sr-only"
              />
              <span className="inline-block rounded-full border border-slate-300 px-4 py-1.5 text-sm text-slate-700 peer-checked:border-blue-500 peer-checked:bg-blue-50 peer-checked:font-medium peer-checked:text-blue-700 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-300">
                {option.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {createSession.error.message}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={!result.success || createSession.isPending}
          aria-describedby={result.success ? undefined : `${idPrefix}-hint`}
          className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {createSession.isPending ? '만드는 중…' : '대화 시작하기'}
        </button>
        {/* 버튼이 비활성인 이유를 알 수 있게 한다. 관심 분야처럼 칸 옆에 오류가 없는 항목도 있다 */}
        {!result.success && (
          <p id={`${idPrefix}-hint`} className="mt-2 text-center text-xs text-slate-500">
            관심 분야와 프로필 8개 항목을 모두 입력하면 시작할 수 있어요.
          </p>
        )}
      </div>
    </form>
  )
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-800">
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

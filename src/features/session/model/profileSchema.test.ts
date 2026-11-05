// 새 채팅 폼 검증(프로필 8항목 필수, 지역 코드 형식, 숫자 범위) 테스트
import { describe, expect, it } from 'vitest'
import { EMPTY_NEW_CHAT_FORM, newChatSchema, type NewChatFormValues } from './profileSchema'

const validForm: NewChatFormValues = {
  region: '11680',
  maritalStatus: 'SINGLE',
  age: '24',
  annualIncome: '2400',
  education: 'COLLEGE_ENROLLED',
  major: 'ENGINEERING',
  employmentStatus: 'UNEMPLOYED',
  specialField: 'NONE',
}

function errorsOf(form: NewChatFormValues) {
  const result = newChatSchema.safeParse(form)
  if (result.success) throw new Error('검증이 실패해야 한다')
  return result.error.issues.map((issue) => issue.path[0])
}

describe('newChatSchema', () => {
  it('모든 항목이 채워지면 세션 생성 요청 형태로 변환한다', () => {
    const result = newChatSchema.safeParse(validForm)

    expect(result.success).toBe(true)
    expect(result.data).toEqual({
      profile: {
        region: '11680',
        maritalStatus: 'SINGLE',
        age: 24,
        annualIncome: 2400,
        education: 'COLLEGE_ENROLLED',
        major: 'ENGINEERING',
        employmentStatus: 'UNEMPLOYED',
        specialField: 'NONE',
      },
    })
  })

  it.each(Object.keys(EMPTY_NEW_CHAT_FORM) as Array<keyof NewChatFormValues>)('%s가 비어 있으면 실패한다', (field) => {
    expect(errorsOf({ ...validForm, [field]: '' })).toEqual([field])
  })

  it('빈 폼은 8개 항목 모두 오류다', () => {
    expect(errorsOf(EMPTY_NEW_CHAT_FORM)).toHaveLength(8)
  })

  it.each([
    ['14', '15세 미만'],
    ['40', '39세 초과'],
    ['24.5', '정수가 아님'],
    ['abc', '숫자가 아님'],
  ])('나이 %s(%s)는 실패한다', (age) => {
    expect(errorsOf({ ...validForm, age })).toEqual(['age'])
  })

  it.each([
    ['-1', '음수'],
    ['100.5', '정수가 아님'],
    ['1000001', '상한(100억 원) 초과'],
  ])('연소득 %s(%s)는 실패한다', (annualIncome) => {
    expect(errorsOf({ ...validForm, annualIncome })).toEqual(['annualIncome'])
  })

  it('연소득 경계값 0·1,000,000과 나이 경계값 15·39는 통과한다', () => {
    expect(newChatSchema.safeParse({ ...validForm, annualIncome: '0', age: '15' }).success).toBe(true)
    expect(newChatSchema.safeParse({ ...validForm, annualIncome: '1000000', age: '39' }).success).toBe(true)
  })

  it.each([['SEOUL'], ['1168'], ['116800']])('지역 코드 %s처럼 5자리 숫자가 아니면 실패한다', (region) => {
    expect(errorsOf({ ...validForm, region })).toEqual(['region'])
  })

  it('목록에 없는 enum 값은 실패한다', () => {
    expect(errorsOf({ ...validForm, major: 'MEDICINE' })).toEqual(['major'])
  })

  it('숫자 앞뒤 공백은 무시한다', () => {
    const result = newChatSchema.safeParse({ ...validForm, age: ' 24 ' })

    expect(result.data?.profile.age).toBe(24)
  })
})

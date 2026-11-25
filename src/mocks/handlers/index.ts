// 기능 키별 mock 핸들러 묶음. VITE_MOCK_FEATURES로 골라 등록한다
import type { HttpHandler } from 'msw'
import type { MockFeature } from '../features'
import { agentHandlers } from './agent'
import { chatHandlers } from './chat'
import { guideHandlers } from './guides'
import { policyHandlers } from './policies'
import { regionHandlers } from './regions'
import { scrapHandlers } from './scraps'
import { sessionHandlers } from './sessions'
import { summaryHandlers } from './summary'

export const handlersByFeature: Record<MockFeature, HttpHandler[]> = {
  sessions: sessionHandlers,
  chat: chatHandlers,
  agent: agentHandlers,
  policies: policyHandlers,
  regions: regionHandlers,
  summary: summaryHandlers,
  guides: guideHandlers,
  scraps: scrapHandlers,
}

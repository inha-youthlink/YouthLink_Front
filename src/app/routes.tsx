// 라우트 정의: / (첫 화면), /chat/:sessionId (대화). 앱과 테스트가 같은 정의를 쓴다
import { Navigate, type RouteObject } from 'react-router'
import { AppLayout } from './layout/AppLayout'
import { ChatPage } from './pages/ChatPage'
import { HomePage } from './pages/HomePage'

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'chat/:sessionId', element: <ChatPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]

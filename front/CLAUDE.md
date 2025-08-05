# CLAUDE.md

이 파일은 이 저장소의 코드 작업 시 Claude Code (claude.ai/code)에게 가이드를 제공합니다.

## 프로젝트 개요

이 프로젝트는 도구, RAG(검색 증강 생성), 다중 대화 관리를 지원하는 실시간 채팅 인터페이스를 제공하는 React 기반 LLM 챗봇 프론트엔드 애플리케이션입니다. 앱은 실시간 메시징을 위한 WebSocket과 데이터 지속성을 위한 REST API를 통해 백엔드 서버와 통신합니다.

## 주요 개발 명령어

```bash
# 의존성 설치
npm install

# 개발 서버 시작
npm run dev

# 프로덕션 빌드
npm run build

# 린팅 실행
npm run lint

# 프로덕션 빌드 미리보기
npm run preview
```

## 아키텍처 개요

### 핵심 기술 스택
- **React 19.1.0** with TypeScript - UI 구현
- **Vite** - 빌드 도구 및 개발 서버
- **WebSocket** - 실시간 메시지 스트리밍
- **REST APIs** - 대화, 도구, RAG 관리

### 애플리케이션 구조

애플리케이션은 `App.tsx`에서 중앙 집중식 상태 관리를 하는 전형적인 React 패턴을 따릅니다:

1. **WebSocket 연결**: 실시간 업데이트를 위한 지속적인 연결 유지
2. **메시지 상태**: 효율적인 업데이트를 위해 대화 ID별로 별도 저장
3. **API 서비스**: `/src/services/` 아래 별도 서비스 파일로 추상화

### 주요 아키텍처 결정사항

1. **메시지 저장**: 메시지는 대화 ID를 키로 하는 `messagesByConversation` 객체에 저장됩니다. 이는 채팅 메타데이터와 분리되어 있어 전체 채팅 목록을 다시 렌더링하지 않고도 효율적인 업데이트가 가능합니다.

2. **WebSocket 프로토콜**: 앱은 다음과 같은 메시지 타입을 사용하는 커스텀 WebSocket 프로토콜을 사용합니다:
   - `join`: 대화 룸 참가
   - `leave`: 대화 룸 나가기
   - `chat`: 채팅 메시지 전송
   - `get_messages`: 대화의 메시지 요청
   - `ai_response`: AI 응답 수신

3. **컴포넌트 최적화**: `ChatInterface`는 타이핑 중 불필요한 재렌더링을 방지하기 위해 메모이제이션과 콜백을 사용합니다.

4. **도구 & RAG 통합**: 도구와 RAG는 활성화된 것만 백엔드로 전송되도록 필터링되어 확장 가능한 AI 기능을 지원합니다.

### 환경 설정

`.env.example`에서 `.env` 파일을 생성하세요:
```
VITE_API_HOST=http://localhost:3000
```

WebSocket URL은 API 호스트에서 자동으로 파생됩니다.

### 타입 시스템

애플리케이션은 `/src/types/`에 포괄적인 TypeScript 타입을 가지고 있습니다:
- `chat.ts`: Message, Chat, LLMSettings 타입
- `tool.ts`: 도구 설정 타입
- `rag.ts`: RAG 설정 타입

### 상태 관리

상태는 `App.tsx`에서 React 훅을 사용하여 관리됩니다:
- 채팅 목록 및 활성 채팅 선택
- 대화 ID별로 저장된 메시지
- WebSocket 연결 상태
- 도구 및 RAG 설정
- LLM 설정 (모델, temperature 등)

### API 통합

세 가지 주요 API 서비스:
- `conversationApi.ts`: 대화 CRUD 작업
- `toolApi.ts`: 도구 관리
- `ragApi.ts`: RAG 관리

모든 API는 `config/env.ts`의 기본 URL을 사용합니다.

## 중요한 구현 세부사항

1. **역할 매핑**: 백엔드는 `assistant` 역할로 메시지를 보내지만, 프론트엔드는 `model`을 사용합니다. 이는 WebSocket 메시지 핸들러에서 처리됩니다.

2. **로컬 스토리지 백업**: 앱은 주로 API 지속성을 사용하지만, 오프라인 복원력을 위해 localStorage 백업을 유지합니다.

3. **오류 처리**: WebSocket 재연결은 연결 해제 시 3초 지연으로 자동으로 수행됩니다.

4. **메시지 타입**: 앱은 text, code, image, error, tool_call, tool_result를 포함한 다양한 메시지 타입을 지원합니다.

## 개발 참고사항

- 현재 테스트 프레임워크가 설정되어 있지 않습니다. 유닛 테스트를 위해 Vitest나 Jest 추가를 고려하세요.
- 앱은 프레임워크 없이 커스텀 CSS를 사용합니다. 컴포넌트 스타일은 해당 컴포넌트와 함께 위치합니다.
- WebSocket 연결 상태는 디버깅을 위해 헤더에 표시됩니다.
- 앱은 봇 응답 완료 후 자동으로 입력 필드에 포커스를 맞춥니다.
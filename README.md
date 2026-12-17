# meme

Vanilla JS, Vite, Netlify Functions로 구성한 멀티모달 채팅 서비스입니다. Node 22.12 이상에서 실행하세요.

## 로컬 실행

1. `npm ci`로 설치합니다.
2. 처음 설정할 때만 `.env.example`을 `.env`로 복사하고 OPENAI_API_KEY를 입력합니다. Codespaces Secrets에 같은 이름으로 등록해도 됩니다. VITE_ 접두사는 사용하지 마세요.
3. `npm run dev`로 실행합니다. Vite 개발 서버가 로컬에서도 /.netlify/functions/chat을 처리합니다.
4. `npm run build`로 dist를 생성합니다. 정적 파일만 배포하면 API가 동작하지 않습니다. GitHub와 연결한 Netlify에서 netlify.toml 설정을 사용하고 Functions 환경 변수에 키를 등록하세요.

## 모델과 사용량

- OPENAI_API_KEY는 웹 검색, 일반 대화, 파일 분석, 이미지 생성에 사용합니다. 이미지 생성 권한이 필요합니다.
- IMAGE_MODEL 기본값은 gpt-image-2.6-flare입니다. 새 이미지는 현재 요청의 텍스트만 사용하며 매번 확인 후 저화질 JPEG 한 장을 생성합니다.
- gpt-6-luna의 추론 강도와 최대 출력 토큰은 Quick none/1200, Deep Think high/10000, Creative low/4096입니다. 웹 검색은 최대 2회입니다. 자동 모드는 질문의 표현과 모델의 도구 선택을 사용합니다. 도구 메뉴로 직접 지정할 수도 있습니다.
- 사진은 Wikimedia Commons에서 검색하고 오류나 빈 결과가 나오면 Openverse로 재시도합니다. 추가 키가 필요 없습니다. 원본 페이지에서 이용 조건과 저작자 표시 요건을 확인하세요.
- Netlify에서 IP별 분당 12회로 제한합니다. CHAT_PER_HOUR(40), IMAGES_PER_HOUR(3)는 함수 인스턴스 메모리에서 IP별로 계산하며 실패한 시도도 포함합니다. 재시작과 수평 확장 시 초기화될 수 있습니다. 공개 서비스에서 결제액 상한을 보장하려면 인증과 영속적인 공유 사용량 저장소가 추가로 필요합니다. 이미지 생성을 끄려면 IMAGES_PER_HOUR=0을 설정하세요.

## 데이터 처리

기록과 첨부는 브라우저의 IndexedDB에 저장합니다. 공유 기기에서는 사이드바에서 대화를 삭제하세요. 일반 대화와 웹 검색은 직전 대화와 첨부를 OpenAI에 다시 보내며 Responses API의 store는 false입니다. 한 번에 한 파일, 대화 전체 합계 약 3 MiB까지 지원합니다. 검색어는 검색 서비스로 전송되고 썸네일은 외부 서버에서 로드됩니다. 민감한 정보는 입력하지 마세요.

## 검증

`node --test`는 모의 API로 서버 동작을 검증합니다. `node --env-file=.env smoke.mjs`는 실제 사진 검색, 웹 검색, 이미지 생성을 각 한 번 실행하며 비용이 발생할 수 있습니다.

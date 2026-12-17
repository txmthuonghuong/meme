# Vanilla JavaScript 및 Vite 작업 규칙

코드 작업 전에 이 문서와 기존 파일 및 설정을 확인하고 필요한 부분만 수정한다.

- HTML, CSS, JavaScript는 각각 별도 파일로 작성한다.
- 프로젝트 루트에 `index.html`과 `vite.config.js` 등 설정 파일을 둔다. 애플리케이션 CSS와 JavaScript는 `src/`에 둔다.
- JavaScript는 ES 모듈로 연결하고 진입 파일인 `src/main.js`에서 CSS를 import해 빌드에 포함한다.
- 외부 JavaScript 라이브러리는 `npm install`로 설치하고 import한다. CDN은 사용하지 않는다.
- Vite 기본 진입점인 루트의 `index.html`과 기본 출력 폴더인 `dist`를 사용한다. 작업 후 `npm run build`로 검증한다.

## GitHub 연동 Netlify 배포

- Build command는 `npm run build`로 설정한다.
- Publish directory는 `dist`로 설정한다.

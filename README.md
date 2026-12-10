# SW FAMILY WEB — V016

아이폰 Safari 및 PC 브라우저에서 사용하는 **보호자 관리 웹 프로젝트**입니다. Android Studio 프로젝트와 분리되어 있으며 Android 소스는 포함하지 않습니다.

## 포함 기능
- 보호자 이메일 가입 및 로그인
- Supabase Auth Health 상태 확인
- 보호자 로그인 후 기기 테이블의 읽기 전용 Data API 검사 (`LIMIT 0`, 실제 행 미조회)
- 자녀 기기 등록번호 발급, 목록 확인 및 연결 해제
- 자녀가 직접 전송한 앱 설치 목록·사용량 보고서 조회 및 삭제
- 요일별 취침·공부·학교 시간표와 하루 한도 정책 저장/조회
- 사용 시간 정책 미리보기
- iPhone Safari 홈 화면 추가를 위한 PWA manifest
- GitHub Pages 자동 배포 workflow

## Supabase 설정
- 프로젝트 URL: `https://yvdvsgvautqoozixalyh.supabase.co`
- 클라이언트 키: 사용자가 제공한 `sb_publishable_...` 공개 키가 `web/config.js`에 반영되어 있습니다.
- `service_role` 또는 `sb_secret_` 키는 포함하지 않습니다.
- 기존 Supabase 테이블/SQL은 재실행하지 마세요. 이번 버전은 SQL 변경이 없습니다.
- Auth Health 검사는 `/auth/v1/health`를 사용합니다.
- 데이터베이스 경로 검사는 보호자 로그인 후 `/rest/v1/sw_family_devices?select=id&limit=0`을 호출합니다. 실제 기기 행은 반환하지 않습니다.
- 데이터 경로 검사 성공은 해당 SELECT 요청 경로가 처리되었음을 뜻하며, 실제 데이터 행의 RLS 격리까지 증명하지는 않습니다.

## GitHub Pages 배포
1. 저장소 루트에 변경 파일을 덮어써서 업로드합니다. `.github` 폴더도 포함해야 합니다.
2. 기본 브랜치가 `main`인지 확인합니다.
3. GitHub 저장소 Settings → Pages → Build and deployment → Source를 `GitHub Actions`로 설정합니다.
4. Actions에서 `SW FAMILY V016 Web Deploy` workflow 실행 결과를 확인합니다.
5. 배포 성공 후 `https://sw84studio-rgb.github.io/sw-family-web/`에서 새 버전을 확인합니다.
6. Supabase Authentication의 Site URL 및 Redirect URLs가 실제 Pages 주소와 일치하는지 확인합니다.

## 테스트
Node.js 22 이상에서 프로젝트 루트에서 실행:

```bash
bash tests/run-web-tests.sh
```

V016: 브라우저 기본 fetch 호출의 수신자 바인딩을 수정했습니다. 로컬 JavaScript 구문 검사 및 자동 테스트 36개 통과. 실제 Chromium에서 통신 모듈의 합성 JSON 응답 수신을 확인했습니다. 전체 페이지·실서버 연결 테스트는 아닙니다. 실제 GitHub Pages 재배포, 브라우저 실계정 로그인, 실제 Supabase RLS 격리 테스트는 자동 테스트와 별개입니다.

## 기능 제한
현재 버전은 보호자 관리 웹 콘솔 시험판입니다. 자녀 기기의 실제 앱 강제 잠금, 상시 인터넷 필터, 실시간 사이트 접속 기록, 자동 정책 동기화, 실시간 푸시는 완성되지 않았습니다. 기존 Family Link를 유지하세요.

# SW FAMILY WEB FULL — V014

아이폰 Safari 및 PC 브라우저에서 사용하는 **보호자 관리 웹 프로젝트 전체본**입니다. Android Studio 프로젝트와 분리되어 있으며 Android 소스는 포함하지 않습니다.

## 포함 기능
- 보호자 이메일 가입 및 로그인
- Supabase 연결 확인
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
- 기존 Supabase 테이블/SQL은 재실행하지 마세요. 추가 SQL은 이 FULL에 포함하지 않았습니다.
- 실제 RLS의 계정별 격리, 이메일 인증 리디렉션, 운영용 CAPTCHA 및 개인정보 보관 정책은 별도 검증이 필요합니다.

## GitHub Pages 배포
1. 이 ZIP을 별도 GitHub 저장소에 압축 해제해 루트 파일로 업로드합니다. `.github` 폴더도 포함해야 합니다.
2. 기본 브랜치가 `main`인지 확인합니다. 다르면 `.github/workflows/deploy-pages.yml`의 브랜치 조건을 실제 기본 브랜치에 맞춥니다.
3. GitHub 저장소 Settings → Pages → Build and deployment → Source를 `GitHub Actions`로 설정합니다.
4. Actions에서 `SW FAMILY V014 웹 전용 배포` workflow를 실행합니다.
5. 배포 성공 후 GitHub Pages가 알려주는 HTTPS 주소를 확인합니다.
6. Supabase Authentication의 Site URL 및 Redirect URLs에 실제 배포 주소를 설정합니다. 실제 주소가 정해지기 전에는 임의 URL을 입력하지 마세요.
7. 아이폰 Safari에서 배포 주소를 열고 공유 메뉴 → 홈 화면에 추가를 선택합니다.

## Android 보호자 APK와 연결
Android 프로젝트는 별도 ZIP `SW_FAMILY_ANDROID_FULL.zip`에 있습니다. Admin APK 최초 실행 시 이 웹 프로젝트의 실제 GitHub Pages HTTPS 주소를 입력합니다. 웹 소스는 Android 프로젝트에 복사·중복 포함하지 않습니다.

## 테스트
Node.js 22 이상에서 프로젝트 루트에서 실행:

```bash
bash tests/run-web-tests.sh
```

현재 로컬 검사: 웹 JavaScript 구문 검사 및 Node 테스트 35개 통과. 실제 Pages 배포, iPhone Safari, Supabase 실계정/RLS 검증은 미실행입니다.

## 기능 제한
현재 버전은 보호자 관리 웹 콘솔 시험판입니다. 자녀 기기의 실제 앱 강제 잠금, 상시 인터넷 필터, 실시간 사이트 접속 기록, 자동 정책 동기화, 실시간 푸시는 완성되지 않았습니다. 기존 Family Link를 유지하세요.

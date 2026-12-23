# PRJ-0344 한눈(GLANCE) 제품·모바일 UX/UI 기준서 v1.2

- 개정일: 2026-12-23
- 상태: 최신 단일 기준 문서
- 우선순위: 기존 v1.0/v1.1 문서보다 우선한다.
- 프로토타입: PRJ-0344_모바일-인터랙티브-프로토타입_v1.2.html
- 제품: 표/CSV 데이터를 차트로 만들고 외부 웹페이지에 임베드하는 반응형 서비스

## 0. 이번 개정의 결정
1. Windows 11 Fluent Design의 차분함, 레이어, 둥근 기하, 일관된 아이콘/타이포그래피를 모바일 UX로 재해석한다.
2. 기존 네이비 + 옅은 자몽 + 중립 회색 팔레트를 유지한다. 녹색/청록색은 사용하지 않는다.
3. 이전 모바일 시안은 대체한다. 이 문서와 v1.2 HTML만 최신 디자인 기준으로 사용한다.
4. 모바일 프로토타입은 클릭·입력·화면 전환이 가능한 UX 검증용 프런트엔드 데모다. 실제 계정·서버 저장·AI API·실제 임베드 배포는 연결되어 있지 않다.
5. 서비스의 본질은 외부 임베드이므로 데스크톱 제작 경험도 유지한다. 모바일은 생성·검토·간단 편집·게시 관리에 최적화한다.

## 1. 디자인 콘셉트
### 이름
GLANCE — Fluent Data Studio

### 한 줄 정의
Windows 11의 정돈된 레이어와 따뜻한 소재감을 빌려, 데이터 제작을 가볍고 명확하게 만드는 모바일 데이터 스튜디오.

### 디자인 원칙
- Calm: 배경은 낮은 채도의 쿨 그레이, 강조색은 중요한 행동에만 사용.
- Effortless: 붙여넣기 → 추천 → 편집 → 게시의 다음 행동을 항상 명확하게.
- Personal: 차트 색상, 제목, 공개 범위를 사용자가 조절.
- Familiar: 익숙한 검색, 카드, 탭, 토글, 바텀시트 패턴.
- Coherent: 같은 컴포넌트·간격·상태 표현을 모든 화면에서 재사용.

### Fluent Design 적용 방식
- Mica-inspired: 앱 기본 배경에 약한 색조와 미세한 명암을 적용. 모바일 OS Mica API를 실제 호출한다는 뜻은 아니다.
- Acrylic-inspired: 메뉴/바텀시트/플로팅 내비게이션 등 일시적 표면에만 반투명 블러를 제한적으로 사용.
- Elevation: 카드와 바텀시트의 깊이는 그림자와 테두리로 구분. 블러 레이어를 여러 겹 중첩하지 않는다.
- Geometry: 주요 카드 20px, 모달 24px, 버튼 14px, 칩 999px 라운드.
- Motion: 짧은 페이드/슬라이드와 버튼 피드백. OS의 reduced-motion 설정 존중.
- Typography: Segoe UI Variable을 우선 선언하고 한글은 Pretendard/Noto Sans KR/system fallback. 라이선스와 플랫폼 설치 여부에 따라 대체.
- Iconography: Fluent 계열의 단순한 선형 아이콘. 의미 없는 장식 아이콘·이모지 금지.

## 2. 색상 및 토큰
| 역할 | 토큰 | 값 |
|---|---|---|
| 브랜드 | Navy 700 | #263B5B |
| 브랜드 강조 | Navy 900 | #192A43 |
| 액센트 | Grapefruit 300 | #F4C7BA |
| 액센트 배경 | Grapefruit 050 | #FBEDE8 |
| 앱 배경 | Mist | #F3F5F9 |
| 표면 | Surface | #FFFFFF |
| 본문 | Ink | #202B3B |
| 보조 텍스트 | Slate | #687386 |
| 테두리 | Line | #E2E6ED |
| 정보 | Blue | #356AA0 |
| 주의 | Amber | #986000 |
| 오류 | Red | #B93838 |

차트 시리즈는 네이비, 자몽, 블루, 라일락, 웜그레이 계열로 구분한다. 상태를 색상 하나로만 표현하지 말고 라벨·아이콘·텍스트를 병행한다.

## 3. 모바일 정보 구조
하단 내비게이션은 4개로 제한한다.
- 홈: 최근 차트, 빠른 시작, 사용 현황
- 만들기: 데이터 붙여넣기/CSV 입력
- 보관함: 저장된 차트 검색·필터·정렬
- 설정: 계정·테마·도움말

편집과 게시/임베드는 독립적인 하단 탭이 아니라 차트 제작 플로우의 단계다.

## 4. 주요 모바일 화면
### 4.1 홈
상단 브랜드/알림/프로필, 새 차트 CTA 히어로, 저장 차트/게시 현황 요약, 최근 작업 차트, 빠른 작업으로 구성한다.

### 4.2 데이터 입력
상단 4단계 표시(데이터 → 추천 → 편집 → 게시), 표 붙여넣기 영역, 샘플 데이터, 행/열/누락값 검사 결과를 제공한다. 첫 행은 열 제목으로 인식한다. 실제 서비스는 CSV 업로드 API 연결이 필요하다.

### 4.3 차트 추천
추천 1순위와 이유를 보여 주고 막대/선/도넛/표 후보를 선택 가능하게 한다. 도넛은 음수·0·누락값·과도한 범주 수에 부적합 안내를 제공한다. 자동 추천은 후보일 뿐 사용자가 최종 선택한다.

### 4.4 차트 편집
차트 미리보기, 제목·설명 편집, 차트 유형 전환, 색상 테마 선택을 제공한다. 축/범례 고급 설정은 MVP 후속 확장으로 분리한다.

### 4.5 게시 및 임베드
공개/링크 공개/비공개를 구분한다. 공개는 갤러리/검색 노출 대상, 링크 공개는 링크 소지자 접근, 비공개는 인증 또는 발급 토큰이 필요하다. 임베드 코드와 공유 링크 복사를 제공한다. 실제 비공개 임베드는 서버 인증과 접근 토큰 검증이 필수다.

### 4.6 보관함
검색, 상태 필터(전체/게시/초안), 최신순 정렬, 차트 편집·공유 진입을 제공한다.

### 4.7 설정
라이트/다크/시스템 테마, 프로필, 도움말, 개인정보 안내를 제공한다. 실제 계정 관리·결제는 서버/인증 연동 후 활성화한다.

## 5. 핵심 사용자 플로우
홈 → 만들기 → 데이터 입력/검사 → 추천 → 편집 → 게시 범위 설정 → 임베드 코드 복사 → 홈/보관함.

예외 흐름:
- 구분자/헤더 판별 실패: 샘플 불러오기와 형식 안내.
- 숫자로 해석할 수 없는 열: 범주형으로 처리하고 사용자 확인.
- 빈 셀: 누락 수 표시, 조용히 삭제하지 않음.
- 도넛 부적합 데이터: 막대/표 추천.
- 복사 실패: 코드를 직접 선택할 수 있도록 노출.
- 서버 저장 실패: 로컬 초안 유지 여부와 재시도 안내(실서비스 구현 항목).

## 6. 컴포넌트 명세
- AppHeader: 브랜드/현재 화면 제목/프로필
- Stepper: 4단계 진행 상태
- PrimaryButton: Navy, 높이 52px, radius 14px
- SecondaryButton: 흰 표면, 1px line, 높이 48px
- SurfaceCard: 흰 표면, radius 20px, 1px border, subtle shadow
- AccentCard: pale grapefruit 배경, CTA용
- SegmentedControl: 선택 상태 Navy 또는 Navy tint
- BottomNavigation: 4개, 하단 safe-area 반영, 아크릴 느낌은 단일 표면
- BottomSheet: 배경 딤 + 단일 시트, radius 24px
- Toast: 복사/저장 등 비차단 피드백
- ChartPreview: 차트 + 접근 가능한 텍스트 요약/표 보기
- StatusPill: 공개/링크/비공개 텍스트와 아이콘 동시 표시

## 7. 반응형·접근성
- 기준 프레임 390×844, 최소 360px 너비 지원.
- 콘텐츠 좌우 패딩 20px, 주요 터치 타깃 44×44px 이상 권장.
- 하단 내비게이션은 safe-area inset 반영.
- 200% 텍스트 확대 및 긴 제목/숫자/한글 줄바꿈 검증.
- 텍스트 대비 WCAG AA 목표, 색상만으로 의미를 전달하지 않음.
- 키보드 포커스, 스크린리더 라벨, reduced motion 지원.
- 차트에는 제목·요약·데이터 표 대체 경로 제공.

## 8. 프로토타입 범위 및 조작 방법
v1.2 HTML에서 하단 탭 이동, 샘플 데이터/직접 입력, 데이터 검사, 차트 유형 변경, 제목·설명·색상 편집, 공개 범위 변경, 임베드/공유 링크 복사, 보관함 검색·필터, 테마 변경, 게시 완료 피드백을 제공한다.

프로토타입은 브라우저 안의 샘플 상태만 사용한다. 로그인, 클라우드 저장, 실제 AI 분석, 결제, 실제 임베드 공개는 수행하지 않는다.

## 9. 개발 수용 기준
- 360–430px 너비에서 가로 스크롤 없이 표시.
- 주요 플로우가 뒤로 가기/단계 이동을 포함해 오류 없이 작동.
- 차트 유형·제목·설명·색상·공개 범위 변경이 미리보기에 반영.
- 게시 완료 후 임베드 코드/공유 링크 복사 또는 대체 선택 UI 제공.
- 키보드/스크린리더 접근성, 명도 대비, reduced-motion 검증.
- 실제 구현에서는 비공개 접근 권한을 서버 측에서 검사하고 URL 은닉에 의존하지 않는다.

## 10. 참고 자료
- Figma Community Mobile Apps: https://www.figma.com/ko-kr/community/mobile-apps?resource_type=files&editor_type=figma
- Figma Mobile UI Kit: https://www.figma.com/templates/mobile-ui-kit/
- Microsoft Windows 11 design principles: https://learn.microsoft.com/en-us/windows/apps/design/design-principles
- Microsoft Windows app best practices: https://learn.microsoft.com/en-us/windows/apps/get-started/best-practices
- Microsoft Acrylic material: https://learn.microsoft.com/en-us/windows/apps/design/style/acrylic
- Microsoft Windows geometry: https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/geometry

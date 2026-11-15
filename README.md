# MailMap

메일용 이미지를 세로 4등분하고, 링크 영역에 이미지맵을 씌운 table 코드를 만드는 도구.

- 기획: [PRD.md](PRD.md)
- 디자인: [DESIGN.md](DESIGN.md)

## 폴더 구조

```
web/            ← 배포 대상 (이 폴더만 올리면 됨)
  index.html
  styles.css
  app.js
prototype/      ← 경험 검증용 프로토타입 (mock 데이터 포함, 배포하지 않음)
```

## 기술 구성

| 영역 | 사용 여부 | 이유 |
|---|---|---|
| HTML / CSS / JS | 사용 | 이미지 자르기(Canvas), 좌표 계산, 코드 생성 모두 브라우저에서 처리 |
| Supabase (DB) | 사용 안 함 | PRD MVP에 저장·불러오기·공유 기능이 없음 |
| Python / FastAPI | 사용 안 함 | 서버에서 처리할 작업이 없음. 이미지는 서버로 전송되지 않음 |
| Gemini API | 사용 안 함 | 링크 영역 자동 인식은 PRD에서 제외됨 |

브라우저 `localStorage`에는 마지막으로 입력한 Base URL만 저장한다 (다음 작업 때 자동 입력용).

다음 기능이 추가되면 위 구성을 다시 검토한다.
- 작업 저장/불러오기, 팀 공유 → Supabase
- 이미지 자동 업로드 → Supabase Storage
- 링크 영역 자동 인식 → Gemini API (키 보호를 위해 FastAPI 경유)

## 로컬 실행

`web/index.html`을 더블클릭하면 브라우저에서 바로 열린다. 빌드 과정은 없다.

## 배포 (Vercel Drop)

1. https://vercel.com/new 에 로그인한다.
2. **`web` 폴더**를 업로드 영역에 끌어다 놓는다. 프로젝트 루트 전체가 아니라 `web` 폴더를 올려야 한다.
3. 배포가 끝나면 나오는 주소로 접속한다.

설정 파일이나 빌드 명령은 필요 없다. 루트의 `index.html`이 그대로 첫 화면이 된다.

## 출시 전 확인 (PRD 11장)

- [ ] 네이버 메일(PC)에서 이미지 틈 없음, 링크가 새 창에서 열림
- [ ] 다음 메일(PC)에서 동일
- [ ] Gmail(PC)에서 동일

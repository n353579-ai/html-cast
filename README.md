# HTML 슬라이드 캐스트

HTML로 만든 PPT를 크롬캐스트로 보내고, 폰/노트북을 리모컨으로 씁니다.

## 쓰는 법
1. `index.html`, `receiver.html`, `sample.html` 을 **https** 로 호스팅 (GitHub Pages 등).
   크롬캐스트가 `receiver.html` 을 직접 불러오므로 인터넷에서 열려 있어야 합니다.
2. PC/안드로이드 **Chrome** 으로 `index.html` 열기 (크롬캐스트와 같은 Wi-Fi).
3. HTML 파일 선택 → **캐스트 시작** → 기기 선택. 슬라이드 내용은 연결로 직접 전송되어 파일을 따로 올릴 필요 없음.
4. ← → / Space / PgUp / PgDn 또는 화면 버튼으로 넘김.

## 제한
- 단일 HTML(이미지·CSS·JS 인라인)만 지원. 외부 상대경로 파일은 안 불러와짐.
- 슬라이드가 키보드(←/→/Space/Home/End) 로 넘어가야 함 (reveal.js 등 대부분 OK).
- iOS Safari는 Presentation API 미지원.

## 로컬 테스트
`python -m http.server 8765` 후 `index.html?test` 와 `receiver.html?test` 를 같은 브라우저 탭 두 개로 열기.

# 내 설정 메모
- 테마/폰트는 cmux(=Ghostty `~/.config/ghostty/config`)와 맞춤: `themes/cmux.json` + settings.json의 theme/font(D2Coding 13, weight 400).
- Ghostty 색을 바꾸면 themes/cmux.json도 같이 갱신할 것.
- 사용자는 항상 한국어 응답을 원함.
- 글자 간격: terminal_cell_width 1.2 (JetBrains Mono 0.6em ÷ D2Coding 0.5em, cmux 자간 재현)
- 레이아웃: `layouts/my-main.json` (main 복제). 사이드바는 `mods/my-side` (sheet-side 복제).
  - 사이드바 위쪽: Spaces 목록 대신 현재 스페이스의 세션(탭) 목록 (part "tabs", ⌘1…⌘9 표시).
  - 스페이스(회사/개인)는 거의 안 바꿈 → 사이드바 하단 칩(색 점+이름 ▾)에서 팝업으로 전환, ⌃1/⌃2 단축키도 그대로. 칩 우클릭 = 현재 스페이스 메뉴(이름 바꾸기·색·닫기).

- 2026-12-14: herdr-space-folders(jankeesvw) 설치. layouts/main-folders.json + mods/space-folders (복사본, 원본 0.1.20 기준). keys.json에 layout:main-folders 섹션 추가. 내 레이아웃 my-main은 그대로.
- 2026-12-14: mods/space-folders/spaces.js — 스페이스 아래 탭 목록에 에이전트 없는 탭(coder 연결 등)도 표시 (agentTabs 필터 대신 전체 탭). 원본 업데이트로 덮어쓰면 다시 적용할 것.
- 2026-12-14: 탭 드래그 순서 바꾸기(끄는 탭이 그림자 진 고스트로 마우스를 따라오고, 나머지 탭은 left/top transition으로 비켜남, 놓으면 제자리로 미끄러진 뒤 tab.move). 상단: mods/sheet-tabs/main.js(this.drag, 측정된 탭 너비로 착지 위치 계산). 사이드바: mods/space-folders/spaces.js(tabDrag·dragTab·dropTab·tabGhost) + main.js(창 mouse move/up, 목록 relative + 고스트 자식). 같은 스페이스 안에서만. 원본 업데이트로 덮어쓰면 다시 적용할 것.
- 2026-12-14: keys.json layout:main-folders에 cmd-alt-←/→ = tab.prev/next(상단 탭), cmd-alt-↑/↓ = space-folders.tabprev/tabnext(사이드바 줄 순서대로, 스페이스 넘어감, wrap). 기존 전역 cmd-alt-화살표(pane.go)는 이 레이아웃에서 가려짐. stepTab은 mods/space-folders/spaces.js.
- 2026-12-14: 이 폴더는 git 저장소. 원격 company=backend-yeonghwan-chang/herdr-config, personal=yeong-hwan/herdr-config (둘 다 private). 앱이 자동 생성하는 파일(AGENTS.md, *.d.ts, data/, layouts/.state/ 등)은 .gitignore. 설정 바꾸면 커밋 후 두 원격 모두에 push.
- 2026-12-14: Cmd+Shift+T = space-folders.reopen (mods/space-folders/reopen.js). 5초마다 탭별 공간·위치·이름·폴더·Claude 세션(hc get 포그라운드 pid → ~/.claude/sessions/<pid>.json)을 기억, 사라진 탭을 닫힌 스택에 쌓음. 다시 열 때 `zsh -ic "ccv --resume <세션>"`(세션 없으면 `ccv`)으로 새 탭을 같은 자리에 만듦. 스택은 메모리에만(앱/모드 재시작 시 비워짐).
- 2026-12-14: ~/.claude.json projects["/Users/ably"].hasTrustDialogAccepted=true (홈에서 ccv 띄울 때 폴더 신뢰 질문 안 나오게).
- 2026-12-14: Cmd+W와 상단 탭 X 버튼 = space-folders.close → 기본 confirm 다이얼로그로 확인 후 tab.close(confirmed). 함수 askClose는 mods/space-folders/reopen.js.
- 2026-12-14: 탭 섹션(mods/space-folders/sections.js). shared "tab-sections"[spaceId] = {list:[{id,name}], of:{tabId: sectionId}}. 섹션 없는 탭이 맨 앞(제목 없음), 그 뒤 섹션 순서. SectionKeeper.keep()이 렌더마다 Herdr 실제 탭 순서를 섹션별로 이어지게 tab.move로 맞추고, 새 탭은 직전에 보던 탭의 섹션에 넣음. 사이드바: 섹션 제목+얇은 선, 탭 우클릭=섹션 메뉴(옮기기/빼기/새 섹션/탭 메뉴), 제목 우클릭=이름 바꾸기·위/아래·삭제, 드래그로 섹션 넘나들기. 상단 탭(sheet-tabs): 섹션 첫 탭 앞에 세로선+섹션명, 드래그로 놓으면 밀어낸 탭의 섹션으로. Cmd+Opt+←→↑↓ 모두 space-folders.tabprev/tabnext(사이드바 순서). 다시 열기도 섹션 복원.
- 2026-12-14: 섹션 수정. 탭 우클릭은 원래 Herdr 메뉴로 복구(섹션 메뉴 제거). 새 섹션 = Spaces 제목줄의 layers 아이콘 버튼(빈 섹션 생성). 섹션 제목(구분선)을 위아래로 끌면 탭 사이로 경계가 스냅되며 이동, 지나간 탭이 위/아래 섹션으로 나뉨(탭 순서 불변, spaces.js secDrag·dragSection·dropSection, sections.js assignSections).

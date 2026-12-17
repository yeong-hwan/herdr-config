# herdr-config

[English](README.md)

터미널과 코딩 에이전트를 관리하는 데스크톱 앱 [Herdr](https://herdr.dev)의 개인 설정입니다. `~/.config/herdr-app`에 둡니다.

기본 레이아웃은 `main-folders`입니다. jankeesvw의 [herdr-space-folders](https://github.com/jankeesvw/herdr-space-folders)에서 출발했고, 크롬식 탭 섹션, 드래그 앤 드롭, 키보드 이동을 더했습니다.

## 주요 기능

- **섹션(탭 그룹).** 크롬 탭 그룹처럼 탭을 이름과 색이 있는 섹션으로 묶습니다.
  - 상단 바에서는 지금 보는 섹션만 펼쳐집니다. 나머지는 색 칩으로 접히고 탭 수가 표시되며, 입력이 필요하거나 끝난 에이전트가 있으면 상태 점이 붙습니다.
  - 사이드바에서는 섹션마다 색 띠가 있는 카드로 보입니다.
- **드래그 앤 드롭.**
  - 상단 바와 사이드바에서 탭 순서를 바꿀 수 있습니다.
  - 탭을 접힌 섹션 위로 끌고 가면 그 섹션이 펼쳐져서 거기에 놓을 수 있습니다.
  - 섹션 이름 칩을 끌면 섹션을 통째로 옮깁니다.
  - 끄는 탭이 자리 근처에 오면 딸깍 붙습니다.
- **머신 → 섹션 → 세션.** 사이드바는 스페이스 단계 없이 현재 머신의 섹션과 탭을 바로 보여줍니다. 다른 머신은 `hc machine add`로 ssh를 통해 붙입니다.
- **Agents 목록.** 상태별(Working / Idle / Done)로 묶고 색 띠와 탭 번호를 달아, 세션 목록과 같은 모양으로 맞췄습니다.
- **닫은 탭 다시 열기.** Cmd+Shift+T로 닫은 탭이나 나눈 화면을 다시 열고, 그 안의 Claude Code 대화를 이어갑니다.
- **조용한 알림.** `quiet-toast` 모드가 "에이전트 완료" 알림을 숨깁니다. 입력이 필요하다는 알림은 그대로 뜹니다.
- **테마.** `themes/cmux.json`은 제 Ghostty 색과 맞췄고, 글꼴은 D2Coding 13입니다.

## 단축키 (`main-folders` 레이아웃)

| 키 | 동작 |
| --- | --- |
| Cmd+1…9 | 현재 스페이스의 n번째 탭으로 이동, 없는 탭이면 아무 일도 없음 |
| Ctrl+1…9 | n번째 섹션의 마지막으로 본 탭으로 이동 |
| Cmd+Opt+화살표 | 사이드바 순서대로 이전 / 다음 탭 |
| Cmd+Z / Cmd+Shift+Z | 탭 이동 기록에서 뒤로 / 앞으로 |
| Cmd+J | 나를 기다리는 다음 에이전트로 이동 (입력 필요 먼저, 그다음 완료) |
| Cmd+N | 새 섹션 (이름을 넣어야 만들어짐) |
| Cmd+W | 나눈 화면이면 포커스된 화면만 닫고, 마지막 화면이면 탭을 닫을지 물음 |
| Cmd+Shift+T | 마지막에 닫은 탭이나 나눈 화면 다시 열기 |
| Ctrl+\` 또는 Shift+Tab | 다음 머신으로 전환 |

Shift+Tab은 터미널보다 먼저 가져가기 때문에, Claude Code에서 권한 모드를 바꾸는 데는 쓸 수 없습니다.

## 저장소 구성

| 경로 | 내용 |
| --- | --- |
| `layouts/main-folders.json` | 기본 레이아웃 |
| `mods/space-folders/` | 사이드바(세션, 섹션, 에이전트)와 위 단축키의 명령 처리 |
| `mods/sheet-tabs-edited/` | 섹션과 드래그가 들어간 상단 탭 바 (Herdr 기본 `sheet-tabs`를 고친 복사본) |
| `mods/quiet-toast/` | 알림 모드 |
| `keys.json` | 단축키 |
| `settings.json` | 앱 설정 (테마, 글꼴, `copy_on_select: false` 등) |
| `themes/` | 색 테마 |
| `AGENTS.local.md` | 바꾼 내용을 날짜별로 적은 메모 |

나머지 모드와 레이아웃은 Herdr에 기본으로 들어 있는 그대로입니다. `AGENTS.md`, `*.d.ts`, `data/`, `shared.json`처럼 앱이 스스로 쓰는 파일은 `.gitignore`에 넣었습니다.

## 설치

### 코딩 에이전트에게 맡기기

Claude Code, Codex처럼 셸 명령을 실행할 수 있는 코딩 에이전트에 아래를 붙여넣으세요.

```text
https://github.com/yeong-hwan/herdr-config 의 Herdr 설정을 ~/.config/herdr-app 에 설치해줘.
1. ~/.config/herdr-app 이 이미 있으면 먼저 ~/.config/herdr-app.bak-<날짜> 로 옮겨. 아무것도 지우지 마.
2. 저장소를 ~/.config/herdr-app 에 clone 해.
3. README.ko.md 와 AGENTS.local.md 를 읽고, 원작자 환경을 전제한 부분
   (`ccv` 별칭, D2Coding 글꼴, `hc machine add` 로 붙인 머신)과 내 환경에 맞게 바꿀 점을 알려줘.
4. Herdr 가 실행 중이면 `herdr-app check mods/space-folders`, `herdr-app check mods/sheet-tabs-edited`,
   `herdr-app status` 를 실행해서 오류가 있으면 알려줘.
5. 마지막으로 `main-folders` 레이아웃을 고르라고(Cmd+Shift+L) 알려줘.
```

### 직접 설치

```sh
# 먼저 기존 설정을 백업
mv ~/.config/herdr-app ~/.config/herdr-app.bak
git clone https://github.com/yeong-hwan/herdr-config ~/.config/herdr-app
```

그다음 Herdr에서 `main-folders` 레이아웃을 고릅니다(Cmd+Shift+L).

일부는 제 환경을 전제로 합니다.
- 다시 열기는 Claude Code를 실행하는 제 zsh 별칭 `ccv`를 씁니다.
- 테마와 글꼴 설정은 D2Coding 글꼴이 있다고 가정합니다.
- 머신 전환은 `hc machine add`로 붙인 머신이 있어야 하고, 머신별 정보는 이 저장소에 없습니다.

Herdr 0.1.2x 기준입니다. Herdr가 바뀌면 모드도 고쳐야 할 수 있습니다.

## 출처

`mods/space-folders`와 `layouts/main-folders.json`은 jankeesvw의 [herdr-space-folders](https://github.com/jankeesvw/herdr-space-folders)(MIT License)에서 출발했습니다.

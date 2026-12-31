# herdr-config

터미널과 코딩 에이전트를 관리하는 [Herdr](https://herdr.dev)의 개인 설정입니다. 크롬식 탭 섹션, 드래그 앤 드롭, 키보드 이동으로 여러 에이전트 세션을 다루기 쉽게 했습니다.

[English](README.md) · [한국어](README.ko.md)

## 설치

Claude Code, Codex처럼 셸 명령을 실행할 수 있는 코딩 에이전트에 아래를 붙여넣으세요.

```text
https://github.com/yeong-hwan/herdr-config 의 Herdr 설정을 ~/.config/herdr-app 에 설치해줘.
1. ~/.config/herdr-app 이 이미 있으면 먼저 ~/.config/herdr-app.bak-<날짜> 로 옮겨. 아무것도 지우지 마.
2. 저장소를 ~/.config/herdr-app 에 clone 해.
3. README.ko.md 를 읽고, 원작자 환경을 전제한 부분("쓰기 전에" 참고)과 내 환경에 맞게 바꿀 점을 알려줘.
4. Herdr 가 실행 중이면 `herdr-app check mods/space-folders`, `herdr-app check mods/sheet-tabs-edited`,
   `herdr-app status` 를 실행해서 오류가 있으면 알려줘.
5. 마지막으로 `main-folders` 레이아웃을 고르라고(Cmd+Shift+L) 알려줘.
```

<details>
<summary>직접 설치하기</summary>

```sh
mv ~/.config/herdr-app ~/.config/herdr-app.bak   # 기존 설정 백업
git clone https://github.com/yeong-hwan/herdr-config ~/.config/herdr-app
```

그다음 Herdr에서 `main-folders` 레이아웃을 고릅니다(Cmd+Shift+L).

</details>

## 단축키

| 키 | 동작 |
| --- | --- |
| `Cmd+1…9` | n번째 탭으로 이동 |
| `Ctrl+1…9` | n번째 섹션의 마지막으로 본 탭으로 이동 |
| `Cmd+Opt+←/→` | 이전 / 다음 탭 |
| `Cmd+Z` / `Cmd+Shift+Z` | 탭 이동 기록에서 뒤로 / 앞으로 |
| `Cmd+J` | 나를 기다리는 다음 에이전트로 이동 (입력 필요 먼저, 그다음 완료) |
| `Cmd+N` | 새 섹션 |
| `Cmd+W` | 나눈 화면이면 포커스된 화면만 닫고, 마지막 화면이면 탭을 닫을지 물음 |
| `Cmd+Shift+T` | 마지막에 닫은 탭이나 나눈 화면을 Claude Code 대화와 함께 다시 열기 |
| ``Ctrl+` `` 또는 `Shift+Tab` | 다음 머신으로 전환 |

`main-folders` 레이아웃에서 동작합니다. `Shift+Tab`은 터미널까지 가지 않으므로, Claude Code에서 권한 모드를 바꾸는 데는 쓸 수 없습니다.

## 기능

- **섹션.** 크롬 탭 그룹처럼 탭을 이름과 색이 있는 섹션으로 묶습니다. 상단 바는 지금 보는 섹션만 펼치고, 나머지는 칩으로 접혀 에이전트가 기다리면 점이 붙습니다.
- **드래그 앤 드롭.** 상단 바와 사이드바에서 탭과 섹션 순서를 바꿉니다. 접힌 섹션 위에 탭을 놓으면 그 섹션으로 옮겨지고, 탭은 자리에 딸깍 붙습니다.
- **머신.** 사이드바는 머신 → 섹션 → 세션 순서로 보여줍니다. 다른 머신은 `hc machine add`로 ssh를 통해 붙입니다.
- **Agents 목록.** 에이전트를 상태별(Working, Idle, Done)로 묶어 보여줍니다.
- **조용한 알림.** 에이전트가 끝나도 알림이 뜨지 않고, 입력이 필요할 때만 뜹니다.
- **Cmd+C로 복사.** 글자를 선택하기만 해서는 복사되지 않습니다.

## 쓰기 전에

일부는 제 환경을 전제로 합니다.

- **다시 열기**는 Claude Code를 실행하는 제 zsh 별칭 `ccv`를 씁니다. `mods/space-folders/reopen.js`에서 바꾸세요.
- **글꼴**은 D2Coding 13(`settings.json`)이고, 테마 `themes/cmux.json`은 제 Ghostty 색과 맞췄습니다.
- **서브에이전트 수**(Agents 줄의 `+2`)는 Claude Code가 `SubagentStart`, `SubagentStop`에서 `hooks/subagents.sh`를 부르도록 `~/.claude/settings.json`에 hook을 넣어야 보입니다.
- **머신**은 `hc machine add`로 각자 컴퓨터에 붙이며, 이 저장소에는 머신 정보가 없습니다.

Herdr 0.1.2x 기준입니다. Herdr가 바뀌면 모드도 고쳐야 할 수 있습니다. 바꾼 내용은 모두 `AGENTS.local.md`에 날짜별로 적어 두었습니다.

## 출처

`mods/space-folders`와 `layouts/main-folders.json`은 jankeesvw의 [herdr-space-folders](https://github.com/jankeesvw/herdr-space-folders)(MIT License)에서 출발했습니다.

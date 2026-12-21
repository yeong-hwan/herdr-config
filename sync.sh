#!/bin/zsh
# Commit everything changed here and push it to both remotes, each with its own gh account.
# Usage: ./sync.sh "message"   (no message: "sync: <changed files>")
set -e
cd "${0:A:h}"
git add -A
if ! git diff --cached --quiet; then
  # personal is public: stop on an IP or a mail address in what's being added.
  if git diff --cached -U0 | grep '^+[^+]' | grep -v noreply | grep -nE '\b[0-9]{1,3}(\.[0-9]{1,3}){3}\b|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[a-z]{2,}'; then
    echo "sync: 위 줄에 IP나 메일 주소가 있어 멈췄습니다. 빼고 다시 실행하세요." >&2
    git reset -q; exit 1
  fi
  git commit -q -m "${1:-sync: $(git diff --cached --name-only | head -5 | tr '\n' ' ')}"
fi
git pull -q --rebase personal main
for p in company:backend-yeonghwan-chang personal:yeong-hwan; do
  r=${p%%:*}; u=${p##*:}
  B=$(printf 'x-access-token:%s' "$(gh auth token -u $u)" | base64)
  git -c credential.helper= -c http.extraHeader="Authorization: Basic $B" push -q $r main
done
git log -1 --oneline

#!/usr/bin/env bash
# 받은 자료를 저장(커밋·푸시). 다른 작업이 먼저 올렸으면 받아온 뒤 앱 가격 파일을 최신 자료로 다시 만들어 올림.
# 사용: bash collect/garak/save.sh "커밋 문구" 경로...
msg="$1"; shift
git config user.name "fruit-dashboard-bot"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
for f in "$@"; do [ -e "$f" ] && git add "$f"; done
git diff --cached --quiet || git commit -q -m "$msg"
git stash push -q --include-untracked >/dev/null 2>&1 && git stash drop -q >/dev/null 2>&1
for i in 1 2 3 4 5 6 7 8; do
  if ! git pull -q --rebase -X theirs; then git rebase --abort >/dev/null 2>&1; sleep $((RANDOM % 20 + 5)); continue; fi
  python collect/garak/to_price.py >/dev/null 2>&1 || true
  python collect/widget/summary.py >/dev/null 2>&1 || true
  # 만든 시각만 다르면 저장하지 않음 (저장할 때마다 용량이 늘고 사이트도 다시 배포됨)
  python collect/garak/only_stamps.py && git checkout -q HEAD -- data/price data/widget.json
  for f in data/price data/widget.json; do [ -e "$f" ] && git add "$f"; done
  git diff --cached --quiet || git commit -q -m "앱 가격 파일 다시 만들기"
  git stash push -q --include-untracked >/dev/null 2>&1 && git stash drop -q >/dev/null 2>&1
  # usePathWalk: 바뀐 줄만 올림
  git -c pack.usePathWalk=true push -q && { echo "저장됨: $msg"; exit 0; }
  sleep $((RANDOM % 20 + 5))
done
echo "저장 실패: $msg"; exit 1

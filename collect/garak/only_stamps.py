"""가격 파일이 저장된 것(HEAD)과 '만든 시각'만 다르면 0, 숫자가 하나라도 바뀌었으면 1로 끝납니다.
save.sh가 새 자료 없이 다시 만든 파일을 또 저장하지 않게 하려고 씁니다 (저장소 용량과 사이트 배포 횟수를 아낌)."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STAMPS = {"fetched_at", "at", "made"}  # 맨 바깥에 있는 시각만 뺌


def git(*a):
    return subprocess.run(["git", "-C", str(ROOT), *a], capture_output=True, check=True).stdout


def body(raw):
    d = json.loads(raw)
    return {k: v for k, v in d.items() if k not in STAMPS} if isinstance(d, dict) else d


def main():
    paths = ["data/price", "data/widget.json"]
    if git("ls-files", "--others", "--exclude-standard", "--", *paths).strip():
        return 1
    for f in git("diff", "--name-only", "HEAD", "--", *paths).decode().split():
        p = ROOT / f
        if not p.exists() or body(p.read_bytes()) != body(git("show", f"HEAD:{f}")):
            return 1
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # 견줄 수 없으면 예전처럼 저장
        print("비교 실패, 그대로 저장:", e)
        sys.exit(1)

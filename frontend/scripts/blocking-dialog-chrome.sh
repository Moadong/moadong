#!/usr/bin/env bash
set -eu

# Playwright의 Linux channel: 'chrome'이 사용하는 경로. 테스트에서는 임시 경로를 넘긴다.
chrome=${1:-/opt/google/chrome/chrome}
if [[ ! -x "$chrome" ]]; then
  npx --no-install playwright install chrome
fi
if [[ ! -x "$chrome" ]]; then
  echo "Chrome 실행 파일을 확인할 수 없습니다: $chrome" >&2
  exit 1
fi
"$chrome" --version

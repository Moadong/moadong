#!/usr/bin/env bash
# 실제 Chrome이나 패키지 관리자를 건드리지 않고 CI 준비 단계를 검증한다.
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export PATH="$tmp:$PATH"
printf '%s\n' '#!/bin/sh' 'test "$1" = --version && echo version' > "$tmp/google-chrome"
cat > "$tmp/npx" <<'MOCK'
#!/usr/bin/env bash
set -eu
[[ "$*" == "--no-install playwright install chrome" ]] || exit 2
echo install
case "$scenario" in
  install|not-executable) cp "$(dirname "$0")/google-chrome" "$target" && chmod +x "$target" ;;
  broken) exit 1 ;;
  missing) exit 0 ;;
  *) exit 2 ;;
esac
MOCK
chmod +x "$tmp/npx" "$tmp/google-chrome"

# PATH에는 항상 google-chrome이 있어도 Playwright의 실제 경로를 검사해야 한다.
for scenario in present install not-executable broken missing version-error; do
  export scenario target="$tmp/$scenario"
  case "$scenario" in
    present) cp "$tmp/google-chrome" "$target" ;;
    not-executable) touch "$target" ;;
    version-error) printf '%s\n' '#!/bin/sh' 'exit 3' > "$target"; chmod +x "$target" ;;
  esac
  status=0
  output=$(bash blocking-dialog-chrome.sh "$target" 2>"$tmp/stderr") || status=$?
  case "$scenario" in
    present) expected=version; code=0 ;;
    install|not-executable) expected=$'install\nversion'; code=0 ;;
    broken|missing) expected=install; code=1 ;;
    version-error) expected=''; code=3 ;;
  esac
  if [[ "$status" != "$code" || "$output" != "$expected" ]]; then
    echo "FAIL $scenario (exit $status): $output" >&2
    cat "$tmp/stderr" >&2
    exit 1
  fi
  echo "PASS $scenario"
done

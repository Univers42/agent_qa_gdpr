#!/bin/sh
# One pass of every browser-side tool on one site, outputs in one folder, then the summary.
#
#   tools/run-all.sh <base URL> <pages comma-separated> <out dir> [repo path] [--live]
#
#   base   https://example.org/ (pages are appended: "index" -> index.html, a name ending in / is used as is;
#          set INDEX= for sites whose home page is "/")
#   repo   optional: the source repository, scanned with tools/docker/code-scan.sh
#   --live also runs the Docker scans that send many requests (OWASP ZAP baseline, testssl.sh, EDPS WEC).
#          Only on hosts you are allowed to scan.
set -u
here=$(cd "$(dirname "$0")" && pwd)
B="$1"; P="$2"; OUT="$3"; REPO="${4:-}"; LIVE="${5:-}"
[ "$REPO" = "--live" ] && { LIVE=--live; REPO=""; }
mkdir -p "$OUT"
L=$(echo "$B" | sed -E 's#^https?://##; s#[/:]+#_#g; s#_$##')
IX="${INDEX-index.html}"
run() { echo; echo "### $*"; "$@"; }
run node "$here/consent.mjs" --base "$B" --pages "$P" --index "$IX" --out "$OUT" --label "$L"
run node "$here/forms.mjs"   --base "$B" --pages "$P" --index "$IX" --out "$OUT" --label "$L"
run node "$here/notice.mjs"  --base "$B" --pages "$P" --index "$IX" --out "$OUT" --label "$L" --consent "$OUT/consent-$L.json"
case "$B" in https://*) run node "$here/headers.mjs" --urls "$B" --out "$OUT" --label "$L" --observatory 1 ;; esac
if [ -n "$REPO" ]; then OUT="$OUT/code" run "$here/docker/code-scan.sh" "$REPO"; fi
if [ "$LIVE" = "--live" ]; then
  host=$(echo "$B" | sed -E 's#^https?://([^/]+).*#\1#')
  urls=""; for p in $(echo "$P" | tr ',' ' '); do [ "$p" = index ] && p="$IX"; urls="$urls $B$p"; done
  # shellcheck disable=SC2086
  OUT="$OUT/wec" run "$here/docker/wec.sh" $urls
  OUT="$OUT/zap" run "$here/docker/zap.sh" "$B" 2
  case "$B" in https://*) OUT="$OUT/tls" run "$here/docker/testssl.sh" "$host" ;; esac
fi
run node "$here/summary.mjs" --out "$OUT"

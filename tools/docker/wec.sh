#!/bin/sh
# EDPS Website Evidence Collector 5.0.0 (EUPL-1.2), the European Data Protection Supervisor's inspection tool:
# cookies, web storage, beacons (EasyPrivacy), third-party hosts, HTTPS, forms over plain HTTP, screenshots, HAR.
#   OUT=out/wec tools/docker/wec.sh https://example.org/ https://example.org/contact ...   (first URL = landing page)
# Extra pages are browsed in the same session (WEC does not reset consent between pages).
set -eu
. "$(dirname "$0")/_net.sh"
IMG=code.europa.eu:4567/edps/website-evidence-collector/website-evidence-collector:v5.0.0
first="$1"; shift
links=""; n=0; for u in "$@"; do links="$links -l $u"; n=$((n+1)); done
# shellcheck disable=SC2086
docker run --rm --network "$NET" -e CHROMIUM_USER_FLAGS=--no-sandbox -v "$OUT":/output "$IMG" \
  collect "$first" -o /output/wec --overwrite -q --no-pdf --sleep 2500 --max "$n" $links ${WEC_ARGS:-}
python3 -I - "$OUT/wec/inspection.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
print('WEC', d.get('targetUrl'), 'pages', len(d.get('browsing_history', [])))
print('cookies', len(d.get('cookies', [])), [c.get('name') for c in d.get('cookies', [])][:20])
ls = d.get('localStorage', {}); print('localStorage origins', len(ls), {k: list(v)[:10] for k, v in ls.items()})
print('beacons', len(d.get('beacons', [])), sorted({b.get('url', '')[:80] for b in d.get('beacons', [])})[:10])
h = d.get('hosts', {}); print('third-party request hosts', h.get('requests', {}).get('thirdParty'))
print('unsafe forms (sent over HTTP)', len(d.get('unsafeForms', [])))
print('secure connection', d.get('secure_connection'))
PY

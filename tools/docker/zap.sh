#!/bin/sh
# OWASP ZAP baseline scan (passive rules only: no attack traffic), with a short spider. Findings relevant to the
# security of processing: cookies without flags, missing headers, information leaks, mixed content, PII in URLs.
#   OUT=out/zap tools/docker/zap.sh https://example.org/ [minutes]
set -u
. "$(dirname "$0")/_net.sh"
docker run --rm --network "$NET" -v "$OUT":/zap/wrk:rw ghcr.io/zaproxy/zaproxy:stable \
  zap-baseline.py -t "$1" -m "${2:-2}" -J zap.json -r zap.html -I ${ZAP_ARGS:-}
python3 -I - "$OUT/zap.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
for s in d.get('site', []):
    print('ZAP', s.get('@name'))
    for a in sorted(s.get('alerts', []), key=lambda a: -int(a.get('riskcode', 0))):
        print(f"  risk {a.get('riskdesc','?'):<22} x{len(a.get('instances', [])):<3} {a.get('alert')}")
PY

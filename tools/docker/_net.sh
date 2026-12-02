# Shared by the Docker wrappers. Rootless Docker cannot reach the host's 127.0.0.1: serve local sites inside a user
# network instead (see README, "Local sites and rootless Docker") and set GDPR_DOCKER_NET to that network.
NET="${GDPR_DOCKER_NET:-host}"
OUT="${OUT:-$PWD/out}"
mkdir -p "$OUT" && chmod 777 "$OUT" 2>/dev/null || true

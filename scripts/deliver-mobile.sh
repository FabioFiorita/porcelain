#!/usr/bin/env bash
set -euo pipefail
: "${PROFILE:?Set PROFILE to preview or production}"
: "${PLATFORM:?Set PLATFORM to ios or android}"
: "${EXPO_TOKEN:?Set the EXPO_TOKEN Actions secret for mobile delivery}"
case "$PROFILE" in
  preview) distribution=internal ;;
  production) distribution=store ;;
  *) echo "Unknown mobile delivery profile: $PROFILE" >&2; exit 1 ;;
esac
if [[ "$PROFILE" == production && -z "${RELEASE_TAG:-}" ]]; then
  echo "Production delivers only the latest release; run it from that release's tag." >&2
  exit 1
fi
export APP_VARIANT="$PROFILE"
summary=${GITHUB_STEP_SUMMARY:-/dev/stdout}
label="$PLATFORM $PROFILE"

if [[ -n "${RELEASE_TAG:-}" ]]; then
  latest=$(gh api --paginate "repos/$GITHUB_REPOSITORY/releases?per_page=100" |
    jq -ers 'add | map(select(.draft == false and (.tag_name | startswith("v")))) | max_by(.published_at, .id).tag_name // empty')
  if [[ "$RELEASE_TAG" != "$latest" ]]; then
    echo "Skipped $label for $RELEASE_TAG because the latest release is $latest." >> "$summary"
    exit 0
  fi
fi

commit=$(git rev-parse HEAD)
message="${PROFILE^} $commit"
if [[ "${FORCE_BUILD:-false}" != true ]]; then
  hash=$(eas fingerprint:generate --platform "$PLATFORM" --build-profile "$PROFILE" --json | jq -er '.hash | strings | select(length > 0)')
  while true; do
    matches=$(eas build:list --platform "$PLATFORM" --build-profile "$PROFILE" --channel "$PROFILE" --distribution "$distribution" --fingerprint-hash "$hash" --limit 50 --json)
    if jq -e 'any(.[]; .status == "FINISHED")' <<< "$matches" > /dev/null; then
      eas update --platform "$PLATFORM" --channel "$PROFILE" --environment "$PROFILE" --message "$message" --non-interactive
      echo "Published $label OTA for \`$commit\`." >> "$summary"
      exit 0
    fi
    if ! jq -e 'any(.[]; .status == "NEW" or .status == "IN_QUEUE" or .status == "IN_PROGRESS")' <<< "$matches" > /dev/null; then
      break
    fi
    echo "Waiting for the matching $label build."
    sleep 60
  done
fi

build=$(eas build --platform "$PLATFORM" --profile "$PROFILE" --message "$message" --wait --json --non-interactive |
  jq -er 'if type == "array" then .[0] else . end | .id | strings | select(length > 0)')
echo "Built $label \`$build\` for \`$commit\`." >> "$summary"
if [[ "$PROFILE" == production ]]; then
  if ! eas submit --platform "$PLATFORM" --profile production --id "$build" --wait --non-interactive; then
    echo "Submitting $label \`$build\` failed. Retry it with \`APP_VARIANT=production eas submit --platform $PLATFORM --profile production --id $build\`; a re-run of this job would publish an OTA to the unsubmitted build instead." >> "$summary"
    exit 1
  fi
  echo "Submitted $label \`$build\` to the store's internal testing." >> "$summary"
fi

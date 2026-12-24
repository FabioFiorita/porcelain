#!/usr/bin/env bash
set -euo pipefail
: "${PLATFORM:?Set PLATFORM to ios or android}"
: "${EXPO_TOKEN:?Set the EXPO_TOKEN Actions secret for mobile delivery}"
: "${RELEASE_TAG:?Production delivers only the latest release; run it from the latest release tag.}"
export APP_VARIANT=production
summary=${GITHUB_STEP_SUMMARY:-/dev/stdout}
label="$PLATFORM production"

latest=$(gh api --paginate "repos/$GITHUB_REPOSITORY/releases?per_page=100" |
  jq -ers 'add | map(select(.draft == false and (.tag_name | startswith("v")))) | max_by(.published_at, .id).tag_name // empty')
if [[ "$RELEASE_TAG" != "$latest" ]]; then
  echo "Skipped $label for $RELEASE_TAG because the latest release is $latest." >> "$summary"
  exit 0
fi

commit=$(git rev-parse HEAD)
message="Production $commit"

# EAS gives the Firebase file to its own builders only. Without it here, this machine's fingerprint never matches a build.
if [[ "$PLATFORM" == android ]]; then
  eas env:pull --environment production --non-interactive
  export GOOGLE_SERVICES_JSON="$PWD/.eas/.env/GOOGLE_SERVICES_JSON"
  if [[ ! -s "$GOOGLE_SERVICES_JSON" ]]; then
    echo "EAS gave no GOOGLE_SERVICES_JSON file for the production environment, so $label was not delivered. The variable must exist there and be sensitive, not secret." >> "$summary"
    exit 1
  fi
fi

# A binary uploaded by hand has no finished EAS submission; Google Play then refuses its version code as used.
in_store() {
  local submissions
  submissions=$(eas submit:list --platform "$PLATFORM" --limit 50 --json --non-interactive) || {
    echo "EAS could not say whether the store has $label \`$1\`. Run \`gh workflow run mobile-delivery.yml --ref $RELEASE_TAG\` to check again and submit it if needed." >> "$summary"
    exit 1
  }
  jq -e --arg build "$1" 'any(.[]; .submittedBuild.id == $build and
    (.status == "FINISHED" or .error.errorCode == "EAS_GOOGLE_PLAY_VERSION_CODE_USED"))' <<< "$submissions" > /dev/null
}

submit_to_store() {
  if eas submit --platform "$PLATFORM" --profile production --id "$1" --wait --non-interactive; then
    echo "Submitted $label \`$1\` to the store's internal testing." >> "$summary"
  elif in_store "$1"; then
    echo "The store already has $label \`$1\`." >> "$summary"
  else
    echo "Submitting $label \`$1\` failed. Fix the cause, then run \`gh workflow run mobile-delivery.yml --ref $RELEASE_TAG\` to submit the same build again." >> "$summary"
    exit 1
  fi
}

if [[ "${FORCE_BUILD:-false}" != true ]]; then
  hash=$(eas fingerprint:generate --platform "$PLATFORM" --build-profile production --json | jq -er '.hash | strings | select(length > 0)')
  while true; do
    matches=$(eas build:list --platform "$PLATFORM" --build-profile production --channel production --distribution store --fingerprint-hash "$hash" --limit 50 --json)
    build=$(jq -r 'map(select(.status == "FINISHED")) | max_by(.createdAt).id // empty' <<< "$matches")
    if [[ -n "$build" ]]; then
      eas update --platform "$PLATFORM" --channel production --environment production --message "$message" --non-interactive
      echo "Published $label OTA for \`$commit\`." >> "$summary"
      if ! in_store "$build"; then
        if jq -e --arg build "$build" 'any(.[]; .id == $build and .expirationDate <= (now | todate))' <<< "$matches" > /dev/null; then
          echo "EAS has no record that the store received $label \`$build\`, and the build has expired, so it can't be submitted. If the store doesn't have it, run \`gh workflow run mobile-delivery.yml --ref $RELEASE_TAG -f force_build=true\`, which makes a new build for both platforms." >> "$summary"
        else
          submit_to_store "$build"
        fi
      fi
      exit 0
    fi
    if ! jq -e 'any(.[]; .status == "NEW" or .status == "IN_QUEUE" or .status == "IN_PROGRESS")' <<< "$matches" > /dev/null; then
      break
    fi
    echo "Waiting for the matching $label build."
    sleep 60
  done
fi

build=$(eas build --platform "$PLATFORM" --profile production --message "$message" --wait --json --non-interactive |
  jq -er 'if type == "array" then .[0] else . end | .id | strings | select(length > 0)')
echo "Built $label \`$build\` for \`$commit\`." >> "$summary"
submit_to_store "$build"

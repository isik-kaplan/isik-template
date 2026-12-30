#!/bin/sh
# Installs a build from build.sh on the running emulator or booted simulator, and runs every flow against the stack.
# Usage: e2e/maestro/test.sh <built app or apk>   (from the repo root)
# DEVICE picks the emulator or simulator when more than one is running.
set -eu
app=${1:?the .apk or .app build.sh printed}
here=$(dirname "$0")
# The seeded superuser the login flow signs in as, from the same .env the stack read.
env_file="$here/../../.env"
value() { sed -n "s/^{{ cookiecutter.config_prefix }}__SETUP__SUPERUSER__$1=//p" "$env_file"; }
device=${DEVICE:-booted}
case "$app" in
  *.apk)
    adb ${DEVICE:+-s "$DEVICE"} install -r "$app"
    # A busy emulator has the launcher stop responding, and its dialog covers the app.
    adb ${DEVICE:+-s "$DEVICE"} shell settings put global hide_error_dialogs 1
    ;;
  *.app)
    xcrun simctl install "$device" "$app"
    # Otherwise iOS offers to save each password over the next screen, where the flows can't reach the offer.
    xcrun simctl spawn "$device" defaults write com.apple.WebUI AutoFillPasswords -bool NO
    # A fresh simulator introduces its keyboard on first use, and the introduction swallows what is typed.
    xcrun simctl spawn "$device" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool YES
    xcrun simctl spawn "$device" defaults write com.apple.keyboard.preferences DidShowGestureKeyboardIntroduction -bool YES
    ;;
esac
run() {
maestro ${DEVICE:+--device "$DEVICE"} test "$@" \
  -e SUPERUSER_EMAIL="$(value EMAIL)" \
  -e SUPERUSER_PASSWORD="$(value PASSWORD)" \
  -e AUTH_HOST=auth.{{ cookiecutter.domain }} \
  -e MAILPIT="${MAILPIT:-http://127.0.0.1:8025}" \
{%- if cookiecutter.phone == "required" %}
  -e SMS="${SMS:-http://127.0.0.1:8026}" \
{%- endif %}
  --format junit --output "$here/report.xml"
}
# The flows a report names as failed; all of them when the driver never came up to write one.
unpassed() {
  failed=$(grep '<testcase' "$here/report.xml" 2>/dev/null | grep -v 'status="SUCCESS"' | sed 's/.* file="\([^"]*\)".*/\1/')
  [ -n "$failed" ] || { echo "$here"; return; }
  for flow in $failed; do echo "$here/$(basename "$flow")"; done
}
# A CI emulator or simulator now and then never brings Maestro's driver up, drops it for a moment, or hangs it past a
# step's own wait: only then are the flows that failed tried again, twice at most.
log="$here/.native/maestro.log"
mkdir -p "$here/.native"
flows=$here
for left in 2 1 0; do
  rm -f "$here/report.xml"
  # Unquoted: one word per flow, and none of their names has a space.
  if run $flows >"$log" 2>&1; then
    cat "$log"
    exit 0
  fi
  cat "$log"
  # The report says only "Unknown error" for a lost device; this run's own flow logs name it.
  logs=$(ls -td "$HOME"/.maestro/tests/*/ 2>/dev/null | head -1)
  grep -rqsE "driver not ready in time|Device became unreachable|device offline|Device server died|handler error: Task timed out|Timed out while evaluating UI query" \
    "$log" "$here/report.xml" ${logs:+"$logs"} || exit 1
  [ "$left" -gt 0 ] || exit 1
  flows=$(unpassed)
  echo "Maestro lost its driver; trying again:" $flows
done

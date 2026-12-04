#!/usr/bin/env bash
set -euo pipefail

fixture_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
output_dir="${1:-}"
if [[ -z "$output_dir" ]]; then
  echo "Usage: bash run.sh <new-results-directory> [simulator-udid]" >&2
  exit 2
fi
mkdir -p "$output_dir"
output_dir="$(cd "$output_dir" && pwd)"
result_bundle="$output_dir/StoreKitLocal.xcresult"
if [[ -e "$result_bundle" ]]; then
  echo "Choose a fresh results directory." >&2
  exit 2
fi

xcodebuild -version | tee "$output_dir/xcode-version.txt"
xcrun simctl list devices available -j > "$output_dir/simulators.json"
simulator_id="${2:-}"
if [[ -z "$simulator_id" ]]; then
  simulator_id="$(python3 - "$output_dir/simulators.json" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as source:
    runtimes = json.load(source)["devices"]

ios = [(tuple(map(int, key.split(".iOS-")[1].split("-"))), rows)
       for key, rows in runtimes.items() if ".iOS-" in key]
for _, devices in sorted(ios, reverse=True):
    chosen = next((device for device in devices
                   if device["isAvailable"] and device["name"].startswith("iPhone")), None)
    if chosen:
        print(chosen["udid"])
        break
else:
    sys.exit("No available iPhone simulator.")
PY
)"
fi

xcrun simctl bootstatus "$simulator_id" -b
xcodebuild test \
  -project "$fixture_dir/FoundryStoreKit.xcodeproj" \
  -scheme FoundryStoreKit \
  -configuration Debug \
  -destination "platform=iOS Simulator,id=$simulator_id" \
  -parallel-testing-enabled NO \
  -derivedDataPath "$output_dir/DerivedData" \
  -resultBundlePath "$result_bundle" \
  CODE_SIGNING_ALLOWED=NO | tee "$output_dir/xcodebuild.log"
xcrun xcresulttool get test-results summary --path "$result_bundle" > "$output_dir/tests-summary.json"
python3 - "$output_dir/tests-summary.json" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as source:
    summary = json.load(source)

if summary.get("passedTests") != 2 or summary.get("failedTests") != 0 or summary.get("skippedTests") != 0:
    sys.exit("Expected exactly two passed StoreKit tests without skips.")
PY

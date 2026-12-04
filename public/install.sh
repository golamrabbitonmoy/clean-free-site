#!/bin/bash
# Installs Clean Free, the newest version, into Applications and opens it.
#
#   curl -fsSL https://golamrabbitonmoy.github.io/clean-free-site/install.sh | bash
#
# Downloading with curl doesn't add macOS's "downloaded from the internet"
# mark, so Clean Free opens without the "can't be checked" warning. The script
# checks that the app is signed with the Clean Free certificate before it
# installs anything.
#
# Options (for testing): CLEAN_FREE_APPDIR=/some/folder  CLEAN_FREE_NO_OPEN=1

set -euo pipefail

DMG_URL="https://github.com/golamrabbitonmoy/clean-free-releases/releases/latest/download/Clean-Free.dmg"
APP_NAME="Clean Free.app"
BUNDLE_ID="com.local.diskspace"
IDENTITY="Clean Free Signing"
APPDIR="${CLEAN_FREE_APPDIR:-/Applications}"

say() { printf '\033[1m==>\033[0m %s\n' "$*"; }
die() { printf '\033[31mClean Free install failed:\033[0m %s\n' "$*" >&2; exit 1; }

[[ "$(uname -s)" == "Darwin" ]] || die "Clean Free runs on macOS only."

WORK="$(mktemp -d)"
MOUNT="${WORK}/mount"
cleanup() {
  hdiutil detach "${MOUNT}" -quiet -force >/dev/null 2>&1 || true
  rm -rf "${WORK}"
}
trap cleanup EXIT

say "Downloading Clean Free…"
curl -fL --progress-bar -o "${WORK}/Clean-Free.dmg" "${DMG_URL}" || die "couldn't download ${DMG_URL}"

say "Opening the disk image…"
mkdir -p "${MOUNT}"
hdiutil attach "${WORK}/Clean-Free.dmg" -nobrowse -readonly -noautoopen -mountpoint "${MOUNT}" -quiet \
  || die "couldn't open the disk image"
SRC="${MOUNT}/${APP_NAME}"
[[ -d "${SRC}" ]] || die "the disk image doesn't contain ${APP_NAME}"

# Refuse anything that isn't the real, untouched Clean Free.
codesign --verify --deep --strict "${SRC}" 2>/dev/null || die "the app's signature doesn't check out, so it wasn't installed"
[[ "$(codesign -dvv "${SRC}" 2>&1)" == *"Authority=${IDENTITY}"* ]] || die "the app isn't signed by Clean Free, so it wasn't installed"
VERSION="$(defaults read "${SRC}/Contents/Info" CFBundleShortVersionString 2>/dev/null || echo "?")"

DEST="${APPDIR}/${APP_NAME}"
SUDO=""
mkdir -p "${APPDIR}" 2>/dev/null || true
if [[ ! -w "${APPDIR}" ]] || { [[ -e "${DEST}" ]] && [[ ! -w "${DEST}" ]]; }; then
  say "Your password is needed to install into ${APPDIR}."
  SUDO="sudo"
fi

if pgrep -xq "Clean Free"; then
  say "Closing the running Clean Free…"
  osascript -e "tell application id \"${BUNDLE_ID}\" to quit" >/dev/null 2>&1 || true
  for _ in 1 2 3 4 5 6 7 8 9 10; do pgrep -xq "Clean Free" || break; sleep 0.5; done
fi

say "Installing Clean Free ${VERSION} into ${APPDIR}…"
${SUDO} rm -rf "${DEST}"
${SUDO} ditto "${SRC}" "${DEST}"
${SUDO} xattr -dr com.apple.quarantine "${DEST}" 2>/dev/null || true

if [[ -z "${CLEAN_FREE_NO_OPEN:-}" ]]; then
  say "Opening Clean Free…"
  open "${DEST}"
fi

say "Done. Clean Free ${VERSION} is installed and will update itself from now on."

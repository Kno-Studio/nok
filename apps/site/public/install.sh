#!/bin/sh
# Installs the newest Nok in Applications, or updates it. Your data in ~/.nok stays.
#   curl -fsSL https://nok.hmnsu.in/install.sh | sh
set -eu

API=https://api.github.com/repos/Kno-Studio/nok/releases/latest
FOLDER=${NOK_INSTALL_DIR:-/Applications}

fail() {
  echo "$1" >&2
  exit 1
}

clean_up() {
  hdiutil detach -quiet "$tmp/disk" 2>/dev/null || true
  rm -rf "$tmp" "$new"
}

# In a function, so a download that stops halfway runs nothing.
main() {
  [ "$(uname -s)" = Darwin ] || fail "Nok is only for the Mac."
  [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] || fail "Nok needs a Mac with an M1 chip or later."
  [ -w "$FOLDER" ] || fail "You can't write to $FOLDER. Use https://nok.hmnsu.in/download instead."
  app=$FOLDER/Nok.app
  if pgrep -f "^$app/Contents/MacOS/Nok" >/dev/null; then
    fail "Nok is open. Quit it, then run this again."
  fi

  tmp=$(mktemp -d)
  new=$FOLDER/.Nok-new-$$
  trap clean_up EXIT
  trap 'exit 1' HUP INT TERM

  curl -fsSL "$API" -o "$tmp/release.json" || fail "Can't reach GitHub. Try again."
  read_release() { plutil -extract "$1" raw -o - "$tmp/release.json"; }
  i=0
  while name=$(read_release "assets.$i.name" 2>/dev/null); do
    case $name in *.dmg) break ;; esac
    i=$((i + 1))
  done
  case ${name:-} in *.dmg) ;; *) fail "The newest release has no Mac app yet. Try again soon." ;; esac
  version=$(read_release tag_name)
  digest=$(read_release "assets.$i.digest")

  echo "Downloading Nok ${version#v}"
  curl -fL --progress-bar --retry 3 "$(read_release "assets.$i.browser_download_url")" -o "$tmp/nok.dmg" ||
    fail "The download failed. Try again."
  [ "sha256:$(shasum -a 256 "$tmp/nok.dmg" | cut -d ' ' -f 1)" = "$digest" ] ||
    fail "The download is damaged. Try again."

  hdiutil attach -quiet -nobrowse -readonly -mountpoint "$tmp/disk" "$tmp/nok.dmg"
  # Copied next to the old app first, so a failed copy leaves the old one working.
  ditto "$tmp/disk/Nok.app" "$new"
  codesign --verify --deep --strict "$new" 2>/dev/null || fail "The app is damaged. Try again."
  rm -rf "$app"
  mv "$new" "$app"
  echo "Installed Nok ${version#v} in $FOLDER."
}

main

#!/bin/bash
# Nexo Unity installer for macOS.
#   curl -fsSL https://raw.githubusercontent.com/dv-javi/NexoUnity/main/install.sh | bash
# Downloads the latest release for this Mac, checks its SHA-256 against the release's
# SHA256SUMS.txt, installs it in /Applications (or ~/Applications) and opens it.
# Everything runs inside main(), so a download cut short executes nothing.
set -euo pipefail

# Global, not local: the EXIT trap runs after main() has returned.
NEXO_TMP=""
cleanup() {
  [ -n "$NEXO_TMP" ] || return 0
  hdiutil detach -quiet "$NEXO_TMP/mnt" >/dev/null 2>&1 || true
  rm -rf "$NEXO_TMP"
}
trap cleanup EXIT

main() {
  local repo="dv-javi/NexoUnity" app="Nexo Unity.app" arch version dmg tmp dest expected actual

  fail() { printf '\n✗ %s\n' "$1" >&2; exit 1; }
  step() { printf '→ %s\n' "$1"; }

  [ "$(uname -s)" = "Darwin" ] || fail "Nexo Unity solo funciona en macOS."
  case "$(uname -m)" in
    arm64) arch="aarch64" ;;
    x86_64) arch="x64" ;;
    *) fail "Arquitectura no compatible: $(uname -m)" ;;
  esac

  step "Buscando la última versión…"
  version="$(curl -fsSL "https://github.com/$repo/releases/latest/download/latest.json" \
    | sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([0-9][0-9A-Za-z.+-]*\)".*/\1/p' | head -n 1)"
  [ -n "$version" ] || fail "No se pudo leer la última versión."
  dmg="Nexo.Unity_${version}_${arch}.dmg"

  tmp="$(mktemp -d)"
  NEXO_TMP="$tmp"

  step "Descargando Nexo Unity $version ($arch)…"
  curl -fL --progress-bar -o "$tmp/$dmg" "https://github.com/$repo/releases/download/v$version/$dmg" \
    || fail "No se pudo descargar $dmg."
  curl -fsSL -o "$tmp/SHA256SUMS.txt" "https://github.com/$repo/releases/download/v$version/SHA256SUMS.txt" \
    || fail "La versión $version no publica sumas de verificación; descárgala desde la web de releases."

  step "Verificando la descarga…"
  expected="$(awk -v f="$dmg" '$2 == f || $2 == "*"f { print $1 }' "$tmp/SHA256SUMS.txt")"
  actual="$(shasum -a 256 "$tmp/$dmg" | awk '{ print $1 }')"
  [ -n "$expected" ] && [ "$expected" = "$actual" ] || fail "La suma SHA-256 no coincide: la descarga no es fiable. No se ha instalado nada."

  step "Instalando…"
  hdiutil attach -quiet -nobrowse -readonly -mountpoint "$tmp/mnt" "$tmp/$dmg" || fail "No se pudo abrir el DMG."
  [ -d "$tmp/mnt/$app" ] || fail "El DMG no contiene $app."
  # NEXO_INSTALL_DIR: install elsewhere without opening it (used to test this script).
  dest="${NEXO_INSTALL_DIR:-/Applications}"
  [ -w "$dest" ] || { dest="$HOME/Applications"; mkdir -p "$dest"; }
  osascript -e 'tell application "Nexo Unity" to quit' >/dev/null 2>&1 || true
  rm -rf "${dest:?}/$app"
  ditto "$tmp/mnt/$app" "$dest/$app"
  # Downloaded with curl, so macOS never marks it; cleared anyway in case a previous copy was.
  xattr -dr com.apple.quarantine "$dest/$app" 2>/dev/null || true

  printf '\n✓ Nexo Unity %s instalado en %s\n' "$version" "$dest"
  [ -n "${NEXO_INSTALL_DIR:-}" ] || open "$dest/$app"
}

main "$@"

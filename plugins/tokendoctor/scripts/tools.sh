# Pinned tools the checks fetch when the machine lacks them, verified by the release's published
# SHA-256 (copied from localix-cli's scripts/checks/tools.sh). A new version is a new row.
# shellcheck shell=bash

tools_dir=${TOKENDOCTOR_TOOLS:-${XDG_CACHE_HOME:-$HOME/.cache}/tokendoctor-check}

tool_table() {
  cat <<'ROWS'
gitleaks 8.30.1 darwin-arm64 gitleaks https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_darwin_arm64.tar.gz b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5
gitleaks 8.30.1 darwin-amd64 gitleaks https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_darwin_x64.tar.gz dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709
gitleaks 8.30.1 linux-amd64 gitleaks https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz 551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
gitleaks 8.30.1 linux-arm64 gitleaks https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_arm64.tar.gz e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080
shellcheck 0.11.0 darwin-arm64 shellcheck-v0.11.0/shellcheck https://github.com/koalaman/shellcheck/releases/download/v0.11.0/shellcheck-v0.11.0.darwin.aarch64.tar.gz 339b930feb1ea764467013cc1f72d09cd6b869ebf1013296ba9055ab2ffbd26f
shellcheck 0.11.0 darwin-amd64 shellcheck-v0.11.0/shellcheck https://github.com/koalaman/shellcheck/releases/download/v0.11.0/shellcheck-v0.11.0.darwin.x86_64.tar.gz c2c15e08df0e8fbc374c335b230a7ee958c313fa5714817a59aa59f1aa594f51
shellcheck 0.11.0 linux-amd64 shellcheck-v0.11.0/shellcheck https://github.com/koalaman/shellcheck/releases/download/v0.11.0/shellcheck-v0.11.0.linux.x86_64.tar.gz b7af85e41cc99489dcc21d66c6d5f3685138f06d34651e6d34b42ec6d54fe6f6
shellcheck 0.11.0 linux-arm64 shellcheck-v0.11.0/shellcheck https://github.com/koalaman/shellcheck/releases/download/v0.11.0/shellcheck-v0.11.0.linux.aarch64.tar.gz 68a8133197a50beb8803f8d42f9908d1af1c5540d4bb05fdfca8c1fa47decefc
ROWS
}

tool_platform() {
  os=$(uname -s | tr '[:upper:]' '[:lower:]')
  case $(uname -m) in x86_64 | amd64) arch=amd64 ;; arm64 | aarch64) arch=arm64 ;; *) arch=$(uname -m) ;; esac
  printf '%s-%s\n' "$os" "$arch"
}

tool_sha256() {
  if command -v sha256sum > /dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

# Prints the path of a pinned tool, fetching it into the cache first. A download whose hash
# differs is deleted and fails.
tool() {
  row=$(tool_table | awk -v name="$1" -v platform="$(tool_platform)" '$1 == name && $3 == platform')
  if [ -z "$row" ]; then
    echo "check: no pinned $1 for $(tool_platform) (scripts/tools.sh)" >&2
    return 1
  fi
  # shellcheck disable=SC2086 # the row is six words
  set -- $row
  bin="$tools_dir/$1-$2/$1"
  if [ -x "$bin" ]; then
    printf '%s\n' "$bin"
    return 0
  fi
  echo "check: fetching $1 $2 into $tools_dir" >&2
  part="$tools_dir/.part-$1-$$"
  rm -rf "$part" && mkdir -p "$part/unpacked" || return 1
  if ! curl --proto '=https' --tlsv1.2 -fsSL --retry 2 -o "$part/download" "$5"; then
    rm -rf "$part"
    echo "check: could not download $5" >&2
    return 1
  fi
  got=$(tool_sha256 "$part/download")
  if [ "$got" != "$6" ]; then
    rm -rf "$part"
    echo "check: $5 has SHA-256 $got, expected $6; not used" >&2
    return 1
  fi
  if ! tar -xzf "$part/download" -C "$part/unpacked" "$4"; then
    rm -rf "$part"
    return 1
  fi
  mkdir -p "$tools_dir/$1-$2" && mv "$part/unpacked/$4" "$bin" && chmod +x "$bin" && rm -rf "$part" || return 1
  printf '%s\n' "$bin"
}

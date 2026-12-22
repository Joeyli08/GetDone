#!/bin/sh
# Installs the latest GetDone command line into ~/.local/bin, on macOS or Linux
# (docs/agent.md#命令行):
#
#   curl -fsSL https://joeyli08.github.io/GetDone/install.sh | sh
#
# With GETDONE_FROM set to a GetDone server, the version that server runs, from it
# (docs/design/agent-setup.md#命令行从哪下载).
set -eu

case "$(uname -s) $(uname -m)" in
  "Darwin arm64") file=getdone-macos-arm64 ;;
  "Darwin x86_64") file=getdone-macos-x64 ;;
  "Linux x86_64") file=getdone-linux-x64 ;;
  "Linux aarch64" | "Linux arm64") file=getdone-linux-arm64 ;;
  *)
    echo "不支持这个平台：$(uname -s) $(uname -m)" >&2
    exit 1
    ;;
esac
dir=$HOME/.local/bin
mkdir -p "$dir"
# Written beside it and moved in place: a command line in use is never half written.
if [ -n "${GETDONE_FROM:-}" ]; then
  url="${GETDONE_FROM%/}/cli/$file"
else
  url="https://github.com/Joeyli08/GetDone/releases/latest/download/$file"
fi
curl -fsSL -o "$dir/getdone.part" "$url"
chmod +x "$dir/getdone.part"
mv "$dir/getdone.part" "$dir/getdone"
echo "已安装 $("$dir/getdone" --version)：$dir/getdone"
case ":$PATH:" in
  *":$dir:"*) ;;
  *)
    echo "$dir 不在 PATH 里。把下面一行加进 shell 的配置文件（如 ~/.zshrc 或 ~/.bashrc），再打开新的终端："
    echo "  export PATH=\"\$HOME/.local/bin:\$PATH\""
    ;;
esac

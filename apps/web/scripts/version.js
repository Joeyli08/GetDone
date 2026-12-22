// Fails while any app's version differs from deploy/version, the one version all platforms share.
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const json = (path) => JSON.parse(read(path));
const one = (text, pattern, where) => {
  const match = pattern.exec(text);
  if (!match) throw new Error(`${where}: version not found`);
  return match[1];
};

const version = read("deploy/version").trim();
const found = [
  ["apps/web/package.json", json("apps/web/package.json").version],
  ["apps/site/package.json", json("apps/site/package.json").version],
  ["Cargo.toml", one(read("Cargo.toml"), /\[workspace\.package\][\s\S]*?^version = "([^"]+)"/m, "Cargo.toml")],
  ["apps/desktop/src-tauri/Cargo.toml", one(read("apps/desktop/src-tauri/Cargo.toml"), /^version = "([^"]+)"/m, "apps/desktop/src-tauri/Cargo.toml")],
  ["apps/harmony/AppScope/app.json5", one(read("apps/harmony/AppScope/app.json5"), /"versionName":\s*"([^"]+)"/, "apps/harmony/AppScope/app.json5")],
  ["apps/harmony/entry/oh-package.json5", json("apps/harmony/entry/oh-package.json5").version],
];

const ios = read("apps/ios/App/App.xcodeproj/project.pbxproj");
for (const match of ios.matchAll(/MARKETING_VERSION = ([^;]+);/g)) found.push(["apps/ios/App/App.xcodeproj/project.pbxproj", match[1].trim()]);

const wrong = found.filter(([, value]) => value !== version);
if (wrong.length) {
  console.error(`版本号应为 deploy/version 的 ${version}：`);
  for (const [where, value] of wrong) console.error(`  ${where}: ${value}`);
  process.exit(1);
}

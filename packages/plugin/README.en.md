# @getdone/plugin

[简体中文](README.md)

Types and commands for writing [GetDone](https://github.com/Joeyli08/GetDone) plugins. The quickest start is the template [getdone-plugin-template](https://github.com/Joeyli08/getdone-plugin-template), which already has this package set up. The full guide is [Write a plugin](https://joeyli08.github.io/GetDone/en/guide/plugins) on the website.

```sh
npm install -D @getdone/plugin vite
```

Needs Node.js 22.12 or later.

## Types

The global `nt` and the types of tasks, folders and the other entities, the very ones GetDone uses. Add to `tsconfig.json`:

```json
{ "compilerOptions": { "types": ["@getdone/plugin"] } }
```

```ts
import type { Task } from "@getdone/plugin";

const { tasks } = await nt.data();
const ready: Task[] = tasks.filter((t) => t.status === "ready");
```

The JSON Schema of `plugin.json` is `@getdone/plugin/plugin.schema.json`. `plugin.json` can't have fields of its own, so don't write `$schema` in it: associate the schema in your editor instead, as in VS Code's `.vscode/settings.json`:

```json
{ "json.schemas": [{ "fileMatch": ["plugin.json"], "url": "./node_modules/@getdone/plugin/plugin.schema.json" }] }
```

## Commands

Run them in the plugin's root, where its `plugin.json` is:

| Command | What it does |
|---|---|
| `getdone-plugin build` | Builds each page `plugin.json` names, with its scripts, styles and pictures, into one HTML file with Vite, and packs them with the icons, screenshots, `README.md` and `README.en.md` into `dist/plugin.zip` (not `DEVELOPMENT.md`), unpacked in `dist/plugin/` too |
| `getdone-plugin check [plugin.zip]` | Checks a package, `dist/plugin.zip` unless given: why it can't be installed, or each place it goes against the rules for plugins; the same code GetDone installs plugins with |
| `getdone-plugin check --strict` | Also fails on what goes against the rules; the community list checks this way with the newest version, so run `npm i -D @getdone/plugin@latest` before opening a pull request |

## License

MIT

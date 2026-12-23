// 致谢: the projects GetDone is built on (docs/ui/settings.md).

import { tr } from "../i18n";

type Link = [name: string, url: string];

const SECTIONS: { title: string; projects: Link[] }[] = [
  {
    title: tr("前端与框架"),
    projects: [
      ["React", "https://github.com/facebook/react"],
      ["Vite", "https://github.com/vitejs/vite"],
      ["Tailwind CSS", "https://github.com/tailwindlabs/tailwindcss"],
      ["Tauri", "https://github.com/tauri-apps/tauri"],
      ["Capacitor", "https://github.com/ionic-team/capacitor"],
    ],
  },
  {
    title: tr("UI 与交互"),
    projects: [
      ["Radix UI", "https://github.com/radix-ui/primitives"],
      ["Lucide", "https://github.com/lucide-icons/lucide"],
      ["XYFlow", "https://github.com/xyflow/xyflow"],
      ["ELK.js", "https://github.com/kieler/elkjs"],
    ],
  },
  {
    title: tr("内容与国际化"),
    projects: [
      ["i18next", "https://github.com/i18next/i18next"],
      ["React Markdown", "https://github.com/remarkjs/react-markdown"],
      ["remark-gfm", "https://github.com/remarkjs/remark-gfm"],
    ],
  },
  {
    title: tr("Rust 与数据处理"),
    projects: [
      ["Serde", "https://github.com/serde-rs/serde"],
      ["Tokio", "https://github.com/tokio-rs/tokio"],
      ["rusqlite", "https://github.com/rusqlite/rusqlite"],
      ["UUID", "https://github.com/uuid-rs/uuid"],
      ["Schemars", "https://github.com/GREsau/schemars"],
    ],
  },
  {
    title: "Android",
    projects: [
      ["AndroidX", "https://github.com/androidx/androidx"],
      ["Jetpack Compose", "https://developer.android.com/compose"],
      ["CameraX", "https://developer.android.com/training/camerax"],
      ["ZXing", "https://github.com/zxing/zxing"],
    ],
  },
];

/** 致谢: NextTodo, which GetDone grew from, and the open-source projects it uses. */
export function Thanks() {
  return (
    <div className="thanks-page">
      <section className="group thanks-section">
        <h2>{tr("特别致谢")}</h2>
        <h3>
          <a className="thanks-link" href="https://github.com/JunieXD/NextTodo" target="_blank" rel="noreferrer">
            NextTodo
          </a>
        </h3>
        <p className="thanks-author">{tr("作者：JunieXD")}</p>
        <p>{tr("GetDone 基于 NextTodo 开源项目进行二次开发。感谢原作者的开源贡献，为 GetDone 提供了重要的基础。")}</p>
      </section>
      <section className="group thanks-section">
        <h2>{tr("第三方开源项目")}</h2>
        <p>{tr("感谢以下开源项目及其开发者为 GetDone 提供的技术支持。")}</p>
        {SECTIONS.map(({ title, projects }) => (
          <div key={title} className="thanks-group">
            <h3>{title}</h3>
            <ul>
              {projects.map(([name, url]) => (
                <li key={url}>
                  <a className="thanks-link" href={url} target="_blank" rel="noreferrer">
                    {name}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <hr />
        <p className="thanks-end">{tr("感谢所有开源项目的作者、维护者和贡献者。")}</p>
      </section>
    </div>
  );
}

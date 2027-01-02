# GetDone · 图标设计全套交付包（GD-Design-Kit）

基于你原创的 **GetDone-icons** 整理的可编辑矢量设计系统，图形、渐变与坐标均原样保留。

**风格定位**：Fluent 2 · 浅白 / 深墨双系统 · 蓝青渐变 G + 青绿完成勾（渐变仅用于字标，禁止渐变底）。

## 快速开始

| 需求 | 推荐文件 |
|---|---|
| 浅色系统主图标（白底） | `01_SVG_矢量源文件/gd-icon-app-light.svg` |
| 深色系统主图标（深墨底） | `01_SVG_矢量源文件/gd-icon-app-dark.svg` |
| 网页/文档独立标志 | `01_SVG_矢量源文件/gd-logo-primary.svg` |
| 深色背景单色标志 | `01_SVG_矢量源文件/gd-logo-white.svg` |
| 备选蓝渐变磁贴 | `06_备选方案_FluentBlue/gd-icon-fluent-blue.svg` |
| 查看整套方案 | `预览页.html` 或 `05_预览展示/preview.html` |
| 完整规范 | `04_品牌规范/brand-guidelines.md` |

## 目录结构

```
GD-Design-Kit/
├── 01_SVG_矢量源文件/       15 款可编辑 SVG（浅/深双系统磁贴、圆/紧凑/满幅、透明字标、单色、制图稿）
├── 02_PNG_位图导出/         浅/深 16–2048px PNG + 透明/单色字标 + 浅深社交卡
├── 03_平台适配/
│   ├── ios/                 AppIcon.appiconset（白底）+ GetDoneAppIcon-dark.appiconset（深墨底）
│   ├── android/             mipmap-* 浅/深 ic_launcher + anydpi-v26 自适应 XML
│   ├── web/                 浅/深 favicon 与 PWA 图标
│   ├── macos/               AppIcon.iconset + AppIcon-dark.iconset + getdone.icns
│   └── windows/             getdone.ico + getdone-dark.ico
├── 04_品牌规范/             设计规范 MD + 可视化手册 HTML + design-tokens
├── 05_预览展示/             方案总览页 preview.html
├── 06_备选方案_FluentBlue/  用户原创蓝渐变磁贴备选（单独归档）
├── 预览页.html
└── README.md
```

## 核心参数

- 元素：**G + 完成勾 ✓**，浅色系统纯白圆角磁贴 `#FFFFFF`，深色系统全出血深墨底 `#0B1220`（rx=224 u，与 GL 深色版一致）
- 画布：1024 × 1024 u；浅色磁贴 896 × 896 u，rx = 216 u
- G：圆弧 r=238 u，笔画 104 u，横杠 90 u；完成勾笔画 86 u
- 渐变：G `#23B2FF → #0E86FE → #0A60F4 → #0A4EE6`；勾 `#0BC9DA → #10D6CD → #22E3B5`（仅字标）

## 交接其他 AI 的精简清单

```
README.md
04_品牌规范/brand-guidelines.md
04_品牌规范/design-tokens.json
01_SVG_矢量源文件/gd-logo-primary.svg
01_SVG_矢量源文件/gd-icon-app-light.svg
01_SVG_矢量源文件/gd-icon-app-dark.svg
```

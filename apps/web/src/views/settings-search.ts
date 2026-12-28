// The settings a keyword finds on the settings' home page (docs/ui/settings.md#设置): each names the
// page it is on and, when it is a row of that page, the text the row shows, to scroll to and mark.

import { tr } from "../i18n";
import type { SettingsSection } from "./nav";

export interface SettingItem {
  section: SettingsSection;
  /** What the setting is called, in the interface's language. */
  label: string;
  /** The row's text in its page; `null` for the page as a whole. Defaults to the label. */
  target?: string | null;
  /** Other words for it, in either language. */
  keys?: string[];
}

/** Every setting the search can find, in the order the settings pages list them. */
export const SETTING_ITEMS: SettingItem[] = [
  // 账号
  { section: "account", label: "修改显示名", target: null, keys: ["昵称", "头像", "显示名", "name"] },
  { section: "account", label: "修改用户名", keys: ["用户名", "username", "账号"] },
  { section: "account", label: "修改密码", keys: ["密码", "password"] },
  { section: "account", label: "已登录的设备", keys: ["设备", "登录设备", "退出其他设备"] },
  { section: "account", label: "导出备份", keys: ["备份", "导出"] },
  { section: "account", label: "导入备份", keys: ["备份", "恢复", "导入"] },
  { section: "account", label: "添加账号", keys: ["多账号", "切换账号"] },
  { section: "account", label: "退出登录", keys: ["注销", "退出", "sign out"] },

  // 数据管理
  { section: "import", label: "导入数据", keys: ["import", "导入", "合并", "替换"] },
  { section: "export", label: "导出数据", keys: ["export", "导出", "备份"] },
  { section: "local", label: "纯本地", target: null, keys: ["本机", "离线", "local"] },
  { section: "webdav", label: "WebDAV 同步", target: null, keys: ["网盘", "webdav", "同步", "坚果云", "dav"] },
  { section: "server", label: "自建服务器", target: null, keys: ["server", "服务器", "地址", "自托管"] },
  { section: "server", label: "更改服务器或账号", keys: ["服务器地址", "切换服务器", "退出登录"] },

  // 溯源
  { section: "log", label: "改动记录", target: null, keys: ["历史", "操作记录", "撤销", "history"] },
  { section: "index", label: "任务索引", target: null, keys: ["搜索事项", "编号", "#编号", "index"] },

  // 风格
  { section: "appearance", label: "语言", keys: ["language", "中文", "English", "简体中文"] },
  { section: "appearance", label: "主题", keys: ["theme", "原生", "简洁", "纸张", "玻璃", "皮肤"] },
  { section: "appearance", label: "明暗", keys: ["深色", "浅色", "暗色", "dark", "light", "夜间", "模式"] },
  { section: "appearance", label: "主题色", keys: ["颜色", "配色", "强调色", "accent", "color"] },
  { section: "appearance", label: "主题选项" },
  { section: "appearance", label: "背景", keys: ["壁纸", "图片", "模糊", "渐变", "glass", "玻璃"] },
  { section: "appearance", label: "模糊", keys: ["背景", "玻璃", "blur"] },
  { section: "appearance", label: "卡片不透明度", keys: ["背景", "玻璃", "透明"] },
  { section: "appearance", label: "更换图片", keys: ["背景", "壁纸", "玻璃"] },
  { section: "appearance", label: "事项用列表的颜色", keys: ["文件夹颜色", "任务颜色", "列表颜色", "颜色"] },
  { section: "appearance", label: "显示描述", keys: ["副标题", "描述", "列表"] },
  { section: "appearance", label: "所有事项显示倒数日", keys: ["倒数日", "countdown"] },
  { section: "appearance", label: "界面大小", keys: ["缩放", "zoom", "大小", "字体"] },
  { section: "appearance", label: "文字大小", keys: ["字体", "字号", "大小", "text size", "font"] },
  { section: "appearance", label: "一周的第一天", keys: ["周一开始", "周日开始", "week"] },
  { section: "appearance", label: "节假日", keys: ["放假", "补班", "holiday"] },
  { section: "appearance", label: "时间轴视图", keys: ["日历", "时间轴", "timeline"] },

  { section: "lists", label: "创建默认列表", keys: ["默认列表", "初始化"] },
  { section: "lists", label: "保留最近完成的", keys: ["已完成", "保留最近完成的事项数", "收起"] },
  { section: "lists", label: "完成音效", keys: ["音效", "声音", "sound", "提示音"] },
  { section: "lists", label: "主题的其他音效", keys: ["音效", "主题音效", "声音"] },
  { section: "lists", label: "添加到", keys: ["快速添加到", "快速添加", "默认列表"] },
  { section: "lists", label: "识别剪贴板", keys: ["剪贴板", "clipboard"] },
  { section: "lists", label: "新事项的位置", target: "位置", keys: ["位置", "最前", "最后", "新建"] },
  { section: "lists", label: "提示条", keys: ["撤销", "snackbar", "undo", "改动记录"] },
  { section: "lists", label: "进入编辑", keys: ["编辑", "单击", "双击", "edit"] },
  { section: "lists", label: "点空白处收起", keys: ["详情", "收起", "三栏"] },
  { section: "lists", label: "左滑", keys: ["滑动", "滑动事项", "swipe"] },
  { section: "lists", label: "右滑", keys: ["滑动", "滑动事项", "swipe"] },
  { section: "lists", label: "发送键", keys: ["AI 整理", "Enter", "快捷键", "send"] },

  // 特色功能
  { section: "chain", label: "任务关系串联", keys: ["关系串联", "先后关系", "先后", "前置", "后续", "依赖", "chain"] },
  { section: "chain", label: "一串结束前保留在原处", keys: ["依赖", "完成", "chain"] },
  { section: "tags", label: "标签", target: null, keys: ["tags", "分组", "颜色", "倒数日"] },
  { section: "reminders", label: "有时间的事项", keys: ["默认提醒", "提醒", "截止"] },
  { section: "reminders", label: "仅有日期的事项", keys: ["默认提醒", "全天", "提醒"] },
  { section: "reminders", label: "图标上的数字", keys: ["角标", "徽标", "badge", "应用图标"] },
  { section: "reminders", label: "显示描述", keys: ["通知", "描述"] },
  { section: "reminders", label: "隐藏通知内容", keys: ["通知", "隐私", "隐藏"] },
  { section: "reminders", label: "每日汇总时间", keys: ["汇总", "digest", "每日"] },
  { section: "reminders", label: "未处理时再次提醒", keys: ["再次提醒", "重复提醒", "稍后"] },
  { section: "reminders", label: "弹窗提醒", keys: ["卡片", "弹窗", "提醒"] },
  { section: "reminders", label: "叠放卡片", keys: ["弹窗", "卡片"] },
  { section: "reminders", label: "邮件和推送", target: null, keys: ["邮件", "QQ", "推送", "通知", "Webhook"] },
  { section: "reminders", label: "通知", keys: ["手机通知", "权限"] },
  { section: "reminders", label: "铃声和振动", keys: ["声音", "振动", "通知"] },
  { section: "reminders", label: "准时提醒", keys: ["闹钟", "通知"] },
  { section: "reminders", label: "闹钟模式", keys: ["提醒", "闹钟"] },
  { section: "reminders", label: "持续响铃", keys: ["提醒", "响铃"] },
  { section: "reminders", label: "常驻通知", keys: ["通知", "提醒"] },
  { section: "reminders", label: "自启动和省电", keys: ["后台", "自启动", "省电", "系统"] },

  { section: "widget", label: "桌面上的小组件", target: null, keys: ["小组件", "widget", "添加小组件", "桌面"] },
  { section: "widget", label: "贴边收起", keys: ["小组件", "收起", "边缘"] },
  { section: "widget", label: "快速添加栏", keys: ["小组件", "添加"] },
  { section: "widget", label: "背景颜色", keys: ["小组件", "颜色", "外观"] },
  { section: "widget", label: "文字颜色", keys: ["小组件", "颜色", "外观"] },
  { section: "widget", label: "文字大小", keys: ["小组件", "字体", "字号"] },
  { section: "widget", label: "不透明度", keys: ["小组件", "透明"] },
  { section: "widget", label: "任务时间", keys: ["小组件", "时间"] },

  { section: "plugins", label: "插件", target: null, keys: ["plugins", "内置", "已安装"] },
  { section: "plugins", label: "添加插件", keys: ["从 GitHub 安装", "从文件安装", "安装插件", "plugin", "zip", "repo"] },
  { section: "plugins", label: "开发者模式", keys: ["开发", "插件", "dev"] },
  { section: "plugins", label: "开发服务器", keys: ["开发", "服务器", "插件"] },

  { section: "ai", label: "模型配置", keys: ["AI", "API", "密钥", "模型", "model", "OpenAI"] },
  { section: "ai", label: "保存位置", keys: ["AI", "同步", "仅本机", "服务器", "网盘"] },
  { section: "ai", label: "列表页按钮", keys: ["AI", "按钮", "图标", "显示 AI 整理按钮"] },
  { section: "ai", label: "识别过的图片", keys: ["AI", "图片", "附件", "识别图片"] },
  { section: "ai", label: "接入 agent", keys: ["agent", "MCP", "命令行", "令牌"] },
  { section: "ai", label: "令牌", keys: ["token", "agent"] },
  { section: "ai", label: "命令行", keys: ["CLI", "终端", "agent"] },

  { section: "attachments", label: "压缩图片", keys: ["图片", "照片", "附件", "压缩"] },

  { section: "lock", label: "隐私锁", target: null, keys: ["PIN", "密码", "锁", "lock"] },
  { section: "lock", label: "设置 PIN", keys: ["隐私锁", "PIN", "密码"] },
  { section: "lock", label: "修改 PIN", keys: ["隐私锁", "PIN"] },
  { section: "lock", label: "闲置多久锁定", keys: ["自动锁定", "隐私锁"] },
  { section: "lock", label: "立即锁定", keys: ["锁定", "隐私锁"] },
  { section: "lock", label: "恢复码", keys: ["忘记 PIN", "隐私锁"] },

  { section: "system", label: "日历订阅", keys: ["ical", "订阅", "日历", "订阅链接"] },
  { section: "system", label: "登录时启动", keys: ["开机自启", "自启动", "桌面"] },
  { section: "system", label: "点击图标", target: null, keys: ["托盘", "菜单栏", "小窗", "点击托盘图标", "点击菜单栏图标"] },
  { section: "system", label: "小窗快捷键", keys: ["快捷键", "小窗", "快捷方式"] },
  { section: "system", label: "写入系统日历", keys: ["系统日历", "日历"] },
  { section: "system", label: "删除所有数据", keys: ["清空", "重置", "clear"] },
  { section: "trash", label: "回收站", target: null, keys: ["trash", "已删除", "恢复", "清空回收站"] },

  // 应用信息
  { section: "guide", label: "教程", target: null, keys: ["使用教程", "引导", "帮助", "tutorial", "guide", "help"] },
  { section: "about", label: "App 版本", target: null, keys: ["检查更新", "更新", "升级", "网页版本", "版本", "check"] },
  { section: "about", label: "更新日志", keys: ["更新内容", "changelog", "what's new", "版本更新"] },
  { section: "about", label: "运行日志", keys: ["日志", "log", "反馈"] },
  { section: "open-source", label: "开源地址", target: null, keys: ["GitHub", "开源", "源码", "Star"] },
  { section: "thanks", label: "致谢", target: null, keys: ["感谢", "开源项目", "thanks"] },
];

/** The settings available here whose label, section, row or keywords match every word of `query`, the
 * closest first. */
export function searchSettings(
  query: string,
  available: ReadonlySet<SettingsSection>,
  sectionTitle: (section: SettingsSection) => string,
): SettingItem[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const found: { item: SettingItem; score: number; order: number }[] = [];
  SETTING_ITEMS.forEach((item, order) => {
    if (!available.has(item.section)) return;
    const label = tr(item.label).toLocaleLowerCase();
    const where = item.target === null ? "" : tr(item.target ?? item.label).toLocaleLowerCase();
    const keys = (item.keys ?? []).map((k) => k.toLocaleLowerCase());
    const section = sectionTitle(item.section).toLocaleLowerCase();
    let score = 0;
    for (const word of words) {
      if (label === word) score += 1000;
      else if (label.startsWith(word)) score += 600;
      else if (label.includes(word)) score += 400;
      else if (where.includes(word)) score += 250;
      else if (keys.includes(word)) score += 200;
      else if (keys.some((k) => k.includes(word))) score += 120;
      else if (section.includes(word)) score += 30;
      else return;
    }
    // Shorter names are more often the one meant; ties keep the pages' order.
    found.push({ item, score: score - label.length, order });
  });
  return found.sort((a, b) => b.score - a.score || a.order - b.order).map((f) => f.item);
}

# 提示词模板 · Prompt Templates (Orca Plugin)

适用于 **Orca**（内置 Chat 对话框与终端 Agent）的提示词模板库插件，功能完整复刻 [`zxd-666/codexhost-prompt-templates`](https://github.com/zxd-666/codexhost-prompt-templates)，界面自动跟随 Orca 当前深/浅色主题。

![Prompt Templates Cover](images/cover.png)

## 界面预览

| 快捷选用与一键插入 Chat | 模板管理与深浅色主题自适应 |
| :---: | :---: |
| ![快捷选用](images/picker.png) | ![模板管理](images/manage.png) |

## 安装

### 方式一：Orca CLI（推荐）

```bash
orca plugin install liyuhan7/orca-prompt-templates
```

### 方式二：Orca 客户端界面

打开 **Settings → Plugins**，从 Orca 插件目录搜索安装，或粘贴仓库地址 `https://github.com/liyuhan7/orca-prompt-templates`。

## 核心功能

- **快捷选用（Picker）**：
  - 支持全局快捷键 `Alt+P`、状态栏「提示词」入口及右侧边栏图标快速唤出。
  - 自动聚焦你当前打开的 **Orca 内置 Chat 对话框**（也兼容终端 Agent），无需手动切换目标会话。
  - **固定全局序号 + 5 秒合并直发**：每条模板在选用与管理视图保持一致的全局序号；按数字键 + `Enter` 可直接发送对应提示词到当前 Chat，相邻数字间隔 `< 5s` 自动合并（如先按 `1` 再按 `2` 发送第 12 条）。
  - 单条支持 **一键插入到 Chat 输入框**（保留原有草稿、不自动发送，并自动恢复原剪贴板内容）、**直接发送到 Chat**、**原地编辑**，搜索栏旁 `＋` 支持原地新建。
  - 横向滚动标签栏（支持滚轮横向滚动），搜索与标签组合筛选。
- **模板管理（Manage）**：
  - 模板拖拽排序（手柄拖拽 + 聚焦后 `↑`/`↓` 键），标签长按拖动排序（`Alt + ← / →` 键盘排序），全局同步。
  - 完整新建/编辑弹窗：搜索多选标签下拉框（支持原地新建标签）、`Ctrl/Cmd + Enter` 保存、`Esc` 取消、粘贴富文本自动保留换行、多端冲突提示（载入最新内容 / 改为新建模板）。
  - 删除无需二次确认，提供 **6 秒撤销（Undo）**。
  - 10 条内置双语模板，可隐藏、编辑、删除与撤销，升级不覆盖用户修改。
  - 零依赖 **Excel（`.xlsx`）导入导出**，与 `codexhost-prompt-templates` 表格格式完全兼容（表头：名称 / 标签 / 提示词正文，自动去重）。

## 开发与校验

```bash
orca plugin validate .
orca plugin test .
orca plugin dev load .
```

Windows 原生插入辅助程序源码位于 `scripts/chat-insert.cs`，首次使用时由 Worker 自动调用 Windows 内置 `.NET csc.exe` 编译到用户临时目录缓存（仓库不包含预编译二进制文件）。

[MIT](LICENSE)

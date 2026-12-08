# Orca Rich Text Editor (`test-orca`)

一个简洁现代、零第三方依赖、开箱即用的富文本编辑器（Rich Text Editor）Web 应用，内置 HTML 安全清洗、Markdown 双向/实时转换、本地持久化与自动化测试。

## 功能特性

### 1. 常用排版与格式工具栏
- **标题与段落**：支持 `H1`、`H2`、`H3` 与正文 `P` 切换，工具栏实时高亮当前光标所在块级格式。
- **行内文字样式**：加粗、斜体、下划线、删除线、行内代码（`` `code` ``）。
- **块级与结构元素**：代码块（`<pre><code>`，支持 `Tab` 缩进与 `Enter` 换行）、引用块（`<blockquote>`）、无序列表、有序列表、分割线（`<hr>`）。
- **链接插入与编辑**：内置可视化链接弹窗，支持设置显示文本、安全 URL 校验、新标签页打开以及编辑/移除已有链接。
- **对齐与格式控制**：左对齐、居中、右对齐、两端对齐；一键清除格式；基于历史快照栈的可靠撤销 / 重做。

### 2. 实用辅助能力
- **实时统计**：字数（兼容中英文混排计数）、字符数、不含空格字符数、段落数与预计阅读时间。
- **源码视图与导出**：
  - 支持 **可视化**、**分屏**、**HTML**、**Markdown** 四种视图模式。
  - HTML 源码支持格式化展示、安全清洗后应用回编辑器、一键复制及导出为独立 `.html` 文件。
  - Markdown 源码支持实时 GFM 转换、一键复制及导出为 `.md` 文件。
- **本地自动保存与恢复 / 重置**：
  - 编辑内容与标题自动防抖保存至 `localStorage`，刷新页面自动恢复。
  - 支持保存手动快照、恢复快照、恢复内置示例文档及清空重置（操作均支持撤销）。
- **响应式界面与深浅色主题**：适配桌面与移动端视口，内置浅色 / 深色主题切换。

## 常用快捷键

| 功能 | 快捷键 |
| --- | --- |
| 加粗 / 斜体 / 下划线 | `Ctrl + B` / `Ctrl + I` / `Ctrl + U` |
| 删除线 | `Ctrl + Shift + X` |
| 行内代码 / 代码块 | `Ctrl + E` / `Ctrl + Shift + C` |
| 引用块 | `Ctrl + Shift + Q` |
| 插入 / 编辑链接 | `Ctrl + K` |
| 无序列表 / 有序列表 | `Ctrl + Shift + 8` / `Ctrl + Shift + 7` |
| 插入分割线 | `Ctrl + Shift + H` |
| 标题 H1 / H2 / H3 / 正文 | `Ctrl + Alt + 1 / 2 / 3 / 0` |
| 清除格式 | `Ctrl + \` |
| 撤销 / 重做 | `Ctrl + Z` / `Ctrl + Y`（或 `Ctrl + Shift + Z`） |
| 手动保存本地快照 | `Ctrl + S` |

> macOS 上可使用 `Cmd` 替代 `Ctrl`。

## 环境要求

- Node.js `>= 20.0.0`（零外部 npm 依赖，支持完全离线启动与测试）

## 快速启动

```bash
# 启动本地开发服务器（默认监听 http://127.0.0.1:3000）
npm start

# 指定自定义端口
PORT=8080 npm start

# 监听文件变更自动重启
npm run dev
```

启动后在浏览器访问 `http://127.0.0.1:3000` 即可使用。

## 运行自动化测试

使用 Node.js 内置测试运行器（`node --test`）运行全部单元测试与服务端集成测试：

```bash
npm test
```

测试覆盖范围：
- `tests/sanitizer.test.js`：HTML 清洗、XSS/脚本过滤、安全 URL 校验、HTML 格式化与独立文档导出。
- `tests/markdown.test.js`：HTML 转 GFM Markdown（标题、格式、嵌套列表、代码块、引用、链接与安全清洗）。
- `tests/stats.test.js`：中英文混排字数、字符数、段落数与阅读时间统计。
- `tests/history.test.js`：撤销 / 重做栈、连续输入合并（coalescing）、分支截断与容量上限。
- `tests/storage.test.js`：本地存储读写、快照恢复、主题持久化、损坏数据容错与存储不可用降级。
- `tests/server.test.js`：HTTP 静态资源服务、健康检查、非法方法拦截与路径穿越防护。

## 项目结构

```text
.
├── server.js                  # 零依赖 Node.js HTTP 静态服务
├── public/
│   ├── index.html             # 主页面与语义化界面结构
│   └── styles.css             # 现代响应式样式与浅色/深色主题变量
├── src/
│   ├── app.js                 # 应用主控制器
│   ├── core/
│   │   ├── htmlAst.js         # 轻量纯 JS HTML 解析与序列化器
│   │   ├── sanitizer.js       # HTML/URL 安全清洗与导出构建
│   │   ├── markdown.js        # HTML -> GFM Markdown 转换器
│   │   ├── stats.js           # 中英文文档统计计算
│   │   ├── history.js         # 撤销/重做历史管理器
│   │   ├── storage.js         # localStorage 持久化与快照管理
│   │   └── sampleContent.js   # 默认富文本示例文档
│   └── ui/
│       ├── icons.js           # 内联 SVG 图标集
│       ├── commands.js        # 富文本 DOM 排版指令与状态检测
│       └── dialogs.js         # 链接弹窗、确认弹窗、快捷键指南与 Toast
└── tests/                     # 自动化测试套件（node:test）
```

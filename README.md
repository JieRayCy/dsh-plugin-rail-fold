# dsh-plugin-rail-fold

[中文](#中文说明) | [English](#english)

![dsh-plugin-rail-fold preview](docs/preview.png)

---

## 中文说明

热插拔的 DeepSeek Harness（`dsh`）Web UI 插件：将思考过程、工具调用与助手回复整理到极简左轨时间线中，支持整轮折叠与打断片段自动收起。

### 功能特性

- **整轮自动折叠**：运行期间在清爽的左侧轨道实时展示思考与工具调用；该轮完成后自动将整轮推理与工具调用收起为 `Thought for …`（点击可展开查看）。
- **轮中打断与重引导收起**：当用户在一次响应中途发送新消息打断或纠正方向时，立即将前置已被取代的回复与工具调用折叠为 `Interrupted` / `Stopped`，同时保持当前活跃尾部实时输出，并在结束后独立收起。
- **`Codemode` 智能生命周期**：统一 `run_code` / `cua_run_code` 条目展示，使用 `</>` 图标、`Codemode` 前缀及状态前的内联 `×N calls` 计数，并隐藏冗余的 `Script` 子行（报错或零子调用时保留）；运行中自动展开、思考阶段保持打开，并在下一个工具调用、助手回复或轮次结束时（附带 2 秒缓冲）自动折叠。
- **实时思考与克制时间线**：流式思考展示呼吸节点、3 竖条波形与 3 行摘要预览；中间过程更新使用弱化圆点，仅最终回复保留 DeepSeek 鲸鱼标识。
- **主题安全与可逆**：自动适配 DeepSeek 浅色/深色语义主题 token，禁用或卸载插件后立即恢复原生 DSH 界面。

### 目录结构

```text
├── lib/                 # 插件入口与构建产物（lib/index.js、lib/client.js）
├── scripts/
│   └── build-client.mjs # 零依赖脚本，打包 src/client/*.js -> lib/client.js
├── src/client/          # 模块化客户端源码（样式、折叠逻辑、标签格式化等）
└── tests/               # 单元测试（tests/*.test.mjs）
```

### 开发与测试

```sh
npm run build   # 打包 src/client/*.js -> lib/client.js
npm test        # 运行 tests/*.test.mjs 单元测试
```

### 安装与卸载

从 GitHub 安装：

```sh
dsh plugin --profile web add github:newCman1/dsh-plugin-rail-fold
```

或从本地目录安装：

```sh
dsh plugin --profile web add /path/to/dsh-plugin-rail-fold
```

在插件管理页禁用，或通过命令行移除：

```sh
dsh plugin --profile web remove dsh-plugin-rail-fold
```

---

## English

Hot-pluggable DeepSeek Harness (`dsh`) Web UI plugin that puts reasoning, tool calls, and assistant updates onto a minimal left-rail thread with whole-turn and interrupted-segment folding.

### Features

- **Whole-turn folding**: keeps live thinking and tools on a clean left rail while running, then auto-folds the entire round's reasoning and tool calls into `Thought for …` once settled (click to expand).
- **Mid-turn interrupt & steering**: immediately folds superseded replies and tool calls between human prompts into `Interrupted` / `Stopped`, while keeping the active tail live and giving it its own `Thought for …` toggle on completion.
- **Smart `Codemode` lifecycle**: unifies `run_code` / `cua_run_code` rows with a `</>` glyph, `Codemode` prefix, inline `×N calls` before the status mark, and hidden redundant `Script` sub-rows (preserved on errors or zero-subcall runs). Auto-expands while running, stays open during `Thinking`, and folds cleanly (after a `2s` settle grace) on the next tool call, assistant reply, or turn end.
- **Live thinking & quiet chronology**: streaming reasoning renders a pulsing node, 3-bar wave, and 3-line preview; intermediate updates use muted rail dots while only the final reply carries the DeepSeek whale mark.
- **Theme-safe & reversible**: adapts automatically to light/dark DeepSeek semantic tokens, and removing the plugin restores the stock DSH UI immediately.

### Project Structure

```text
├── lib/                 # Plugin entry & built client bundle (lib/index.js, lib/client.js)
├── scripts/
│   └── build-client.mjs # Zero-dependency bundler: src/client/*.js -> lib/client.js
├── src/client/          # Modular client implementation (styles, folding, label helpers)
└── tests/               # Unit tests (tests/*.test.mjs)
```

### Development

```sh
npm run build   # bundles src/client/*.js -> lib/client.js
npm test        # runs unit tests in tests/*.test.mjs
```

### Install

From GitHub:

```sh
dsh plugin --profile web add github:newCman1/dsh-plugin-rail-fold
```

Or from a local directory:

```sh
dsh plugin --profile web add /path/to/dsh-plugin-rail-fold
```

Disable or remove from the Plugins page or via CLI:

```sh
dsh plugin --profile web remove dsh-plugin-rail-fold
```

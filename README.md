# 亮灯 · dsh-liangdeng

Two small things for the DeepSeek Harness Web UI:

1. **A call popup** — an agent calls the `call_user` tool, and a card appears in the centre of the screen with **确认** (dismiss) and **跳转** (switch to that session).
2. **A lantern dock** — a draggable column of 34×34 session chips. Click one to switch to that session; a chip fills with its colour when the session has an unread completion or is waiting for you.

**Version:** 0.4.7 · **Edition:** public · **Display name:** LiangDeng

## Capability matrix

The two editions share one code lineage, not one feature set.

| Capability | Public | Local |
|---|:---:|:---:|
| Call popup (`call_user`) | ✅ | ✅ |
| Session dock, drag, snap area | ✅ | ✅ |
| Per-chip colour and letter | ✅ | ✅ |
| Chime on/off and volume | ✅ | ✅ |
| Per-session show/hide | ✅ | ✅ |
| Show archived sessions (off by default) | ✅ | ✅ |
| Lit sessions first (most recent first) | ✅ | ✅ |
| Home button (gather scattered chips) | ✅ | ✅ |
| Partner presets (fixed names/colours) | — | ✅ |
| Workspace shortcut button | — | ✅ |
| Auto-detected sound file | — | ✅ |
| Custom audio path | — | ✅ |

This is the **public** edition: it lists the top-level sessions of the current workspace and assigns colours automatically. It does not read project files and has no workspace-specific shortcut.

## Settings

Click the small gear on the top-right corner of the lamp (bottom of the sidebar). There you can:

- turn the chime on or off, and set its volume
- tick each session to show it as a chip; unticked sessions have no chip
- tick **显示已归档伙伴** to list archived sessions too, then tick the ones you want
- tick **亮灯伙伴靠前** to move recently lit sessions to the front; turn it off to restore manual order
- while it is on, dragging inside the box does not change the manual order; turn it off to arrange
- change each session chip's colour and letter

Settings live in this browser only.

## Install

```sh
dsh plugin --profile <your-profile> add github:BaihaiMianbaofang/dsh-liangdeng
```

Or, in the app: **Plugins → Add plugin**, pick this folder. Then reload the page with `Ctrl + Shift + R`.

The plugin declares `dsh.bundle`, so it installs from source with no build step and no dependencies.

## Usage

```txt
call_user(
  from    = "producer",          // who is calling
  title   = "The cut is ready",  // one line, plain language
  body    = "Stills are on disk",// optional second line
  session = "<real session-... id>"  // optional; omit to jump back to the caller; a cs_ alias falls back to the caller
)
```

- **确认** dismisses the card.
- **跳转** switches to the caller's session by default; pass a real `session-...` id to jump elsewhere.
- `Esc` or a click on the backdrop also dismisses it.

### The dock

- Lists the top-level sessions of the current workspace (sub-agents are skipped).
- Each chip shows the first character of the session title; hovering shows the full title.
- Click a chip to switch to that session.
- Drag a chip anywhere; drag it into the dashed box to line chips up 4 per row. The box grows and shrinks with the count.
- Drag the box and every chip inside moves with it (their left/top transition is off while dragging).
- The **回家** button on the box's right gathers every scattered chip back into the box.
- A chip fills with its colour when that session has an unread completion or is waiting for input.

## Limits

- The page must be open. If DSH is closed there is no popup — this is not a system notification.
- Chips are letters, not images. There is no avatar upload.
- Chip positions and the dock layout live in the browser's `localStorage`; pending calls live in the host's memory and are cleared when DSH restarts.
- This edition has no custom audio, no auto-detected sound file, and no workspace shortcut. Only the built-in three-note chime is available.
- The optional rest reminder reads dsh-context's client-side context projections; without dsh-context installed the switch is disabled and says "本功能需要 dsh context 插件".
- Archived sessions are hidden by default. Turn on **显示已归档伙伴** in Settings and tick them to show their chips.

## Requirements

DeepSeek Harness **0.2.3+** (the `/call-panel/*` routes require the host connection admission API).

## License

MIT.

---

# 中文

给 DeepSeek Harness 的网页界面加两样东西：

1. **呼叫弹窗**：agent 调 `call_user`，屏幕中间弹出一张卡片，带【确认】【跳转】。
2. **灯牌**：一排 34×34 的会话小方块，可以拖。点一下切到那个会话；那个会话有未读、或在等你操作时，方块会填上颜色。

**版本：** 0.4.7 · **版本线：** public · **显示名：** 亮灯

## 能力矩阵

两个版本共用一份代码谱系，但功能集不同。

| 能力 | 公开版 | 本机版 |
|---|:---:|:---:|
| 呼叫弹窗（`call_user`） | ✅ | ✅ |
| 灯牌、拖动、吸边区域 | ✅ | ✅ |
| 每个方块的颜色和文字 | ✅ | ✅ |
| 提示音开关、音量 | ✅ | ✅ |
| 按会话勾选显示 | ✅ | ✅ |
| 显示已归档会话（默认关） | ✅ | ✅ |
| 亮灯伙伴靠前（最近亮起优先） | ✅ | ✅ |
| 回家（把散灯收回箱里） | ✅ | ✅ |
| 伙伴预设名（固定名字/颜色） | — | ✅ |
| 工作区快捷入口 | — | ✅ |
| 自动读取工作区里的提示音文件 | — | ✅ |
| 自定义音频路径 | — | ✅ |

这是**公开版**：列出当前工作区的顶层会话，自动配色；不读项目文件，也没有工作区专属入口。

## 设置

点灯牌右上角的小齿轮（侧栏底部）。可以：

- 开关提示音、调音量
- 每个会话前有勾选框；不勾就不显示那盏灯（默认所有非归档会话都勾）
- 勾「显示已归档伙伴」后，归档会话也列出来，再单独勾选
- 勾「亮灯伙伴靠前」，最近亮起的排前面；关掉恢复手动顺序
- 开启时灯箱内拖动不改手动顺序；要手动排先关掉
- 改每个会话方块的颜色和文字

设置只存在这台电脑的浏览器里。

## 安装

```sh
dsh plugin --profile <你的 profile> add github:BaihaiMianbaofang/dsh-liangdeng
```

或者在应用里：**插件 → 添加插件**，选这个文件夹；然后 `Ctrl + Shift + R` 刷新。

插件声明了 `dsh.bundle`，不用构建、没有依赖，直接从源码安装。

## 用法

```txt
call_user(
  from    = "伙伴",          // 谁在叫
  title   = "切图好了",       // 一句话，用人话
  body    = "静帧都在盘里",   // 可选，第二行
  session = "<真实 session-... id>"  // 可选；不填默认跳回调用者自己；cs_ 别名会回退到调用者
)
```

- 【确认】关掉卡片。
- 【跳转】默认切到调用者自己；填了真实 `session-...` 就切到那个会话。
- `Esc` 或点暗底也能关。

### 灯牌

- 列出当前工作区的顶层会话（子会话不列）。
- 方块显示标题首字，悬停看全名。
- 点一下切过去。
- 拖到任意位置；拖进虚线框按 4 列一排排好，箱子随数量伸缩，拖出来就自由。
- 拖灯箱时，箱里的灯一起走（拖动期间关掉灯的 left/top 过渡）。
- 箱子右边有「回家」：点一下，所有散在屏幕上的灯都收回箱里。
- 有未读 / 等你操作时，方块填成它的颜色。

## 限制

- 页面得开着。DSH 关掉不会走系统通知。
- `context-compressed` 诊断日志在 `$DSH_HOME/dsh-call-panel/context-compressed.log`，每行 JSON：time / sessionId / fromPct / toPct / eventId；浏览器 console 的原日志保留。
- 方块是文字，不是头像图片。
- 方块位置和排列记在浏览器 `localStorage`；待确认的呼叫在宿主内存里，DSH 重启就清空。
- 这个版本没有自定义音频、没有自动读取提示音文件、没有工作区快捷入口；只有内置三音。
- 休息提醒读取 dsh-context 的客户端上下文投影；没装 dsh-context 时开关禁用，并提示「本功能需要 dsh context 插件」。
- 归档会话默认不显示；要在设置里勾「显示已归档伙伴」，再单独勾选。

## 要求

DeepSeek Harness **0.2.3+**（`/call-panel/*` 路由要求宿主提供 connection 准入 API）。

## 许可

MIT。

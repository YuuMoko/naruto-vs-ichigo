# 影刃对决

一个轻量的 2D 双人格斗原型，灵感来自快节奏动漫 arena fighter。项目支持本地同键盘双人对战，也支持基于 WebSocket 房间码的在线 1v1 对战。

> 说明：角色和招式使用原创几何图形与占位特效绘制，没有使用官方图片、音频、精灵图或其他版权素材。

## 功能

- 本地双人 1v1 对战
- 在线房间码 1v1 对战
- 旋涡鸣人风格角色与黑崎一护风格角色
- 左右移动、跳跃、冲刺、防御
- 轻击三段连、重击、空中攻击
- HP 与灵压条
- 命中硬直、击退、格挡削减、背后破防
- 角色专属技能：
  - 旋涡鸣人：螺旋丸，近身突进型技能
  - 黑崎一护：月牙天冲，中远距离斩波型技能
- KO、重开、在线离房

## 技术栈

- 原生 HTML / CSS / Canvas
- 原生 JavaScript ES Modules
- Node.js 内置 `node:test`
- `ws`：Node 端 WebSocket 房间服务

## 安装

```bash
npm install
```

## 运行

默认启动本地 + 在线房间服务：

```bash
npm run dev
```

只启动本地静态模式：

```bash
npm run dev:local
```

明确启动在线模式：

```bash
npm run dev:online
```

启动后打开终端输出的地址，默认通常是：

```text
http://localhost:5173
```

## 常用脚本

```bash
npm run dev
npm run dev:local
npm run dev:online
npm run check
npm test
```

`package.json` 里也写了 `gameModes`，用于快速查看模式对应命令：

```json
{
  "local": "npm run dev:local",
  "online": "npm run dev:online",
  "default": "npm run dev",
  "verify": "npm run check && npm test"
}
```

## 本地玩法

打开页面后默认就是本地模式，不需要创建房间。

### 旋涡鸣人

| 操作 | 按键 |
| --- | --- |
| 左右移动 | `A` / `D` |
| 跳跃 | `W` |
| 防御 | `S` |
| 轻击 | `J` |
| 重击 | `K` |
| 螺旋丸 | `L` |
| 爆发 | `S + L` |
| 冲刺 | `Shift` 或 `U` |

### 黑崎一护

| 操作 | 按键 |
| --- | --- |
| 左右移动 | `←` / `→` |
| 跳跃 | `↑` |
| 防御 | `↓` |
| 轻击 | `/` 或 `,` |
| 重击 | `.` |
| 月牙天冲 | `Enter` |
| 爆发 | `↓ + Enter` |
| 冲刺 | 右 `Shift` |

## 在线玩法

在线模式使用房间码连接两个浏览器客户端。

1. 玩家 A 打开页面，点击 `创建房间`。
2. 页面显示 4 位房间码。
3. 玩家 B 打开同一个服务器地址，输入房间码并点击 `加入房间`。
4. 两名玩家都加入后自动开始对战。
5. 在线模式下双方都可以使用左侧键位操作自己的角色。
6. 按 `R` 或点击 `重新开始` 会请求服务器重开本房间对局。

在线模式采用服务器权威状态：客户端发送输入，服务器运行核心战斗逻辑并广播状态。

## 部署提示

部署到服务器时推荐使用：

```bash
npm run start
```

服务会同时提供：

- 静态页面：`http://你的服务器:端口`
- WebSocket 房间服务：`ws://你的服务器:端口/ws`

如果需要指定端口，可以设置 `PORT` 环境变量。

PowerShell 示例：

```powershell
$env:PORT=8080; npm run start
```

Bash 示例：

```bash
PORT=8080 npm run start
```

如果使用反向代理，请确保代理 WebSocket 升级请求到 `/ws`。

## 项目结构

```text
.
├── index.html
├── package.json
├── scripts
│   ├── dev-server.mjs
│   └── onlineRooms.mjs
├── src
│   ├── fightingCore.js
│   ├── main.js
│   └── styles.css
└── test
    ├── fightingCore.test.js
    └── onlineRooms.test.js
```

## 核心文件说明

- `src/fightingCore.js`：确定性战斗核心，包含角色状态、移动、攻击时序、命中、格挡、能量、KO。
- `src/main.js`：Canvas 渲染、键盘输入、本地/在线模式切换、WebSocket 客户端逻辑。
- `scripts/dev-server.mjs`：静态文件服务和可选 WebSocket 服务。
- `scripts/onlineRooms.mjs`：在线房间、玩家分配、输入同步、服务器权威状态循环。
- `test/*.test.js`：战斗核心和在线房间服务测试。

## 验证

```bash
npm run check
npm test
```

当前测试覆盖：

- 移动边界
- 跳跃和落地
- 朝向更新
- 轻击连段窗口
- 命中范围
- 防御有效性和背后破防
- 受击、击退、能量增长
- 空中攻击
- 螺旋丸和月牙天冲差异
- KO 和重开
- 在线房间创建、加入、输入推进、重开

## 当前限制

- 这是原型，不是完整商业格斗游戏。
- 在线模式没有账号、匹配大厅、观战、重连或反作弊。
- 网络同步是服务器权威状态广播，尚未实现回滚网络代码。
- 角色模型和技能效果都是轻量几何占位绘制。

## 后续可做

- 给螺旋丸和月牙天冲增加更清晰的命中反馈。
- 做轻量投射物系统，让月牙天冲真正飞行。
- 给两名角色做更多差异化数值。
- 加房间码复制按钮和延迟显示。
- 增加断线重连和房间列表。

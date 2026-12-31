# 烬海悬灯　Wickbound Skies

**v1.0.0 · 离线单人 · Windows x64 / PC 浏览器 · 简体中文**

[**下载 Windows 桌面版**](https://github.com/yuwan66-oh/WickboundSkies/releases/download/v1.0.0/WickboundSkies-1.0.0-Windows-x64.zip)　[全部下载与发行说明](https://github.com/yuwan66-oh/WickboundSkies/releases/tag/v1.0.0)　[Web 版](https://github.com/yuwan66-oh/WickboundSkies/releases/download/v1.0.0/WickboundSkies-1.0.0-Web.zip)　[SHA-256](https://github.com/yuwan66-oh/WickboundSkies/releases/download/v1.0.0/SHA256SUMS.txt)

> 朋友试玩请下载 **Windows-x64.zip**。先把整个 ZIP 完整解压，再运行文件夹里的 `WickboundSkies.exe`。GitHub 自动附带的 Source code 是开发用源码。

![篆阵师 · 月下山门](assets/art/scribe.webp)

赤尾已经举刀，金猊卫的横扫也快到了。用逐风斩把它推过去，留一点灵火给自己踏步。到雨市时，同一道雷能穿过三口钟。到了归墟，你得再想一层。烛龙会把你这一轮最后的攻击还给你。

三位执灯人从一副十张牌的起始构筑出发，走过三幕十八战。可收集 84 种基础牌及其 84 种强化形态、42 枚遗物和 28 枚徽章。首通开放无尽长阶与每日悬灯试炼。

## 开始游戏

| 场景 | 操作 |
| --- | --- |
| Windows 10 / 11 x64 | [下载 Windows ZIP](https://github.com/yuwan66-oh/WickboundSkies/releases/download/v1.0.0/WickboundSkies-1.0.0-Windows-x64.zip)，右键选择「全部解压」。打开 `WickboundSkies-win32-x64`，双击 `WickboundSkies.exe`。保留旁边的资源、DLL 和语言文件。无需安装器、账号或 Node.js。 |
| 首次运行的提示 | 本作未购买商业代码签名证书。若 SmartScreen 仅提示应用未知，确认从本项目下载并信任后，可点「更多信息 → 仍要运行」。如报告具体威胁，请停止操作。 |
| 桌面浏览器 | 在有 Node.js 的电脑上完整解压 [Web ZIP](https://github.com/yuwan66-oh/WickboundSkies/releases/download/v1.0.0/WickboundSkies-1.0.0-Web.zip)。Windows 双击 `Play-Web.cmd`，也可在 `WickboundSkies-Web` 目录运行 `node serve.mjs`。本机访问 `http://127.0.0.1:4192/`，窗口保持开启，结束用 Ctrl+C。 |

[先读我 · 30 秒上手](docs/先读我-游玩说明.txt)　[完整键位与存档](docs/QUICKSTART.txt)　[发行说明](docs/发行说明-v1.0.0.md)

请使用支持 WebGL 2、已开启硬件加速的横屏设备。基准画幅 1600 × 900，其他长宽比会保留完整画面。首次点灯会准备本地纹理与着色器。浏览器中请先按键或单击以开启声音。按 F11 切换桌面全屏。测试条件、DPI 和性能边界见[实测说明](docs/QA.md)。

## 第一次上阶

- **御风客**　第一回合试一次借刀。瞄准赤尾，先看推撞箭头与红格，松开后看结束回合时的预计失血。
- **提灯使**　把「倾油」接到已有油路。先把自己的格子排除，再用「焚灯」点亮整片。被雨线扫过的火会熄灭。
- **篆阵师**　在敌人脚下「落篆」，它出手前就会起爆。也可以用「笔锋」把目标推进相邻的雷符。符印既能击敌也能误伤自己。
- **去留**　红格锁定地面，执行时仍能换人承受。一轮一次的踏步需要 1 灵火。免费茶肆可以回血、删牌或淬炼。过茶肆后的首轮请离开入场格。
- **秘金**　战斗结束后，奖池还在险中。驿站可以落袋，也能封押到下一位首领。连押两幕后倍率最高 ×36。**打倒烛龙后还要手动落袋。** 主动放弃旅程会失去未落袋部分。
- **看懂一次结算**　左侧印章合计敌人实际失血，右侧为单次打击及倍率。敌人仅余 39 点体力时，一击显示 195，实际最多扣 39。详见[登阶手札](docs/MECHANICS.md)。

![倒悬雨市 · 三更掌市](assets/art/rain-king.webp)

## 操作

| 用途 | 键鼠 | 标准映射手柄 |
| --- | --- | --- |
| 选择、确认、取消 | 方向键 / Tab / Shift+Tab，Enter，Esc 或右键 | 左摇杆或十字键，A，B |
| 瞄准、换目标 | 拖牌后松开，或 1–9 选牌、方向键逐格、Tab 换合法目标 | 左摇杆或十字键，LB / RB 切换，A 确认 |
| 踏步、狂潮、结束回合 | G、Q、E | X、Y、RT |
| 查格、透视、战报、指南 | Z、按住 Alt、L、F1 | View、LT、LS、RS |
| 卷动、菜单 | 滚轮、Esc | 右摇杆、Start |
| 回看 | 空格播放或暂停，左右单步，PgUp / PgDn 跳战，Esc 返回 | 可用焦点选择播放器按钮 |

战败后按 **R** 重开。设置提供手柄换键与试震、三档阅读字号、元素纹样、减弱动态、快速演出、纯静思以及总音量、配乐、音效、环境音控制。贴地纹样按油滴、火焰、水波、电纹与叉记区分。震动取决于硬件和驱动。

## 旧版更新、备份和分享

1. 关闭旧版，保留原目录与原始 `WickboundData`。单独解压 1.0。按本项目的 `releases/v0.2/WickboundSkies-win32-x64` 和 `releases/v1.0/WickboundSkies-win32-x64` 目录结构放置时，首次启动会复制旧档。如果原目录在别处，可在**首次启动前**把旧数据复制到新 EXE 旁并将副本命名为 `WickboundData-v0.2`。
2. 卷一承接旧进度，旧旅按 0.2 规则继续到结算，既有锻造照常生效。回营后再开三幕。Web 存档按浏览器配置、协议、主机与端口隔离，请沿用原站点地址。
3. 三卷独立。灯卷菜单可导出 JSON，在另一空卷恢复。桌面版默认数据目录是 EXE 旁的 `WickboundData`，导出位于当前数据目录的 `Exports`。目录不可写时尝试相邻上层的 `WickboundSkies-Data`。恢复权限后仍沿用已迁入的数据库。若见此目录，搬迁时一并保留，并保持原文件夹名。可优先用游戏内导出迁移。
4. 灯码带规则版本、职业、种子、契约、锻造、保底等起点信息。导入为演练，收益不写回营地。要让别人看到逐步决策，请在下一局之前从编年史导出战录。战录、灯码和完整灯卷备份用途各异。每日榜为本卷本地前十。

## 再走一趟

- [万象图鉴](docs/COMPENDIUM.md)收录职业、牌面、遗物和成就。[规则手札](docs/MECHANICS.md)解释地形、连携和回合顺序。
- [名局拆解](docs/REPLAYS.md)提供实战的反制和构筑思路。进游戏打开「编年史」，选相应名局，左右方向键逐步回看。
- [过驿手札](docs/INNS.md)展示同一局在两座驿站的四种结局。[无雷攻略](docs/NO-THUNDER.md)介绍没抽到雷牌时怎样攻克雨市。
- 在完整本地制作工程中，可以打开 `docs/v1/index.html` 查看实机录像和交互复盘。公开仓库保留代码、运行素材和文档。文档引用的本地截图、录像、原始报告、完整归档和制作母版未随 Git 分发。

## 工程与复核

TypeScript、Vite 8、PixiJS 8、WebGL 2、GLSL 和 Electron。运行环境以 `package-lock.json` 为准，本机使用 Node.js 24 与 PowerShell 7。成品无需开发依赖。开发副本内可运行以下命令。

```powershell
npm ci
npm run check
npm test
npm run dev
```

- [src/sim](src/sim/) 是纯规则层。地图、卡组、敌人意图、元素结算、预测、存档、回放和版本兼容逻辑不依赖画面。视图在 [src/view](src/view/)，操作和面板在 [src/ui](src/ui/)，桌面壳在 [desktop](desktop/)。
- [assets](assets/) 含游戏实际加载的美术、音频、字体和六份战录。[美术与声音说明](docs/ART_DIRECTION.md)记录制作过程。运行库和字体许可见发行包内的 `THIRD_PARTY_LICENSES.md` 和字体许可文件。
- `npm run check` 和 `npm test` 会在首次执行时根据 [测试输入清单](test-support/inputs.json)校验并组装 0.2 与 0.8 回归测试需要的文件。系统只补齐缺失文件，拒绝覆盖不同内容的历史档案。`npm test` 顺序执行 182、428 和 501 项测试。
- `npm run build` 输出 `dist`。`npm run desktop` 打开开发桌面壳。`npm run pack` 为 Windows x64 与 Web 生成发行目录。请使用单独的开发目录，避免覆盖已使用的游戏文件。
- [M1](docs/M1.md)、[M2](docs/M2.md)、[M3](docs/QA.md) 保留分阶段结果。`npm run qa:verify` 与 `npm run qa:rebuild` 用于具备本地发行件和完整验收证据的制作工程。

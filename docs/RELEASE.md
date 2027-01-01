# v1.1.0　惊雷奇遇版发行与复核

[玩家说明](发行说明-v1.1.0.md)　[验收结果](QA.md)　[平衡记录](BALANCE_LOG.md)　[v1.0 发行记录](RELEASE-v1.0.md)

## 交付清单

本轮为 Windows x64 便携版与 Web 便携版的本地发行。原版保留在 `releases/v1.0/`，新版全部位于 `releases/v1.1/`。两个 ZIP 各自含一个顶层文件夹。给朋友试玩时发送对应 ZIP 和原始校验清单。Windows 请完整解压，保留 DLL、资源和许可文件，启动顶层目录中的 EXE。

| 路径，相对 `releases/v1.1/` | 字节 | 用途 |
| --- | ---: | --- |
| `WickboundSkies-1.1.0-Windows-x64.zip` | 225,388,511 | 79 个文件，含 `先读我-游玩说明.txt` |
| `WickboundSkies-1.1.0-Web.zip` | 62,542,529 | 369 个文件，含 `Play-Web.cmd`、`serve.mjs`、`dist/` 和说明 |
| `WickboundSkies-win32-x64/WickboundSkies.exe` | 251,274,752 | 随整个目录启动 |
| `SHA256SUMS.txt` | 311 | 两个 ZIP 与 EXE 的 SHA-256 |

这些散列只对应本次生成的文件。重新签名、更新说明、调整 ZIP 文件时间或重新打包均可能改变散列。Windows 程序未购买商业代码签名证书。

```text
79F9D8F819F4A9BA808486EE8E209D66DBCB678748EC764B460AEC6E03E68C9A  WickboundSkies-1.1.0-Windows-x64.zip
788757AAE6F104F17B8F8B20CEB3CD49CA0E7448938571806709941B07DBC28D  WickboundSkies-1.1.0-Web.zip
A4A659168DFEF427FE478AEF471B77ADCBBBCB77768A57360288C72ECFEE5303  WickboundSkies-win32-x64/WickboundSkies.exe
```

在项目根目录用 PowerShell 检查现有三个文件，可执行以下只读命令。

```powershell
$release = Resolve-Path -LiteralPath 'releases/v1.1'
foreach ($line in Get-Content -LiteralPath (Join-Path $release 'SHA256SUMS.txt')) {
    $expected, $relative = $line -split '  ', 2
    $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $release $relative)).Hash
    if ($expected -ne $actual) { throw $relative }
    Write-Output "OK  $relative"
}
```

## 版本一致性与存档隔离

- 从 `package.json` 与锁文件取版本。`dist/`、Web 目录及 ASAR 内的 365 个输出逐个哈希对照。另核对桌面壳文件、内嵌包清单、可执行文件与两份开局说明。ASAR 共 373 个文件。352 个游戏资产含 93 幅牌面、48 幅遗物、27 段音频、6 份原有名局与 43 份新演武。制作母版和实机视频在发行目录之外。
- 打包前递归检查目录和链接，拒收个人存档、临时文件、日志、缓存、环境配置、源映射和二次嵌套的 ZIP。建包后逐项检查压缩条目、解压、比较文件数与每个文件的 SHA-256。另用 Python 标准库独立复核三个整文件的散列、448 个 ZIP 条目的 CRC、中文说明和启动入口，记录在 `reports/v1.1/portable-crc.json`。
- 常规桌面测试在隔离的用户目录运行。验证便携迁移时将两份 ZIP 解到 `.tmp/v11/portable-…`，用旧版 EXE 在独立目录写入测试档。新 EXE 从解压副本按常规路径启动两次，跨版本检查三卷、战录、续战与重启。Web 从旧、新目录按同源顺序提供。验证结束后复核解包文件未改动，并移除临时目录。
- 先校验，再在可玩副本里启动。游戏首次运行后会生成存档。**不要直接把玩过的文件夹重新压缩发给朋友。** 保留出厂 ZIP 即可。收藏与已进行的旅程怎么接续，见[旧灯续明](发行说明-v1.1.0.md#旧灯续明)。

## 本地复核顺序

本机使用 Windows、PowerShell 7、Node.js 24、锁定的 npm 依赖和 Edge。录制需要带 H.264 与 AAC 的 FFmpeg 和 ffprobe。桌面采集需要可用桌面会话与硬件加速。以下过程需要分别完成，独立性能测试期间请留出前台窗口，不要并行录屏或跑满 CPU。

### 仅含 Git 可见文件的工程

`npm ci` 后运行 `npm run check`、`npm test` 和 `npm run build` 即可重建测试输入并检查源码。首次运行根据 `test-support/inputs.json` 复原受保护的历史测试材料。`npm run dev` 可以开发试玩。`npm run pack` 与 `npm run archive` 用于全新的打包工作区。已含个人灯卷的目录不适合直接重建。

### 完整制作工程

以下命令还需要本地保存的两代发行件、冻结种子和原始试验记录。完整验收以 `reports/v1.1/release.json` 的散列清单为准。没有旧版原件时可独立构建当前版，无法重演跨版本升级实验。

| 阶段 | 入口 | 核对内容 |
| --- | --- | --- |
| 产物 | `npm run qa:rebuild`、`node scripts/v11/manifest.mjs --masters` | 版本、锁文件、运行素材、制作母版和打包输出 |
| 确定性 | `npm run qa:compat`、`npm run qa:stress`、`npm run qa:balance` | 旧档、25 万状态与 98,304 局的固定种子复验 |
| 支路与劫数 | `npm run qa:detours`、`npm run qa:postgame`、`npm run qa:ten`、`npm run qa:ten:check` | 八段奇遇、十一档难度、十阶双战术和锻造复核 |
| 实战素材 | `npm run qa:scenes`、`npm run qa:lessons`、`npm run qa:inns` | 重新计算演武、名局、奇遇与驿站 |
| 主流程 | `npm run qa:web`、`npm run qa:native`、`npm run qa:first`、`npm run qa:controls` | 两端三职业、十阶、重开、引导与控制器 |
| 画面和声音 | `npm run qa:display`、`npm run qa:effects`、`npm run qa:av`、`npm run qa:compare` | 画幅、演出、音轨及新旧版本同刻对照 |
| 便携版 | `npm run qa:desktop`、`pwsh -NoProfile -File scripts/v11/archive.ps1 -VerifyOnly` | 桌面壳、拆包核验、旧版三卷接续 |
| 帧时间 | `npm run qa:perf` | 两端分开实测，桌面目标机 120 Hz |
| 影录 | `npm run capture`、`npm run qa:album`、`npm run qa:report` | 游戏原声与画面、章节索引、两份离线页面的交互验证 |
| 总验收 | `npm run qa:clean`、`npm run qa:verify` | 干净副本、测试数、证据与最终文件逐一核对 |

`qa:clean` 使用本地 npm 缓存和 Git 可见文件检查可重建性。正式发行验证需要先有对应的本地试验样本和历史副本。仅改变开发说明后，也应重做干净副本检查。改变规则、资源或产品时，原始指纹不再对应新产物，应另留版本目录重新验收。公开源码和附加文件分别管理，本地验证过程不会推送代码或更新远端标签。

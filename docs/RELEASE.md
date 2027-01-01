
# v1.2.0　绘境重铸版发行与复核

[给玩家的说明](发行说明-v1.2.0.md)　[战场复盘](VISUAL_REVIEW.md)　[验收记录](QA.md)　[上一版](RELEASE-v1.1.md)

## 正式发行件

[GitHub Release v1.2.0](https://github.com/yuwan66-oh/WickboundSkies/releases/tag/v1.2.0)　[战场复盘](VISUAL_REVIEW.md)

分享游戏时发送一份完整 ZIP 和校验清单。两份 ZIP 都有单独的顶层目录。Windows 玩家先全部解压，再打开目录内的 EXE，需保留 DLL、资源、说明和许可。程序尚未购买商业代码签名证书。Web 版需要 Node.js 环境，由附带的本地服务器启动。制作工程内的成品保存在 `releases/v1.2/`。

| 文件 | 字节 | 说明 |
| --- | ---: | --- |
| [WickboundSkies-1.2.0-Windows-x64.zip](https://github.com/yuwan66-oh/WickboundSkies/releases/download/v1.2.0/WickboundSkies-1.2.0-Windows-x64.zip) | 227,618,166 | 79 个文件，含「先读我」「开始游戏」和字体许可 |
| [WickboundSkies-1.2.0-Web.zip](https://github.com/yuwan66-oh/WickboundSkies/releases/download/v1.2.0/WickboundSkies-1.2.0-Web.zip) | 64,773,529 | 373 个文件，含 `Play-Web.cmd`、`serve.mjs`、`dist` 和说明 |
| `WickboundSkies-win32-x64/WickboundSkies.exe` | 251,274,752 | 随 Windows 顶层文件夹使用 |
| [SHA256SUMS.txt](https://github.com/yuwan66-oh/WickboundSkies/releases/download/v1.2.0/SHA256SUMS.txt) | 311 | 两份压缩包和完整目录中的 EXE |

```text
F291205672A641CA9ACDEE2525A1216A2B41D93F0F98F3AA454A37448A1C7105  WickboundSkies-1.2.0-Windows-x64.zip
3F71761C5909F153E010675A22E4A35640EC5FB67CB6A94638D5F7D4561867F0  WickboundSkies-1.2.0-Web.zip
AE5675ABBF95F9356668E983960817DC94DBFD0E4F6FF7053693614DF1DEF4DC  WickboundSkies-win32-x64/WickboundSkies.exe
```

散列对应这次生成的字节。重打包、签名和修改归档时间均可能改变结果。EXE 与应用资源分开存放，因此应优先核验整个 ZIP。只读复核可在项目根目录用 PowerShell 运行以下命令。

```powershell
$release = Resolve-Path -LiteralPath 'releases/v1.2'
foreach ($line in Get-Content -LiteralPath (Join-Path $release 'SHA256SUMS.txt')) {
    $expected, $relative = $line -split '  ', 2
    $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $release $relative)).Hash
    if ($expected -ne $actual) { throw $relative }
    Write-Output "OK  $relative"
}
```

## 身份与隔离

- 本地留存的 v1.1.0 工程快照有 697 个文件。比较对象是同机 `releases/v1.1` 中的正式版。`src/sim` 采用 [v1.1 文件清单](../test-support/v1.1/guard.json)逐字节验证。版本标记、着色器、客户端接续和验证工具单独管理。旧分享码继续使用 `WKS-110`。
- [运行资产清单](../reports/v1.2/assets.json)收录 356 份游戏素材。制作母版 130 份，留在工程中。以 Vite 内存构建结果，逐项比较 `dist`、Web 和桌面 ASAR 内的 369 个发行文件。ASAR 另含桌面壳与内嵌清单，总计 377 个文件。外层 EXE、说明和校验表分别核对。
- [归档脚本](../scripts/v12/archive.ps1)检查链接、压缩包路径与重复成员，排除玩家目录、缓存、备份、导出、日志、开发依赖、环境配置和源码映射。在 `.tmp/v12/portable-…` 下独立解压，按文件名、总数与 SHA-256 比对。启动解压副本并复查包内文件，最后移除临时目录。[逐文件清单](../reports/v1.2/archives.json)中可以查到解压后内容。
- [接续用例](../scripts/v12/migration.ts)只使用隔离的浏览器与桌面测试卷。原 v1.1 程序负责写入，v1.2 读取。对每卷检查战斗、锻造、徽章、编年史和战录，并与旧版继续行动的摘要比对。另核对旧数据库原件未变。[目录启动](../reports/v1.2/migration.json)和[解压启动](../reports/v1.2/migration-zip.json)分别留证。实际游玩产生的本地存档会使原目录不再适合分发，请保留干净 ZIP。
- 图像对照与录像在 `screenshots/v1.2` 和 `media/v1.2`。完整工程可从磁盘打开 `compare.html`。单独带走对照页时同级保留 `v1.1`、`v1.2` 两个 JPEG 目录。要分章播放还需保留相对路径 `../../media/v1.2/WickboundSkies-Reforged.mp4`。

## 在独立开发目录重建

本机使用 Node.js 24、PowerShell 7 与锁定版本的依赖。生成当前版需要运行素材，无需历史发行件。请在独立副本运行打包命令，它会为同版本写入新的游戏目录。生成和验证影片还需 FFmpeg 与 FFprobe，完整桌面验收使用 Windows、Edge、可用的 WebGL 2 硬件加速及 120 Hz 显示环境。

```powershell
npm ci
npm run check
npm test
npm run pack
npm run qa:rebuild -- --snapshot
npm run archive
```

`qa:rebuild -- --snapshot` 为新打包版本建立比对记录。复核已有成品用 `npm run qa:rebuild`。只验证已有 ZIP 时，运行 `npm run archive -- -VerifyOnly`。若工程中有前版发行件，后一个命令也会在解压副本上验证旧卷接续。

## 完整工程复核顺序

从源码副本可独立完成类型、四套测试和构建。完整验收另需 `archive/v1.1`、前版 Web 与 Windows、制作母版、原有局面和报告。大部分验收入口会重写同名报告，保留正式证据时请在另一份工作副本操作。

| 阶段 | 按先后执行 | 复核内容 |
| --- | --- | --- |
| 原件 | `npm run assets -- --masters`、`npm run qa:rebuild` | 运行素材、制作母版、桌面壳与实际发行文件 |
| 基线 | `npm run check`、`npm test` | 单独保留无色控制台日志到 `reports/v1.2/check.log` 和 `tests.log` |
| 操作 | `npm run qa:first`、`npm run qa:web`、`npm run qa:native`、`npm run qa:desktop` | 两端首访、三职业、十阶、退出重进、导出、重开、桌面壳 |
| 画面 | `npm run qa:controls`、`npm run qa:display`、`npm run qa:lessons`、`npm run qa:effects`、`npm run qa:av` | 键盘、虚拟手柄、DPI、战录、四种演出组合与混音 |
| 场景 | `npm run qa:compare`、`npm run qa:sight`、`npm run qa:field` | 固定 36 份输入。拍摄同局、检验格位与字块、三档字体、两端真输入 |
| 性能 | `npm run qa:surfaces`、`npm run qa:sustain`、`npm run qa:perf` | 单独占用图形测试时段。先首战与四景，再长时全盘巡查和 40 组爆发 |
| 影录 | `npm run capture`、`npm run qa:viewer` | 16 章实时游戏原声、解码、拖动分界线、实录与同局互跳、64 组帧时曲线 |
| 交付 | `npm run archive -- -VerifyOnly`、`npm run qa:clean`、`npm run qa:verify` | 解压启动、可重建性与[最终证据清单](../reports/v1.2/release.json) |

[固定输入](../scripts/v12/frames.json)已经随程序保留。`npm run qa:frames` 重新扫描候选局面并写到报告目录。仅在主动替换固定样本时追加 `-- --select`。已存档的样本采用现有 v1.1 规则解码和执行，截图、原声录像、实机验格使用同一套输入。更新素材或客户端后需要重做对应实机验收。

`qa:clean` 仅从 Git 能看到的文件组装临时副本，重新安装锁定的依赖，生成历史测试输入，执行构建与所有测试，再逐文件比较生成目录。源码或说明更新后重新执行该步。`qa:verify` 会按版本指纹核对上述各步，拒绝拼接不同构建的结果。这些命令均在本机运行，不自动发布远端版本。

# Screen AprilGrid

[![构建状态](https://github.com/hcc126/screen-aprilgrid/actions/workflows/screen-aprilgrid-build.yml/badge.svg)](https://github.com/hcc126/screen-aprilgrid/actions/workflows/screen-aprilgrid-build.yml)

中文 | [English](README.md)

![Screen AprilGrid 运行界面](docs/screenshots/screen-aprilgrid.png)

这是一个使用 Electron 打包的跨平台桌面工具，用于在显示器上生成像素对齐的 `6 x 6`
AprilGrid。它使用 AprilTag `36h11` 标签族，ID 为 `0` 到 `35`，标签间距比例为
`0.30`，并可以导出 Kalibr 标定板 YAML。

应用支持两种标签栅格规格。默认的 Kalibr 规格使用 `6 x 6` 数据模块和每边 2 格黑边，
完整标签为 `10 x 10` 模块，与 Kalibr 的 `ethz_apriltag2` 默认
`blackTagBorder=2` 一致，并在每个 `0.30` 标签间距的四角间隙绘制官方对称黑色辅助方块；
OpenCV 规格使用每边 1 格黑边，完整标签为 `8 x 8` 模块。

同一套前端也可以直接作为静态网页运行。网页模式不需要服务器或网络；Electron 模式则
提供独立应用窗口、系统文件保存对话框、窗口级全屏和多显示器信息。

## 运行方式

需要 Node.js `22.12.0` 或更高版本。使用 nvm 时可执行：

```bash
source ~/.nvm/nvm.sh
nvm use
npm install
npm start
```

本机不通过 `~/.bashrc` 自动加载 nvm，因此每次新开终端后，需要先执行一次上述 `source`
命令，再使用 `nvm`。

也可以直接用浏览器打开 `src/renderer/index.html`。两种模式使用相同的 AprilGrid 计算
与渲染代码。

## 使用方法

先选择与检测器一致的标定板规格，再填写屏幕有效显示宽度并切换到全屏模式。用尺子或
游标卡尺测量屏幕上任意标签最外层黑框的实际边长，将实测值填入页面后再保存 Kalibr
标定板 YAML。

| 标定板规格 | 完整标签 | 黑边宽度 | 标签排列 | 适用检测器 |
| --- | --- | --- | --- | --- |
| Kalibr / `ethz_apriltag2`（默认） | `10 x 10` 模块 | 2 格 | ID 0 位于左下，逐行向上 | Kalibr 默认 `blackTagBorder=2` |
| OpenCV AprilTag 36h11 | `8 x 8` 模块 | 1 格 | ID 0 位于左上，逐行向下 | OpenCV AprilTag 检测器 |

两种规格使用相同的 `36h11` 数据码，但黑边宽度、标签方向和行号方向不同。Kalibr 模式
按照官方标定板的角点方向和自下向上的 ID 行序生成，因此不应只把 OpenCV 图案外面增加
一圈黑色后继续使用原来的 ID 排列。

如果把 Kalibr 检测器改成 `blackTagBorder=1`，这仍然是另一种自定义格式，必须保留
Kalibr 官方的旋转方向和自下向上的 ID 行序。本应用的 OpenCV 规格面向 OpenCV 检测器，
不能直接替代这种自定义 Kalibr 格式。

Kalibr YAML 只记录标签行列数、最外层黑框边长和标签间距，不包含黑边格数。选择错误的
屏幕图案不能通过修改 YAML 补救；使用未修改的 Kalibr 时应选择默认的 `10 x 10` 规格。
两种规格会使用不同的建议文件名，方便区分，但 YAML 的几何字段可能相同。

页面支持两种标签物理尺寸来源：

- 根据屏幕有效宽度和当前显示模式水平像素计算的估算值；
- 使用尺子或游标卡尺得到的实测值。

存在实测值时，导出的 YAML 会优先使用实测尺寸。操作系统和 Electron 提供的显示器信息
不能可靠给出面板物理宽度，也不一定等于面板硬件原生分辨率，因此输入框始终允许手动
修正。

切换标定板规格会清除实测标签边长和最近全屏记录，避免复用上一种图案的测量值。自动
适配时，普通窗口和全屏中的标签像素尺寸可能不同。程序会记录最近一次稳定的全屏
输出，退出全屏后“Output layout”会显示“Last fullscreen”，保存 YAML 时仍使用该全屏尺寸。移动到
另一块显示器时会清除旧屏幕的有效宽度和实测标签值；同一显示器的分辨率、缩放或旋转
发生变化时也会使旧实测标签值失效。

## 浏览器与桌面模式

| 功能 | 浏览器模式 | Electron 模式 |
| --- | --- | --- |
| YAML 保存 | 浏览器下载机制 | 系统“另存为”对话框 |
| 全屏 | Web Fullscreen API | 桌面窗口全屏，支持 `F11` 和 `Esc` |
| 显示器信息 | `window.screen` 和 DPR | 当前显示器尺寸、缩放、多屏变化事件 |
| 运行环境 | 用户已安装的浏览器 | 应用自带固定版本 Chromium |

Electron 渲染层没有 Node.js 权限。`preload.cjs` 只暴露保存 YAML、切换全屏和读取显示器
信息三个方向的有限接口，主进程会验证 IPC 参数并拒绝新窗口、外部导航和页面权限请求。
桌面页面通过仅允许四个应用资源的自定义协议加载，不使用 `file://`；发行包同时关闭
`RunAsNode`、`NODE_OPTIONS` 和额外文件协议权限，并启用 ASAR 完整性检查。

## 项目结构

```text
screen_aprilgrid/
├── src/
│   ├── main/main.cjs         应用窗口和系统能力
│   ├── preload/preload.cjs   安全的渲染层桥接
│   ├── renderer/
│   │   ├── index.html        页面结构
│   │   ├── styles.css        页面样式
│   │   └── app.js            DOM、事件和浏览器回退
│   └── shared/core.js        AprilGrid 纯计算与 SVG 生成
├── assets/                   Windows、macOS、Linux 图标
├── scripts/generate-icons.cjs
├── tests/
│   ├── core.test.cjs         核心计算单元测试
│   ├── static-page.smoke.cjs 浏览器回退启动测试
│   ├── electron.smoke.cjs    Electron 实际启动测试
│   └── fixtures/static-page-main.cjs
├── package.json              依赖、脚本和打包配置
└── package-lock.json         锁定依赖版本
```

## 测试

```bash
npm run check
npm run test:static
npm run test:electron
npm run test:electron:desktop
```

`npm run check` 执行语法检查和核心单元测试。`npm run test:static` 会在没有 preload 桥接的
沙箱窗口中加载 `src/renderer/index.html`，检查浏览器回退。`npm run test:electron` 会启动
Electron，检查桥接、AprilGrid 渲染、IPC 和全屏状态，可以在 Linux 无界面 CI 中放在
`xvfb-run` 下执行。`npm run test:electron:desktop` 还会检查原生全屏尺寸和 `Escape` 退出，
因此需要在真实的 Linux、Windows 或 macOS 桌面会话中运行；发布前，以及修改全屏或显示器
行为后，都应执行一次。

应用图标由 AprilTag 数据确定性生成。如需重新生成：

```bash
npm run icons
```

## 构建安装包

在对应操作系统上执行：

```bash
npm run dist:linux   # AppImage 和 .deb
npm run dist:win     # NSIS .exe 安装程序
npm run dist:mac     # .dmg 和 .zip
```

产物位于 `dist/`。正式的 Windows、macOS 和 Linux 安装包应在各自操作系统上构建，仓库中
的 `.github/workflows/screen-aprilgrid-build.yml` 已配置三平台 GitHub Actions。手动触发
工作流或推送 `v*` 标签即可构建未签名产物。打包命令只生成文件，工作流再将它们上传为
GitHub Actions Artifact，因此不需要 GitHub 发布令牌。

公开分发前还应配置 Windows 代码签名，以及 macOS Developer ID 签名和 notarization
公证。未签名安装包可以测试，但系统可能显示安全警告。

## 渲染与标定注意事项

Kalibr 标签由 `10 x 10` 模块组成，OpenCV 标签由 `8 x 8` 模块组成。Kalibr 模式还会在
间隙绘制官方对称黑色辅助方块。程序会根据当前规格选择像素步进，让标签模块、辅助方块
和 `0.30` 标签间距落在整数设备像素边界上，减少缩放造成的灰边和插值误差。应用同时
固定 Chromium 页面缩放为 100%。

测量和采集标定数据时必须使用同一种全屏状态，不能在生成 YAML 后改变系统缩放、显示
模式或应用所在显示器。

这个屏幕标定板适合检查 Kalibr 图像检测、录包和标定流程，也可以用于初步标定。最终的
双目标定和相机-IMU 联合标定仍建议使用经过实际测量、表面哑光且固定在刚性平板上的打印
标定板。

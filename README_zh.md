# Screen AprilGrid

[![构建状态](https://github.com/hcc126/screen-aprilgrid/actions/workflows/screen-aprilgrid-build.yml/badge.svg)](https://github.com/hcc126/screen-aprilgrid/actions/workflows/screen-aprilgrid-build.yml)

中文 | [English](README.md)

![Screen AprilGrid 运行界面](docs/screenshots/screen-aprilgrid.png)

这是一个使用 Electron 打包的跨平台桌面工具，用于在显示器上生成像素对齐的 `6 x 6`
AprilGrid。它使用 AprilTag `36h11` 标签族，ID `0` 到 `35` 按行排列，标签间距比例为
`0.30`；需要该格式时，还可以导出与 Kalibr 兼容的标定板 YAML。

同一套前端也可以直接作为静态网页运行。网页模式不需要服务器或网络；Electron 模式则
提供独立应用窗口、系统文件保存对话框、窗口级全屏和多显示器信息。

## 运行方式

需要 Node.js `22.12.0` 或更高版本。使用 nvm 时可执行：

```bash
nvm use
npm install
npm start
```

也可以直接用浏览器打开 `src/renderer/index.html`。两种模式使用相同的 AprilGrid 计算
与渲染代码。

## 使用方法

填写屏幕有效显示宽度，然后切换到全屏模式。用尺子或游标卡尺测量屏幕上任意标签最外层
黑框的实际边长，将实测值填入页面后再保存 Kalibr 标定板 YAML。

页面支持两种标签物理尺寸来源：

- 根据屏幕有效宽度和当前显示模式水平像素计算的估算值；
- 使用尺子或游标卡尺得到的实测值。

存在实测值时，导出的 YAML 会优先使用实测尺寸。操作系统和 Electron 提供的显示器信息
不能可靠给出面板物理宽度，也不一定等于面板硬件原生分辨率，因此输入框始终允许手动
修正。

自动适配时，普通窗口和全屏中的标签像素尺寸可能不同。程序会记录最近一次稳定的全屏
输出，退出全屏后“尺寸对应”会显示“最近全屏”，保存 YAML 时仍使用该全屏尺寸。移动到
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

每个 AprilTag 由 `8 x 8` 模块组成。程序会让标签模块和 `0.30` 标签间隙落在整数设备
像素边界上，减少缩放造成的灰边和插值误差。应用同时固定 Chromium 页面缩放为 100%。

测量和采集标定数据时必须使用同一种全屏状态，不能在生成 YAML 后改变系统缩放、显示
模式或应用所在显示器。

这个屏幕标定板适合检查 Kalibr 图像检测、录包和标定流程，也可以用于初步标定。最终的
双目标定和相机-IMU 联合标定仍建议使用经过实际测量、表面哑光且固定在刚性平板上的打印
标定板。

# X5 Miniapps

有道词典笔 X5 Pro（YDPX5-1）微应用适配合集。保留原有应用功能，解决固件 3.4.6 缺失文件及存储接口、PenTool 原生库 ABI 不兼容，以及系统缺少视频播放器的问题。

[YDPX5-1 开发参考](docs/YDPX5-1_开发参考.md) — 设备规格、ADB 鉴权、调试与兼容性速查。

X5 适配与维护由 [@zhusun_n](https://github.com/zhusun-n) 负责。

## 下载

在 [Releases](https://github.com/zhusun-n/x5-miniapps/releases) 下载对应的 AMR 安装包。

| 应用 | 版本 | AppID | 功能 |
| --- | --- | --- | --- |
| x5计算器 | 1.2.2 | 8001145141919810 | 计算器 |
| x5阅读 | 1.1.6 | 8001145141919811 | 本地 TXT 阅读和阅读记录 |
| x5漫画 | 1.3.5 | 8001145141919812 | 本地图像、漫画阅读 |
| x5视频 | 1.0.6 | 8001145141919820 | 本地 MP4 解码、播放、暂停、快进及后退 |
| PenTool | 1.2.28 | 8001749644971193 | AI 助手、EdgeChat 私聊、文件管理、终端和设备信息 |

名称采用 x5 前缀；沿用上游 AppID 和应用数据路径，方便覆盖安装。PenTool 保留原名称。

## 适用环境

- 有道词典笔 X5 Pro，型号 YDPX5-1，固件 3.4.6。
- ARMv7 32 位 hard-float，glibc 2.23，QuickJS 20200705（bigNum: false）。
- 逻辑显示分辨率 800×254。
- 设备已有授权的 ADB 访问。

## 安装

安装前先执行 `adb shell auth`，在提示中输入当前设备自己的授权密钥。设备重启后需重新鉴权，通过 `adb shell id` 确认 root 权限。

将下载的 AMR 推送到词典笔，执行设备自带的微应用安装命令。例如：

```powershell
adb push x5-reader-1.1.6.amr /userdisk/Favorite/x5-reader-1.1.6.amr
adb shell "miniapp_cli install /userdisk/Favorite/x5-reader-1.1.6.amr"
```

其他包使用相同方法，替换文件名即可。安装后在词典笔桌面打开应用，无需刷机。

## EdgeChat 私聊

PenTool 1.2.28 在 AI 助手右侧新增「聊天」。在 [EdgeChat 设置](https://chat.10171017.xyz/settings) 创建设备 API Key，下载配置后通过电脑或文件导入。[详细步骤与解绑说明](apps/pentool/tools/EdgeChat.md)

## PenTool 在线更新

1.2.26 及更早版本仍指向上游仓库。首次请从 [正式版下载页](https://github.com/zhusun-n/x5-miniapps/releases/latest) 下载安装 PenTool-1.2.27.amr 或更高版本，覆盖安装后重新打开应用。

进入「关于我们 → 检查更新」，联网查询本仓库最新正式版。发现新版本后点「下载并安装」，完成后退出再打开。设备时间需准确。只更新 PenTool，其他四个应用请分别下载。

发布合集时请保留一个名为 `PenTool-X.Y.Z.amr` 的附件，文件名版本须与清单一致。更新器按文件名判断版本，通过 GitHub API 获取 SHA-256，安装前校验大小、摘要、应用标识及版本。构建时需保留 UI 的 `assets/github-ca.pem` 和对应许可证。

## 本地视频

将 MP4 拷贝到 /userdisk/Favorite/Video，或在 x5视频 中选择本地文件。播放器使用固件内置 FFmpeg 解码并通过 ALSA 播放音频，400×224 画面以约 10 FPS 刷新，支持暂停、进退和返回时清理临时资源。

推荐输入 H.264 480×270、15 fps、AAC 音频。更高分辨率的视频可能降低帧率。实机验证了 H.264 视频画面、音频设备输出、暂停与快进。

## 构建

### 微应用 UI

使用 Node.js 20 与 aiot-vue-cli 1.0.32。进入相应 apps 子目录，安装依赖并编译。

```powershell
npm install -g aiot-vue-cli@1.0.32
cd apps/x5-video
npm install
npm run build:prod
```

x5计算器、x5阅读、x5漫画的源码在各自目录中。四个应用的界面均从源码构建。原生接口未被 npm 解析是预期的编译提示，打包对应插件后由设备运行时加载。

### 原生兼容模块

使用 Zig 0.14.1，目标 ARMv7/glibc 2.23。进入 native 目录：

```powershell
zig cc -target arm-linux-gnueabihf.2.23 -mcpu=cortex_a7 -shared -fPIC -O2 -I quickjs fs_storage_plugin.c storage_plugin.c -o libjsapi_fs_storage.so
zig cc -target arm-linux-gnueabihf.2.23 -mcpu=cortex_a7 -shared -fPIC -O2 -I quickjs fs_video_plugin.c video_player.c -o libjsapi_fs_video.so
```

阅读与漫画使用 libjsapi_fs_storage.so，视频使用 libjsapi_fs_video.so。最终 AMR 中的路径均为 libs/libjsapi_fs.so。使用 PowerShell 7 的 tools/pack-amr.ps1 将原生库写入 AMR，并重新生成对应 MD5 与文件大小字段。

```powershell
pwsh -File tools/pack-amr.ps1 -Original 8001145141919820.1_0_6.amr -Output x5-video-1.0.6.amr -AppName x5视频 -Version 1.0.6 -Lib native/libjsapi_fs_video.so -LibraryEntry libs/libjsapi_fs.so
```

### PenTool

使用 apps/pentool/jsapi 中的完整源码及原 SDK。准备 curl 7.77.0 与 SQLite 3.35.5 的头文件至 include/curl、include/sqlite3，并从授权的设备取得 libcurl.so.4 与 libsqlite3.so.0，分别放入 lib/libcurl.so 和 lib/libsqlite3.so。无需替换设备系统库。生成好的词典数据头文件已包含在源码中。

```powershell
cd apps/pentool/jsapi
$files = Get-ChildItem src,iot-miniapp-sdk/src -Recurse -Filter '*.cpp' | ForEach-Object FullName
zig c++ -target arm-linux-gnueabihf.2.23 -mcpu=cortex_a7 -std=c++17 -O1 -shared -fPIC -fvisibility=hidden -Wno-psabi -I iot-miniapp-sdk/include -I src -I include @files lib/libcurl.so lib/libsqlite3.so lib/libcrypto.so '-Wl,--allow-shlib-undefined' '-Wl,-Bsymbolic' -o libjsapi_langningchen.so
```

使用 tools/pack-amr.ps1 将原始 PenTool AMR 内的 libs/libjsapi_langningchen.so 替换为新库，保留原 AppID。PenTool 的设备信息、文件管理、终端、软键盘和 AI 界面已实机打开；AI 联网请求及输入法联动尚未完整验证。

## 上游项目与许可证

本合集基于下列开源项目适配，保留原作者署名、许可证和原始项目链接。x5 前缀表示本仓库的 X5 Pro 适配版本。

| 上游 | 来源提交 | 许可证 |
| --- | --- | --- |
| [adogecheems/doge-calculator](https://github.com/adogecheems/doge-calculator) | ffa0698 | AGPL-3.0 |
| [adogecheems/doge-reader](https://github.com/adogecheems/doge-reader) | daa2f9c | AGPL-3.0 |
| [adogecheems/doge-comic](https://github.com/adogecheems/doge-comic) | 30e8fa2 | AGPL-3.0 |
| [yangsongh/doge-video](https://github.com/yangsongh/doge-video) | 0cd9b89 | AGPL-3.0 |
| [penosext/miniapp](https://github.com/penosext/miniapp) | 4e6c292 | GPL-3.0 |
| [gwjcfls/ydpen-toolkit](https://github.com/gwjcfls/ydpen-toolkit) | 8a3a5c6 | MIT |

文件接口实现来自 ydpen-toolkit；本仓库补充 ARMv7 适配、存储兼容及视频播放模块。各应用与原生模块的许可证见 [LICENSE.md](LICENSE.md)。

# YDPX5-1（有道词典笔 X5 Pro）开发参考

> 2026-12-25 在固件 3.4.6 上实机验证。仅适用于本机型及相应运行环境。

## 1. 设备与运行时

| 项目 | 参数 |
| --- | --- |
| 型号 / SKU | YDPX5-1 / OVERHEAD_X51_SKU_CHN_PRO |
| 固件 | 3.4.6 |
| 系统 | Buildroot 2021.05-rc3，Linux 4.19.164 |
| SoC / 架构 | Cvitek cv182x，32 位 ARMv7 hard-float |
| ABI | glibc 2.23，GLIBCXX 最高 3.4.22 |
| 内存 | 约 344 MiB，256 MiB Swap |
| 屏幕 | 800×254 横屏，32 bpp |
| GUI | Falcon / HaaS UI、QuickJS 20200705（bigNum: false） |
| 用户存储 | `/userdisk`，约 25.4 GB |

本机是嵌入式 GNU/Linux，使用 `.amr` 微应用包。ADB 可能上报为 Nexus_4（mako），实际系统通过 `uname -a` 和 `cat /etc/os-release` 确认。

部分 Falcon 页面会报告 800×480，布局应以 800×254 的实测显示区域为准。触摸设备为 `/dev/input/event4`，实测坐标转换为 `physical_x = logical_y + 113`、`physical_y = 799 - logical_x`。

## 2. ADB 授权与安装

设备启用 ADB 后，每次重启都需重新鉴权。

```powershell
adb devices -l
adb shell auth
adb shell id
```

运行 `adb shell auth` 后，在交互提示中输入该设备自己的授权密钥。鉴权成功后，`adb shell id` 应显示 `uid=0(root)`。密钥须由设备使用者自行保管，不写入源码、文档或公开仓库。

下载 AMR 后可直接覆盖安装，以 x5阅读为例：

```powershell
adb push x5-reader-1.1.5.amr /userdisk/Favorite/x5-reader-1.1.5.amr
adb shell "miniapp_cli install /userdisk/Favorite/x5-reader-1.1.5.amr"
adb shell "miniapp_cli start 8001145141919811 index"
```

安装返回 `ret: 0` 即表示包管理器接受安装。页面正常与否须结合实际显示和运行日志判断。

**注意** 本机启动页面的正确参数为 `index`。虽然 CLI 帮助写作 `--{page}`，实际传入 `--index` 会查找错误的字节码文件。

## 3. 已适配应用

[源码仓库](https://github.com/zhusun2024/x5-miniapps) · [安装包 Release v1.0.0](https://github.com/zhusun2024/x5-miniapps/releases/tag/v1.0.0)

| 应用 | AppID | 版本 |
| --- | --- | --- |
| x5计算器 | `8001145141919810` | 1.2.1 |
| x5阅读 | `8001145141919811` | 1.1.5 |
| x5漫画 | `8001145141919812` | 1.3.4 |
| x5视频 | `8001145141919820` | 1.0.5 |
| PenTool | `8001749644971193` | 1.2.13 |

沿用原 AppID，覆盖安装可继续使用应用数据。阅读与漫画已验证实际 TXT 和图片打开；视频已验证 H.264 画面、ALSA 音频设备输出、暂停及快进；PenTool 已验证主要功能页面进入，AI 联网请求和软键盘输入联动尚未完整验证。

## 4. 运行目录与调试

| 路径 | 用途 |
| --- | --- |
| `/userdisk/miniapp/data/mini_app/pkg/` | 已安装应用，包含 `packages.json` 注册表 |
| `.../pkg/<appid>/a/`、`b/` | 应用代码双槽 |
| `.../pkg/<appid>/data/` | 应用持久数据 |
| `/etc/miniapp/resources/framework/js_modules/` | 框架扩展模块 |
| `/usr/bin/miniapp`、`miniapp_cli` | 微应用宿主与管理工具 |
| `/userdata/applog/DictPen_*.log` | 宿主运行日志 |
| `/userdisk/Favorite/` | 用户文件 |
| `/tmp/` | tmpfs 临时目录 |

常用真机检查：

```powershell
adb shell "miniapp_cli start 8001145141919811 index"
adb shell "miniapp_cli capture /tmp/x5.png"
adb pull /tmp/x5.png .
adb shell "miniapp_cli memoryUsageGC"
adb shell "miniapp_cli trimImageCache"
adb shell "ls -t /userdata/applog/DictPen_*.log | head -n 1"
```

读取最新日志中的错误堆栈定位页面加载失败。屏幕熄灭时截图可能为约 1.4 KB 的全黑 PNG，调试前先点亮屏幕。

覆盖安装可能切换 a/b 代码槽，原生库文件名也可能由安装器添加数字后缀。以实际注册表和宿主日志为准。

若设备重启后侧载应用消失，检查桌面白名单清理开关 `/userdata/.disable_app_whitelist_clean`。应用数据需要保留时，覆盖安装优先于卸载；卸载前应备份相应 `data/`。

## 5. 开发和构建要点

- AMR 是 ZIP 归档，包含 `manifest.json`、`app.js.bin`、页面字节码、图标以及可选的 `assets/` 和 `libs/`。
- 清单使用 `quickjs: {"version":"20200705","bigNum":false}`，`cert` 中的 MD5 和大小必须与包内文件一致。
- 微应用 UI 使用 Node.js 20 与 `aiot-vue-cli@1.0.32` 构建。Node.js 24 已实测会触发旧工具的 `http_parser` 错误。
- 原生插件使用 Zig 0.14.1，目标 `arm-linux-gnueabihf.2.23`，兼容 ARMv7 hard-float。原生入口通过 `custom_init_jsapis` 与 `registerCModuleLoader` 注册。
- GUI 进程使用的系统库包括 `libfalcon.so`、`libquickjs.so`、`libjsapi_proxy.so`、`libJQuickBase.so`。不要为修复第三方应用而替换设备系统库。

完整源码布局、编译及 AMR 重新打包命令见[仓库构建说明](https://github.com/zhusun2024/x5-miniapps#构建)。

## 6. 已知兼容问题

| 现象 | 原因与处理 |
| --- | --- |
| 阅读、漫画、视频原版黑屏 | 固件缺少 `fs`、`storage` 模块。适配包内置兼容原生插件。 |
| PenTool 原版功能页黑屏 | 原生库依赖更高版本的 GLIBC、GLIBCXX；适配版已针对 glibc 2.23 重编译并调整 C++ ABI。 |
| `dlopen ... undefined symbol` | 检查宿主导出符号、QuickJS/JQuick 接口及 C++ ABI。 |
| 启动命令成功却黑屏 | 检查页面参数、亮屏状态及日志中的 `fpath`、`ReferenceError`。 |
| 视频解码高 CPU 占用无帧输出 | 本机 FFmpeg 的 `-re` 实测存在兼容问题，适配版采用管道回压和定时读取帧。 |

## 7. x5视频

X5 Pro 固件缺少原版依赖的 X8 系统播放器。本地播放使用内置 FFmpeg 4.4 解码、Falcon 显示 MJPEG 帧、ALSA 播放音频。

- 将 MP4 放入 `/userdisk/Favorite/Video/`，或通过应用选择本地文件。
- 推荐 H.264、480×270 或以下、15 fps、AAC 音频。
- 画面输出为 400×224，约 10 FPS；高分辨率视频可能卡顿。
- 支持暂停、继续、快进/后退 10 秒。返回时停止解码进程并清理 `/tmp/x5-video-XXXXXX` 临时帧。

上游应用继续采用原 AGPL-3.0、GPL-3.0 许可证，新增原生兼容模块采用 MIT。上游项目来源和许可证见[仓库首页](https://github.com/zhusun2024/x5-miniapps)。

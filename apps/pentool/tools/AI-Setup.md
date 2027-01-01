# PenTool 1.2.20 · AI 配置

## 模板与模型

在「AI 助手 → 设 → 连接」选择厂商或自定义模板，再点「保存启用」。每个模板单独保存服务地址、加密密钥、模型和提示词。旧版配置保留在「自定义」。新安装默认选择 DeepSeek 官方。模板共用历史会话，切换服务后如不想把先前的上下文发给新服务，请先点「新」。

| 模板 | profile | 预填模型 | HTTPS 基础地址 |
|---|---|---|---|
| DeepSeek 官方 | `deepseek` | `deepseek-flash` | `https://api.deepseek.com/` |
| OpenAI 官方 | `openai` | `gpt-6-luna` | `https://api.openai.com/v1/` |
| Anthropic · Claude | `anthropic` | `claude-sonnet-5-6` | `https://api.anthropic.com/v1/` |
| 智谱 GLM · 国内通用 API | `glm` | `glm-5.4` | `https://open.bigmodel.cn/api/paas/v4/` |
| 月之暗面 Kimi · 国内 | `kimi` | `kimi-k3.1-pro` | `https://api.moonshot.cn/v1/` |
| Google Gemini | `gemini` | `gemini-helium` | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| xAI · Grok | `grok` | `grok-4.7` | `https://api.x.ai/v1/` |
| 硅基流动特供 | `siliconflow` | `deepseek-ai/DeepSeek-V3.2`（锁定） | `https://api.siliconflow.cn/v1/` |

选择「硅基特供」并保存启用后，聊天、自动命名和上下文压缩仅请求 `deepseek-ai/DeepSeek-V3.2`。不拉取远程模型列表，不回退到其他模型。导入时保留 `"profile": "siliconflow"`，地址和模型可省略，显式指定不匹配的值将被拒绝。其他模板（包括自定义）不受这项限制。

其余模板的预填模型仅作起点，实际可用的模型取决于账户、地区和服务商。请使用对应平台的 API 密钥。Anthropic 通过 OpenAI 兼容接口聊天，使用绑定工作区的开发者密钥，暂不支持另填工作区 ID。GLM 使用通用 API，Kimi 使用国内站。除 DeepSeek、硅基特供和自定义模板外，各模板使用厂商默认采样参数。模型列表获取失败时可以手填支持流式聊天的模型 ID。

笔端「模型」页可以切换内置与在线列表。内置列表和电脑助手下拉框提供常用候选，未核实账号权限。在线列表按服务商提供的创建时间从新到旧排列，没有时间的保留返回顺序。刷新不会更改已选模型。

除硅基特供外，进入设置和保存启用时，如果已配置密钥，程序会尝试获取模型列表。进入「模型」页可搜索、点选和刷新，也可点击右侧模型名手填 ID。选择后点「保存启用」。自动列表来自服务商，可能包含不支持聊天的模型。自定义服务可以先留空模型名，导入并保存后再选。

## 通过 Windows 电脑发送

1. 只连接一支已在本机完成 ADB 鉴权的 X5 Pro。打开 PenToolSetup-1.2.20.exe。
2. 选择厂商，核对预填模型。若选择自定义，请填写兼容 OpenAI Chat Completions 流式接口的 HTTPS 基础地址和实际可用的模型 ID。不要在地址末尾填写 chat/completions。示例地址和模型可改成你的服务商提供的值。
3. 在电脑上粘贴 API Key。提示词留空会沿用笔上的设置。点「通过 USB 发送」。如果没有找到 ADB，请在文件选择框里选择本机可信的 adb.exe。
4. 词典笔打开 PenTool → AI 助手 → 设 → 从电脑导入。核对服务地址和模型，点「确认导入」。选择「撤销」会放弃预览，之后需要重新发送。

电脑助手以当前用户的临时文件传输配置，在发送结束时删除该文件。设备接收文件位于 /tmp/pentool-ai.json，权限为 0600，在点「从电脑导入」读取时删除。传输过程中如发生断电或进程被强制终止，请检查临时文件。仅在可信电脑上操作。

## 从文件导入

使用助手的「另存为明文 JSON」或编辑模板 pentool-ai.json。可直接使用压缩包内 templates 下的模板，复制时文件名保持 pentool-ai.json。profile 可选 deepseek、openai、anthropic、glm、kimi、gemini、grok、siliconflow、default（自定义）。未注明时按自定义处理。官方模板内置基础地址及默认模型。自定义模板必须填写 baseUrl，使用支持流式 Chat Completions 的 HTTPS 接口。apiKey 可省略，省略时仅沿用同一模板同一地址已保存的密钥，若尚未配置密钥则无法联网。填写时使用完整字符串，不能填写空字符串。可选字段为 systemPrompt、temperature、topP、maxTokens。未提供的可选字段沿用当前表单值。温度与 topP 范围为 0 到 1。maxTokens 填正整数，提示词最多 4096 字符，文件使用 UTF-8 且不超过 32 KiB。

将文件复制到 /userdisk/Favorite/pentool-ai.json，点「从文件导入」并核对预览。保存成功后程序会删除内容未变的设备源文件。未确认、失败或取消时源文件可能仍在，请手动清理。请删除电脑上的明文副本，不要把密钥提交到仓库。

## 日常使用

- 选择「综合学习」「英语查词」「理科解题」「简明回答」或自定义提示词，点保存即可应用到新请求，历史消息内容保留。
- 点「参数」查余额。DeepSeek 官方会在进入聊天和答复结束时刷新账户余额。其他模板显示“余额见控制台”。余额不是剩余 Token。
- 右侧「新」新建会话，「历」可搜索标题、切换、改名、确认删除。再次启动会恢复活动会话和分支。「试」重试未得到回复的最后一条提问。删除会话会同时移除其分支、摘要和统计。
- 首次成功答复后用当前模型生成标题，失败就截取问题开头。手动改名优先。上下文按约 6000 Token 作为压缩触发目标，不是硬上限。保留最新完整轮次和当前问题，旧内容优先用当前模型摘要，过长或摘要失败时改用节选。摘要可能遗漏细节，原始历史保留在设备上。
- 顶栏「入 / 出 / 辅」分别指最近一轮主请求输入、输出和辅助请求总 Token。累计为本版本记录的当前会话用量。优先采用 usage，未返回时显示估算。t/s 是输出 Token 除以主请求耗时，含首字等待。生成时按已显示文字估算。失败或中断的调用可能未完整统计。费用以服务商账单为准。自动标题和摘要可能额外计费。
- 更换服务地址时必须重新提供 Key，或先移除原 Key 并保存。要清除密钥，点「移除 Key」再点「保存」。
- 如果网络请求失败，检查时间、网络、TLS 证书链、服务地址、模型名和账户权限。
- 首次打开 AI 时，旧版明文 Key 自动迁移。仅 API Key 字段使用 AES-256-GCM 加密，地址、模型、提示词和聊天记录仍以普通文本保存。随机设备密钥在 /userdata/.pentool-ai.key，权限为 0600。不要删除它或分享给他人。复制数据库到其他设备后应重新导入 Key。拥有 root 权限的人可能同时读取密钥文件与数据库。
- 旧版无法识别新版密文。降级前请确认你保留了服务商密钥，先在新版移除 Key 并保存。

## 编译补充

在项目已有 X5 构建环境里，额外准备 OpenSSL 1.1.1 的 ARM 头文件和设备自带的 libcrypto.so.1.1，分别放入 jsapi/include/openssl 与 jsapi/lib/libcrypto.so。不要覆盖设备系统库。在 apps/pentool 下运行以下命令生成 CA 头文件，再使用原有 Zig 交叉编译命令并追加 lib/libcrypto.so。此次构建使用 certifi 2026.11.20 提供的 Mozilla CA 集合，许可见 CA-LICENSE.txt。

```powershell
python -m pip install certifi
python tools/embed-ca.py (python -m certifi) jsapi/include/PenToolCA.hpp
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /target:winexe /codepage:65001 /r:System.Web.Extensions.dll /out:PenToolSetup-1.2.20.exe tools\PenToolSetup.cs
```

UI 使用 Node.js 20、TypeScript 5.8 及 aiot-vue-cli 1.0.32，Vue 2.6.12 编译工具单独安装。将 TS 转为 ES2018 的 JS 模块后再编译 UI，defineComponent 在设备端使用原样返回组件选项的函数。打包时须包含新版 libs/libjsapi_langningchen.so。

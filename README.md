# MOSS Live Console

基于 [MOSS-Live-1.1](https://platform.moss.cn/docs/models/moss-live-1.1) 和 WebRTC 的全双工语音 Demo。模型说话时可以直接插话，页面会实时显示双方字幕和会话事件。

## 本地启动

准备 Node.js 22.19 或更新版本，以及有可用额度的 MOSS API Key。浏览器 SDK 已随仓库提供，无需安装依赖。

```sh
git clone https://github.com/saximoerjh/MOSS-live-console.git
cd MOSS-live-console
```

1. 将 `.env.example` 复制为 `.env`，已有配置可跳过。用文本编辑器填写 `MOSS_API_KEY`，不要将 `.env` 提交到 Git。
2. 在项目目录运行 `npm start`，保持终端开启。
3. 用桌面 Chrome 或 Safari 打开 [http://localhost:3000](http://localhost:3000)。如需换端口，修改 `.env` 中的 `PORT` 后重启服务。

## 开始对话

1. 点击「检测输入」，允许访问麦克风并说句话。检测在本机进行，持续 5 秒。音量条没有反应时，切换麦克风再试。
2. 点击「开始通话」，等模型问好后试着说“从一数到二十”，中途插话说“停，改成倒数”。如果有字幕但听不到声音，检查浏览器静音设置和系统输出设备。
3. 点击「结束通话」挂断。静音期间仍可能计费，详见 [MOSS 计费说明](https://platform.moss.cn/docs/models/moss-live-1.1)。

本项目仅供本机使用。运行 `npm test` 可离线测试授权接口，无需密钥。

交互参考 [OpenAI Realtime Console](https://github.com/openai/openai-realtime-console)。浏览器模块来自 [@mossai/mosslive 0.2.0](https://www.npmjs.com/package/@mossai/mosslive/v/0.2.0)，保留其 [MIT 许可证](vendor/mosslive/LICENSE)。

![MOSS Live Console 主界面](docs/console.png)

# 来源、依赖与AI协作

- `geometry/core.js`为用户本地`../wenzao-workshop/src/geometry.js`的逐字节快照，保留原实现。来源路径与SHA-256见`geometry/PROVENANCE.json`。
- 几何布尔运算使用`polygon-clipping` 0.15.7（MIT），依赖`splaytree`和`robust-predicates`；准确版本以`package-lock.json`为准，许可文件随安装包保留。
- 后端使用FastAPI（MIT）、Uvicorn（BSD）、Pydantic（MIT）、python-dotenv（BSD）；完整依赖版本见`requirements-lock.txt`，以各上游随包许可证为准。
- 页面使用CSS、系统字体和实际几何SVG，没有外部字体请求、下载的商业纸样或新增生成图片。
- 用户要求调用Luna；Luna负责`web/`首版、接口联调修正及独立代码检查。主代理负责方案、后端、工具适配、测试与验证。所有AI协作应在参赛材料中如实披露，不能描述为人工独立手写。
- openJiuwen 0.1.19.post3（Apache-2.0）实际用于ReActAgent、LocalFunction、ToolCard、模型客户端与会话。OpenAI Python SDK通过其OpenAI-compatible客户端使用；仅在用户配置服务并选择Agent时调用真实模型。
- `tests/protocol_fixture.py`是自编的受控脚本HTTP端点，不是大模型；其结果明确区分于真实模型调用。`evidence/agent-protocol-check.json`中的`verified_live_model=false`保留实际验证边界。
- 实际模型服务为用户授权的小米MiMo官方API，模型ID `mimo-v2.6-flash`，OpenAI-compatible接口。未下载、训练或分发模型权重；调用连接与三条开发场景已实测，真实记录与脚本夹具分开保存。密钥不进入源码和提交附件。
- 第三方依赖通过包管理安装，未将node_modules或Python安装目录纳入源码包。工具SDK和外部依赖如何计入赛事“第三方有效代码量”仍需官方认定，不能据排除安装目录就声称满足30%规则。
- 没有实物试制、用户研究或获奖结果；不能用软件测试冒充这些证据。
- 153.02秒演示视频由真实运行截图、答辩验证摘要及macOS本地Tingting合成旁白整理，未模仿任何真人。视频排版工具由Luna协助编写，主代理采集实际运行、撰写旁白并验证成片。视频工具使用Pillow及imageio-ffmpeg 0.6.0（封装包BSD-2-Clause；FFmpeg许可取决于其构建），只在本地制作时使用；安装目录及FFmpeg、字体、语音文件均不随源码包分发。

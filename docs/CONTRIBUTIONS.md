# 作品基础与贡献说明

团队：猫猫队  
队长：张煜炜  
项目：纹造智作（v0.2.0，真实 MiMo 调用验证）  

DEMO补充交付：Luna参与12页答辩PPT和视频制作工具；主代理负责实际浏览器操作、运行截图采集、分镜旁白与成片核验。153.02秒视频为截图整理，省略等待、非连续录屏，使用本机系统语音。原型、视频、答辩PPT和技术报告已形成本地DEMO候选包。初赛创意包已于官网记录时间2026-10-28 21:36:01提交，当前评分中；DEMO阶段正式提交和实物验证仍未完成。
更新日期：2026-10-28（UTC+8）

## 既有基础

项目复用了用户本地既有“纹造工坊”的几何实现。`geometry/core.js` 是 `../wenzao-workshop/src/geometry.js` 的逐字节快照，来源、SHA-256及未改动记录见 `../geometry/PROVENANCE.json`。该文件提供参数规范化、纹样生成、几何分析、候选连接桥修补、保护区检查和纸样SVG基础能力。这些既有算法不列作本轮原创成果。赛事对既有项目是否可参赛、复用与新增工作量如何认定，以组委会解释为准。

## 本轮新增与改造

| 范围 | 本轮实现 | 主要位置 |
| --- | --- | --- |
| openJiuwen接入 | 基于 openJiuwen 0.1.19.post3 ReActAgent，配置 OpenAI-compatible 模型客户端、任务时限和工具调用轮数；延迟导入 SDK，执行异常时隐藏供应商错误细节 | `wenzao/jiuwen.py` |
| 六项工具 | 为生成、独立检查、修补、参数修改、请求人工确认和导出建立6个会话级 `LocalFunction` 工具及输入Schema | `wenzao/agent_tools.py`、`wenzao/jiuwen.py` |
| 约束和终态 | 维护用户锁定参数；在首次Agent调用前保存保护锚点，并跨版本保持；修改/修补后令检查失效；等待人工确认时拒绝本轮继续操作；最终复算，未生成或未复检不通过 | `wenzao/agent_tools.py`、`wenzao/jiuwen.py` |
| 配置和路由 | 读取本地 OpenAI-compatible URL、模型名、密钥和认证模式；检查远程HTTPS、拒绝URL凭据/查询参数；规则/Agent/auto模式与任务执行器路由；公开配置不含密钥 | `wenzao/settings.py`、`wenzao/server.py`、`.env.example` |
| 服务与导出 | FastAPI任务接口、模式选择、任务持久化、导出前重算和摘要核对、打印页与参数工程 | `wenzao/server.py`、`wenzao/store.py`、`wenzao/engine.py` |
| 前端 | 显示执行模式、框架/模型信息、真实工具轨迹和保护确认状态；模型未配置时禁用Agent入口 | `web/` |
| 验证 | Python API/Agent/配置测试、真实SDK与HTTP客户端连接脚本协议夹具、真实 MiMo 调用、三个开发场景及几何测试 | `tests/`、`../evidence/agent-protocol-check.json`、`../evidence/live-model-check.json`、`../evidence/live-scenarios.json` |

已完成33项Python测试与3项Node几何测试，共36项软件测试。真实模型为小米 MiMo `mimo-v2.6-flash`。`live-model-check.json` 记录一次真实端到端调用通过，调用5次工具、耗时19.32秒；`live-scenarios.json` 记录3个开发场景全部符合预设结果。另有 `agent-protocol-check.json` 的脚本夹具测试，`verified_live_model=false`，仅作框架/HTTP协议证据。一次调用和三个开发场景不是独立留出评测，不形成通用成功率或用户效果结论。

## 人员与AI协作披露

主代理负责选题方案、Python后端、几何适配、测试与验证；Luna参与 `web/` 首版实现和接口联调，并进行了独立代码检查。AI参与的工作均作为协作过程如实披露，不描述为人工独立手写。最终提交前由队伍成员复核代码、来源和每项贡献说明。

## 尚待验证及赛事认定

已完成一次真实 MiMo 模型端到端运行和三个预设开发场景。早期开发中，需求预检查曾把桥宽误识别为中心尺寸，模型也曾在用户明确解除保护后重复请求确认；两项均已修复并纳入当前复测。更大规模的独立任务评估、模型通用成功率及用户效果尚未验证。实物试制及初学者研究也尚未完成。

FAQ规定第三方代码有效代码量不超过30%，但没有定义统计口径；既有项目复用和AI协作边界也需要组委会认定。这里记录代码来源与开发范围，不估算代码比例、不保证原创性或参赛资格。若获奖，依赛事指定仓库及Apache License 2.0要求处理开源提交。

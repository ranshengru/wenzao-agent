# 纹造智作技术报告

版本：0.2.0  
更新日期：2026-10-28（UTC+8）  
团队：猫猫队；队长：张煜炜

## 1. 项目概述

纹造智作面向纸艺初学者，将有限范围内的制作描述转为固定规格的参数化纸样，经几何工具检查并在约束允许时自动修补。当前支持月轮团花、流云回环、山月之间三种纹样，每面90×140 mm；每张A4排两面，打印相同纸样两份组成四面外壳。

0.2.0 接入 openJiuwen 0.1.19.post3 ReActAgent，可通过本地规则基线或 Agent 模式运行。ReActAgent 使用 6 个 `LocalFunction` 工具调用现有 Node 几何 worker；参数约束、中心保护与最终通过状态由服务和几何工具负责。模型/API 采用 OpenAI-compatible 接口配置。已对接小米 MiMo `mimo-v2.6-flash`，并完成真实模型调用和三个开发场景验证。另有真实 SDK/HTTP 客户端的脚本化协议夹具证据，二者分别记录，不混为一谈。现有真实模型样本只覆盖这三个开发场景，不是独立留出集或通用成功率；实物制作和用户效果尚未验证。

## 2. 架构与运行模式

```text
网页（web/）
  → FastAPI与模式路由（wenzao/server.py）
    ├─ 本地规则引擎（wenzao/engine.py）
    └─ openJiuwen ReActAgent（wenzao/jiuwen.py）
         → 6个会话级 LocalFunction 工具（wenzao/agent_tools.py）
  → 串行 Node 子进程（wenzao/geometry.py）
  → 几何 worker（geometry/worker.mjs）
  → polygon-clipping + geometry/core.js
```

本地规则模式和 openJiuwen Agent 模式共用任务服务、持久化和几何工具。Agent 的六个工具是 `generate_design`、`inspect_design`、`repair_design`、`revise_parameters`、`request_confirmation`、`export_project`。工具输入由 JSON Schema 描述；调用按序串行，最多12次工具调用、最多8轮 Agent 决策、任务总时限120秒。Agent不得自行宣布通过：生成/修改/修补后必须对当前几何独立检查；框架结束后服务还会再计算一次，只有生成过候选、检查哈希与最终几何相同且几何条件通过才标记为 `passed`。

## 3. API与配置

服务默认地址：`http://127.0.0.1:8767`。

| 方法与路径 | 用途 | 主要输入/结果 |
| --- | --- | --- |
| `GET /api/config` | 返回可用模式、纹样、框架版本和配置状态 | 模型未配置时 Agent 模式不可选；不返回密钥 |
| `POST /api/tasks` | 创建任务 | JSON：`request` 必填；可选 `pattern`（flower/cloud/mountain）、`protect`、`bridge_width`（1.2–4.2）、`execution_mode`（rules/openjiuwen） |
| `GET /api/tasks/{task_id}` | 读取任务和版本 | 状态、参数、分析、轨迹、预览及框架/模型运行元数据 |
| `POST /api/tasks/{task_id}/revise` | 人工修改后生成新版本 | 可选 `request`、`pattern`、`protect`、`bridge_width`、`unlock_protection`；沿用任务原执行模式 |
| `GET /api/tasks/{task_id}/export.svg` | 导出切割纸样 | 服务端重算几何并核对摘要；非通过版本拒绝 |
| `GET /api/tasks/{task_id}/print` | 打开双页A4打印页 | 两份相同纸样；注明100%比例和100 mm校准线 |
| `GET /api/tasks/{task_id}/export.json` | 导出参数工程及历史摘要 | 标记 `physical_validation=not_verified`；可作为草案留存 |

模型设置由本地 `.env` 提供：`WENZAO_BASE_URL`、`WENZAO_MODEL`、`WENZAO_API_KEY`、`WENZAO_AUTH_MODE`（`api_key` 或仅本机服务可用的 `none`）和 `WENZAO_MODE`（`rules`、`openjiuwen` 或 `auto`）。本次已配置小米 MiMo `mimo-v2.6-flash` 的 OpenAI-compatible 接口，并通过真实调用验证。远程地址必须使用 HTTPS，拒绝将凭据嵌入URL或查询参数。`.env.example` 仅列配置名，不含实际密钥；密钥不纳入文档。SDK异常细节不写入公开任务记录。

任务与历史存入本机 `.data/tasks/`；文件以临时文件和原子替换保存。服务默认仅允许本机 Host，并校验写操作 Origin。当前真实模型验证是开发环境中的有限调用；部署稳定性和广泛外部环境尚未验证。

## 4. 约束、状态和导出复核

1. 请求先由规则层检查是否超出当前能力范围；仅有限词句可转换为参数，明确表单值优先。多纹样、冲突桥宽、固定尺寸冲突或不支持的造型进入待确认状态。
2. Agent任务在调用模型前，以本轮进入执行时的任务参数计算初始几何并保存为中心保护锚点。普通跨版本修改沿用该锚点；需改变保护条件时进入专用人工确认流程，不以自然语言确认。
3. Agent可以选工具和未锁定参数，但每个候选均由服务核对可用参数、材料模式、保护状态和用户锁定值。明确数值锁定不得被模型改写，规格范围由几何引擎复核。
4. `inspect_design` 重算当前候选。任何参数修改或修补都会使先前检查失效。已请求人工确认后，本轮不接受继续修改或导出。
5. `export_project` 仅提供受保护的下载接口地址。SVG和打印端点再次调用几何工具并验证任务状态、几何通过状态和SHA-256摘要；参数JSON可导出为草案，不等于通过纸样。
6. `passed` 仅表示当前数字几何检查通过；`needs_confirmation` 表示等待人工选择；`unresolved` 表示本轮未形成满足要求的候选/复检；`error` 表示Agent执行异常。模型没有调用工具或缺少复检都不会标记为通过。

当前检查覆盖连通、现有修补桥宽提示、镂空比例、边框侵入和未完成修补等已实现条件，不包含任意位置最窄材料宽度或纸张强度仿真。打印精度、裁切、粘接、折叠和装配需要实体试作。

## 5. 安装与复现

要求 Python 3.11–3.13、Node.js 20+、npm。基础安装与 Agent 依赖：

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-lock.txt
.venv/bin/python -m pip install -r requirements-agent.txt
npm ci --ignore-scripts
.venv/bin/python -m wenzao
```

浏览器打开 `http://127.0.0.1:8767/`。本次 Agent 模式使用已配置的小米 MiMo `mimo-v2.6-flash`。在其他环境复现时，按 `.env.example` 的变量名设置兼容接口；密钥只放在本地，不复制进日志、源码或提交材料。也可单独运行脚本协议夹具检查SDK/HTTP工具往返，但夹具结果与真实模型调用必须分别标注。

已完成的软件验证为33项Python测试和3项Node几何测试，共36项。覆盖工具协议、锁定值和保护锚点、人工确认、无复检不通过、异常保密、配置验证和几何功能。

真实 MiMo 端到端证据见 `../evidence/live-model-check.json`：`result=passed`、`verified_live_model=true`、openJiuwen `0.1.19.post3`、模型 `mimo-v2.6-flash`、5次工具调用、19.32秒；独立几何复检为0处悬空纸块、0项提示。三个真实模型开发场景见 `../evidence/live-scenarios.json`，3/3符合预设场景预期：自然语言选云纹并通过；保护冲突保留保护并进入待确认；用户显式解除后任务第2版通过。场景分别覆盖功能路径，样本量小且非独立留出集，不能据此声称一般成功率、模型质量水平或泛化能力。

开发过程中曾出现两项问题并已修复：预检查曾把桥宽数字误识别成自定义中心尺寸，现已收窄到中心留白/开孔尺寸语境；用户明确解除保护后，模型曾重复询问同一确认，现已将已确认变更和当前任务指令传入Agent上下文，并要求服从较新的用户确认。相关修复进入当前测试和三场景复验。实物制作、纸张强度、初学者收益和广泛用户效果仍未验证。

## 6. 依赖、来源与贡献边界

几何布尔运算依赖 polygon-clipping 0.15.7（MIT），传递依赖 splaytree、robust-predicates。服务依赖 FastAPI、Uvicorn、Pydantic、python-dotenv；Agent依赖固定版本 openJiuwen 0.1.19.post3。准确版本、许可证和用途见 `../package-lock.json`、`../requirements-lock.txt`、`../requirements-agent.txt` 和 `../THIRD_PARTY.md`。

`geometry/core.js` 是既有纹造工坊 `../wenzao-workshop/src/geometry.js` 的逐字节快照；来源与SHA-256见 `../geometry/PROVENANCE.json`。它是明确复用的既有几何算法，不列作本轮新增原创成果。Agent编排和工具、会话级锁定/保护、模式与设置路由、API接入、轨迹和状态、错误处理、配置检查和新增测试属于本轮实现，详见 `CONTRIBUTIONS.md`。

赛事对第三方有效代码量、既有项目基础、AI协作边界的认定尚无明确口径；本报告不作比例或参赛资格保证。获奖作品按赛事要求开源时，需另确认指定仓库和Apache License 2.0要求。

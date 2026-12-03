# 纹造智作 · 本地原型

把制作要求转换为固定规格纸艺外壳纸样，并通过实际几何工具检查、修补、复检和导出。

当前版本为 **0.2.0**：支持本地规则基线，以及 **openJiuwen 0.1.19.post3 ReActAgent + 小米MiMo `mimo-v2.6-flash`**。真实模型已完成单次工具闭环和三条开发场景验证；另有受控脚本接口夹具用于测试异常与约束。它们不是通用质量评测。前端与材料由Luna参与，主代理实现后端、Agent、约束和验证。实物制作尚未验证。

## 打开

本机依赖和MiMo连接已配置，当前默认Agent模式。双击本目录的 `启动纹造智作.command`，然后访问：

http://127.0.0.1:8767/

服务仅监听本机。关闭运行服务的终端或按Ctrl+C停止。端口占用时不会停止其他进程；请在本地 `.env` 中设置其他 `WENZAO_PORT`。没有配置模型时仍可使用规则基线，网页不会把它伪装成Agent。

重新安装需要Python 3.11—3.13、Node.js 20及以上版本和npm：

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-lock.txt
npm ci --ignore-scripts
.venv/bin/python -m wenzao
```

也可使用uv安装Python依赖：`uv pip install --python .venv/bin/python -r requirements-lock.txt`。锁文件包含本次验证使用的测试工具。Node的位置也可用 `WENZAO_NODE` 指定。

## 三个可体验的任务

1. 输入“做一个团花纸艺外壳，连接处粗一些”：实际生成、检测孤岛、添加连接并复检，成功后可下载SVG或打开打印页。
2. 输入“团花，保留中心原来的图案”：修补受保护区限制，显示未解决项；点击“允许修改中心并重新检查”后继续。未通过时SVG与打印禁用，JSON仍可导出草案。
3. 输入“团花，桥宽1.2毫米”：保留用户指定桥宽，报告宽度提示，不通过暗中加粗来消除告警。也可以尝试“不要花朵，要云纹”或“团花和云纹”，查看否定表达和歧义处理。

第一版支持团花、流云和山月三种参数纹样；每面90×140mm。每张A4包含两面，相同纸样单面打印两张组成四面外壳。打印HTML已生成两页；选择100%比例并关闭适应页面、页眉页脚，先测100mm校准线。

## 配置真实模型

1. 若未安装完整锁定依赖，执行 `.venv/bin/python -m pip install -r requirements-agent.txt`。
2. 将 `.env.example` 复制为 `.env`，仅在本地填写支持工具调用的OpenAI-compatible Chat Completions连接：

```dotenv
WENZAO_MODE=rules
WENZAO_BASE_URL=https://your-provider.example/v1
WENZAO_MODEL=your-model-name
WENZAO_API_KEY=your-local-key
WENZAO_AUTH_MODE=api_key
```

3. 重启服务，网页“执行模式”中选择openJiuwen Agent；保持rules为默认值仍可手动选择Agent。设置`WENZAO_MODE=auto`则按配置选择默认模式。
4. 若使用本机无密钥模型，设本机接口地址和`WENZAO_AUTH_MODE=none`；远程接口须使用HTTPS。不会关闭TLS证书检查。`.env`不会被提交包收集。
5. 执行 `.venv/bin/python tools/check_agent.py --live` 可实际调用已配置模型并输出 `evidence/live-model-check.json`，会使用相应模型额度。没有配置时明确报告未运行，不自动换用脚本或规则。

框架接入为：FastAPI → ReActAgent → 6个LocalFunction受约束工具 → Node几何模块。工具为生成、独立检查、修补、参数修改、请求确认和导出。任务状态由服务端独立计算，模型文字不能决定通过。最多8轮Agent决策、12次工具调用、120秒任务预算。

首次任务在模型运行前保存初始几何；新候选或后续版本都不能重设中心保护基准。用户已锁定的参数在工具入口再次校验。

## 约束与结果

- “保持初始中心区域不变”是硬约束。所有候选都与任务初始几何比较；修改参数后不能通过重新设定保护基准来绕过约束。
- 中心保护需要点击专门的确认按钮才能解除，仅在说明里输入“允许修改中心”不会自动解除。
- 本地规则基线只解析有限中文词句和明确表单参数。Agent模式由模型选择工具；两种模式都保留确定性边界校验。明确表单值优先，模型不能改写已锁定条件。
- 规则基线每轮最多3次自动修补；Agent最多8轮决策、12次工具调用。轨迹只列实际操作，模型与规则模式分别标记。受控脚本结果明确标记`protocol_fixture=true`和`verified_live_model=false`。
- 通过状态只依据几何工具。只检查连通、已有修补桥宽提示、边框等当前支持项，不代表任意位置最窄材料宽度、材料强度或实体装配已验证。
- 任务及历史版本自动存入本机 `.data/tasks/`。参数JSON包含任务状态、当前参数、版本摘要、工具轨迹和几何摘要。当前未实现工程JSON导入恢复功能。
- 导出SVG或打印时重新检查参数、几何与保存摘要；未通过或不一致的版本不会作为通过纸样导出。

## 验证

```sh
.venv/bin/python -m pytest tests/test_api.py -q
.venv/bin/python -m pytest tests/test_agent.py -q
npm test
node --check web/app.js
.venv/bin/python tools/check_agent.py
.venv/bin/python tools/evaluate_briefs.py
```

现有33项Python和3项Node检查覆盖真实几何、保护区、显式确认、锁定条件、需求与范围、导出复算，以及真实ReActAgent受控HTTP协议闭环、跳过检查/放宽约束的反例和错误脱敏。另有30条规则开发回归用例、单次MiMo工具闭环和3条真实模型开发场景。它们不是独立留出集，也不代表通用成功率。测试记录见 `VALIDATION.md`。

## 项目结构

- `web/`：本地网页，由Luna实现并参与接口核对。
- `wenzao/`：FastAPI服务、规则流程、任务存储、Node工具连接。
- `wenzao/jiuwen.py`、`agent_tools.py`、`settings.py`：实际ReActAgent集成、受约束工具和模型配置。
- `geometry/core.js`：从原纹造工坊复制的几何模块快照，未修改原项目；来源摘要见 `geometry/PROVENANCE.json`。
- `geometry/worker.mjs`：实际几何工具、相对初始版本的保护区检查与预览。
- `tests/`：几何和接口验证。
- `.data/`：本机任务数据，不纳入源码。

`docs/`包含技术报告、贡献说明、演示脚本、逐项参赛账本和提交清单；`submission/`包含10页创意PPT、12页答辩PPT、153.02秒演示视频及两个阶段的交付包。演示为真实运行截图整理，使用本机合成旁白并明确省略等待，不是连续录屏。视频核验报告见`evidence/demo-video-report.json`。已核对官网报名、实名认证和“猫猫队（1/5）”；创意包首次于2026-10-28提交；按11月3日统一要求完成自查，仅补正文件名后重新上传完整包。官网最新记录为2026-11-03 10:46:41，初赛2/5次、评分中，包含10页有效创意PPT与完整项目源码。回执见`submission/UPLOAD_RECEIPT.json`。DEMO阶段仍未正式提交，后续等待入围结果。

## 生成本地提交包与视频

执行`.venv/bin/python tools/package_submission.py`生成创意包，增加`--stage demo`生成包含原型源码、视频、答辩PPT和技术报告的DEMO候选包。脚本排除本机密钥、任务目录和依赖安装目录，检查秘密字符串、文件哈希及ZIP完整性。DEMO包名为本地预备命名，晋级后按官网最新要求核对。已提交的创意包已按实际字节冻结；按11月3日统一要求，最新上传文件名为`openJiuwen创新大赛创意作品_猫猫队.zip`，完整包内容及SHA-256与首次提交相同。上传后更新的本地文档和回执未倒填入已提交ZIP。

视频制作工具不是启动原型的依赖。复现视频需macOS、已安装的Tingting中文语音、STHeiti字体，以及`requirements-video.txt`所列Pillow/imageio-ffmpeg。输入为`docs/DEMO_VIDEO_PLAN.json`及其引用的实际截图、答辩第9页渲染图；制作工具位于`tools/build_demo_video.py`。该工具不会调用模型或读取`.env`，也不能替代现场演示。

## 来源与贡献

几何基础来自用户本地纹造工坊，不把已有算法作为新增原创贡献。项目按Apache-2.0准备，许可证见`LICENSE`；第三方保留上游许可。依赖与AI协作见`THIRD_PARTY.md`。旧项目复用、AI协作及依赖统计口径的赛事认定仍需组委会确认；未自动发布源码或上传比赛。

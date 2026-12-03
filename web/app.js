const API_BASE = '/api';
const patternNames = {
  flower: '花朵 · Flower',
  cloud: '云纹 · Cloud',
  mountain: '山峦 · Mountain',
};
const traceTitles = {
  parse_request: '解析需求',
  model_decision: 'Agent选择操作',
  generate_design: '生成纸样',
  inspect_design: '检查几何',
  repair_design: '修补连接',
  revise_parameters: '调整参数',
  human_revision: '确认修改',
};
const LAST_TASK_KEY = 'wenzao.lastTaskId';

const els = {
  form: document.querySelector('#task-form'),
  request: document.querySelector('#request-input'),
  requestCount: document.querySelector('#request-count'),
  pattern: document.querySelector('#pattern-select'),
  executionMode: document.querySelector('#execution-mode'),
  modeGuidance: document.querySelector('#mode-guidance'),
  bridge: document.querySelector('#bridge-width'),
  protect: document.querySelector('#protect-center'),
  submit: document.querySelector('#submit-task'),
  mode: document.querySelector('#mode-label'),
  limitationsBox: document.querySelector('#limitations-box'),
  limitations: document.querySelector('#limitations-list'),
  empty: document.querySelector('#empty-state'),
  loading: document.querySelector('#loading-state'),
  loadingTitle: document.querySelector('#loading-title'),
  error: document.querySelector('#error-state'),
  errorMessage: document.querySelector('#error-message'),
  result: document.querySelector('#task-result'),
  exportActions: document.querySelector('#export-actions'),
  exportError: document.querySelector('#export-error'),
  statusBadge: document.querySelector('#status-badge'),
  statusText: document.querySelector('#status-text'),
  version: document.querySelector('#version-label'),
  message: document.querySelector('#task-message'),
  agentInfo: document.querySelector('#agent-info'),
  agentFramework: document.querySelector('#agent-framework'),
  agentModel: document.querySelector('#agent-model'),
  agentVerification: document.querySelector('#agent-verification'),
  preview: document.querySelector('#preview-image'),
  previewPlaceholder: document.querySelector('#preview-placeholder'),
  islandCount: document.querySelector('#island-count'),
  bridgeCount: document.querySelector('#bridge-count'),
  warningCount: document.querySelector('#warning-count'),
  protection: document.querySelector('#protection-state'),
  warningsSection: document.querySelector('#warnings-section'),
  warningsTotal: document.querySelector('#warnings-total'),
  warnings: document.querySelector('#warning-list'),
  trace: document.querySelector('#trace-list'),
  traceEmpty: document.querySelector('#trace-empty'),
  choicesSection: document.querySelector('#choices-section'),
  choices: document.querySelector('#choices-list'),
  reviseSection: document.querySelector('#revise-section'),
  reviseRequest: document.querySelector('#revise-request'),
  revisePattern: document.querySelector('#revise-pattern'),
  reviseBridge: document.querySelector('#revise-bridge'),
  reviseButton: document.querySelector('#revise-task'),
  taskId: document.querySelector('#task-id'),
  created: document.querySelector('#task-created'),
  live: document.querySelector('#live-region'),
};

let currentTask = null;
let previewUrl = null;
let isBusy = false;
let reviseBaseline = { pattern: undefined, bridgeWidth: undefined };

function payloadMessage(payload) {
  if (typeof payload === 'string') return payload;
  if (!payload || typeof payload !== 'object') return '';
  const detail = payload.detail;
  if (Array.isArray(detail)) {
    return detail.map((item) => item?.msg || item?.message || '').filter(Boolean).join('；');
  }
  return payload.message || detail || payload.error || '';
}

async function readResponse(response) {
  const type = response.headers.get('content-type') || '';
  const payload = type.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    const message = payloadMessage(payload);
    throw new Error(message || `请求失败（${response.status}）`);
  }
  return payload;
}

async function apiJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  return readResponse(response);
}

function setBusy(busy, title = '正在整理你的设计需求') {
  isBusy = busy;
  els.submit.disabled = busy;
  els.reviseButton.disabled = busy;
  els.submit.querySelector('span:first-child').textContent = busy ? '正在处理…' : '生成并检查';
  els.reviseButton.firstChild.nodeValue = busy ? '正在处理… ' : '应用修改并修补 ';
  els.reviseButton.querySelector('span').textContent = busy ? '◌' : '↗';
  els.loadingTitle.textContent = title;
  els.loading.hidden = !busy;
  if (busy) {
    els.empty.hidden = true;
    els.error.hidden = true;
    els.result.hidden = true;
    els.exportActions.hidden = true;
  }
}

function showError(error) {
  els.loading.hidden = true;
  els.empty.hidden = true;
  els.result.hidden = true;
  els.exportActions.hidden = true;
  els.error.hidden = false;
  els.errorMessage.textContent = error instanceof Error ? error.message : '发生了意外错误，请稍后重试。';
  els.live.textContent = `请求失败：${els.errorMessage.textContent}`;
}

function setMode(mode) {
  if (mode === 'rules') els.mode.textContent = '本地规则模式';
  else if (mode === 'openjiuwen') els.mode.textContent = 'openJiuwen Agent';
  else els.mode.textContent = '模式信息暂不可用';
}

function configureExecutionModes(config) {
  const modes = Array.isArray(config.available_modes) ? config.available_modes : [];
  const rules = modes.find((mode) => mode?.id === 'rules');
  const agentMode = modes.find((mode) => mode?.id === 'openjiuwen');
  const modelConfigured = config.model_configured === true;
  const agentAvailable = Boolean(modelConfigured && agentMode?.available === true);
  const rulesOption = els.executionMode.querySelector('option[value="rules"]');
  const agentOption = els.executionMode.querySelector('option[value="openjiuwen"]');

  if (typeof rules?.name === 'string') rulesOption.textContent = rules.name;
  const agentName = typeof agentMode?.name === 'string' ? agentMode.name : 'openJiuwen Agent';
  agentOption.textContent = agentAvailable ? agentName : `${agentName}（本地配置模型后可启用）`;
  agentOption.disabled = !agentAvailable;

  els.executionMode.value = config.mode === 'openjiuwen' && agentAvailable ? 'openjiuwen' : 'rules';
  setMode(els.executionMode.value);

  const notes = ['本地规则是设计基线；几何检查结果决定是否通过。'];
  if (!agentAvailable) {
    const setupMessage = typeof config.model_setup_message === 'string' ? config.model_setup_message.trim() : '';
    if (setupMessage) notes.push(setupMessage);
    else if (!modelConfigured) notes.push('本地配置模型后可启用。');
  }
  const framework = config.agent_framework;
  if (framework && typeof framework.installed === 'boolean') {
    const frameworkLabel = framework.installed ? 'openJiuwen框架已安装' : 'openJiuwen框架未安装';
    const version = typeof framework.version === 'string' && framework.version ? `（${framework.version}）` : '';
    notes.push(`${frameworkLabel}${version}；框架安装状态不代表模型已验证。`);
  }
  els.modeGuidance.textContent = [...new Set(notes)].join(' ');
}

function renderAgentInfo(task) {
  els.agentInfo.hidden = task.mode !== 'openjiuwen';
  if (els.agentInfo.hidden) return;
  const agent = task.agent || {};
  const framework = agent.framework === 'openjiuwen' ? 'openJiuwen' : '未提供';
  const version = typeof agent.version === 'string' && agent.version ? ` · ${agent.version}` : '';
  els.agentFramework.textContent = `框架：${framework}${version}`;
  els.agentModel.textContent = typeof agent.model === 'string' && agent.model
    ? `模型：${agent.model}`
    : '模型：未提供';
  els.agentVerification.textContent = agent.verified_live_model === true
    ? '本次真实模型调用：成功'
    : agent.verified_live_model === false ? '本次真实模型调用：未验证' : '本次模型调用状态未知';
}

function addTextOption(select, value, label) {
  let option = [...select.options].find((item) => item.value === value);
  if (!option) {
    option = document.createElement('option');
    option.value = value;
    select.append(option);
  }
  option.textContent = label;
}

async function loadConfig() {
  try {
    const config = await apiJson('/config', { method: 'GET', headers: {} });
    configureExecutionModes(config);
    if (Array.isArray(config.patterns)) {
      for (const pattern of config.patterns) {
        if (pattern && typeof pattern.id === 'string' && patternNames[pattern.id]) {
          const label = typeof pattern.name === 'string' ? `${pattern.name} · ${pattern.id}` : patternNames[pattern.id];
          addTextOption(els.pattern, pattern.id, label);
          addTextOption(els.revisePattern, pattern.id, label);
        }
      }
    }
    if (Array.isArray(config.limitations) && config.limitations.length) {
      els.limitations.replaceChildren();
      config.limitations.forEach((limitation) => {
        const li = document.createElement('li');
        li.textContent = String(limitation);
        els.limitations.append(li);
      });
      els.limitationsBox.hidden = false;
    }
  } catch {
    els.mode.textContent = '连接暂不可用';
    els.mode.parentElement.querySelector('.status-light').classList.add('offline');
  }
  await restoreLastTask();
}

async function restoreLastTask() {
  let taskId;
  try {
    taskId = localStorage.getItem(LAST_TASK_KEY);
  } catch {
    return;
  }
  if (!taskId) return;
  try {
    const response = await fetch(`${API_BASE}/tasks/${encodeURIComponent(taskId)}`);
    if (response.status === 404) {
      try { localStorage.removeItem(LAST_TASK_KEY); } catch { /* Storage may be unavailable. */ }
      return;
    }
    const task = await readResponse(response);
    if (task?.id) {
      showTask(task);
      if (!els.request.value.trim() && typeof task.request === 'string') {
        els.request.value = task.request;
        els.requestCount.textContent = `${els.request.value.length} / 1600`;
      }
    }
  } catch {
    // Keep the config connection status visible when the local service is unavailable.
  }
}

function showTask(task) {
  currentTask = task;
  if (task.id) {
    try { localStorage.setItem(LAST_TASK_KEY, String(task.id)); } catch { /* Task stays usable for this session. */ }
  }
  els.exportError.hidden = true;
  els.loading.hidden = true;
  els.error.hidden = true;
  els.empty.hidden = true;
  els.result.hidden = false;
  els.exportActions.hidden = !task.id;
  setMode(task.mode);

  const stateLabels = {
    passed: '几何检查通过',
    needs_confirmation: '等待你的确认',
    unresolved: '需要进一步调整',
    error: '任务未完成',
  };
  const status = stateLabels[task.status] || '任务状态未知';
  els.statusText.textContent = status;
  els.statusBadge.className = `status-badge status-${task.status || 'unknown'}`;
  els.version.textContent = Number.isFinite(task.version) ? `版本 ${task.version}` : '';
  els.message.textContent = typeof task.message === 'string' ? task.message : '';
  renderAgentInfo(task);
  els.islandCount.textContent = numberOrDash(task.analysis?.island_count);
  els.bridgeCount.textContent = numberOrDash(task.analysis?.bridge_count);
  els.warningCount.textContent = numberOrDash(task.analysis?.warning_count);
  const protectedUnchanged = task.analysis?.protected_unchanged;
  els.protection.textContent = !task.params?.protect
    ? '未锁定'
    : protectedUnchanged === true ? '保持不变' : protectedUnchanged === false ? '有变化' : '检查中';
  els.protection.classList.toggle('metric-attention', Boolean(task.params?.protect && protectedUnchanged === false));

  const canExportCutting = task.status === 'passed';
  const svgButton = document.querySelector('#download-svg');
  const printButton = document.querySelector('#open-print');
  svgButton.disabled = !canExportCutting;
  printButton.disabled = !canExportCutting;
  svgButton.title = canExportCutting ? '下载 SVG' : '几何检查通过后可下载 SVG';
  printButton.title = canExportCutting ? '打开可打印纸样' : '几何检查通过后可打开打印纸样';

  renderWarnings(task.analysis?.warnings);
  renderTrace(task.trace);
  renderChoices(task.choices);
  syncReviseFields(task.params);
  renderPreview(task.preview_svg);

  els.taskId.textContent = task.id ? `任务 ${String(task.id)}` : '';
  els.created.textContent = formatDate(task.created_at);
  if (Array.isArray(task.limitations) && task.limitations.length) {
    els.limitations.replaceChildren();
    task.limitations.forEach((limitation) => {
      const li = document.createElement('li');
      li.textContent = String(limitation);
      els.limitations.append(li);
    });
    els.limitationsBox.hidden = false;
  }
  els.live.textContent = `设计结果：${status}。${els.message.textContent}`;
}

function numberOrDash(value) {
  return Number.isFinite(value) ? String(value) : '—';
}

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
}

function renderWarnings(warnings) {
  els.warnings.replaceChildren();
  if (!Array.isArray(warnings) || warnings.length === 0) {
    els.warningsSection.hidden = true;
    return;
  }
  els.warningsSection.hidden = false;
  els.warningsTotal.textContent = `${warnings.length} 项`;
  warnings.forEach((warning) => {
    const li = document.createElement('li');
    li.className = 'warning-item';
    const mark = document.createElement('span');
    mark.className = 'warning-mark';
    mark.textContent = '·';
    const copy = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = warning?.title || warning?.code || '几何提醒';
    const detail = document.createElement('p');
    detail.textContent = warning?.detail || '';
    copy.append(title, detail);
    li.append(mark, copy);
    els.warnings.append(li);
  });
}

function renderTrace(trace) {
  els.trace.replaceChildren();
  const rows = Array.isArray(trace) ? trace : [];
  els.traceEmpty.hidden = rows.length > 0;
  rows.forEach((entry, index) => {
    const li = document.createElement('li');
    li.className = 'trace-item';
    const number = document.createElement('span');
    number.className = 'trace-number';
    number.textContent = Number.isFinite(entry?.step) ? String(entry.step).padStart(2, '0') : String(index + 1).padStart(2, '0');
    const body = document.createElement('div');
    const tool = document.createElement('strong');
    tool.textContent = traceTitles[entry?.tool] || '工具步骤';
    const summary = document.createElement('p');
    summary.textContent = entry?.summary || '';
    body.append(tool, summary);
    li.append(number, body);
    els.trace.append(li);
  });
}

function renderChoices(choices) {
  els.choices.replaceChildren();
  if (!Array.isArray(choices) || choices.length === 0) {
    els.choicesSection.hidden = true;
    return;
  }
  els.choicesSection.hidden = false;
  choices.forEach((choice) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'choice-button';
    button.textContent = `${choice?.label || '继续调整'} ↗`;
    button.addEventListener('click', async () => {
      if (isBusy) return;
      if (choice?.id === 'unlock_protection' && currentTask?.id) {
        await reviseTask({ unlock_protection: true }, '正在解除中心保护并修补');
      } else {
        els.reviseRequest.value = choice?.label ? `请按此方向继续：${choice.label}` : '';
        els.reviseSection.hidden = false;
        els.reviseRequest.focus();
      }
    });
    els.choices.append(button);
  });
}

function syncReviseFields(params) {
  const available = Boolean(currentTask?.id);
  els.reviseSection.hidden = !available;
  if (!params) return;
  els.revisePattern.value = typeof params.pattern === 'string' ? params.pattern : '';
  els.reviseBridge.value = Number.isFinite(params.bridgeWidth) ? String(params.bridgeWidth) : '';
  reviseBaseline = {
    pattern: typeof params.pattern === 'string' ? params.pattern : '',
    bridgeWidth: Number.isFinite(params.bridgeWidth) ? String(params.bridgeWidth) : '',
  };
}

function cleanSvgForImage(svgText) {
  if (typeof svgText !== 'string' || svgText.length > 2_000_000) return null;
  const parsed = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const root = parsed.documentElement;
  if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg' || parsed.querySelector('parsererror')) return null;

  const blockedElements = new Set(['script', 'foreignObject', 'iframe', 'object', 'embed', 'audio', 'video']);
  for (const element of [...root.querySelectorAll('*')]) {
    if (blockedElements.has(element.localName.toLowerCase())) {
      element.remove();
      continue;
    }
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      if (name.startsWith('on') || name === 'srcdoc') {
        element.removeAttribute(attribute.name);
      } else if ((name === 'href' || name.endsWith(':href')) && value && !value.startsWith('#')) {
        element.removeAttribute(attribute.name);
      } else if (name === 'style' && /url\s*\(|expression\s*\(|@import/i.test(value)) {
        element.removeAttribute(attribute.name);
      }
    }
  }
  return new XMLSerializer().serializeToString(root);
}

function renderPreview(svgText) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  els.preview.removeAttribute('src');
  const safeSvg = cleanSvgForImage(svgText);
  if (!safeSvg) {
    els.preview.hidden = true;
    els.previewPlaceholder.hidden = false;
    return;
  }
  previewUrl = URL.createObjectURL(new Blob([safeSvg], { type: 'image/svg+xml' }));
  els.preview.src = previewUrl;
  els.preview.hidden = false;
  els.previewPlaceholder.hidden = true;
}

function formValues() {
  const values = {
    request: els.request.value.trim(),
    execution_mode: els.executionMode.value,
  };
  if (els.pattern.value) values.pattern = els.pattern.value;
  if (els.protect.checked) values.protect = true;
  const bridgeText = els.bridge.value.trim();
  if (bridgeText) values.bridge_width = Number(bridgeText);
  return values;
}

async function createTask(event) {
  event.preventDefault();
  if (isBusy) return;
  const values = formValues();
  if (!values.request) {
    els.request.focus();
    return;
  }
  if (values.bridge_width !== undefined && (!Number.isFinite(values.bridge_width) || values.bridge_width < 1.2 || values.bridge_width > 4.2)) {
    els.bridge.focus();
    showError(new Error('修补桥宽需在 1.2 到 4.2 毫米之间。'));
    return;
  }
  setBusy(true);
  try {
    const task = await apiJson('/tasks', { method: 'POST', body: JSON.stringify(values) });
    showTask(task);
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
}

async function reviseTask(changes, loadingTitle = '正在按新参数修补') {
  if (isBusy || !currentTask?.id) return;
  setBusy(true, loadingTitle);
  try {
    const task = await apiJson(`/tasks/${encodeURIComponent(currentTask.id)}/revise`, {
      method: 'POST',
      body: JSON.stringify(changes),
    });
    showTask(task);
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
}

function reviseFromForm() {
  const bridgeText = els.reviseBridge.value.trim();
  const bridgeChanged = bridgeText !== reviseBaseline.bridgeWidth;
  const bridgeWidth = bridgeText ? Number(bridgeText) : undefined;
  if (bridgeText && (!Number.isFinite(bridgeWidth) || bridgeWidth < 1.2 || bridgeWidth > 4.2)) {
    els.reviseBridge.focus();
    showError(new Error('修补桥宽需在 1.2 到 4.2 毫米之间。'));
    return;
  }
  const changes = {
    request: els.reviseRequest.value.trim() || undefined,
  };
  if (bridgeChanged && bridgeWidth !== undefined) changes.bridge_width = bridgeWidth;
  if (els.revisePattern.value !== reviseBaseline.pattern && els.revisePattern.value) changes.pattern = els.revisePattern.value;
  Object.keys(changes).forEach((key) => changes[key] === undefined && delete changes[key]);
  if (!Object.keys(changes).length) {
    els.reviseRequest.focus();
    return;
  }
  reviseTask(changes);
}

async function downloadExport(kind) {
  if (!currentTask?.id || isBusy) return;
  if (kind === 'svg' && currentTask.status !== 'passed') return;
  try {
    const response = await fetch(`${API_BASE}/tasks/${encodeURIComponent(currentTask.id)}/export.${kind}`);
    if (!response.ok) {
      let message = '';
      try {
        const payload = (response.headers.get('content-type') || '').includes('application/json')
          ? await response.json()
          : await response.text();
        message = payloadMessage(payload);
      } catch { /* Keep the status-based fallback below. */ }
      throw new Error(message || `导出失败（${response.status}）。`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wenzao-${String(currentTask.id).replace(/[^a-zA-Z0-9_-]/g, '_')}.${kind}`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    els.exportError.textContent = error instanceof Error ? error.message : '导出失败，请稍后重试。';
    els.exportError.hidden = false;
  }
}

function openPrintPage() {
  if (!currentTask?.id || currentTask.status !== 'passed') return;
  const link = document.createElement('a');
  link.href = `${API_BASE}/tasks/${encodeURIComponent(currentTask.id)}/print`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.click();
}

els.form.addEventListener('submit', createTask);
els.executionMode.addEventListener('change', () => setMode(els.executionMode.value));
els.reviseButton.addEventListener('click', reviseFromForm);
document.querySelector('#download-svg').addEventListener('click', () => downloadExport('svg'));
document.querySelector('#download-json').addEventListener('click', () => downloadExport('json'));
document.querySelector('#open-print').addEventListener('click', openPrintPage);
els.request.addEventListener('input', () => {
  els.requestCount.textContent = `${els.request.value.length} / 1600`;
});
document.querySelectorAll('.example-chip').forEach((button) => {
  button.addEventListener('click', () => {
    els.request.value = button.dataset.example || '';
    els.pattern.value = button.dataset.pattern || 'flower';
    els.request.dispatchEvent(new Event('input'));
    els.request.focus();
  });
});

loadConfig();

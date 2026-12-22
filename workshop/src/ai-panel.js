/**
 * Wenzao v4.2 Minimal Studio AI Panel for /workshop/.
 * - Zero forms, zero audit clutter, zero duplicate text.
 * - Instant 0-LLM "试试：江南月夜" preset on blank state only.
 * - Real-stage progress steps (never fakes steps); preserves previous version + retry on failure.
 * - Undo last step + compact "历史 ▾" menu (full version history persisted in browser space).
 * - Single primary CTA "准备打印" -> expands paper confirmation -> opens 5-page print -> offers 6-step guide.
 */
import { createAgentVectorDesign, LAMP_BODIES } from './botanical-lamp.js';

const STORAGE_LAST_ID = 'wenzao.v4.activeTaskId';
const STORAGE_CLIENT_ID = 'wenzao.client.id.v1';

const JIANGNAN_COMPOSITION = [
  { id: 'far_hills', label: '远山', type: 'wave_ridge', role: 'background', coord_space: 'panorama', clip_to_safe_faces: true, x0: 14, x1: 286, base_y: 118, amplitude: 13, cycles: 2.5, thickness: 6.5 },
  { id: 'water_ripple', label: '水波纹', type: 'wave_ridge', role: 'background', coord_space: 'panorama', clip_to_safe_faces: true, x0: 14, x1: 286, base_y: 162, amplitude: 5, cycles: 4, thickness: 4.2 },
  { id: 'hero_arch_bridge', label: '江南拱桥', type: 'arc_band', role: 'hero', sheet: 'A', cx: 75, cy: 146, r_outer: 16, r_inner: 10.5, start_deg: 185, end_deg: 355 },
  { id: 'hero_moon', label: '夜空新月', type: 'arc_band', role: 'hero', sheet: 'A', cx: 75, cy: 64, r_outer: 12.5, r_inner: 7.5, start_deg: 215, end_deg: 355 },
  { id: 'bird_1', label: '左侧飞鸟', type: 'polyline_smooth', role: 'background', sheet: 'A', points: [[22, 68], [30, 62], [38, 69]], stroke_width: 3.0 },
  { id: 'bird_2', label: '右侧飞鸟', type: 'polyline_smooth', role: 'background', sheet: 'A', points: [[112, 74], [120, 68], [128, 75]], stroke_width: 3.0 },
  { id: 'back_pavilion_arch', label: '背面月洞门', type: 'arc_band', role: 'background', sheet: 'B', cx: 75, cy: 80, r_outer: 14, r_inner: 8.8, start_deg: 200, end_deg: 340 },
  { id: 'star_a', label: '左侧星点', type: 'circle', role: 'background', sheet: 'both', cx: 30, cy: 46, r: 3.0 },
  { id: 'star_b', label: '右侧星点', type: 'circle', role: 'background', sheet: 'both', cx: 120, cy: 48, r: 3.0 },
];

function resolveApiBase() {
  const path = window.location.pathname || '/';
  const base = path.endsWith('/') ? path : `${path.replace(/\/[^/]*$/, '')}/`;
  return `${base}api`;
}

function getClientId() {
  try {
    let cid = localStorage.getItem(STORAGE_CLIENT_ID);
    if (!cid || !/^[a-zA-Z0-9_-]{6,64}$/.test(cid)) {
      const rand = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
      cid = `wz_${rand}`;
      localStorage.setItem(STORAGE_CLIENT_ID, cid);
    }
    return cid;
  } catch {
    return 'wz_ephemeral_user';
  }
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function mountAiPanel(
  container,
  { getColor, getHeight, getWidth, setMainStage2D, onApplySSOTDesign, onClearAiDesign, onGeneratingState, onElementAction, onSelectChange, clearSelectedElement, onOpenLibrary, onPrintCurrentDesign, onWorksUpdated, onStartAssembly, toast },
) {
  const API_BASE = resolveApiBase();
  const CLIENT_ID = getClientId();
  let currentTask = null;
  let myWorks = [];
  let selectedEl = null; // mirrors 2D canvas selection
  let selectedShape = 'hexagon';
  let isBusy = false;
  let printOpen = false;
  let hasOpenedPrint = false;
  let progressTimer = null;

  container.innerHTML = `
    <div class="ai-panel">
      <div class="ai-top-actions">
        <button type="button" id="ai-open-gallery" class="ai-pill-btn">我的作品 <span id="ai-works-count" class="ai-count-badge">0</span></button>
        <button type="button" id="ai-new-draft" class="ai-pill-btn">+ 新建</button>
      </div>

      <div class="ai-body-bar">
        <span>灯身</span>
        <strong id="ai-body-name">六棱经典</strong>
        <button type="button" id="ai-pick-body" class="ai-link-btn">更换造型（24 种）</button>
      </div>

      <div class="ai-composer">
        <textarea id="ai-prompt" rows="3" placeholder="写下你想在纸灯上镂空的图案，例如：一弯月亮在上方，三颗小星星在下方…"></textarea>
        <button type="button" id="ai-primary-btn" class="lamp-primary ai-submit">✦ 画出我的纸灯</button>
        <div id="ai-try-row" class="ai-try-row">
          <button type="button" id="ai-try-jiangnan" class="ai-link-btn">试试：江南月夜 ↗</button>
        </div>
      </div>

      <div id="ai-progress-box" class="ai-progress-box" hidden>
        <div class="ai-progress-head">
          <span class="ai-spinner" aria-hidden="true"></span>
          <strong id="ai-progress-label">正在理解你的想法…</strong>
          <span id="ai-progress-timer" class="ai-progress-timer">0s</span>
        </div>
        <ol id="ai-progress-steps" class="ai-progress-steps"></ol>
      </div>

      <div id="ai-fail-banner" class="ai-fail-banner" hidden>
        <strong id="ai-fail-title">初稿未完成，你的描述已保留</strong>
        <p id="ai-fail-msg"></p>
        <div class="ai-fail-actions">
          <button type="button" id="ai-retry-btn" class="ai-fix-btn">重试</button>
        </div>
      </div>

      <div id="ai-result" class="ai-result" hidden>
        <div id="ai-verdict" class="ai-verdict" hidden></div>

        <div id="ai-undo-bar" class="ai-undo-bar" hidden>
          <button type="button" id="ai-undo-btn" class="ai-pill-btn">↩ 撤销上一步</button>
          <details id="ai-hist-menu" class="ai-hist-menu">
            <summary class="ai-pill-btn">历史 ▾</summary>
            <div id="ai-hist-list" class="ai-hist-list"></div>
          </details>
        </div>

        <div id="ai-print-area" class="ai-print-area" hidden>
          <button type="button" id="ai-prepare-print" class="lamp-primary ai-print-btn">准备打印</button>
          <div id="ai-print-drawer" class="ai-print-drawer" hidden>
            <div class="ai-print-paper-row">
              <label for="ai-paper-grade">你准备用的 A4 纸</label>
              <select id="ai-paper-grade">
                <option value="180g" selected>普通卡纸 180 g/m²</option>
                <option value="250g">厚卡纸 250 g/m²</option>
                <option value="120g">偏薄纸 120 g/m²</option>
              </select>
            </div>
            <p id="ai-paper-hint" class="ai-paper-hint">当前按 180g 设计，不知道克重先看纸张包装标称（普通打印纸 70–80g 偏软）。</p>
            <label class="ai-extras-check"><input type="checkbox" id="ai-include-extras"><span>附带透光内衬与定位参考（+<span id="ai-extras-count">3</span> 页）</span></label>
            <button type="button" id="ai-print-full" class="lamp-primary ai-print-btn">打开打印纸样（2 页）↗</button>
          </div>
          <button type="button" id="ai-start-assembly" class="ai-link-btn ai-post-print-guide" hidden>已打好纸样？进入 6 步折叠指引 →</button>
        </div>
      </div>
    </div>
  `;

  const q = (sel) => container.querySelector(sel);
  const openGalleryBtn = q('#ai-open-gallery');
  const worksCountEl = q('#ai-works-count');
  const newDraftBtn = q('#ai-new-draft');
  const bodyNameEl = q('#ai-body-name');
  const pickBodyBtn = q('#ai-pick-body');

  const promptEl = q('#ai-prompt');
  const primaryBtn = q('#ai-primary-btn');
  const tryRow = q('#ai-try-row');
  const tryJiangnanBtn = q('#ai-try-jiangnan');

  const progressBox = q('#ai-progress-box');
  const progressLabel = q('#ai-progress-label');
  const progressTimerEl = q('#ai-progress-timer');
  const progressStepsEl = q('#ai-progress-steps');
  let elapsedTimer = null;
  let progressStartedAt = 0;

  const failBanner = q('#ai-fail-banner');
  const failTitle = q('#ai-fail-title');
  const failMsg = q('#ai-fail-msg');
  const retryBtn = q('#ai-retry-btn');

  const resultBox = q('#ai-result');
  const verdictEl = q('#ai-verdict');
  const undoBar = q('#ai-undo-bar');
  const undoBtn = q('#ai-undo-btn');
  const histMenu = q('#ai-hist-menu');
  const histList = q('#ai-hist-list');

  const printArea = q('#ai-print-area');
  const preparePrintBtn = q('#ai-prepare-print');
  const printDrawer = q('#ai-print-drawer');
  const paperGradeEl = q('#ai-paper-grade');
  const paperHintEl = q('#ai-paper-hint');
  const includeExtrasEl = q('#ai-include-extras');
  const extrasCountEl = q('#ai-extras-count');
  const printFullBtn = q('#ai-print-full');
  let lastShellPages = 2;
  let lastExtraPages = 3;

  function updatePrintButtonLabel() {
    extrasCountEl.textContent = String(lastExtraPages);
    const total = includeExtrasEl.checked ? lastShellPages + lastExtraPages : lastShellPages;
    printFullBtn.textContent = `打开打印纸样（${total} 页）↗`;
  }
  const startAssemblyBtn = q('#ai-start-assembly');

  async function apiFetch(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      'X-Wenzao-Client': CLIENT_ID,
      ...(options.headers || {}),
    };
    const resp = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.detail || data.message || `请求失败（HTTP ${resp.status}）`);
    return data;
  }

  function renderRealProgress(label, steps = []) {
    progressBox.hidden = false;
    progressLabel.textContent = label || '处理中…';
    onGeneratingState?.(label || '正在绘制…');
    const items = Array.isArray(steps) && steps.length ? steps : [{ label, detail: '' }];
    progressStepsEl.innerHTML = items.map((s, idx) => {
      const isLast = idx === items.length - 1;
      const cls = isLast ? 'is-active' : 'is-done';
      const icon = isLast ? '●' : '✓';
      const sub = s.detail ? `<small>${escapeHtml(s.detail)}</small>` : '';
      return `<li class="${cls}"><span>${icon}</span><div>${escapeHtml(s.label || '')}${sub}</div></li>`;
    }).join('');
  }

  function startProgressPolling(progressId, initialLabel) {
    stopProgressPolling();
    progressStartedAt = Date.now();
    progressTimerEl.textContent = '0s';
    renderRealProgress(initialLabel, [{ label: initialLabel }]);
    elapsedTimer = setInterval(() => {
      const sec = Math.max(0, Math.floor((Date.now() - progressStartedAt) / 1000));
      progressTimerEl.textContent = `${sec}s`;
    }, 1000);
    const timer = setInterval(async () => {
      try {
        const p = await apiFetch(`/vector/progress/${encodeURIComponent(progressId)}`, { method: 'GET' });
        if (progressTimer !== timer) return;
        if (p && p.label) {
          renderRealProgress(p.label, p.steps || [{ label: p.label }]);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 1000);
    progressTimer = timer;
  }

  function stopProgressPolling() {
    if (progressTimer) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
    if (elapsedTimer) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
    }
    progressBox.hidden = true;
    onGeneratingState?.('');
  }

  async function waitForProgressRecovery(progressId, maxWaitMs = 150000) {
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const p = await apiFetch(`/vector/progress/${encodeURIComponent(progressId)}`, { method: 'GET' });
        if (p?.label) renderRealProgress(p.label, p.steps || [{ label: p.label }]);
        if (p?.stage === 'done' && p?.task_id) {
          return await apiFetch(`/vector/tasks/${encodeURIComponent(p.task_id)}`, { method: 'GET' });
        }
        if (p?.stage === 'error') return null;
      } catch {
        // Keep waiting on transient hiccup
      }
    }
    return null;
  }

  function setBusy(busy) {
    isBusy = busy;
    primaryBtn.disabled = busy;
    newDraftBtn.disabled = busy;
    openGalleryBtn.disabled = busy;
    tryJiangnanBtn.disabled = busy;
    retryBtn.disabled = busy;
    undoBtn.disabled = busy;
    preparePrintBtn.disabled = busy || !currentTask?.analysis?.full_ready;
    printFullBtn.disabled = busy || !currentTask?.analysis?.full_ready;
    paperGradeEl.disabled = busy;
    if (!busy) stopProgressPolling();
  }

  function refreshComposerCopy() {
    const hasLamp = Boolean(currentTask?.id && currentTask?.snapshot_sha256);
    tryRow.hidden = hasLamp;
    if (hasLamp) {
      if (selectedEl) {
        primaryBtn.textContent = '✦ 修改已选图案';
        promptEl.placeholder = '描述想怎么改选中的这块图案（其余尽量保持不变，改坏可随时撤销）…';
      } else {
        primaryBtn.textContent = '✦ 修改这盏灯';
        promptEl.placeholder = '想怎么改这盏灯？例如：把月亮移高一点、把星星换成云纹…';
      }
    } else {
      primaryBtn.textContent = '✦ 画出我的纸灯';
      promptEl.placeholder = '写下你想在纸灯上镂空的图案，例如：一弯月亮在上方，三颗小星星在下方…';
    }
  }

  function setBodyShape(shapeId) {
    const b = LAMP_BODIES.find((x) => x.id === shapeId) || LAMP_BODIES[0];
    selectedShape = b.id;
    bodyNameEl.textContent = b.name;
    if (currentTask?.sheets?.A && currentTask?.sheets?.B) {
      pushTo3DAnd2D(currentTask);
    }
  }

  function pushTo3DAnd2D(task) {
    if (!task) return;
    const shapeToUse = selectedShape || task.params?.shape || 'hexagon';
    const b = LAMP_BODIES.find((x) => x.id === shapeToUse) || LAMP_BODIES[0];
    bodyNameEl.textContent = b.name;
    const editableList = (task.elements || [])
      .filter((e) => e && e.op !== 'bridge' && e.id)
      .map((e) => ({ id: e.id, label: e.label || e.id }));
    if (task.preview_svg) {
      setMainStage2D?.(task.preview_svg, task.title || '我的纸灯', editableList);
    }
    if (task.sheets?.A && task.sheets?.B) {
      try {
        const ssotDesign = createAgentVectorDesign(
          {
            shape: shapeToUse,
            height: Number(task.params?.height || getHeight() || 200),
            width: Number(task.params?.width || getWidth() || 100),
            title: task.title || '我的纸灯',
            snapshot_sha256: task.snapshot_sha256 || '',
            params: { ...(task.params || {}), shape: shapeToUse },
            sheets: task.sheets,
            analysis: task.analysis,
          },
          getColor(),
        );
        lastShellPages = ssotDesign.pages?.length || 2;
        lastExtraPages = Math.max(0, (ssotDesign.printPageCount || 5) - lastShellPages);
        updatePrintButtonLabel();
        onApplySSOTDesign?.(ssotDesign);
      } catch (e) {
        console.warn('3D SSOT render fallback:', e);
      }
    }
  }

  function syncWorksUI() {
    worksCountEl.textContent = String(myWorks.length);
    onWorksUpdated?.(myWorks, currentTask?.id || '');
  }

  async function renameWork(workId) {
    const w = myWorks.find((x) => x.id === workId);
    const next = window.prompt('给这盏纸灯起个新名字：', w?.title || '');
    if (!next || !next.trim()) return;
    try {
      const updated = await apiFetch(`/vector/tasks/${workId}/elements`, {
        method: 'PATCH',
        body: JSON.stringify({ op: 'rename', title: next.trim() }),
      });
      if (currentTask?.id === updated.id) renderTask(updated);
      await refreshWorks();
      toast('已重命名。');
    } catch (err) {
      toast(err.message);
    }
  }

  async function deleteWork(workId) {
    if (!window.confirm('确定删除这盏纸灯作品？')) return;
    try {
      await apiFetch(`/vector/tasks/${workId}`, { method: 'DELETE' });
      if (currentTask?.id === workId) resetToBlank();
      await refreshWorks();
      toast('已删除。');
    } catch (err) {
      toast(err.message);
    }
  }

  async function refreshWorks() {
    try {
      const data = await apiFetch('/vector/tasks?limit=30', { method: 'GET' });
      myWorks = data.tasks || [];
      syncWorksUI();
    } catch {
      // Ignore initial list failure
    }
  }

  function resetToBlank() {
    currentTask = null;
    selectedEl = null;
    printOpen = false;
    hasOpenedPrint = false;
    clearSelectedElement?.();
    promptEl.value = '';
    failBanner.hidden = true;
    resultBox.hidden = true;
    printArea.hidden = true;
    printDrawer.hidden = true;
    startAssemblyBtn.hidden = true;
    try { localStorage.removeItem(STORAGE_LAST_ID); } catch {}
    onClearAiDesign?.();
    refreshComposerCopy();
  }

  function renderTask(task) {
    const prevId = currentTask?.id;
    currentTask = task;
    if (prevId !== task?.id) {
      printOpen = false;
      hasOpenedPrint = false;
      if (task?.params?.shape) selectedShape = task.params.shape;
    }
    try { if (task?.id) localStorage.setItem(STORAGE_LAST_ID, task.id); } catch {}
    pushTo3DAnd2D(task);

    const a = task.analysis || {};
    const hasVisual = Boolean(task.snapshot_sha256);
    const failed = task.failed_attempt;

    if (failed) {
      failBanner.hidden = false;
      failTitle.textContent = failed.is_first_draft
        ? '初稿未完成，你的描述已保留'
        : `修改超时，已保留上一版（v${failed.baseline_version}）`;
      failMsg.textContent = failed.error || '请点重试，或换一句更简单的描述。';
      retryBtn.textContent = failed.is_first_draft ? '重新生成' : '重试刚才的修改';
      if (failed.is_first_draft && !promptEl.value.trim()) {
        promptEl.value = task.request || '';
      }
    } else {
      failBanner.hidden = true;
    }

    if (!hasVisual) {
      resultBox.hidden = true;
      printArea.hidden = true;
      refreshComposerCopy();
      return;
    }

    resultBox.hidden = false;

    if (a.full_ready) {
      verdictEl.hidden = true;
      verdictEl.innerHTML = '';
    } else {
      verdictEl.hidden = false;
      const issues = [];
      let hasRedMarkers = false;
      if (a.a4_fit === false) issues.push('灯身尺寸超出 A4 安全范围');
      if (a.island_count > 0) {
        issues.push(`${a.island_count} 处悬空孤岛`);
        hasRedMarkers = true;
      }
      if ((a.min_crease_clearance_mm ?? 99) < 4) {
        issues.push('有图案太靠近折线');
        hasRedMarkers = true;
      }
      if ((a.min_seam_margin_mm ?? 99) < 14) {
        issues.push('有图案太靠近边缘');
        hasRedMarkers = true;
      }
      if (!issues.length) {
        const firstDanger = (a.warnings || []).find((w) => w && w.type === 'danger');
        if (firstDanger?.title) issues.push(firstDanger.title);
      }
      const reasonText = issues.length ? issues.join('、') : '结构或纸筋待微调';
      const hintText = hasRedMarkers
        ? '点左侧「2D 微调」挪开红标处，或在上方让 AI 修改。'
        : '可在上方让 AI 调整，或切换到其他灯身造型重试。';
      verdictEl.className = 'ai-verdict is-warn';
      verdictEl.innerHTML = `<strong>暂不能打印（${escapeHtml(reasonText)}）</strong><span>${escapeHtml(hintText)}</span>`;
    }

    // Undo last step + compact History menu (only when > 1 version)
    const hist = task.history_versions || [];
    if (hist.length > 1) {
      undoBar.hidden = false;
      const prevVer = hist[hist.length - 2]?.version;
      undoBtn.dataset.prevVer = String(prevVer || 1);
      histList.innerHTML = [...hist].reverse().map((h) => {
        const isCur = h.version === task.version;
        return `<button type="button" data-ver="${h.version}" ${isCur ? 'disabled' : ''}>v${h.version} · ${escapeHtml((h.summary || '').slice(0, 22))}${isCur ? '（当前）' : ''}</button>`;
      }).join('');
      histList.querySelectorAll('button[data-ver]').forEach((b) => {
        b.addEventListener('click', () => {
          histMenu.open = false;
          handleRollback(Number(b.dataset.ver));
        });
      });
    } else {
      undoBar.hidden = true;
    }

    // Single CTA "准备打印" -> expands paper confirm -> opens 5-page print -> offers 6-step guide
    if (a.full_ready) {
      printArea.hidden = false;
      const grade = task.params?.paper_grade || '180g';
      paperGradeEl.value = grade;
      paperHintEl.textContent = `当前按 ${grade} 设计，不知道克重先看纸张包装标称（普通打印纸 70–80g 偏软）。`;
      preparePrintBtn.hidden = printOpen;
      printDrawer.hidden = !printOpen;
      startAssemblyBtn.hidden = !hasOpenedPrint;
      preparePrintBtn.disabled = isBusy;
      printFullBtn.disabled = isBusy;
    } else {
      printArea.hidden = true;
    }

    refreshComposerCopy();
  }

  async function loadTask(taskId) {
    if (!taskId) return;
    setBusy(true);
    try {
      const task = await apiFetch(`/vector/tasks/${encodeURIComponent(taskId)}`, { method: 'GET' });
      selectedEl = null;
      clearSelectedElement?.();
      promptEl.value = '';
      renderTask(task);
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTryJiangnan() {
    if (isBusy) return;
    setBusy(true);
    try {
      const task = await apiFetch('/vector/tasks/preset', {
        method: 'POST',
        body: JSON.stringify({
          request: '江南月夜：六面连绵远山、水波、正面拱桥与新月',
          title: '江南月夜',
          shape: selectedShape,
          paper_grade: '180g',
          height: Math.min(220, Math.max(140, Number(getHeight() || 200))),
          width: Math.min(110, Math.max(80, Number(getWidth() || 100))),
          elements: JIANGNAN_COMPOSITION,
          protected_element_ids: ['hero_arch_bridge', 'hero_moon'],
        }),
      });
      promptEl.value = '';
      renderTask(task);
      await refreshWorks();
    } catch (err) {
      // If browser/proxy dropped a long connection while backend is still finishing, seamlessly recover via progress API!
      const recovered = await waitForProgressRecovery(progressId);
      if (recovered) {
        if (recovered.snapshot_sha256) promptEl.value = '';
        renderTask(recovered);
        await refreshWorks();
      } else {
        toast(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePrimarySubmit() {
    const text = promptEl.value.trim();
    if (!text) {
      toast('请先写一句你想画的图案，比如「一弯月亮和三颗小星星」。');
      promptEl.focus();
      return;
    }
    const progressId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const isRevise = Boolean(currentTask?.id && currentTask?.snapshot_sha256);
    setBusy(true);
    startProgressPolling(progressId, isRevise ? '正在按你的要求修改…' : '正在理解你的想法，构思图案…');

    try {
      let task;
      if (isRevise) {
        task = await apiFetch(`/vector/tasks/${currentTask.id}/revise`, {
          method: 'POST',
          body: JSON.stringify({
            request: text,
            target_element_id: selectedEl?.id || undefined,
            progress_id: progressId,
          }),
        });
        promptEl.value = '';
      } else {
        task = await apiFetch('/vector/tasks', {
          method: 'POST',
          body: JSON.stringify({
            request: text,
            shape: selectedShape,
            paper_grade: '180g',
            height: Math.min(220, Math.max(140, Number(getHeight() || 200))),
            width: Math.min(110, Math.max(80, Number(getWidth() || 100))),
            progress_id: progressId,
          }),
        });
        if (task.snapshot_sha256) promptEl.value = '';
      }
      renderTask(task);
      await refreshWorks();
    } catch (err) {
      // If browser/proxy dropped a long connection while backend is still finishing, seamlessly recover via progress API!
      const recovered = await waitForProgressRecovery(progressId);
      if (recovered) {
        if (recovered.snapshot_sha256) promptEl.value = '';
        renderTask(recovered);
        await refreshWorks();
      } else {
        toast(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleManualEdit(payload) {
    if (!currentTask?.id) return;
    setBusy(true);
    try {
      const updated = await apiFetch(`/vector/tasks/${currentTask.id}/elements`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      renderTask(updated);
      // Refresh works list in background (non-blocking) so micro-nudging never stalls!
      refreshWorks();
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRollback(targetVersion) {
    if (!currentTask?.id) return;
    setBusy(true);
    try {
      const updated = await apiFetch(`/vector/tasks/${currentTask.id}/rollback/${targetVersion}`, { method: 'POST' });
      renderTask(updated);
      await refreshWorks();
      toast(`已撤销并恢复到 v${targetVersion} 的画面。`);
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  }

  onSelectChange?.((el) => {
    selectedEl = el || null;
    refreshComposerCopy();
  });

  onElementAction?.(async (op, el) => {
    if (!currentTask?.id || !el?.id) return;
    if (op === 'move_batch') return handleManualEdit({ op: 'move', element_id: el.id, dx: el.dx || 0, dy: el.dy || 0 });
    if (op === 'scale_batch') return handleManualEdit({ op: 'scale', element_id: el.id, scale: el.scale || 1 });
    if (isBusy) return;
    if (op === 'up') return handleManualEdit({ op: 'move', element_id: el.id, dx: 0, dy: -4 });
    if (op === 'down') return handleManualEdit({ op: 'move', element_id: el.id, dx: 0, dy: 4 });
    if (op === 'left') return handleManualEdit({ op: 'move', element_id: el.id, dx: -4, dy: 0 });
    if (op === 'right') return handleManualEdit({ op: 'move', element_id: el.id, dx: 4, dy: 0 });
    if (op === 'smaller') return handleManualEdit({ op: 'scale', element_id: el.id, scale: 0.9 });
    if (op === 'larger') return handleManualEdit({ op: 'scale', element_id: el.id, scale: 1.1 });
    if (op === 'delete') {
      clearSelectedElement?.();
      return handleManualEdit({ op: 'delete', element_id: el.id });
    }
  });

  openGalleryBtn.addEventListener('click', () => onOpenLibrary?.('works'));
  pickBodyBtn.addEventListener('click', () => onOpenLibrary?.('bodies'));
  newDraftBtn.addEventListener('click', () => { resetToBlank(); promptEl.focus(); });
  primaryBtn.addEventListener('click', handlePrimarySubmit);
  tryJiangnanBtn.addEventListener('click', handleTryJiangnan);

  retryBtn.addEventListener('click', () => {
    const failed = currentTask?.failed_attempt;
    if (!failed) return;
    if (failed.is_first_draft) {
      promptEl.value = failed.request || currentTask.request || promptEl.value;
      currentTask = null;
      handlePrimarySubmit();
    } else {
      promptEl.value = failed.request || '';
      handlePrimarySubmit();
    }
  });

  undoBtn.addEventListener('click', () => {
    const target = Number(undoBtn.dataset.prevVer || 0);
    if (target > 0) handleRollback(target);
  });

  preparePrintBtn.addEventListener('click', () => {
    printOpen = true;
    preparePrintBtn.hidden = true;
    printDrawer.hidden = false;
  });

  paperGradeEl.addEventListener('change', () => {
    if (!currentTask?.id) return;
    handleManualEdit({ op: 'set_paper_grade', paper_grade: paperGradeEl.value });
  });

  includeExtrasEl.addEventListener('change', updatePrintButtonLabel);

  printFullBtn.addEventListener('click', () => {
    if (!currentTask?.id || !currentTask?.snapshot_sha256 || isBusy) return;
    const withExtras = Boolean(includeExtrasEl.checked);
    if (selectedShape !== 'hexagon') {
      onPrintCurrentDesign?.(withExtras);
    } else {
      const url = `${API_BASE}/vector/tasks/${currentTask.id}/print?mode=full&include_extras=${withExtras ? '1' : '0'}&expected_sha=${encodeURIComponent(currentTask.snapshot_sha256)}`;
      window.open(url, '_blank', 'noopener');
    }
    hasOpenedPrint = true;
    startAssemblyBtn.hidden = false;
  });

  startAssemblyBtn.addEventListener('click', () => {
    if (!currentTask?.sheets || isBusy) return;
    onStartAssembly?.();
  });

  (async () => {
    await refreshWorks();
    let lastId = '';
    try { lastId = localStorage.getItem(STORAGE_LAST_ID) || ''; } catch {}
    if (lastId && myWorks.some((w) => w.id === lastId)) {
      await loadTask(lastId);
    } else {
      resetToBlank();
    }
  })();

  return {
    fetchWorks: refreshWorks,
    openWork: loadTask,
    renameWork,
    deleteWork,
    setBodyShape,
    getBodyShape: () => selectedShape,
  };
}

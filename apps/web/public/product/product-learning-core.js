(function installProductLearningCore(root) {
  "use strict";

  const PRODUCT_WORKFLOW_STAGE_IDS = Object.freeze([
    "step-1",
    "step-2",
    "step-3",
    "step-4",
    "step-5",
  ]);
  const GAOKAO_REGIONS = Object.freeze([
    "全国通用", "北京", "天津", "河北", "山西", "内蒙古", "辽宁", "吉林",
    "黑龙江", "上海", "江苏", "浙江", "安徽", "福建", "江西", "山东",
    "河南", "湖北", "湖南", "广东", "广西", "海南", "重庆", "四川",
    "贵州", "云南", "西藏", "陕西", "甘肃", "青海", "宁夏", "新疆",
  ]);
  const G1_MATH_CANDIDATE_ROUTE_FALLBACK = Object.freeze({
    id: "g1-gaokao-math-required-candidate-route-v1",
    title: "高一数学候选课程路线（必修 5 主题 14 单元）",
    candidatePreview: true,
    formalCourse: false,
    masteryConclusion: false,
    productEligible: false,
    themes: Object.freeze([
      Object.freeze({ id: "g1-math-theme-01-preparatory", order: 1, title: "预备知识" }),
      Object.freeze({ id: "g1-math-theme-02-functions", order: 2, title: "函数" }),
      Object.freeze({ id: "g1-math-theme-03-geometry-algebra", order: 3, title: "几何与代数" }),
      Object.freeze({ id: "g1-math-theme-04-probability-statistics", order: 4, title: "概率与统计" }),
      Object.freeze({ id: "g1-math-theme-05-modeling-inquiry", order: 5, title: "数学建模活动与数学探究活动" }),
    ]),
    units: Object.freeze([
      ["g1-math-required-01-sets", 1, "g1-math-theme-01-preparatory", "集合"],
      ["g1-math-required-02-common-logic", 2, "g1-math-theme-01-preparatory", "常用逻辑用语"],
      ["g1-math-required-03-equality-inequality", 3, "g1-math-theme-01-preparatory", "相等关系与不等关系"],
      ["g1-math-required-04-quadratic-function-view", 4, "g1-math-theme-01-preparatory", "从函数观点看一元二次方程和一元二次不等式"],
      ["g1-math-required-05-function-concept-properties", 5, "g1-math-theme-02-functions", "函数概念与性质"],
      ["g1-math-required-06-power-exponential-logarithmic", 6, "g1-math-theme-02-functions", "幂函数、指数函数、对数函数"],
      ["g1-math-required-07-trigonometric-functions", 7, "g1-math-theme-02-functions", "三角函数"],
      ["g1-math-required-08-function-applications", 8, "g1-math-theme-02-functions", "函数应用"],
      ["g1-math-required-09-plane-vectors", 9, "g1-math-theme-03-geometry-algebra", "平面向量及其应用"],
      ["g1-math-required-10-complex-numbers", 10, "g1-math-theme-03-geometry-algebra", "复数"],
      ["g1-math-required-11-solid-geometry-intro", 11, "g1-math-theme-03-geometry-algebra", "立体几何初步"],
      ["g1-math-required-12-probability", 12, "g1-math-theme-04-probability-statistics", "概率"],
      ["g1-math-required-13-statistics", 13, "g1-math-theme-04-probability-statistics", "统计"],
      ["g1-math-required-14-modeling-inquiry", 14, "g1-math-theme-05-modeling-inquiry", "数学建模活动与数学探究活动"],
    ].map(([id, order, themeId, title]) => Object.freeze({
      id,
      order,
      themeId,
      title,
      academicReviewStatus: "pending_academic_review",
      productEligible: false,
    }))),
  });
  const GRAPH_MIN_SCALE = 0.1;
  const GRAPH_MAX_SCALE = 1.8;
  const GRAPH_SCALE_STEP = 0.12;
  const GRAPH_WHEEL_ZOOM_RATE = 0.00065;
  const GRAPH_WHEEL_DELTA_LIMIT = 160;
  const graphResizeObservers = new WeakMap();
  let resizeFallbackInstalled = false;

  function isG1MathCandidateContext(context) {
    return context?.grade === "g1"
      && context?.track === "gaokao"
      && (context?.subject === "math" || context?.subject === "数学");
  }

  function normalizeG1MathInventoryState(value) {
    return value === "learned" || value === "not_learned"
      ? value
      : "pending_confirmation";
  }

  function normalizeG1MathPathResponse(payload) {
    const source = payload?.data && typeof payload.data === "object"
      ? payload.data
      : payload && typeof payload === "object" ? payload : {};
    const serverRoute = source.route && typeof source.route === "object"
      ? source.route
      : {};
    const serverThemes = Array.isArray(serverRoute.themes)
      ? serverRoute.themes
      : [];
    const serverUnits = Array.isArray(serverRoute.units)
      ? serverRoute.units
      : Array.isArray(serverRoute.nodes) ? serverRoute.nodes : [];
    const themes = G1_MATH_CANDIDATE_ROUTE_FALLBACK.themes.map((fallback) => ({
      ...fallback,
      ...(serverThemes.find((item) => item?.id === fallback.id) || {}),
    }));
    const units = G1_MATH_CANDIDATE_ROUTE_FALLBACK.units.map((fallback) => ({
      ...fallback,
      ...(serverUnits.find((item) => (item?.id || item?.nodeId) === fallback.id) || {}),
      id: fallback.id,
      nodeId: fallback.id,
      academicReviewStatus: "pending_academic_review",
      contentStatus: "candidate_preview",
      humanReviewRequired: true,
      productEligible: false,
      formalMastery: false,
    }));
    const inventoryStates = Array.isArray(source.inventory?.states)
      ? source.inventory.states
      : [];
    const inventoryByNodeId = Object.fromEntries(units.map((unit) => {
      const saved = inventoryStates.find((item) => (item?.nodeId || item?.unitId) === unit.id);
      return [unit.id, normalizeG1MathInventoryState(saved?.state)];
    }));
    return {
      route: {
        ...G1_MATH_CANDIDATE_ROUTE_FALLBACK,
        ...serverRoute,
        themes,
        units,
        candidatePreview: true,
        formalCourse: false,
        masteryConclusion: false,
        productEligible: false,
      },
      program: source.program && typeof source.program === "object" ? source.program : null,
      inventory: source.inventory && typeof source.inventory === "object"
        ? { ...source.inventory, states: inventoryStates }
        : { states: [] },
      inventoryByNodeId,
      currentCycle: source.currentCycle && typeof source.currentCycle === "object"
        ? source.currentCycle
        : null,
      context: source.context && typeof source.context === "object" ? source.context : null,
      gradingContext: source.gradingContext && typeof source.gradingContext === "object"
        ? { ...source.gradingContext, formalScoring: false, productUse: "teaching_context_only" }
        : null,
      notices: Array.isArray(source.notices) ? source.notices : [],
      serverAvailable: Boolean(source.route),
    };
  }

  function clampGraphScale(value) {
    const numeric = Number(value);
    const safe = Number.isFinite(numeric) ? numeric : 1;
    return Math.round(
      Math.min(GRAPH_MAX_SCALE, Math.max(GRAPH_MIN_SCALE, safe)) * 1000,
    ) / 1000;
  }

  function nextGraphScale(current, direction) {
    const delta = direction === "in" ? GRAPH_SCALE_STEP : -GRAPH_SCALE_STEP;
    return clampGraphScale(Number(current) + delta);
  }

  function nextGraphWheelScale(current, deltaY) {
    const normalizedDelta = Math.min(
      GRAPH_WHEEL_DELTA_LIMIT,
      Math.max(-GRAPH_WHEEL_DELTA_LIMIT, Number(deltaY) || 0),
    );
    return clampGraphScale(
      Number(current) * Math.exp(-normalizedDelta * GRAPH_WHEEL_ZOOM_RATE),
    );
  }

  function stageStateAt(progress, index) {
    const stage = progress?.stages?.[index];
    if (stage?.status === "completed" || stage?.status === "available") {
      return stage.status;
    }
    if (stage?.status === "locked") return "locked";
    return index === 0 ? "available" : "locked";
  }

  function specializationPassed(correctCount, totalCount, exitAccuracyBps) {
    const correct = Number(correctCount);
    const total = Number(totalCount);
    const threshold = Number(exitAccuracyBps);
    return Number.isSafeInteger(correct)
      && Number.isSafeInteger(total)
      && Number.isSafeInteger(threshold)
      && threshold >= 7_500
      && threshold <= 8_800
      && total > 0
      && correct >= 0
      && correct <= total
      && correct * 10_000 > total * threshold;
  }

  function splitSpecializationTopics(value) {
    return [...new Set(
      String(value || "")
        .split(/[\n,，、;；]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    )].slice(0, 8);
  }

  function applyGraphScale(graph, value, resetScroll) {
    if (!graph) return 1;
    const scale = clampGraphScale(value);
    const canvas = graph.querySelector("[data-graph-canvas]");
    const space = graph.querySelector("[data-graph-space]");
    const viewport = graph.querySelector("[data-graph-viewport]");
    const label = graph.querySelector("[data-graph-scale-label]");
    const baseWidth = Number(canvas?.dataset.graphWidth) || 720;
    const baseHeight = Number(canvas?.dataset.graphHeight) || 320;
    graph.dataset.graphScale = String(scale);
    if (canvas) canvas.style.transform = `scale(${scale})`;
    if (space) {
      space.style.width = `${Math.round(baseWidth * scale)}px`;
      space.style.height = `${Math.round(baseHeight * scale)}px`;
    }
    if (label) label.textContent = `${Math.round(scale * 100)}%`;
    if (resetScroll && viewport) {
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    }
    return scale;
  }

  function applyGraphScaleAtPoint(graph, value, clientX, clientY) {
    if (!graph) return 1;
    const viewport = graph.querySelector("[data-graph-viewport]");
    const current = clampGraphScale(graph.dataset.graphScale || 1);
    const next = clampGraphScale(value);
    if (!viewport || next === current) return current;
    const rect = viewport.getBoundingClientRect();
    const localX = Number.isFinite(clientX)
      ? clientX - rect.left
      : viewport.clientWidth / 2;
    const localY = Number.isFinite(clientY)
      ? clientY - rect.top
      : viewport.clientHeight / 2;
    const contentX = (viewport.scrollLeft + localX) / current;
    const contentY = (viewport.scrollTop + localY) / current;
    applyGraphScale(graph, next, false);
    viewport.scrollLeft = contentX * next - localX;
    viewport.scrollTop = contentY * next - localY;
    return next;
  }

  function fitGraph(graph) {
    if (!graph) return 1;
    const canvas = graph.querySelector("[data-graph-canvas]");
    const viewport = graph.querySelector("[data-graph-viewport]");
    const baseWidth = Number(canvas?.dataset.graphWidth) || 720;
    const baseHeight = Number(canvas?.dataset.graphHeight) || 320;
    const availableWidth = Math.max(1, (viewport?.clientWidth || baseWidth) - 24);
    const availableHeight = Math.max(
      1,
      (viewport?.clientHeight || baseHeight) - 24,
    );
    graph.dataset.graphFitMode = "true";
    return applyGraphScale(
      graph,
      Math.min(1, availableWidth / baseWidth, availableHeight / baseHeight),
      true,
    );
  }

  function observeGraphResize(graph) {
    if (graphResizeObservers.has(graph)) return;
    const viewport = graph.querySelector("[data-graph-viewport]");
    if (typeof root.ResizeObserver === "function" && viewport) {
      const observer = new root.ResizeObserver(() => {
        if (graph.dataset.graphFitMode === "true") fitGraph(graph);
      });
      observer.observe(viewport);
      graphResizeObservers.set(graph, observer);
      return;
    }
    graphResizeObservers.set(graph, null);
    if (
      !resizeFallbackInstalled
      && typeof root.addEventListener === "function"
      && root.document
    ) {
      resizeFallbackInstalled = true;
      root.addEventListener("resize", () => {
        for (const candidate of root.document.querySelectorAll(
          "[data-knowledge-graph][data-graph-fit-mode='true']",
        )) {
          fitGraph(candidate);
        }
      });
    }
  }

  function initializeKnowledgeGraphs(scope) {
    const graphs = [];
    if (scope?.matches?.("[data-knowledge-graph]")) graphs.push(scope);
    if (scope?.querySelectorAll) {
      graphs.push(...scope.querySelectorAll("[data-knowledge-graph]"));
    }
    for (const graph of graphs) {
      observeGraphResize(graph);
      if (graph.dataset.graphInitialized === "true") {
        if (graph.dataset.graphFitMode === "true") fitGraph(graph);
        continue;
      }
      graph.dataset.graphInitialized = "true";
      const initialize = () => fitGraph(graph);
      if (typeof root.requestAnimationFrame === "function") {
        root.requestAnimationFrame(initialize);
      } else {
        initialize();
      }
    }
  }

  const api = Object.freeze({
    PRODUCT_WORKFLOW_STAGE_IDS,
    GAOKAO_REGIONS,
    G1_MATH_CANDIDATE_ROUTE_FALLBACK,
    GRAPH_MIN_SCALE,
    GRAPH_MAX_SCALE,
    GRAPH_SCALE_STEP,
    GRAPH_WHEEL_ZOOM_RATE,
    GRAPH_WHEEL_DELTA_LIMIT,
    clampGraphScale,
    nextGraphScale,
    nextGraphWheelScale,
    stageStateAt,
    specializationPassed,
    splitSpecializationTopics,
    isG1MathCandidateContext,
    normalizeG1MathInventoryState,
    normalizeG1MathPathResponse,
    applyGraphScale,
    applyGraphScaleAtPoint,
    fitGraph,
    observeGraphResize,
    initializeKnowledgeGraphs,
  });
  root.ProductLearningCore = api;

  const document = root.document;
  if (!document) return;

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const control = target?.closest("[data-graph-action]");
    if (!control) return;
    const graph = control.closest("[data-knowledge-graph]");
    if (!graph) return;
    const current = Number(graph.dataset.graphScale) || 1;
    const action = control.dataset.graphAction;
    if (action === "fit") {
      fitGraph(graph);
      return;
    }
    graph.dataset.graphFitMode = "false";
    const next =
      action === "reset"
        ? 1
        : nextGraphScale(current, action === "zoom-in" ? "in" : "out");
    if (action === "reset") {
      applyGraphScale(graph, next, true);
      return;
    }
    const viewport = graph.querySelector("[data-graph-viewport]");
    const rect = viewport?.getBoundingClientRect();
    applyGraphScaleAtPoint(
      graph,
      next,
      rect ? rect.left + rect.width / 2 : undefined,
      rect ? rect.top + rect.height / 2 : undefined,
    );
  });

  document.addEventListener(
    "wheel",
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const viewport = target?.closest("[data-graph-viewport]");
      const graph = viewport?.closest("[data-knowledge-graph]");
      if (!graph || !viewport) return;
      const current = Number(graph.dataset.graphScale) || 1;
      const next = nextGraphWheelScale(current, event.deltaY);
      if (next === clampGraphScale(current)) return;
      event.preventDefault();
      graph.dataset.graphFitMode = "false";
      applyGraphScaleAtPoint(
        graph,
        next,
        event.clientX,
        event.clientY,
      );
    },
    { passive: false },
  );

  const dragState = new WeakMap();
  document.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    const viewport = target?.closest("[data-graph-viewport]");
    if (
      !viewport ||
      target?.closest(
        "button, a, input, textarea, select, summary, [data-graph-node-id]",
      )
    )
      return;
    dragState.set(viewport, {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    });
    viewport.setPointerCapture?.(event.pointerId);
    viewport.classList.add("is-dragging");
    event.preventDefault();
  });
  document.addEventListener("pointermove", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const viewport = target?.closest("[data-graph-viewport]");
    const state = viewport && dragState.get(viewport);
    if (!viewport || !state || state.pointerId !== event.pointerId) return;
    viewport.scrollLeft = state.left - (event.clientX - state.x);
    viewport.scrollTop = state.top - (event.clientY - state.y);
  });
  function finishGraphDrag(event) {
    for (const viewport of document.querySelectorAll("[data-graph-viewport].is-dragging")) {
      const state = dragState.get(viewport);
      if (state?.pointerId !== event.pointerId) continue;
      dragState.delete(viewport);
      viewport.classList.remove("is-dragging");
      viewport.releasePointerCapture?.(event.pointerId);
    }
  }
  document.addEventListener("pointerup", finishGraphDrag);
  document.addEventListener("pointercancel", finishGraphDrag);

  document.addEventListener("keydown", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const viewport = target?.closest("[data-graph-viewport]");
    if (!viewport) return;
    const graph = viewport.closest("[data-knowledge-graph]");
    if (!graph) return;
    const current = Number(graph.dataset.graphScale) || 1;
    const rect = viewport.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      graph.dataset.graphFitMode = "false";
      applyGraphScaleAtPoint(
        graph,
        nextGraphScale(current, "in"),
        centerX,
        centerY,
      );
    } else if (event.key === "-") {
      event.preventDefault();
      graph.dataset.graphFitMode = "false";
      applyGraphScaleAtPoint(
        graph,
        nextGraphScale(current, "out"),
        centerX,
        centerY,
      );
    } else if (event.key === "0") {
      event.preventDefault();
      graph.dataset.graphFitMode = "false";
      applyGraphScale(graph, 1, true);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      viewport.scrollLeft -= 80;
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      viewport.scrollLeft += 80;
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      viewport.scrollTop -= 80;
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      viewport.scrollTop += 80;
    }
  });
})(globalThis);

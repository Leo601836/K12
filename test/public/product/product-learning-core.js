(function installProductLearningCore(root) {
  "use strict";

  const PRODUCT_WORKFLOW_STAGE_IDS = Object.freeze([
    "step-1",
    "step-2",
    "step-3",
    "step-4",
    "step-5",
  ]);
  const GRAPH_MIN_SCALE = 0.6;
  const GRAPH_MAX_SCALE = 1.8;
  const GRAPH_SCALE_STEP = 0.2;

  function clampGraphScale(value) {
    const numeric = Number(value);
    const safe = Number.isFinite(numeric) ? numeric : 1;
    return Math.round(
      Math.min(GRAPH_MAX_SCALE, Math.max(GRAPH_MIN_SCALE, safe)) * 10,
    ) / 10;
  }

  function nextGraphScale(current, direction) {
    const delta = direction === "in" ? GRAPH_SCALE_STEP : -GRAPH_SCALE_STEP;
    return clampGraphScale(Number(current) + delta);
  }

  function stageStateAt(progress, index) {
    const stage = progress?.stages?.[index];
    if (stage?.status === "completed" || stage?.status === "available") {
      return stage.status;
    }
    if (stage?.status === "locked") return "locked";
    return index === 0 ? "available" : "locked";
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

  const api = Object.freeze({
    PRODUCT_WORKFLOW_STAGE_IDS,
    GRAPH_MIN_SCALE,
    GRAPH_MAX_SCALE,
    GRAPH_SCALE_STEP,
    clampGraphScale,
    nextGraphScale,
    stageStateAt,
    applyGraphScale,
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
    const next =
      action === "reset"
        ? 1
        : nextGraphScale(current, action === "zoom-in" ? "in" : "out");
    applyGraphScale(graph, next, action === "reset");
  });

  document.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const graph = target?.closest("[data-knowledge-graph]");
      if (!graph) return;
      event.preventDefault();
      const current = Number(graph.dataset.graphScale) || 1;
      applyGraphScale(
        graph,
        nextGraphScale(current, event.deltaY < 0 ? "in" : "out"),
        false,
      );
    },
    { passive: false },
  );

  document.addEventListener("keydown", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const viewport = target?.closest("[data-graph-viewport]");
    if (!viewport) return;
    const graph = viewport.closest("[data-knowledge-graph]");
    if (!graph) return;
    const current = Number(graph.dataset.graphScale) || 1;
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      applyGraphScale(graph, nextGraphScale(current, "in"), false);
    } else if (event.key === "-") {
      event.preventDefault();
      applyGraphScale(graph, nextGraphScale(current, "out"), false);
    } else if (event.key === "0") {
      event.preventDefault();
      applyGraphScale(graph, 1, true);
    }
  });
})(globalThis);


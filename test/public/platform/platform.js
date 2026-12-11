(() => {
  "use strict";

  const API = {
    catalog: "/api/platform/catalog",
    resource: (id) => `/api/platform/resources/${encodeURIComponent(id)}`,
    actions: "/api/platform/actions",
    needs: "/api/platform/needs",
    orders: "/api/platform/orders",
    outcomes: "/api/platform/outcomes",
    feedback: "/api/platform/feedback",
  };
  const STORAGE_KEY = "zhijing.platform.test.context.v2";
  const SELF_OWNED_GRADE_ORDER = ["g1", "g2", "g3"];
  const SELF_OWNED_TRACK_ORDER = ["gaokao", "qiangji", "competition"];

  const LABELS = {
    grades: { all: "全部年级", g1: "高一", g2: "高二", g3: "高三" },
    tracks: { all: "全部赛道", gaokao: "普通高考", qiangji: "强基计划", competition: "学科竞赛" },
    subjects: {
      all: "全部学科", math: "数学", chinese: "语文", english: "英语", physics: "物理",
      chemistry: "化学", biology: "生物", history: "历史", geography: "地理", politics: "思想政治",
      informatics: "信息学",
    },
    sources: {
      all: "全部服务者", self_owned: "平台自营", institution: "教育机构", creator: "教师 / 博主",
      video_platform: "视频平台", course_company: "网课公司",
    },
    types: {
      all: "全部形式", product: "学习产品", course: "课程", video: "视频", article: "文章",
      material: "学习资料", practice_set: "训练题集", live_course: "直播课",
    },
    availability: { all: "全部状态", available: "可创建服务单", preview: "产品预览", pending_onboarding: "待入驻" },
    sort: { match: "按匹配度", title: "按标题", recent: "最近更新" },
    progress: { in_progress: "学习中", completed: "已完成", opened: "已打开" },
    requestTypes: {
      paper_diagnosis: "分析一张试卷", knowledge_help: "讲懂一个知识点", score_goal: "制定提分计划",
      qiangji_preparation: "准备强基校测", competition_training: "开始竞赛训练", find_provider: "找老师或课程",
    },
    requestStatus: {
      matched: "已匹配", unmatched: "暂无匹配", ordered: "已激活服务", active: "履约中",
      correction_required: "需要纠偏", correcting: "纠偏中", pending_acceptance: "待验收",
      completed: "已完成", disputed: "争议处理中", closed: "已关闭",
    },
    orderStatus: {
      active: "履约中", correction_required: "未达标", correcting: "纠偏中",
      pending_acceptance: "待验收", completed: "已完成", disputed: "争议处理中", cancelled: "已取消",
    },
    outcomeStatus: {
      pending_acceptance: "待你验收", correction_required: "本轮未达标", correction_requested: "已申请纠偏",
      accepted: "已确认达标", disputed: "争议处理中",
    },
    outcomeResult: { met: "达到本轮目标", not_met: "尚未达到本轮目标" },
  };

  const REGION_OPTIONS = {
    "全国通用": "全国通用", 河南: "河南", 北京: "北京", 上海: "上海", 天津: "天津", 浙江: "浙江",
    山东: "山东", 广东: "广东", 江苏: "江苏", 四川: "四川", "其他地区": "其他地区",
  };

  const TRACK_EXPERIENCES = {
    gaokao: {
      eyebrow: "普通高考频道",
      title: "以考试证据为起点，把失分变成下一步任务",
      lead: "地区考纲、卷型、题目证据与评分规则分别管理；高一和高三使用不同入口。",
      evidence: ["地区考纲", "试卷证据", "评分点", "补弱再测"],
      stages: {
        g1: { label: "高一 · 知识驱动", steps: ["重点知识", "通俗讲解", "基础例题", "分层作业", "题型迁移", "掌握验证"] },
        g2: { label: "高二 · 专题能力链", steps: ["起点诊断", "专题连接", "方法学习", "综合题组", "单元检测", "错因矫正"] },
        g3: { label: "高三 · 试卷驱动", steps: ["上传试卷", "人工确认", "LLM 诊断", "补弱计划", "专项训练", "再测验证"] },
      },
    },
    qiangji: {
      eyebrow: "强基计划频道",
      title: "先守住高考底盘，再定位院校能力差距",
      lead: "高考成绩、院校年度要求、校测能力与表达准备不能混为一个普通课程列表。",
      evidence: ["高考基线", "院校要求", "能力差距", "校测表达"],
      stages: {
        g1: { label: "高一 · 潜力养成", steps: ["课内底盘", "概念推导", "多解例题", "阶梯题组", "小型探究", "能力记录"] },
        g2: { label: "高二 · 能力桥", steps: ["课内核心", "深化专题", "推理证明", "综合探究", "限时测评", "能力档案"] },
        g3: { label: "高三 · 校测冲刺", steps: ["高考基线", "年度要求", "差距诊断", "专题训练", "限时校测", "复盘表达"] },
      },
    },
    competition: {
      eyebrow: "学科竞赛频道",
      title: "从理论与证明出发，最终回到题目和方法",
      lead: "竞赛不是把高考题做难：先补理论、建立证明直觉，再做梯度作业和方法复盘。",
      evidence: ["基础理论", "证明过程", "方法树", "限时迁移"],
      stages: {
        g1: { label: "高一 · 基础营", steps: ["前置知识", "定理直觉", "证明过程", "典型例题", "梯度作业", "回归原题"] },
        g2: { label: "高二 · 专题突破", steps: ["薄弱专题", "理论补充", "方法树", "梯度题单", "限时套题", "解答复盘"] },
        g3: { label: "高三 · 决胜复盘", steps: ["限时试卷", "得分分析", "方法缺口", "专题强化", "重做书写", "下一套卷"] },
      },
    },
  };

  const DEFAULT_CONTEXT = { grade: "g3", track: "gaokao", subject: "math", region: "河南" };
  const DEFAULT_FILTERS = {
    q: "", grade: DEFAULT_CONTEXT.grade, track: DEFAULT_CONTEXT.track, subject: DEFAULT_CONTEXT.subject,
    region: DEFAULT_CONTEXT.region, source: "all", type: "all", availability: "all", sort: "match",
  };

  const state = {
    view: parseView(location.hash),
    context: loadContext(),
    filters: { ...DEFAULT_FILTERS },
    needType: "paper_diagnosis",
    catalog: null,
    baseCatalog: null,
    needs: [],
    orders: [],
    marketplaceError: null,
    loading: false,
    baseLoading: false,
    marketplaceLoading: false,
    needBusy: false,
    actionBusy: new Set(),
    requestController: null,
    modalResourceId: null,
    modalOpener: null,
    toastTimer: null,
  };
  Object.assign(state.filters, state.context);

  const dom = {};

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    cacheDom();
    populateStaticSelects();
    syncControlValues();
    bindEvents();
    setNeedType(defaultNeedTypeForContext(), { updateTrack: false });
    setView(state.view, { focus: false, updateHistory: false });
    loadInitialData();
  }

  function cacheDom() {
    const ids = [
      "platformDisclosure", "contextReadable", "contextGrade", "contextTrack", "contextSubject", "contextRegion",
      "heroContext", "heroMatch", "homeSearchForm", "homeSearch", "needType", "createNeedButton", "needResult",
      "trackShowcase", "trackEyebrow", "trackTitle", "trackLead", "trackEvidence", "trackStageLabel", "trackSteps",
      "channelResources", "recommendationGrid", "selfOwnedGrid", "selfOwnedCount", "sourceGrid", "discoverSearchForm",
      "discoverSearch", "resetFilters", "filterGrade", "filterTrack", "filterSubject", "filterRegion", "filterSource",
      "filterType", "filterAvailability", "filterSort", "resultsSummary", "activeFilters", "discoverResults",
      "serviceOrderCount", "serviceOrders", "needListCount", "needList", "learningListCount", "learningList",
      "progressList", "bookmarkList", "resourceModal", "modalKicker", "modalTitle", "modalBody", "modalActions", "toast",
    ];
    ids.forEach((id) => { dom[id] = document.getElementById(id); });
    dom.navButtons = [...document.querySelectorAll("[data-view]")];
    dom.viewPanels = [...document.querySelectorAll("[data-view-panel]")];
    dom.contextSelects = [...document.querySelectorAll("[data-context-key]")];
    dom.contextChoiceButtons = [...document.querySelectorAll("[data-context-choice]")];
    dom.trackChannelButtons = [...document.querySelectorAll("[data-track-channel]")];
    dom.filterTrackButtons = [...document.querySelectorAll("[data-filter-track]")];
    dom.filterSelects = [...document.querySelectorAll("[data-filter-key]")];
    dom.needTypeButtons = [...document.querySelectorAll("[data-need-type]")];
    dom.selfOwnedGradeButtons = [...document.querySelectorAll("[data-self-owned-grade]")];
    dom.modalDialog = dom.resourceModal.querySelector("[role='dialog']");
  }

  function bindEvents() {
    document.addEventListener("click", handleClick);
    dom.homeSearchForm.addEventListener("submit", createNeed);
    dom.discoverSearchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      state.filters.q = dom.discoverSearch.value.trim();
      loadFilteredCatalog();
    });
    dom.resetFilters.addEventListener("click", () => {
      state.filters = { q: "", grade: "all", track: "all", subject: "all", region: "all", source: "all", type: "all", availability: "all", sort: "match" };
      syncControlValues();
      loadFilteredCatalog();
    });
    dom.contextSelects.forEach((select) => {
      select.addEventListener("change", () => updateContext(select.dataset.contextKey, select.value));
    });
    dom.filterSelects.forEach((select) => {
      select.addEventListener("change", () => {
        state.filters[select.dataset.filterKey] = select.value;
        loadFilteredCatalog();
      });
    });
    document.addEventListener("keydown", handleKeydown);
    window.addEventListener("popstate", () => setView(parseView(location.hash), { focus: true, updateHistory: false }));
  }

  function handleClick(event) {
    const viewButton = event.target.closest("[data-view], [data-go-view]");
    if (viewButton) {
      const view = viewButton.dataset.view || viewButton.dataset.goView;
      if (view) setView(view);
      return;
    }

    if (event.target.closest("[data-focus-need]")) {
      focusNeedComposer();
      return;
    }

    const trackButton = event.target.closest("[data-track-channel]");
    if (trackButton) {
      selectTrack(trackButton.dataset.trackChannel);
      return;
    }

    const contextButton = event.target.closest("[data-context-choice]");
    if (contextButton) {
      updateContext(contextButton.dataset.contextChoice, contextButton.dataset.value);
      return;
    }

    const selfOwnedGradeButton = event.target.closest("[data-self-owned-grade]");
    if (selfOwnedGradeButton) {
      updateContext("grade", selfOwnedGradeButton.dataset.selfOwnedGrade);
      return;
    }

    const selfOwnedTrackButton = event.target.closest("[data-self-owned-track]");
    if (selfOwnedTrackButton) {
      updateContext("track", selfOwnedTrackButton.dataset.selfOwnedTrack);
      return;
    }

    const filterTrackButton = event.target.closest("[data-filter-track]");
    if (filterTrackButton) {
      state.filters.track = filterTrackButton.dataset.filterTrack;
      syncControlValues();
      loadFilteredCatalog();
      return;
    }

    const needTypeButton = event.target.closest("[data-need-type]");
    if (needTypeButton) {
      setNeedType(needTypeButton.dataset.needType);
      return;
    }

    const activateButton = event.target.closest("[data-activate-need]");
    if (activateButton) {
      activateNeed(activateButton.dataset.activateNeed, activateButton);
      return;
    }

    const prefillButton = event.target.closest("[data-prefill-resource]");
    if (prefillButton) {
      prefillNeedFromResource(prefillButton.dataset.prefillResource);
      return;
    }

    const sourceButton = event.target.closest("[data-source-filter]");
    if (sourceButton) {
      state.filters.source = sourceButton.dataset.sourceFilter;
      state.filters.q = "";
      syncControlValues();
      setView("discover");
      loadFilteredCatalog();
      return;
    }

    const detailsButton = event.target.closest("[data-resource-details]");
    if (detailsButton) {
      openResourceModal(detailsButton.dataset.resourceDetails, detailsButton);
      return;
    }

    const syncOrderButton = event.target.closest("[data-sync-order]");
    if (syncOrderButton) {
      syncOrderOutcome(syncOrderButton.dataset.syncOrder, syncOrderButton);
      return;
    }

    const feedbackButton = event.target.closest("[data-order-feedback]");
    if (feedbackButton) {
      submitOrderFeedback(feedbackButton.dataset.orderId, feedbackButton.dataset.orderFeedback, feedbackButton);
      return;
    }

    const openOrderButton = event.target.closest("[data-open-order]");
    if (openOrderButton) {
      openServiceOrder(openOrderButton.dataset.openOrder, openOrderButton);
      return;
    }

    const actionButton = event.target.closest("[data-platform-action]");
    if (actionButton) {
      runActionFromButton(actionButton);
      return;
    }

    const openButton = event.target.closest("[data-open-resource]");
    if (openButton) {
      openLearningResource(openButton.dataset.openResource, openButton.dataset.accessPath || "", openButton);
      return;
    }

    if (event.target.closest("[data-close-modal]")) closeResourceModal();
  }

  function handleKeydown(event) {
    if (dom.resourceModal.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeResourceModal();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = getFocusable(dom.modalDialog);
    if (!focusable.length) {
      event.preventDefault();
      dom.modalDialog.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function loadInitialData() {
    state.baseLoading = true;
    state.loading = true;
    state.marketplaceLoading = true;
    renderAll();
    const [baseResult, filteredResult, needsResult, ordersResult] = await Promise.allSettled([
      fetchCatalog({ q: "", grade: "all", track: "all", subject: "all", region: "all", source: "all", type: "all", availability: "all", sort: "match" }),
      fetchCatalog(state.filters),
      fetchNeeds(),
      fetchOrders(),
    ]);
    state.baseLoading = false;
    state.loading = false;
    state.marketplaceLoading = false;
    if (baseResult.status === "fulfilled") state.baseCatalog = baseResult.value;
    if (filteredResult.status === "fulfilled") state.catalog = filteredResult.value;
    if (needsResult.status === "fulfilled") state.needs = needsResult.value;
    if (ordersResult.status === "fulfilled") state.orders = ordersResult.value;
    if (needsResult.status === "rejected" || ordersResult.status === "rejected") {
      state.marketplaceError = needsResult.status === "rejected" ? needsResult.reason : ordersResult.reason;
    }
    if (baseResult.status === "rejected" && filteredResult.status === "rejected") {
      showPlatformError(readableError(filteredResult.reason));
    } else {
      updateDynamicOptions();
      applyServerProfileIfNeeded();
      renderDisclosure();
    }
    renderAll();
  }

  async function loadFilteredCatalog() {
    if (state.requestController) state.requestController.abort();
    const controller = new AbortController();
    state.requestController = controller;
    state.loading = true;
    renderFilteredAreas();
    try {
      const catalog = await fetchCatalog(state.filters, controller.signal);
      if (controller.signal.aborted) return;
      state.catalog = catalog;
      state.loading = false;
      renderDisclosure();
      renderFilteredAreas();
      renderTrackShowcase();
      renderMine();
    } catch (error) {
      if (error?.name === "AbortError") return;
      state.loading = false;
      state.catalog = null;
      showToast(readableError(error), true);
      renderFilteredAreas(error);
    }
  }

  async function reloadCatalogs() {
    const [baseResult, filteredResult] = await Promise.allSettled([
      fetchCatalog({ q: "", grade: "all", track: "all", subject: "all", region: "all", source: "all", type: "all", availability: "all", sort: "match" }),
      fetchCatalog(state.filters),
    ]);
    if (baseResult.status === "fulfilled") state.baseCatalog = baseResult.value;
    if (filteredResult.status === "fulfilled") state.catalog = filteredResult.value;
    if (baseResult.status === "rejected" && filteredResult.status === "rejected") throw filteredResult.reason;
    renderAll();
  }

  async function reloadMarketplaceState() {
    const [needs, orders] = await Promise.all([fetchNeeds(), fetchOrders()]);
    state.needs = needs;
    state.orders = orders;
    state.marketplaceError = null;
    renderMine();
  }

  async function fetchCatalog(filters, signal) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => params.set(key, String(value ?? "")));
    const response = await fetch(`${API.catalog}?${params.toString()}`, { headers: { Accept: "application/json" }, signal });
    const payload = await readJson(response);
    if (!response.ok) throw apiError(response, payload, "服务目录读取失败");
    return normalizeCatalog(payload);
  }

  async function fetchResource(id) {
    const response = await fetch(API.resource(id), { headers: { Accept: "application/json" } });
    const payload = await readJson(response);
    if (!response.ok) throw apiError(response, payload, "服务详情读取失败");
    if (!payload?.resource) throw new Error("服务详情响应缺少 resource 字段");
    return { resource: normalizeResource(payload.resource), viewer: payload.viewer || {} };
  }

  async function fetchNeeds() {
    const response = await fetch(API.needs, { headers: { Accept: "application/json" } });
    const payload = await readJson(response);
    if (!response.ok || !Array.isArray(payload.needs)) throw apiError(response, payload, "学习需求读取失败");
    return payload.needs.map(normalizeNeed);
  }

  async function fetchOrders() {
    const response = await fetch(API.orders, { headers: { Accept: "application/json" } });
    const payload = await readJson(response);
    if (!response.ok || !Array.isArray(payload.orders)) throw apiError(response, payload, "学习服务单读取失败");
    return payload.orders.map(normalizeOrder);
  }

  async function postJson(url, body, fallback) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await readJson(response);
    if (!response.ok || payload?.ok !== true) throw apiError(response, payload, fallback);
    return payload;
  }

  async function postAction(body) {
    return postJson(API.actions, body, "操作未完成");
  }

  function normalizeCatalog(payload) {
    if (!payload || !Array.isArray(payload.resources)) throw new Error("服务目录响应格式不完整");
    const resources = payload.resources.map(normalizeResource);
    const recommendations = Array.isArray(payload.recommendations)
      ? payload.recommendations.map((item) => ({ ...normalizeResource(item), recommendationReason: cleanText(item.recommendationReason) }))
      : [];
    const selfOwnedRecommendations = Array.isArray(payload.selfOwnedRecommendations)
      ? payload.selfOwnedRecommendations.map((item) => ({ ...normalizeResource(item), recommendationReason: cleanText(item.recommendationReason) }))
      : [];
    const rawState = payload.state || {};
    return {
      query: payload.query || {}, profile: payload.profile || {},
      meta: payload.meta || { total: resources.length, filtered: resources.length }, sourceCounts: payload.sourceCounts || {},
      resources, recommendations, selfOwnedRecommendations,
      userState: {
        bookmarkIds: Array.isArray(rawState.bookmarkIds) ? rawState.bookmarkIds.map(String) : [],
        learningList: {
          id: rawState.learningList?.id || "", name: rawState.learningList?.name || "我的学习方案",
          items: Array.isArray(rawState.learningList?.items) ? rawState.learningList.items.map((item) => ({ resourceId: String(item.resourceId), position: Number(item.position) || 0 })) : [],
        },
        progress: Array.isArray(rawState.progress) ? rawState.progress.map((item) => ({ resourceId: String(item.resourceId), status: String(item.status || "in_progress"), lastOpenedAt: item.lastOpenedAt || null })) : [],
      },
      disclosure: payload.disclosure,
    };
  }

  function normalizeResource(resource) {
    const source = resource?.source || {};
    return {
      id: String(resource?.id || ""), slug: cleanText(resource?.slug), title: cleanText(resource?.title) || "未命名服务",
      summary: cleanText(resource?.summary), resourceType: cleanText(resource?.resourceType) || "material",
      grade: cleanText(resource?.grade) || "all", track: cleanText(resource?.track) || "all",
      subject: cleanText(resource?.subject) || "all", region: cleanText(resource?.region) || "全国通用",
      examScope: cleanText(resource?.examScope), learningOutcome: cleanText(resource?.learningOutcome), prerequisites: resource?.prerequisites,
      outline: Array.isArray(resource?.outline) ? resource.outline : [], tags: Array.isArray(resource?.tags) ? resource.tags.map(cleanText).filter(Boolean) : [],
      availability: cleanText(resource?.availability) || "preview", accessPath: safePath(resource?.accessPath), version: cleanText(resource?.version),
      source: {
        id: String(source.id || ""), slug: cleanText(source.slug), name: cleanText(source.name) || "服务者待确认",
        type: cleanText(source.type) || "self_owned", relationshipStatus: cleanText(source.relationshipStatus), description: cleanText(source.description),
      },
      recommendationReason: cleanText(resource?.recommendationReason),
    };
  }

  function normalizeNeed(need) {
    return {
      id: String(need?.id || ""), requestType: cleanText(need?.requestType), grade: cleanText(need?.grade),
      track: cleanText(need?.track), subject: cleanText(need?.subject), region: cleanText(need?.region),
      problemText: cleanText(need?.problemText), targetOutcome: cleanText(need?.targetOutcome), status: cleanText(need?.status),
      matchedResourceId: cleanText(need?.matchedResourceId), createdAt: need?.createdAt || null,
      match: need?.match ? normalizeResource(need.match) : null,
    };
  }

  function normalizeOrder(order) {
    const outcomes = Array.isArray(order?.outcomes) ? order.outcomes.map(normalizeOutcome) : [];
    const directOutcome = order?.outcome ? normalizeOutcome(order.outcome) : null;
    const currentCycle = positiveInteger(order?.currentCycle, 1);
    const outcome = directOutcome
      || outcomes.find((item) => item.cycleNo === currentCycle)
      || outcomes[0]
      || null;
    return {
      id: String(order?.id || ""), requestId: String(order?.requestId || ""), resourceId: String(order?.resourceId || ""),
      serviceMode: cleanText(order?.serviceMode), status: cleanText(order?.status), startedAt: order?.startedAt || null,
      completedAt: order?.completedAt || null, version: positiveInteger(order?.version, 1), currentCycle,
      request: order?.request || {}, navigateTo: safePath(order?.navigateTo), outcome, outcomes,
      feedback: Array.isArray(order?.feedback) ? order.feedback.map(normalizeFeedback) : [],
      resource: order?.resource ? normalizeResource(order.resource) : null,
    };
  }

  function normalizeOutcome(outcome) {
    return {
      id: String(outcome?.id || ""), orderId: String(outcome?.orderId || ""),
      paperId: String(outcome?.paperId || ""), analysisId: String(outcome?.analysisId || ""),
      studyPlanId: String(outcome?.studyPlanId || ""), retestAttemptId: String(outcome?.retestAttemptId || ""),
      planItemTotal: Math.max(0, Number(outcome?.planItemTotal) || 0),
      planItemCompleted: Math.max(0, Number(outcome?.planItemCompleted) || 0),
      cycleNo: positiveInteger(outcome?.cycleNo, 1), policyVersion: cleanText(outcome?.policyVersion),
      result: cleanText(outcome?.result), summary: cleanText(outcome?.summary), status: cleanText(outcome?.status),
      syncedAt: outcome?.syncedAt || null, acceptedAt: outcome?.acceptedAt || null,
    };
  }

  function normalizeFeedback(feedback) {
    return {
      id: String(feedback?.id || ""), outcomeId: String(feedback?.outcomeId || ""),
      feedbackType: cleanText(feedback?.feedbackType || feedback?.type),
      rating: Number.isInteger(Number(feedback?.rating)) ? Number(feedback.rating) : null,
      comment: cleanText(feedback?.comment), status: cleanText(feedback?.status),
      createdAt: feedback?.createdAt || null,
    };
  }

  async function createNeed(event) {
    event.preventDefault();
    if (state.needBusy) return;
    state.needBusy = true;
    dom.createNeedButton.disabled = true;
    dom.createNeedButton.textContent = "正在生成匹配…";
    dom.needResult.hidden = false;
    dom.needResult.classList.remove("is-error");
    dom.needResult.innerHTML = "正在把当前学习场景保存为真实需求单…";
    try {
      const payload = await postJson(API.needs, {
        requestType: state.needType,
        grade: state.context.grade,
        track: state.context.track,
        subject: state.context.subject,
        region: state.context.region,
        problemText: dom.homeSearch.value.trim(),
      }, "学习需求未创建");
      const need = normalizeNeed({ ...payload.need, match: payload.match });
      state.needs = [need, ...state.needs.filter((item) => item.id !== need.id)];
      renderNeedResult(need);
      renderMine();
      showToast("学习需求已保存并完成规则匹配");
    } catch (error) {
      dom.needResult.classList.add("is-error");
      dom.needResult.innerHTML = `<strong>需求单未创建</strong><span>${escapeHtml(readableError(error))}</span>`;
      showToast(readableError(error), true);
    } finally {
      state.needBusy = false;
      dom.createNeedButton.disabled = false;
      dom.createNeedButton.textContent = "生成匹配结果";
    }
  }

  function renderNeedResult(need) {
    const match = need.match;
    if (!match) {
      dom.needResult.innerHTML = `<strong>需求单已保存，但当前没有真实供给</strong><span>没有符合 ${escapeHtml(contextText(need))} 的已发布服务；平台不会用虚构老师或课程补位。</span>`;
      return;
    }
    const available = match.availability === "available" && match.accessPath;
    dom.needResult.innerHTML = `<strong>${available ? "已匹配可用自营服务" : "已匹配产品预览"}：${escapeHtml(match.title)}</strong>
      <span>${escapeHtml(match.learningOutcome || match.summary)}</span>
      <div>${available
        ? `<button class="button button--primary button--small" type="button" data-activate-need="${escapeAttr(need.id)}">激活免费学习服务</button>`
        : `<button class="button button--secondary button--small" type="button" data-resource-details="${escapeAttr(match.id)}">查看预览边界</button>`}</div>`;
  }

  async function activateNeed(needId, button) {
    if (!needId || state.actionBusy.has(needId)) return;
    state.actionBusy.add(needId);
    button.disabled = true;
    button.textContent = "正在激活…";
    try {
      const payload = await postJson(API.orders, { requestId: needId }, "学习服务单未创建");
      const destination = safePath(payload.navigateTo);
      await Promise.all([reloadMarketplaceState(), reloadCatalogs()]);
      showToast("学习服务单已创建，正在进入履约工作台");
      if (destination) location.assign(destination);
    } catch (error) {
      button.disabled = false;
      button.textContent = "激活免费学习服务";
      showToast(readableError(error), true);
    } finally {
      state.actionBusy.delete(needId);
    }
  }

  async function syncOrderOutcome(orderId, button) {
    const busyKey = `order:${orderId}`;
    if (!orderId || state.actionBusy.has(busyKey)) return;
    state.actionBusy.add(busyKey);
    setOrderControlsBusy(button, true);
    button.textContent = "正在核验学习证据…";
    try {
      const payload = await postJson(API.outcomes, { orderId }, "本轮结果尚不能判定");
      const outcome = normalizeOutcome(payload.outcome);
      await reloadMarketplaceState();
      if (outcome.result === "not_met") {
        showToast("本轮再测尚未达标，已生成可追溯的纠偏结果");
      } else if (payload.reused) {
        showToast("本轮结果已核验，无需重复生成");
      } else {
        showToast("学习证据已核验，请确认本轮结果");
      }
    } catch (error) {
      setOrderControlsBusy(button, false);
      button.textContent = "同步并判定本轮结果";
      showToast(readableError(error), true);
    } finally {
      state.actionBusy.delete(busyKey);
    }
  }

  async function submitOrderFeedback(orderId, feedbackType, button) {
    const busyKey = `order:${orderId}`;
    if (!orderId || !["accepted", "correction_request", "complaint"].includes(feedbackType) || state.actionBusy.has(busyKey)) return;
    const card = button.closest("[data-service-order]");
    const panel = feedbackType === "complaint"
      ? card?.querySelector("[data-complaint-panel]")
      : card?.querySelector("[data-acceptance-panel]");
    const comment = panel?.querySelector("[data-order-comment]")?.value.trim() || "";
    const ratingValue = panel?.querySelector("[data-order-rating]")?.value || "";
    const rating = Number(ratingValue);
    if (feedbackType === "accepted" && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
      showToast("请先选择 1 至 5 星评价", true);
      panel?.querySelector("[data-order-rating]")?.focus();
      return;
    }
    if (feedbackType !== "accepted" && comment.length < 3) {
      showToast("请用至少 3 个字说明需要纠偏或申诉的原因", true);
      panel?.querySelector("[data-order-comment]")?.focus();
      return;
    }

    state.actionBusy.add(busyKey);
    setOrderControlsBusy(button, true);
    button.textContent = feedbackType === "accepted" ? "正在确认…" : feedbackType === "correction_request" ? "正在提交纠偏…" : "正在提交申诉…";
    try {
      const body = { orderId, feedbackType };
      if (feedbackType === "accepted") body.rating = rating;
      if (comment) body.comment = comment;
      await postJson(API.feedback, body, "服务反馈未提交");
      await reloadMarketplaceState();
      const messages = {
        accepted: "已确认达标并保存评价",
        correction_request: "已进入下一轮纠偏，上一轮结果会保留",
        complaint: "申诉已保存，服务单进入争议处理",
      };
      showToast(messages[feedbackType]);
    } catch (error) {
      setOrderControlsBusy(button, false);
      button.textContent = feedbackType === "accepted" ? "确认达标并评价" : feedbackType === "correction_request" ? "提交纠偏要求" : "提交申诉";
      showToast(readableError(error), true);
    } finally {
      state.actionBusy.delete(busyKey);
    }
  }

  async function openServiceOrder(orderId, button) {
    const order = state.orders.find((item) => item.id === orderId);
    const busyKey = `order:${orderId}`;
    if (!order || !order.resource || state.actionBusy.has(busyKey)) return;
    const fallbackPath = order.navigateTo || order.resource.accessPath;
    if (!safePath(fallbackPath)) {
      showToast("该服务单没有可用的站内履约入口", true);
      return;
    }
    state.actionBusy.add(busyKey);
    setOrderControlsBusy(button, true);
    button.textContent = "正在进入…";
    try {
      const payload = await postAction({ action: "progress.open", resourceId: order.resource.id });
      const basePath = safePath(payload.navigateTo) || safePath(fallbackPath);
      const destination = withServiceOrder(basePath, order.id);
      if (!destination) throw new Error("服务端未返回安全的履约入口");
      location.assign(destination);
    } catch (error) {
      state.actionBusy.delete(busyKey);
      setOrderControlsBusy(button, false);
      button.textContent = order.status === "completed" ? "查看学习记录" : "继续学习";
      showToast(readableError(error), true);
    }
  }

  function setOrderControlsBusy(button, busy) {
    const card = button?.closest("[data-service-order]");
    if (!card) {
      if (button) button.disabled = busy;
      return;
    }
    card.querySelectorAll("button, select, textarea").forEach((control) => { control.disabled = busy; });
    card.setAttribute("aria-busy", busy ? "true" : "false");
  }

  function prefillNeedFromResource(resourceId) {
    const resource = findResource(resourceId);
    if (!resource) {
      showToast("无法读取该服务的匹配条件", true);
      return;
    }
    state.context = { grade: resource.grade, track: resource.track, subject: resource.subject, region: resource.region };
    Object.assign(state.filters, state.context);
    saveContext();
    setNeedType(defaultNeedTypeForContext(), { updateTrack: false });
    syncControlValues();
    renderAll();
    setView("discover");
    dom.homeSearch.value = resource.learningOutcome ? `我希望：${resource.learningOutcome}` : "";
    focusNeedComposer();
  }

  function focusNeedComposer() {
    setView("discover");
    dom.homeSearchForm.scrollIntoView({ block: "center", behavior: "auto" });
    dom.homeSearch.focus({ preventScroll: true });
  }

  function selectTrack(track) {
    if (!TRACK_EXPERIENCES[track]) return;
    state.context.track = track;
    state.filters.track = track;
    if (track === "qiangji") setNeedType("qiangji_preparation", { updateTrack: false });
    else if (track === "competition") setNeedType("competition_training", { updateTrack: false });
    else if (["qiangji_preparation", "competition_training"].includes(state.needType)) setNeedType(defaultNeedTypeForContext(), { updateTrack: false });
    saveContext();
    syncControlValues();
    setView("products");
    renderContext();
    renderTrackShowcase();
    renderSelfOwned();
    loadFilteredCatalog();
    dom.trackShowcase.scrollIntoView({ block: "start", behavior: "auto" });
  }

  function setNeedType(type, options = {}) {
    if (!LABELS.requestTypes[type]) return;
    state.needType = type;
    dom.needType.value = type;
    dom.needTypeButtons.forEach((button) => button.classList.toggle("is-active", button.dataset.needType === type));
    if (options.updateTrack === false) return;
    if (type === "qiangji_preparation" && state.context.track !== "qiangji") selectTrack("qiangji");
    if (type === "competition_training" && state.context.track !== "competition") selectTrack("competition");
  }

  function updateContext(key, value) {
    if (!key || !value || state.context[key] === value) return;
    state.context[key] = value;
    state.filters[key] = value;
    if (key === "track") setNeedType(defaultNeedTypeForContext(), { updateTrack: false });
    saveContext();
    syncControlValues();
    renderContext();
    renderTrackShowcase();
    renderSelfOwned();
    loadFilteredCatalog();
  }

  function renderAll() {
    renderContext();
    renderTrackShowcase();
    renderSelfOwned();
    renderSources();
    renderFilteredAreas();
    renderMine();
  }

  function renderFilteredAreas(error) {
    renderRecommendations(error);
    renderDiscover(error);
  }

  function renderContext() {
    const text = contextText(state.context);
    dom.heroContext.textContent = text;
    dom.contextReadable.textContent = text;
    const count = Number(state.catalog?.meta?.filtered ?? state.catalog?.resources?.length ?? 0);
    dom.heroMatch.textContent = state.loading ? "正在重新匹配可用服务…" : `当前场景匹配 ${count} 项服务；推荐必须与标注条件一致`;
    dom.contextChoiceButtons.forEach((button) => {
      const active = state.context[button.dataset.contextChoice] === button.dataset.value;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    dom.trackChannelButtons.forEach((button) => {
      const active = button.dataset.trackChannel === state.context.track;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    dom.selfOwnedGradeButtons.forEach((button) => {
      const active = button.dataset.selfOwnedGrade === state.context.grade;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    dom.needTypeButtons.forEach((button) => {
      const trackOnly = button.dataset.trackOnly;
      button.hidden = Boolean(trackOnly && trackOnly !== state.context.track);
    });
  }

  function renderTrackShowcase() {
    const experience = TRACK_EXPERIENCES[state.context.track] || TRACK_EXPERIENCES.gaokao;
    const stage = experience.stages[state.context.grade] || experience.stages.g3;
    dom.trackShowcase.dataset.trackTheme = state.context.track;
    dom.trackEyebrow.textContent = experience.eyebrow;
    dom.trackTitle.textContent = experience.title;
    dom.trackLead.textContent = experience.lead;
    dom.trackStageLabel.textContent = stage.label;
    dom.trackEvidence.innerHTML = experience.evidence.map((item) => `<span class="evidence-chip">${escapeHtml(item)}</span>`).join("");
    dom.trackSteps.innerHTML = stage.steps.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
    if (state.baseLoading) {
      dom.channelResources.innerHTML = loadingHtml("正在读取该频道的官方服务…");
      return;
    }
    const resources = (state.baseCatalog?.resources || []).filter((resource) =>
      resource.source.type === "self_owned" && resource.grade === state.context.grade &&
      resource.track === state.context.track && resource.subject === state.context.subject &&
      (resource.region === state.context.region || resource.region === "全国通用"));
    dom.channelResources.innerHTML = resources.length
      ? resources.slice(0, 2).map((resource) => resourceCardHtml(resource, { channel: true })).join("")
      : emptyHtml("该频道当前没有真实服务", "结构已按赛道区分，但平台不会用未审核内容填充。", "查看全部服务", "discover");
  }

  function renderRecommendations(error) {
    if (state.loading) {
      dom.recommendationGrid.innerHTML = loadingHtml("正在依据当前场景匹配服务…");
      return;
    }
    if (error || !state.catalog) {
      dom.recommendationGrid.innerHTML = errorHtml("匹配暂时无法读取", error || new Error("服务目录接口未返回数据"));
      return;
    }
    const recommendations = state.catalog.selfOwnedRecommendations.slice(0, 3);
    if (!recommendations.length) {
      dom.recommendationGrid.innerHTML = emptyHtml("当前场景暂无匹配的自营服务", "可以调整年级、赛道、学科或地区，也可以到自营产品中心查看全部分类。", "查看自营分类", "products");
      return;
    }
    dom.recommendationGrid.innerHTML = recommendations.map((resource) => resourceCardHtml(resource, { featured: true, reason: recommendationReason(resource) })).join("");
  }

  function renderSelfOwned() {
    if (state.baseLoading) {
      dom.selfOwnedCount.textContent = "读取中";
      dom.selfOwnedGrid.innerHTML = loadingHtml("正在读取官方服务目录…");
      return;
    }
    if (!state.baseCatalog) {
      dom.selfOwnedCount.textContent = "未读取";
      dom.selfOwnedGrid.innerHTML = errorHtml("官方服务目录读取失败", new Error("平台目录接口不可用"));
      return;
    }
    const resources = state.baseCatalog.resources.filter((resource) => resource.source.type === "self_owned" && resource.resourceType === "product");
    const available = resources.filter((resource) => resource.availability === "available").length;
    dom.selfOwnedCount.textContent = `${available} 项可用 · ${resources.length - available} 项预览`;
    if (!resources.length) {
      dom.selfOwnedGrid.innerHTML = emptyHtml("尚无已发布的官方服务", "服务端目录没有返回自营产品，不会使用前端假数据代替。", "返回找服务", "discover");
      return;
    }
    const selectedGrade = SELF_OWNED_GRADE_ORDER.includes(state.context.grade) ? state.context.grade : "g3";
    dom.selfOwnedGrid.innerHTML = SELF_OWNED_TRACK_ORDER.map((track, index) => {
      const grouped = resources.filter((resource) => resource.grade === selectedGrade && resource.track === track);
      const availableInGroup = grouped.filter((resource) => resource.availability === "available").length;
      const selected = track === state.context.track;
      return `<section class="self-owned-group${selected ? " is-selected" : ""}" data-track-theme="${escapeAttr(track)}">
        <button class="self-owned-group__head" type="button" data-self-owned-track="${escapeAttr(track)}" aria-pressed="${String(selected)}">
          <span>0${index + 1}</span>
          <div><strong>${escapeHtml(label("tracks", track))}</strong><small>${grouped.length ? `${availableInGroup} 项可用 · ${grouped.length - availableInGroup} 项预览` : "尚未发布"}</small></div>
          <i aria-hidden="true">→</i>
        </button>
        <div class="self-owned-group__content">${grouped.length
          ? grouped.map((resource) => resourceCardHtml(resource)).join("")
          : emptyHtml(`${label("grades", selectedGrade)}${label("tracks", track)}尚无产品`, "服务端没有返回该分类的真实产品，平台不会用假数据补位。")}</div>
      </section>`;
    }).join("");
  }

  function renderSources() {
    const counts = state.baseCatalog?.sourceCounts || {};
    const selfCount = readSourceCount(counts, "self_owned");
    const external = ["institution", "creator", "video_platform", "course_company"];
    dom.sourceGrid.innerHTML = `<article class="provider-card">
      <span class="provider-logo" aria-hidden="true">智胜</span>
      <div><h3>智胜高中 AI 自营 <span class="verified-badge">平台官方</span></h3>
        <p>作为首个真实供给者，先验证三赛道的需求、匹配、履约和结果标准；不是另一个跳出平台的独立网站。</p>
        <div class="provider-standards"><span>三赛道分开</span><span>地区考试适配</span><span>真实 LLM</span><span>学习证据</span><span>结果复测</span></div>
      </div>
      <button class="button button--secondary button--small" type="button" data-source-filter="self_owned">查看 ${selfCount} 项服务</button>
    </article>
    <article class="ecosystem-card"><h3>外部教育供给尚未开放</h3>
      <p>未来老师、机构和博主使用同一套资质、方法卡、服务商品、履约、评价与申诉标准入驻；当前不虚构合作方。</p>
      <div class="ecosystem-counts">${external.map((key) => `<div><strong>${readSourceCount(counts, key)}</strong><span>${escapeHtml(label("sources", key))}</span></div>`).join("")}</div>
    </article>`;
  }

  function renderDiscover(error) {
    dom.discoverSearch.value = state.filters.q;
    syncFilterValues();
    renderActiveFilters();
    dom.filterTrackButtons.forEach((button) => button.classList.toggle("is-active", button.dataset.filterTrack === state.filters.track));
    if (state.loading) {
      dom.resultsSummary.textContent = "正在按场景条件读取服务端目录…";
      dom.discoverResults.innerHTML = loadingHtml("正在搜索教育服务…");
      return;
    }
    if (error || !state.catalog) {
      dom.resultsSummary.textContent = "服务目录读取失败";
      dom.discoverResults.innerHTML = errorHtml("无法读取服务市场", error || new Error("接口未返回数据"));
      return;
    }
    const resources = state.catalog.resources;
    const total = Number(state.catalog.meta?.total ?? resources.length);
    const filtered = Number(state.catalog.meta?.filtered ?? resources.length);
    dom.resultsSummary.textContent = `找到 ${filtered} 项；平台共 ${total} 项已发布服务记录`;
    if (!resources.length) {
      const source = state.filters.source;
      const external = source !== "all" && source !== "self_owned";
      dom.discoverResults.innerHTML = emptyHtml(
        external ? `${label("sources", source)}当前暂无已入驻服务` : "没有符合条件的服务",
        external ? "该类供给者尚未完成真实入驻、授权和审核。" : "尝试减少场景条件，或清空搜索词后再次查询。",
        "清空筛选", "reset",
      );
      return;
    }
    dom.discoverResults.innerHTML = resources.map(resourceRowHtml).join("");
  }

  function renderActiveFilters() {
    const entries = [
      ["grade", "grades"], ["track", "tracks"], ["subject", "subjects"], ["region", null],
      ["source", "sources"], ["type", "types"], ["availability", "availability"],
    ];
    const chips = [];
    if (state.filters.q) chips.push(`搜索：${state.filters.q}`);
    entries.forEach(([key, group]) => {
      const value = state.filters[key];
      if (value && value !== "all") chips.push(group ? label(group, value) : value);
    });
    dom.activeFilters.innerHTML = chips.map((text) => `<span class="filter-chip">${escapeHtml(text)}</span>`).join("");
  }

  function renderMine() {
    renderServiceOrders();
    renderNeeds();
    const catalog = state.baseCatalog || state.catalog;
    if (!catalog) {
      const content = state.baseLoading ? loadingHtml("正在读取学习状态…") : errorHtml("学习状态读取失败", new Error("服务目录接口不可用"));
      dom.learningList.innerHTML = content;
      dom.progressList.innerHTML = content;
      dom.bookmarkList.innerHTML = content;
      return;
    }
    const resources = new Map(catalog.resources.map((resource) => [resource.id, resource]));
    const userState = catalog.userState;
    const listItems = [...userState.learningList.items].sort((a, b) => a.position - b.position);
    dom.learningListCount.textContent = `${listItems.length} 项`;
    dom.learningList.innerHTML = listItems.length
      ? listItems.map((item, index) => learningItemHtml(resources.get(item.resourceId), item, index, listItems.length)).join("")
      : emptyHtml("学习方案还是空的", "先创建需求并激活一个真实服务，系统会把它加入执行方案。", "创建需求", "need");

    const progress = [...userState.progress].sort((a, b) => dateValue(b.lastOpenedAt) - dateValue(a.lastOpenedAt));
    dom.progressList.innerHTML = progress.length
      ? progress.map((item) => compactItemHtml(resources.get(item.resourceId), `${LABELS.progress[item.status] || item.status} · ${formatDate(item.lastOpenedAt)}`)).join("")
      : emptyHtml("还没有学习进度", "只有实际打开可用服务后，平台才记录学习进度。", "开始学习", "need");

    const bookmarks = userState.bookmarkIds.map((id) => resources.get(id)).filter(Boolean);
    dom.bookmarkList.innerHTML = bookmarks.length
      ? bookmarks.map((resource) => compactItemHtml(resource, `${label("grades", resource.grade)} · ${label("tracks", resource.track)}`)).join("")
      : emptyHtml("还没有收藏", "收藏用于比较，不等于已经报名或开始履约。", "浏览服务", "discover");
  }

  function renderServiceOrders() {
    if (state.marketplaceLoading) {
      dom.serviceOrders.innerHTML = loadingHtml("正在读取学习服务单…");
      return;
    }
    if (state.marketplaceError) {
      dom.serviceOrders.innerHTML = errorHtml("学习服务单读取失败", state.marketplaceError);
      return;
    }
    dom.serviceOrderCount.textContent = `${state.orders.length} 项`;
    dom.serviceOrders.innerHTML = state.orders.length
      ? state.orders.map(serviceOrderHtml).join("")
      : emptyHtml("还没有学习服务单", "需求完成匹配后，只有真实可用产品才能激活为服务单。", "创建需求", "need");
  }

  function renderNeeds() {
    if (state.marketplaceLoading) {
      dom.needList.innerHTML = loadingHtml("正在读取学习需求…");
      return;
    }
    if (state.marketplaceError) {
      dom.needList.innerHTML = errorHtml("学习需求读取失败", state.marketplaceError);
      return;
    }
    dom.needListCount.textContent = `${state.needs.length} 项`;
    dom.needList.innerHTML = state.needs.length
      ? state.needs.map(needItemHtml).join("")
      : emptyHtml("还没有学习需求", "先说明要解决的问题，平台再匹配教育服务。", "创建需求", "need");
  }

  function serviceOrderHtml(order) {
    const resource = order.resource;
    if (!resource) return "";
    const statusLabel = LABELS.orderStatus[order.status] || order.status || "状态未知";
    return `<article class="service-order" data-service-order="${escapeAttr(order.id)}" data-order-status="${escapeAttr(order.status)}">
      <span class="service-order__status">${escapeHtml(statusLabel)}</span>
      <div class="service-order__content">
        <div class="service-order__heading">
          <div><strong>${escapeHtml(resource.title)}</strong><small>${escapeHtml(order.request?.targetOutcome || resource.learningOutcome)} · 第 ${order.currentCycle} 轮 · ${escapeHtml(formatDate(order.startedAt))}</small></div>
          <span class="service-order__version">服务单 v${order.version}</span>
        </div>
        ${orderOutcomeHtml(order)}
        ${orderActionHtml(order)}
        ${feedbackHistoryHtml(order.feedback)}
        ${order.status !== "disputed" ? complaintPanelHtml(order.id) : `<p class="order-dispute-note" role="status">该服务单已进入争议处理，当前结果与反馈记录会继续保留。</p>`}
      </div>
    </article>`;
  }

  function orderOutcomeHtml(order) {
    const outcome = order.outcome;
    if (!outcome) {
      return `<div class="order-outcome order-outcome--empty"><strong>结果证据尚未生成</strong><p>完成试卷分析、补弱任务与独立再测后，再由平台同步判定；仅打开页面不会被算作达标。</p></div>`;
    }
    const resultLabel = LABELS.outcomeResult[outcome.result] || LABELS.outcomeStatus[outcome.status] || outcome.status || "结果待确认";
    const progress = outcome.planItemTotal
      ? `${outcome.planItemCompleted}/${outcome.planItemTotal} 项任务`
      : "任务数量未记录";
    const history = orderOutcomeHistory(order);
    return `<section class="order-outcome order-outcome--${escapeAttr(outcome.result || outcome.status)}" aria-label="本轮学习结果">
      <div class="order-outcome__head"><div><span>第 ${outcome.cycleNo} 轮结果</span><strong>${escapeHtml(resultLabel)}</strong></div><small>${escapeHtml(progress)}</small></div>
      <p>${escapeHtml(outcome.summary || "结果摘要尚未提供。")}</p>
      <div class="order-outcome__meta"><span>${escapeHtml(LABELS.outcomeStatus[outcome.status] || outcome.status)}</span><span>${escapeHtml(formatDate(outcome.syncedAt))}</span>${outcome.policyVersion ? `<span>判定规则 ${escapeHtml(outcome.policyVersion)}</span>` : ""}</div>
      ${history.length > 1 ? `<details class="outcome-history"><summary>查看 ${history.length} 轮结果记录</summary><ol>${history.map((item) => `<li><strong>第 ${item.cycleNo} 轮 · ${escapeHtml(LABELS.outcomeResult[item.result] || LABELS.outcomeStatus[item.status] || item.status)}</strong><span>${escapeHtml(item.summary || "无摘要")}</span></li>`).join("")}</ol></details>` : ""}
    </section>`;
  }

  function orderActionHtml(order) {
    const openLabel = order.status === "completed" ? "查看学习记录" : "继续学习";
    const openButton = `<button class="button button--secondary button--small" type="button" data-open-order="${escapeAttr(order.id)}">${openLabel}</button>`;
    if (["active", "correcting"].includes(order.status)) {
      return `<div class="service-order__actions">${openButton}<button class="button button--primary button--small" type="button" data-sync-order="${escapeAttr(order.id)}">同步并判定本轮结果</button></div>`;
    }
    if (order.status === "correction_required") {
      return `<section class="order-response" data-acceptance-panel>
        <label><span>说明本轮需要优先纠正的问题</span><textarea data-order-comment maxlength="500" rows="2" placeholder="例如：单调性定义仍不稳，需要换一种讲解后再测（至少 3 个字）"></textarea></label>
        <div class="service-order__actions"><button class="button button--primary button--small" type="button" data-order-feedback="correction_request" data-order-id="${escapeAttr(order.id)}">进入下一轮纠偏</button></div>
      </section>`;
    }
    if (order.status === "pending_acceptance") {
      return `<section class="order-response" data-acceptance-panel>
        <div class="order-review-fields">
          <label><span>本轮结果评价</span><select data-order-rating aria-label="本轮结果评价"><option value="">请选择 1 至 5 星</option><option value="5">5 星 · 达到预期</option><option value="4">4 星 · 基本满意</option><option value="3">3 星 · 仍可改进</option><option value="2">2 星 · 改进较多</option><option value="1">1 星 · 未达预期</option></select></label>
          <label><span>评价或纠偏说明</span><textarea data-order-comment maxlength="500" rows="2" placeholder="确认达标时可选填；如需纠偏，请至少填写 3 个字"></textarea></label>
        </div>
        <div class="service-order__actions">${openButton}<button class="button button--secondary button--small" type="button" data-order-feedback="correction_request" data-order-id="${escapeAttr(order.id)}">仍需纠偏</button><button class="button button--primary button--small" type="button" data-order-feedback="accepted" data-order-id="${escapeAttr(order.id)}">确认达标并评价</button></div>
      </section>`;
    }
    if (order.status === "completed") {
      return `<div class="service-order__actions">${openButton}</div>`;
    }
    return "";
  }

  function complaintPanelHtml(orderId) {
    return `<details class="order-complaint" data-complaint-panel><summary>对服务过程或结果有异议</summary>
      <label><span>申诉说明</span><textarea data-order-comment maxlength="500" rows="2" placeholder="请说明具体问题，不要填写姓名、电话等直接身份信息（至少 3 个字）"></textarea></label>
      <button class="button button--danger button--small" type="button" data-order-feedback="complaint" data-order-id="${escapeAttr(orderId)}">提交申诉</button>
    </details>`;
  }

  function feedbackHistoryHtml(feedback) {
    if (!feedback.length) return "";
    const items = [...feedback]
      .sort((a, b) => dateValue(b.createdAt) - dateValue(a.createdAt))
      .slice(0, 3);
    const labels = { accepted: "达标评价", correction_request: "纠偏要求", complaint: "申诉" };
    return `<details class="feedback-history"><summary>查看已提交反馈（${feedback.length}）</summary><ul>${items.map((item) => {
      const rating = item.rating ? ` · ${"★".repeat(Math.min(5, Math.max(1, item.rating)))}` : "";
      return `<li><strong>${escapeHtml(labels[item.feedbackType] || item.feedbackType)}${rating}</strong><span>${escapeHtml(item.comment || "未填写文字说明")} · ${escapeHtml(formatDate(item.createdAt))}</span></li>`;
    }).join("")}</ul></details>`;
  }

  function orderOutcomeHistory(order) {
    const unique = new Map();
    [order.outcome, ...order.outcomes].filter(Boolean).forEach((item) => unique.set(item.id || `cycle-${item.cycleNo}`, item));
    return [...unique.values()].sort((a, b) => b.cycleNo - a.cycleNo);
  }

  function needItemHtml(need) {
    const match = need.match;
    const canActivate = need.status === "matched" && match?.availability === "available" && match.accessPath;
    return `<article class="need-item"><div>
      <strong>${escapeHtml(LABELS.requestTypes[need.requestType] || need.requestType)} · ${escapeHtml(contextText(need))}</strong>
      <small>${escapeHtml(LABELS.requestStatus[need.status] || need.status)}${match ? ` · 匹配 ${escapeHtml(match.title)}` : " · 当前无真实供给"} · ${escapeHtml(formatDate(need.createdAt))}</small>
      </div><div>${canActivate
        ? `<button class="button button--primary button--small" type="button" data-activate-need="${escapeAttr(need.id)}">激活服务</button>`
        : match ? `<button class="button button--secondary button--small" type="button" data-resource-details="${escapeAttr(match.id)}">查看匹配</button>` : ""}</div>
    </article>`;
  }

  function resourceCardHtml(resource, options = {}) {
    const userState = currentUserState();
    const saved = userState.bookmarkIds.includes(resource.id);
    const available = resource.availability === "available" && resource.accessPath;
    const previewPath = resource.availability === "preview" && resource.accessPath;
    const reason = options.reason || "";
    return `<article class="resource-card track-${escapeAttr(resource.track)}${options.featured ? " resource-card--featured" : ""}">
      <div class="resource-card__top"><div class="resource-card__meta">${resourcePills(resource)}</div>${bookmarkButtonHtml(resource, saved)}</div>
      <h3>${escapeHtml(resource.title)}</h3><p>${escapeHtml(resource.summary || "该服务暂未提供简介。")}</p>
      ${resource.learningOutcome ? `<div class="service-outcome"><strong>交付结果：</strong>${escapeHtml(resource.learningOutcome)}</div>` : ""}
      <div class="resource-card__source">服务者：${escapeHtml(resource.source.name)}${relationshipText(resource.source) ? ` · ${escapeHtml(relationshipText(resource.source))}` : ""}</div>
      ${reason ? `<div class="match-reason"><strong>匹配依据：</strong>${escapeHtml(reason)}</div>` : ""}
      <div class="resource-card__actions">
        <button class="button button--secondary button--small" type="button" data-resource-details="${escapeAttr(resource.id)}">服务详情</button>
        ${available
          ? `<button class="button button--primary button--small" type="button" data-prefill-resource="${escapeAttr(resource.id)}">以此服务创建需求</button>`
          : previewPath
            ? `<a class="button button--secondary button--small" href="${escapeAttr(resource.accessPath)}" aria-label="查看${escapeAttr(resource.title)}产品预览">查看产品预览</a>`
            : `<button class="button button--secondary button--small" type="button" disabled>尚未开放</button>`}
      </div>
    </article>`;
  }

  function resourceRowHtml(resource) {
    const userState = currentUserState();
    const saved = userState.bookmarkIds.includes(resource.id);
    const available = resource.availability === "available" && resource.accessPath;
    return `<article class="resource-row"><div><div class="resource-card__meta">${resourcePills(resource)}</div>
      <h3>${escapeHtml(resource.title)}</h3><p>${escapeHtml(resource.summary || "该服务暂未提供简介。")}</p>
      ${state.filters.sort === "match" ? `<div class="match-reason"><strong>匹配说明：</strong>${escapeHtml(recommendationReason(resource))}</div>` : ""}
      </div><div class="resource-row__actions">${bookmarkButtonHtml(resource, saved)}
        <button class="button button--secondary button--small" type="button" data-resource-details="${escapeAttr(resource.id)}">详情</button>
        ${available ? `<button class="button button--primary button--small" type="button" data-prefill-resource="${escapeAttr(resource.id)}">创建需求</button>` : ""}
      </div></article>`;
  }

  function learningItemHtml(resource, item, index, total) {
    if (!resource) return "";
    const canOpen = resource.availability === "available" && resource.accessPath;
    return `<article class="learning-item">
      <span class="learning-item__position">${index + 1}</span>
      <div><strong>${escapeHtml(resource.title)}</strong><small>${escapeHtml(label("grades", resource.grade))} · ${escapeHtml(label("tracks", resource.track))} · ${escapeHtml(availabilityLabel(resource.availability))}</small></div>
      <div class="learning-item__actions">
        <button class="move-button" type="button" data-platform-action="learning_list.move" data-resource-id="${escapeAttr(resource.id)}" data-direction="up" ${index === 0 ? "disabled" : ""} aria-label="将${escapeAttr(resource.title)}上移">↑</button>
        <button class="move-button" type="button" data-platform-action="learning_list.move" data-resource-id="${escapeAttr(resource.id)}" data-direction="down" ${index === total - 1 ? "disabled" : ""} aria-label="将${escapeAttr(resource.title)}下移">↓</button>
        ${canOpen ? `<button class="button button--primary button--small" type="button" data-open-resource="${escapeAttr(resource.id)}" data-access-path="${escapeAttr(resource.accessPath)}">继续</button>` : ""}
        <button class="button button--danger button--small" type="button" data-platform-action="learning_list.remove" data-resource-id="${escapeAttr(resource.id)}">移除</button>
      </div>
    </article>`;
  }

  function compactItemHtml(resource, meta) {
    if (!resource) return "";
    return `<article class="compact-item"><div><strong>${escapeHtml(resource.title)}</strong><small>${escapeHtml(meta)}</small></div><button class="text-button" type="button" data-resource-details="${escapeAttr(resource.id)}">查看</button></article>`;
  }

  function bookmarkButtonHtml(resource, saved) {
    return `<button class="bookmark-button${saved ? " is-saved" : ""}" type="button" data-platform-action="bookmark.set" data-resource-id="${escapeAttr(resource.id)}" data-saved="${saved ? "false" : "true"}" aria-label="${saved ? "取消收藏" : "收藏"}${escapeAttr(resource.title)}" aria-pressed="${saved}">${saved ? "★" : "☆"}</button>`;
  }

  async function openResourceModal(resourceId, opener) {
    if (!resourceId) return;
    state.modalResourceId = resourceId;
    state.modalOpener = opener || document.activeElement;
    dom.resourceModal.hidden = false;
    document.body.classList.add("has-modal");
    dom.modalTitle.textContent = "正在读取服务";
    dom.modalKicker.textContent = "服务详情";
    dom.modalBody.innerHTML = loadingHtml("正在读取服务详情…");
    dom.modalActions.innerHTML = "";
    dom.modalDialog.focus();
    try {
      const detail = await fetchResource(resourceId);
      if (state.modalResourceId !== resourceId) return;
      renderModalDetail(detail.resource, detail.viewer);
    } catch (error) {
      if (state.modalResourceId !== resourceId) return;
      dom.modalTitle.textContent = "服务详情读取失败";
      dom.modalBody.innerHTML = errorHtml("无法读取该服务", error);
      dom.modalActions.innerHTML = `<button class="button button--secondary" type="button" data-close-modal>关闭</button>`;
    }
  }

  function renderModalDetail(resource, viewer) {
    const bookmarked = Boolean(viewer.bookmarked);
    const inList = Boolean(viewer.inLearningList);
    const progress = viewer.progress || null;
    dom.modalKicker.textContent = `${label("grades", resource.grade)} · ${label("tracks", resource.track)} · ${label("subjects", resource.subject)}`;
    dom.modalTitle.textContent = resource.title;
    const prerequisites = Array.isArray(resource.prerequisites) ? resource.prerequisites.join("、") : cleanText(resource.prerequisites);
    const outline = resource.outline.map((item) => cleanText(typeof item === "string" ? item : item?.title || item?.name || item?.label)).filter(Boolean);
    dom.modalBody.innerHTML = `<p class="detail-summary" id="modalSummary">${escapeHtml(resource.summary || "该服务暂未提供简介。")}</p>
      <div class="detail-grid">
        <div class="detail-cell"><small>服务者</small><strong>${escapeHtml(resource.source.name)} · ${escapeHtml(label("sources", resource.source.type))}</strong></div>
        <div class="detail-cell"><small>开放状态</small><strong>${escapeHtml(availabilityLabel(resource.availability))}</strong></div>
        <div class="detail-cell"><small>地区 / 卷型</small><strong>${escapeHtml(resource.region)}${resource.examScope ? ` · ${escapeHtml(resource.examScope)}` : ""}</strong></div>
        <div class="detail-cell"><small>服务形式</small><strong>${escapeHtml(label("types", resource.resourceType))}${resource.version ? ` · ${escapeHtml(resource.version)}` : ""}</strong></div>
      </div>
      ${resource.learningOutcome ? `<section class="detail-section"><h3>结果验收目标</h3><p>${escapeHtml(resource.learningOutcome)}</p></section>` : ""}
      ${prerequisites ? `<section class="detail-section"><h3>开始前需要</h3><p>${escapeHtml(prerequisites)}</p></section>` : ""}
      ${outline.length ? `<section class="detail-section"><h3>履约流程</h3><ol class="outline-list">${outline.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol></section>` : ""}
      ${resource.tags.length ? `<section class="detail-section"><h3>适用标签</h3><div class="resource-card__meta">${resource.tags.map((tag) => `<span class="pill">${escapeHtml(tag)}</span>`).join("")}</div></section>` : ""}
      ${progress ? `<section class="detail-section"><h3>我的进度</h3><p>${escapeHtml(LABELS.progress[progress.status] || progress.status)}${progress.lastOpenedAt ? ` · 最近打开 ${escapeHtml(formatDate(progress.lastOpenedAt))}` : ""}</p></section>` : ""}`;
    const available = resource.availability === "available" && resource.accessPath;
    const preview = resource.availability === "preview" && resource.accessPath;
    dom.modalActions.innerHTML = `
      <button class="button button--secondary" type="button" data-platform-action="bookmark.set" data-resource-id="${escapeAttr(resource.id)}" data-saved="${bookmarked ? "false" : "true"}">${bookmarked ? "取消收藏" : "收藏服务"}</button>
      ${available ? `<button class="button button--secondary" type="button" data-platform-action="learning_list.${inList ? "remove" : "add"}" data-resource-id="${escapeAttr(resource.id)}">${inList ? "移出学习方案" : "加入学习方案"}</button>` : ""}
      ${available
        ? `<button class="button button--primary" type="button" data-prefill-resource="${escapeAttr(resource.id)}">以此服务创建需求</button>`
        : preview
          ? `<a class="button button--primary" href="${escapeAttr(resource.accessPath)}">查看产品预览边界</a>`
          : `<button class="button button--primary" type="button" disabled>尚未开放</button>`}`;
  }

  function closeResourceModal() {
    if (dom.resourceModal.hidden) return;
    dom.resourceModal.hidden = true;
    document.body.classList.remove("has-modal");
    state.modalResourceId = null;
    const opener = state.modalOpener;
    state.modalOpener = null;
    if (opener && document.contains(opener) && typeof opener.focus === "function") opener.focus();
  }

  async function runActionFromButton(button) {
    const action = button.dataset.platformAction;
    const resourceId = button.dataset.resourceId;
    if (!action || !resourceId || state.actionBusy.has(resourceId)) return;
    const body = { action, resourceId };
    if (action === "bookmark.set") body.saved = button.dataset.saved === "true";
    if (action === "learning_list.move") body.direction = button.dataset.direction;
    state.actionBusy.add(resourceId);
    button.disabled = true;
    try {
      await postAction(body);
      await reloadCatalogs();
      const messages = {
        "bookmark.set": body.saved ? "已收藏" : "已取消收藏",
        "learning_list.add": "已加入学习方案", "learning_list.remove": "已移出学习方案",
        "learning_list.move": body.direction === "up" ? "已上移" : "已下移",
      };
      showToast(messages[action] || "操作已完成");
      if (state.modalResourceId === resourceId) {
        const detail = await fetchResource(resourceId);
        if (state.modalResourceId === resourceId) renderModalDetail(detail.resource, detail.viewer);
      }
    } catch (error) {
      showToast(readableError(error), true);
      if (document.contains(button)) button.disabled = false;
    } finally {
      state.actionBusy.delete(resourceId);
    }
  }

  async function openLearningResource(resourceId, accessPath, button) {
    if (!resourceId || state.actionBusy.has(resourceId)) return;
    const path = safePath(accessPath);
    if (!path) {
      showToast("该服务没有可用的站内学习入口", true);
      return;
    }
    state.actionBusy.add(resourceId);
    if (button) button.disabled = true;
    try {
      const payload = await postAction({ action: "progress.open", resourceId });
      const destination = safePath(payload.navigateTo) || path;
      if (!destination) throw new Error("服务端未返回安全的学习入口");
      location.assign(destination);
    } catch (error) {
      state.actionBusy.delete(resourceId);
      if (button && document.contains(button)) button.disabled = false;
      showToast(readableError(error), true);
    }
  }

  function setView(view, options = {}) {
    const next = ["home", "discover", "products", "mine"].includes(view) ? view : "home";
    state.view = next;
    document.body.dataset.currentView = next;
    dom.navButtons.forEach((button) => {
      const active = button.dataset.view === next;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
    });
    dom.viewPanels.forEach((panel) => {
      const active = panel.dataset.viewPanel === next;
      panel.hidden = !active;
      panel.classList.toggle("is-active", active);
    });
    if (options.updateHistory !== false) history.pushState(null, "", next === "home" ? location.pathname : `#${next}`);
    if (options.focus !== false) {
      document.getElementById("mainContent").focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    if (next === "mine") renderMine();
  }

  function populateStaticSelects() {
    setOptions(dom.contextGrade, withoutAll(LABELS.grades));
    setOptions(dom.contextTrack, withoutAll(LABELS.tracks));
    setOptions(dom.contextSubject, withoutAll(LABELS.subjects));
    setOptions(dom.contextRegion, REGION_OPTIONS);
    setOptions(dom.filterGrade, LABELS.grades);
    setOptions(dom.filterTrack, LABELS.tracks);
    setOptions(dom.filterSubject, LABELS.subjects);
    setOptions(dom.filterRegion, { all: "全部地区 / 卷型", ...REGION_OPTIONS });
    setOptions(dom.filterSource, LABELS.sources);
    setOptions(dom.filterType, LABELS.types);
    setOptions(dom.filterAvailability, LABELS.availability);
    setOptions(dom.filterSort, LABELS.sort);
  }

  function updateDynamicOptions() {
    const resources = state.baseCatalog?.resources || [];
    const regions = [...new Set(resources.map((item) => item.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-CN"));
    const contextRegions = { ...REGION_OPTIONS, ...Object.fromEntries(regions.map((region) => [region, region])) };
    if (!contextRegions[state.context.region]) contextRegions[state.context.region] = state.context.region;
    setOptions(dom.contextRegion, contextRegions);
    setOptions(dom.filterRegion, { all: "全部地区 / 卷型", ...contextRegions });
    syncControlValues();
  }

  function syncControlValues() {
    dom.contextSelects.forEach((select) => setSelectValue(select, state.context[select.dataset.contextKey]));
    syncFilterValues();
  }

  function syncFilterValues() {
    dom.filterSelects.forEach((select) => setSelectValue(select, state.filters[select.dataset.filterKey]));
    dom.discoverSearch.value = state.filters.q;
  }

  function setOptions(select, options) {
    const current = select.value;
    select.innerHTML = Object.entries(options).map(([value, text]) => `<option value="${escapeAttr(value)}">${escapeHtml(text)}</option>`).join("");
    if ([...select.options].some((option) => option.value === current)) select.value = current;
  }

  function setSelectValue(select, value) {
    if ([...select.options].some((option) => option.value === value)) select.value = value;
  }

  function applyServerProfileIfNeeded() {
    if (localStorage.getItem(STORAGE_KEY)) return;
    const profile = state.catalog?.profile || {};
    ["grade", "track", "subject", "region"].forEach((key) => {
      if (profile[key]) state.context[key] = String(profile[key]);
    });
    Object.assign(state.filters, state.context);
    saveContext();
    syncControlValues();
  }

  function renderDisclosure() {
    const disclosure = state.catalog?.disclosure ?? state.baseCatalog?.disclosure;
    let text = "";
    if (typeof disclosure === "string") text = disclosure;
    if (disclosure && typeof disclosure === "object") text = disclosure.message || disclosure.text || disclosure.summary || "";
    dom.platformDisclosure.classList.remove("is-error");
    dom.platformDisclosure.innerHTML = `<strong>当前开放范围：</strong> <span>${escapeHtml(text || "平台只开放真实自营切片；外部教育供给尚未入驻。")}</span>`;
  }

  function showPlatformError(message) {
    dom.platformDisclosure.classList.add("is-error");
    dom.platformDisclosure.innerHTML = `<strong>平台服务未就绪：</strong> <span>${escapeHtml(message)}。页面不会使用模拟目录替代。</span>`;
  }

  function recommendationReason(resource) {
    if (resource.recommendationReason) return resource.recommendationReason;
    const parts = [label("grades", resource.grade), label("tracks", resource.track), label("subjects", resource.subject), resource.region];
    return `服务实际标注为 ${parts.join(" · ")}；平台未据此推断薄弱点。`;
  }

  function resourcePills(resource) {
    return [
      `<span class="pill pill--source">${escapeHtml(label("tracks", resource.track))}</span>`,
      `<span class="pill">${escapeHtml(label("grades", resource.grade))}</span>`,
      `<span class="pill">${escapeHtml(label("subjects", resource.subject))}</span>`,
      `<span class="pill pill--${resource.availability === "available" ? "available" : "preview"}">${escapeHtml(availabilityLabel(resource.availability))}</span>`,
    ].join("");
  }

  function currentUserState() {
    return (state.baseCatalog || state.catalog)?.userState || { bookmarkIds: [], learningList: { items: [] }, progress: [] };
  }

  function findResource(id) {
    return (state.baseCatalog?.resources || state.catalog?.resources || []).find((resource) => resource.id === id) || null;
  }

  function readSourceCount(counts, key) {
    const value = counts?.[key];
    if (typeof value === "number") return value;
    if (value && typeof value === "object") return Number(value.available ?? value.total ?? value.count ?? 0) || 0;
    return Number(value) || 0;
  }

  function relationshipText(source) {
    if (source.type === "self_owned") return "平台官方";
    if (source.relationshipStatus === "active") return "已入驻";
    if (source.relationshipStatus === "pending_onboarding") return "待入驻";
    return "";
  }

  function defaultNeedTypeForContext() {
    if (state.context.track === "qiangji") return "qiangji_preparation";
    if (state.context.track === "competition") return "competition_training";
    return state.context.grade === "g3" ? "paper_diagnosis" : "knowledge_help";
  }

  function contextText(value) {
    return [label("grades", value.grade), label("tracks", value.track), label("subjects", value.subject), value.region].join(" · ");
  }

  function availabilityLabel(value) { return LABELS.availability[value] || value || "状态未知"; }
  function label(group, value) { return LABELS[group]?.[value] || value || "未设置"; }
  function withoutAll(object) { return Object.fromEntries(Object.entries(object).filter(([key]) => key !== "all")); }

  function emptyHtml(title, message, actionLabel, actionTarget) {
    let action = "";
    if (actionTarget === "reset") action = `<button class="button button--secondary button--small" type="button" id="inlineResetFilters">${escapeHtml(actionLabel)}</button>`;
    else if (actionTarget === "need") action = `<button class="button button--primary button--small" type="button" data-focus-need>${escapeHtml(actionLabel)}</button>`;
    else if (actionTarget) action = `<button class="button button--secondary button--small" type="button" data-go-view="${escapeAttr(actionTarget)}">${escapeHtml(actionLabel)}</button>`;
    return `<div class="empty-state"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(message)}</p>${action}</div>`;
  }

  function errorHtml(title, error) {
    return `<div class="error-state"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(readableError(error))}</p></div>`;
  }

  function loadingHtml(message) { return `<div class="loading-block" role="status">${escapeHtml(message)}</div>`; }

  function showToast(message, isError = false) {
    clearTimeout(state.toastTimer);
    dom.toast.textContent = message;
    dom.toast.classList.toggle("is-error", isError);
    dom.toast.classList.add("is-visible");
    state.toastTimer = setTimeout(() => dom.toast.classList.remove("is-visible"), 3200);
  }

  async function readJson(response) {
    const text = await response.text();
    if (!text) return {};
    try { return JSON.parse(text); } catch { throw new Error(`服务返回了无法解析的内容（HTTP ${response.status}）`); }
  }

  function apiError(response, payload, fallback) {
    const message = payload?.error?.message || payload?.message || payload?.error || fallback;
    return new Error(`${cleanText(message)}（HTTP ${response.status}）`);
  }

  function readableError(error) {
    if (error instanceof Error && error.message) return error.message;
    return "请求失败，请确认本地服务仍在运行后重试";
  }

  function cleanText(value) { return value == null ? "" : String(value).trim(); }
  function positiveInteger(value, fallback) {
    const number = Number(value);
    return Number.isInteger(number) && number > 0 ? number : fallback;
  }
  function escapeHtml(value) {
    return cleanText(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]);
  }
  function escapeAttr(value) { return escapeHtml(value).replace(/`/g, "&#96;"); }
  function safePath(value) {
    const path = cleanText(value);
    return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : "";
  }

  function withServiceOrder(value, orderId) {
    const path = safePath(value);
    if (!path || !orderId) return "";
    try {
      const url = new URL(path, location.origin);
      if (url.origin !== location.origin) return "";
      url.searchParams.set("serviceOrder", orderId);
      return `${url.pathname}${url.search}${url.hash}`;
    } catch {
      return "";
    }
  }

  function loadContext() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!parsed || typeof parsed !== "object") return { ...DEFAULT_CONTEXT };
      return {
        grade: LABELS.grades[parsed.grade] && parsed.grade !== "all" ? parsed.grade : DEFAULT_CONTEXT.grade,
        track: LABELS.tracks[parsed.track] && parsed.track !== "all" ? parsed.track : DEFAULT_CONTEXT.track,
        subject: LABELS.subjects[parsed.subject] && parsed.subject !== "all" ? parsed.subject : DEFAULT_CONTEXT.subject,
        region: cleanText(parsed.region) || DEFAULT_CONTEXT.region,
      };
    } catch { return { ...DEFAULT_CONTEXT }; }
  }

  function saveContext() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.context)); } catch { /* Optional local convenience only. */ }
  }

  function parseView(hash) {
    const value = String(hash || "").replace(/^#/, "");
    return ["discover", "products", "mine"].includes(value) ? value : "home";
  }

  function dateValue(value) {
    if (!value) return 0;
    if (typeof value === "number") return value < 1e12 ? value * 1000 : value;
    return new Date(value).getTime() || 0;
  }

  function formatDate(value) {
    const milliseconds = dateValue(value);
    if (!milliseconds) return "时间未记录";
    return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(milliseconds));
  }

  function getFocusable(container) {
    return [...container.querySelectorAll("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])")]
      .filter((element) => !element.hidden && element.offsetParent !== null);
  }

  document.addEventListener("click", (event) => {
    const reset = event.target.closest("#inlineResetFilters");
    if (!reset) return;
    state.filters = { q: "", grade: "all", track: "all", subject: "all", region: "all", source: "all", type: "all", availability: "all", sort: "match" };
    syncControlValues();
    loadFilteredCatalog();
  });
})();

const STORAGE_KEY = "navgator-hotspot-tool:v1";

const state = {
  guideTitle: "Untitled guide",
  imageDataUrl: "",
  imageName: "",
  hotspots: [],
  selectedId: null,
  mode: "edit",
};

const els = {
  imageInput: document.querySelector("#imageInput"),
  emptyImageInput: document.querySelector("#emptyImageInput"),
  jsonInput: document.querySelector("#jsonInput"),
  sampleButton: document.querySelector("#sampleButton"),
  guideTitleInput: document.querySelector("#guideTitleInput"),
  importJsonButton: document.querySelector("#importJsonButton"),
  exportJsonButton: document.querySelector("#exportJsonButton"),
  exportHtmlButton: document.querySelector("#exportHtmlButton"),
  editModeButton: document.querySelector("#editModeButton"),
  previewModeButton: document.querySelector("#previewModeButton"),
  zoomOutButton: document.querySelector("#zoomOutButton"),
  zoomInButton: document.querySelector("#zoomInButton"),
  resetViewButton: document.querySelector("#resetViewButton"),
  prevButton: document.querySelector("#prevButton"),
  nextButton: document.querySelector("#nextButton"),
  stepCounter: document.querySelector("#stepCounter"),
  clearButton: document.querySelector("#clearButton"),
  deleteButton: document.querySelector("#deleteButton"),
  stage: document.querySelector("#stage"),
  emptyState: document.querySelector("#emptyState"),
  imageWrap: document.querySelector("#imageWrap"),
  guideImage: document.querySelector("#guideImage"),
  hotspotLayer: document.querySelector("#hotspotLayer"),
  hotspotList: document.querySelector("#hotspotList"),
  hotspotForm: document.querySelector("#hotspotForm"),
  selectionHint: document.querySelector("#selectionHint"),
  toast: document.querySelector("#toast"),
  titleInput: document.querySelector("#titleInput"),
  descriptionInput: document.querySelector("#descriptionInput"),
  typeInput: document.querySelector("#typeInput"),
  stepInput: document.querySelector("#stepInput"),
  urlInput: document.querySelector("#urlInput"),
  markerLabelInput: document.querySelector("#markerLabelInput"),
  markerColorInput: document.querySelector("#markerColorInput"),
  markerSizeInput: document.querySelector("#markerSizeInput"),
  xInput: document.querySelector("#xInput"),
  yInput: document.querySelector("#yInput"),
};

let toastTimer = 0;
let dragging = null;
let isSpacePressed = false;
let suppressNextImageClick = false;
const viewport = {
  scale: 1,
  x: 0,
  y: 0,
};
const pan = {
  active: false,
  pointerId: null,
  startX: 0,
  startY: 0,
  originX: 0,
  originY: 0,
  moved: false,
};

function uid() {
  return `hotspot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundZoom(value) {
  return Math.round(value * 100);
}

function getDefaultMarkerColor(type) {
  return {
    info: "#2563eb",
    warning: "#b45309",
    link: "#be123c",
    step: "#6d28d9",
  }[type] || "#2563eb";
}

function normalizeColor(value, fallback) {
  return /^#[0-9a-f]{6}$/i.test(String(value || "")) ? String(value).toLowerCase() : fallback;
}

function getMarkerLabel(hotspot) {
  return String(hotspot.markerLabel ?? hotspot.step ?? "").slice(0, 4);
}

function updateColorSwatches(color) {
  document.querySelectorAll(".color-swatch").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.color === color);
  });
}

function applyViewportTransform() {
  els.imageWrap.style.transform = `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`;
  els.resetViewButton.textContent = `${roundZoom(viewport.scale)}%`;
  els.stage.classList.toggle("is-pannable", canPanCanvas());
}

function resetView() {
  viewport.scale = 1;
  viewport.x = 0;
  viewport.y = 0;
  applyViewportTransform();
  renderHotspots();
}

function zoomAtPoint(clientX, clientY, nextScale) {
  if (!state.imageDataUrl) return;
  const oldScale = viewport.scale;
  const scale = clamp(nextScale, 0.35, 5);
  if (scale === oldScale) return;

  const stageRect = els.stage.getBoundingClientRect();
  const pointX = clientX - stageRect.left;
  const pointY = clientY - stageRect.top;
  viewport.x = pointX - ((pointX - viewport.x) / oldScale) * scale;
  viewport.y = pointY - ((pointY - viewport.y) / oldScale) * scale;
  viewport.scale = scale;
  applyViewportTransform();
  renderHotspots();
}

function zoomFromCenter(multiplier) {
  const rect = els.stage.getBoundingClientRect();
  zoomAtPoint(rect.left + rect.width / 2, rect.top + rect.height / 2, viewport.scale * multiplier);
}

function canPanCanvas() {
  return Boolean(state.imageDataUrl) && (state.mode === "preview" || isSpacePressed);
}

function getSortedHotspots() {
  return [...state.hotspots].sort((a, b) => {
    const stepDelta = Number(a.step || 0) - Number(b.step || 0);
    return stepDelta || state.hotspots.indexOf(a) - state.hotspots.indexOf(b);
  });
}

function getSelectedHotspot() {
  return state.hotspots.find((hotspot) => hotspot.id === state.selectedId) || null;
}

function save() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      guideTitle: state.guideTitle,
      imageDataUrl: state.imageDataUrl,
      imageName: state.imageName,
      hotspots: state.hotspots,
    }),
  );
}

function load() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;

  try {
    const data = JSON.parse(raw);
    state.guideTitle = data.guideTitle || data.title || data.imageName || "Untitled guide";
    state.imageDataUrl = data.imageDataUrl || "";
    state.imageName = data.imageName || "";
    state.hotspots = Array.isArray(data.hotspots) ? data.hotspots.map(normalizeHotspot) : [];
    state.selectedId = state.hotspots[0]?.id || null;
  } catch {
    showToast("Saved guide could not be loaded.");
  }
}

function normalizeHotspot(hotspot, index = 0) {
  const type = ["info", "warning", "link", "step"].includes(hotspot.type) ? hotspot.type : "info";
  const step = Math.max(1, Number.parseInt(hotspot.step, 10) || index + 1);

  return {
    id: hotspot.id || uid(),
    title: String(hotspot.title || `Hotspot ${index + 1}`),
    description: String(hotspot.description || ""),
    type,
    url: String(hotspot.url || ""),
    step,
    markerLabel: String(hotspot.markerLabel ?? step).slice(0, 4),
    markerColor: normalizeColor(hotspot.markerColor, getDefaultMarkerColor(type)),
    markerSize: clamp(Number(hotspot.markerSize) || 34, 24, 56),
    x: clamp(Number(hotspot.x) || 50, 0, 100),
    y: clamp(Number(hotspot.y) || 50, 0, 100),
  };
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add("is-visible");
  toastTimer = window.setTimeout(() => {
    els.toast.classList.remove("is-visible");
  }, 2400);
}

function setMode(mode) {
  state.mode = mode;
  suppressNextImageClick = false;
  if (mode === "preview") {
    state.selectedId = null;
  }
  applyViewportTransform();
  els.editModeButton.classList.toggle("is-active", mode === "edit");
  els.previewModeButton.classList.toggle("is-active", mode === "preview");
  els.editModeButton.setAttribute("aria-selected", String(mode === "edit"));
  els.previewModeButton.setAttribute("aria-selected", String(mode === "preview"));
  els.stage.classList.toggle("is-preview", mode === "preview");
  render();
}

function selectHotspot(id) {
  state.selectedId = id;
  render();
}

function closePreviewPopover() {
  if (state.mode !== "preview" || !state.selectedId) return;
  state.selectedId = null;
  render();
}

function addHotspotFromEvent(event) {
  if (suppressNextImageClick) {
    suppressNextImageClick = false;
    return;
  }
  if (!state.imageDataUrl || state.mode !== "edit" || event.target.closest(".hotspot-marker")) return;

  const rect = els.imageWrap.getBoundingClientRect();
  const x = clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100);
  const y = clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100);
  const hotspot = normalizeHotspot(
    {
      title: `Hotspot ${state.hotspots.length + 1}`,
      description: "",
      type: "info",
      step: state.hotspots.length + 1,
      x,
      y,
    },
    state.hotspots.length,
  );

  state.hotspots.push(hotspot);
  state.selectedId = hotspot.id;
  save();
  render();
}

function updateSelected(patch) {
  const hotspot = getSelectedHotspot();
  if (!hotspot) return;
  if (patch.type && !patch.markerColor) {
    patch.markerColor = getDefaultMarkerColor(patch.type);
  }
  Object.assign(hotspot, patch);
  save();
  render();
}

function deleteSelected() {
  if (!state.selectedId) return;
  const index = state.hotspots.findIndex((hotspot) => hotspot.id === state.selectedId);
  if (index === -1) return;
  state.hotspots.splice(index, 1);
  state.selectedId = state.hotspots[Math.min(index, state.hotspots.length - 1)]?.id || null;
  save();
  render();
}

function clearGuide() {
  if (!state.imageDataUrl && state.hotspots.length === 0) return;
  const confirmed = window.confirm("Clear the current image and all hotspots?");
  if (!confirmed) return;
  state.imageDataUrl = "";
  state.guideTitle = "Untitled guide";
  state.imageName = "";
  state.hotspots = [];
  state.selectedId = null;
  resetView();
  save();
  render();
  showToast("Guide cleared.");
}

function readImage(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    state.imageDataUrl = String(reader.result || "");
    state.imageName = file.name;
    if (!state.guideTitle || state.guideTitle === "Untitled guide") {
      state.guideTitle = file.name.replace(/\.[a-z0-9]+$/i, "") || "Untitled guide";
    }
    state.hotspots = [];
    state.selectedId = null;
    resetView();
    save();
    render();
    showToast("Image uploaded. Click the image to add hotspots.");
  };
  reader.readAsDataURL(file);
}

function loadSampleGuide() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="720" viewBox="0 0 1200 720">
    <rect width="1200" height="720" fill="#f8faf9"/>
    <rect x="56" y="48" width="1088" height="92" rx="14" fill="#116a63"/>
    <text x="92" y="106" font-size="34" font-family="Arial, sans-serif" font-weight="700" fill="#ffffff">Product Dashboard</text>
    <rect x="56" y="174" width="286" height="438" rx="12" fill="#ffffff" stroke="#d8dedb" stroke-width="2"/>
    <rect x="374" y="174" width="770" height="438" rx="12" fill="#ffffff" stroke="#d8dedb" stroke-width="2"/>
    <rect x="88" y="220" width="170" height="22" rx="8" fill="#17211e" opacity=".86"/>
    <rect x="88" y="272" width="218" height="18" rx="7" fill="#66736f" opacity=".34"/>
    <rect x="88" y="318" width="194" height="18" rx="7" fill="#66736f" opacity=".26"/>
    <rect x="88" y="364" width="230" height="18" rx="7" fill="#66736f" opacity=".26"/>
    <rect x="420" y="224" width="310" height="130" rx="12" fill="#dff2ef"/>
    <rect x="768" y="224" width="310" height="130" rx="12" fill="#fff7ed"/>
    <rect x="420" y="398" width="658" height="34" rx="8" fill="#e8eeeb"/>
    <rect x="420" y="462" width="586" height="34" rx="8" fill="#e8eeeb"/>
    <rect x="420" y="526" width="462" height="34" rx="8" fill="#e8eeeb"/>
    <circle cx="1098" cy="94" r="20" fill="#b45309"/>
  </svg>`;

  state.imageDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  state.guideTitle = "Sample Product Dashboard Tour";
  state.imageName = "sample-dashboard.svg";
  state.hotspots = [
    normalizeHotspot({
      id: "sample-1",
      title: "Open navigation",
      description: "Start with the left navigation. This is where teams usually find settings, users, and permission tools.",
      type: "step",
      step: 1,
      markerLabel: "1",
      markerColor: "#6d28d9",
      markerSize: 38,
      x: 18,
      y: 35,
    }),
    normalizeHotspot({
      id: "sample-2",
      title: "Review warnings",
      description: "Warnings are highlighted in amber. Check this area before changing account-level settings.",
      type: "warning",
      step: 2,
      markerLabel: "!",
      markerColor: "#b45309",
      markerSize: 40,
      x: 91.5,
      y: 13,
    }),
    normalizeHotspot({
      id: "sample-3",
      title: "Open help article",
      description: "Use link hotspots when the viewer should jump to a policy, help center article, or support ticket.",
      type: "link",
      url: "https://example.com/help",
      step: 3,
      markerLabel: "Go",
      markerColor: "#be123c",
      markerSize: 36,
      x: 63,
      y: 34,
    }),
  ];
  state.selectedId = state.hotspots[0].id;
  state.mode = "edit";
  resetView();
  save();
  render();
  showToast("Sample guide loaded.");
}

function importJson(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || "{}"));
      if (!data.imageDataUrl || !Array.isArray(data.hotspots)) {
        throw new Error("Invalid guide file");
      }

      state.imageDataUrl = data.imageDataUrl;
      state.guideTitle = data.guideTitle || data.title || data.imageName || file.name.replace(/\.json$/i, "") || "Untitled guide";
      state.imageName = data.imageName || file.name.replace(/\.json$/i, "");
      state.hotspots = data.hotspots.map(normalizeHotspot);
      state.selectedId = state.hotspots[0]?.id || null;
      state.mode = "edit";
      resetView();
      save();
      render();
      showToast("Guide imported.");
    } catch {
      showToast("This JSON file is not a valid Navgator guide.");
    }
  };
  reader.readAsText(file);
}

function exportJson() {
  if (!state.imageDataUrl) {
    showToast("Upload an image before exporting.");
    return;
  }

  const guide = {
    version: 1,
    guideTitle: state.guideTitle,
    exportedAt: new Date().toISOString(),
    imageName: state.imageName,
    imageDataUrl: state.imageDataUrl,
    hotspots: getSortedHotspots(),
  };

  downloadFile(
    `${makeSafeFilename(state.guideTitle || "navgator-guide")}.json`,
    JSON.stringify(guide, null, 2),
    "application/json",
  );
  showToast("JSON exported.");
}

function exportHtml() {
  if (!state.imageDataUrl) {
    showToast("Upload an image before exporting.");
    return;
  }

  const guide = {
    version: 1,
    title: state.guideTitle || "Untitled guide",
    imageName: state.imageName,
    imageDataUrl: state.imageDataUrl,
    hotspots: getSortedHotspots(),
  };

  downloadFile(
    `${makeSafeFilename(state.guideTitle || "navgator-guide")}.html`,
    buildStandaloneHtml(guide),
    "text/html",
  );
  showToast("Standalone HTML exported.");
}

function makeSafeFilename(name) {
  return name
    .replace(/\.[a-z0-9]+$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "navgator-guide";
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function navigateStep(direction) {
  const sorted = getSortedHotspots();
  if (sorted.length === 0) return;
  const selectedIndex = sorted.findIndex((hotspot) => hotspot.id === state.selectedId);
  const currentIndex = selectedIndex === -1 ? (direction > 0 ? -1 : 0) : selectedIndex;
  const nextIndex = (currentIndex + direction + sorted.length) % sorted.length;
  state.selectedId = sorted[nextIndex].id;
  state.mode = "preview";
  render();
}

function startDrag(event, hotspot) {
  if (state.mode !== "edit") return;
  event.preventDefault();
  event.stopPropagation();
  state.selectedId = hotspot.id;
  dragging = hotspot.id;
  event.currentTarget.setPointerCapture(event.pointerId);
  render();
}

function moveDrag(event) {
  if (!dragging || state.mode !== "edit") return;
  const hotspot = state.hotspots.find((item) => item.id === dragging);
  if (!hotspot) return;
  const rect = els.imageWrap.getBoundingClientRect();
  hotspot.x = clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100);
  hotspot.y = clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100);
  save();
  renderHotspots();
  fillForm();
}

function endDrag() {
  if (!dragging) return;
  dragging = null;
  save();
}

function startCanvasPan(event) {
  if (!state.imageDataUrl || event.target.closest(".hotspot-marker")) return;
  const shouldPan = state.mode === "preview" || isSpacePressed || event.button === 1;
  if (!shouldPan) return;

  event.preventDefault();
  pan.active = true;
  pan.pointerId = event.pointerId;
  pan.startX = event.clientX;
  pan.startY = event.clientY;
  pan.originX = viewport.x;
  pan.originY = viewport.y;
  pan.moved = false;
  els.stage.classList.add("is-panning");
  els.stage.setPointerCapture(event.pointerId);
}

function moveCanvasPan(event) {
  if (!pan.active || event.pointerId !== pan.pointerId) return;
  const dx = event.clientX - pan.startX;
  const dy = event.clientY - pan.startY;
  if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
    pan.moved = true;
  }
  viewport.x = pan.originX + dx;
  viewport.y = pan.originY + dy;
  applyViewportTransform();
}

function endCanvasPan(event) {
  if (!pan.active || event.pointerId !== pan.pointerId) return;
  if (pan.moved) {
    suppressNextImageClick = true;
    window.setTimeout(() => {
      suppressNextImageClick = false;
    }, 0);
  }
  pan.active = false;
  pan.pointerId = null;
  els.stage.classList.remove("is-panning");
  if (els.stage.hasPointerCapture(event.pointerId)) {
    els.stage.releasePointerCapture(event.pointerId);
  }
}

function resizeImageToStage() {
  if (!state.imageDataUrl || !els.guideImage.naturalWidth || !els.guideImage.naturalHeight) {
    els.imageWrap.style.width = "";
    els.imageWrap.style.height = "";
    return;
  }

  const stageRect = els.stage.getBoundingClientRect();
  const maxWidth = Math.max(260, stageRect.width - 32);
  const maxHeight = Math.max(260, stageRect.height - 32);
  const scale = Math.min(
    maxWidth / els.guideImage.naturalWidth,
    maxHeight / els.guideImage.naturalHeight,
  );

  els.imageWrap.style.width = `${Math.round(els.guideImage.naturalWidth * scale)}px`;
  els.imageWrap.style.height = `${Math.round(els.guideImage.naturalHeight * scale)}px`;
  applyViewportTransform();
}

function render() {
  const hasImage = Boolean(state.imageDataUrl);
  els.guideTitleInput.value = state.guideTitle;
  els.stage.classList.toggle("is-empty", !hasImage);
  els.emptyState.hidden = hasImage;
  els.imageWrap.hidden = !hasImage;
  els.guideImage.src = state.imageDataUrl;
  if (hasImage) {
    requestAnimationFrame(resizeImageToStage);
  } else {
    resizeImageToStage();
  }
  applyViewportTransform();

  els.editModeButton.classList.toggle("is-active", state.mode === "edit");
  els.previewModeButton.classList.toggle("is-active", state.mode === "preview");
  els.editModeButton.setAttribute("aria-selected", String(state.mode === "edit"));
  els.previewModeButton.setAttribute("aria-selected", String(state.mode === "preview"));
  els.stage.classList.toggle("is-preview", state.mode === "preview");

  renderHotspots();
  renderList();
  fillForm();
  updatePreviewControls();
}

function renderHotspots() {
  els.hotspotLayer.innerHTML = "";
  const selected = getSelectedHotspot();

  state.hotspots.forEach((hotspot) => {
    const marker = document.createElement("button");
    marker.type = "button";
    marker.className = "hotspot-marker";
    marker.dataset.type = hotspot.type;
    marker.style.left = `${hotspot.x}%`;
    marker.style.top = `${hotspot.y}%`;
    marker.style.setProperty("--marker-color", hotspot.markerColor);
    marker.style.setProperty("--marker-size", `${hotspot.markerSize}px`);
    marker.textContent = getMarkerLabel(hotspot);
    marker.title = hotspot.title;
    marker.classList.toggle("is-selected", hotspot.id === state.selectedId);
    marker.addEventListener("click", (event) => {
      event.stopPropagation();
      selectHotspot(hotspot.id);
    });
    marker.addEventListener("pointerdown", (event) => startDrag(event, hotspot));
    marker.addEventListener("pointermove", moveDrag);
    marker.addEventListener("pointerup", endDrag);
    marker.addEventListener("pointercancel", endDrag);
    els.hotspotLayer.append(marker);
  });

  if (state.mode === "preview" && selected) {
    const popover = createPreviewPopover(selected);
    els.hotspotLayer.append(popover);
    positionPreviewPopover(popover, selected);
    requestAnimationFrame(() => positionPreviewPopover(popover, selected));
  }
}

function createPreviewPopover(hotspot) {
  const popover = document.createElement("div");
  popover.className = "preview-popover is-above";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "popover-close";
  closeButton.setAttribute("aria-label", "Close hotspot info");
  closeButton.title = "Close";
  closeButton.textContent = "x";
  closeButton.addEventListener("pointerdown", (event) => event.stopPropagation());
  closeButton.addEventListener("click", (event) => {
    event.stopPropagation();
    closePreviewPopover();
  });

  const kicker = document.createElement("div");
  kicker.className = "preview-kicker";
  kicker.textContent = `${hotspot.type} / step ${hotspot.step}`;

  const title = document.createElement("h3");
  title.textContent = hotspot.title || "Untitled hotspot";

  const description = document.createElement("p");
  description.textContent = hotspot.description || "No description yet.";

  popover.append(closeButton, kicker, title, description);

  if (hotspot.type === "link" && hotspot.url) {
    const link = document.createElement("a");
    link.href = hotspot.url;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = "Open link";
    popover.append(link);
  }

  return popover;
}

function positionPreviewPopover(popover, hotspot) {
  const layerWidth = els.hotspotLayer.offsetWidth;
  const layerHeight = els.hotspotLayer.offsetHeight;
  const popoverWidth = popover.offsetWidth;
  const popoverHeight = popover.offsetHeight;
  if (!layerWidth || !layerHeight || !popoverWidth || !popoverHeight) return;

  const margin = 12;
  const gap = 16;
  const markerRadius = (Number(hotspot.markerSize) || 34) / 2;
  const targetX = (hotspot.x / 100) * layerWidth;
  const targetY = (hotspot.y / 100) * layerHeight;
  const canFitAbove = targetY - markerRadius - gap - popoverHeight >= margin;
  const placeBelow = !canFitAbove;

  const maxLeft = Math.max(margin, layerWidth - popoverWidth - margin);
  const maxTop = Math.max(margin, layerHeight - popoverHeight - margin);
  const left = clamp(targetX - popoverWidth / 2, margin, maxLeft);
  const preferredTop = placeBelow
    ? targetY + markerRadius + gap
    : targetY - markerRadius - gap - popoverHeight;
  const top = clamp(preferredTop, margin, maxTop);
  const arrowLeft = clamp(targetX - left, 18, popoverWidth - 18);

  popover.classList.toggle("is-below", placeBelow);
  popover.classList.toggle("is-above", !placeBelow);
  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
  popover.style.setProperty("--arrow-left", `${Math.round(arrowLeft)}px`);
}

function renderList() {
  const sorted = getSortedHotspots();
  els.hotspotList.innerHTML = "";

  if (sorted.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = "No hotspots yet.";
    els.hotspotList.append(empty);
    return;
  }

  sorted.forEach((hotspot) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "list-item";
    item.dataset.type = hotspot.type;
    item.classList.toggle("is-selected", hotspot.id === state.selectedId);
    item.addEventListener("click", () => selectHotspot(hotspot.id));

    const number = document.createElement("span");
    number.className = "list-number";
    number.style.setProperty("--marker-color", hotspot.markerColor);
    number.textContent = getMarkerLabel(hotspot);

    const content = document.createElement("span");
    content.className = "list-content";
    const title = document.createElement("span");
    title.className = "list-title";
    title.textContent = hotspot.title || "Untitled hotspot";
    const meta = document.createElement("span");
    meta.className = "list-meta";
    meta.textContent = `${hotspot.type} at ${hotspot.x.toFixed(1)}%, ${hotspot.y.toFixed(1)}%`;
    content.append(title, meta);

    item.append(number, content);
    els.hotspotList.append(item);
  });
}

function fillForm() {
  const hotspot = getSelectedHotspot();
  const disabled = !hotspot;
  const fields = [
    els.titleInput,
    els.descriptionInput,
    els.typeInput,
    els.stepInput,
    els.urlInput,
    els.markerLabelInput,
    els.markerColorInput,
    els.markerSizeInput,
    els.xInput,
    els.yInput,
    els.deleteButton,
  ];

  fields.forEach((field) => {
    field.disabled = disabled;
  });

  if (!hotspot) {
    els.selectionHint.textContent = "Select a marker or click the image to add one.";
    els.titleInput.value = "";
    els.descriptionInput.value = "";
    els.typeInput.value = "info";
    els.stepInput.value = "";
    els.urlInput.value = "";
    els.markerLabelInput.value = "";
    els.markerColorInput.value = "#2563eb";
    els.markerSizeInput.value = "34";
    updateColorSwatches("");
    els.xInput.value = "";
    els.yInput.value = "";
    return;
  }

  els.selectionHint.textContent = `Editing step ${hotspot.step}. Positions are stored as percentages.`;
  els.titleInput.value = hotspot.title;
  els.descriptionInput.value = hotspot.description;
  els.typeInput.value = hotspot.type;
  els.stepInput.value = hotspot.step;
  els.urlInput.value = hotspot.url;
  els.markerLabelInput.value = hotspot.markerLabel;
  els.markerColorInput.value = hotspot.markerColor;
  els.markerSizeInput.value = hotspot.markerSize;
  els.xInput.value = hotspot.x.toFixed(1);
  els.yInput.value = hotspot.y.toFixed(1);
  updateColorSwatches(hotspot.markerColor);
}

function updatePreviewControls() {
  const sorted = getSortedHotspots();
  const index = sorted.findIndex((hotspot) => hotspot.id === state.selectedId);
  els.stepCounter.textContent = sorted.length && index !== -1 ? `${index + 1} / ${sorted.length}` : `0 / ${sorted.length}`;
  els.prevButton.disabled = sorted.length === 0;
  els.nextButton.disabled = sorted.length === 0;
}

function buildStandaloneHtml(guide) {
  const payload = JSON.stringify(guide).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(guide.title)}</title>
<style>
:root{--bg:#f5f3ee;--surface:#fff;--ink:#17211e;--muted:#66736f;--line:#d8dedb;--primary:#116a63;--blue:#2563eb;--shadow:0 20px 60px rgba(23,33,30,.16)}
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:var(--bg);color:var(--ink);font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.viewer{display:grid;grid-template-rows:auto 1fr;min-height:100vh}.bar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 20px;border-bottom:1px solid var(--line);background:rgba(255,255,255,.9);backdrop-filter:blur(18px)}h1{margin:0;font-size:18px}.bar p{margin:4px 0 0;color:var(--muted);font-size:13px}.nav{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px}.nav-group{display:flex;align-items:center;gap:8px}.nav button{display:grid;min-width:38px;height:38px;place-items:center;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--ink);cursor:pointer;font:inherit;font-weight:900}.nav button:hover{background:#f8faf9}.zoom-value{min-width:58px;padding:0 10px;color:var(--muted);font-size:12px}.counter{min-width:62px;color:var(--muted);font-size:13px;font-weight:800;text-align:center}.stage{display:grid;place-items:center;overflow:hidden;min-height:calc(100vh - 71px);padding:20px;touch-action:none;cursor:grab}.stage.is-panning{cursor:grabbing}.image-wrap{position:relative;max-width:100%;max-height:100%;transform-origin:0 0;will-change:transform}.image-wrap img{display:block;width:100%;height:100%;object-fit:contain;user-select:none;-webkit-user-drag:none}.layer{position:absolute;inset:0}.marker{position:absolute;display:grid;width:var(--marker-size,34px);height:var(--marker-size,34px);place-items:center;border:2px solid #fff;border-radius:999px;background:var(--marker-color,var(--blue));color:#fff;cursor:pointer;font-size:max(10px,calc(var(--marker-size,34px) * .34));font-weight:900;box-shadow:0 8px 22px rgba(0,0,0,.24);transform:translate(-50%,-50%)}.marker.active{outline:3px solid rgba(17,106,99,.32);scale:1.1}.popover{position:absolute;z-index:5;width:min(320px,calc(100% - 24px));padding:14px 44px 14px 14px;border:1px solid var(--line);border-radius:8px;background:#fff;box-shadow:var(--shadow)}.popover:after{position:absolute;left:var(--arrow-left,50%);width:14px;height:14px;background:#fff;content:"";transform:translateX(-50%) rotate(45deg)}.popover.above:after{bottom:-8px;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}.popover.below:after{top:-8px;border-top:1px solid var(--line);border-left:1px solid var(--line)}.close{position:absolute;top:8px;right:8px;display:grid;width:28px;height:28px;place-items:center;border:1px solid var(--line);border-radius:999px;background:#fff;color:var(--muted);cursor:pointer;font:inherit;font-size:13px;font-weight:900;line-height:1}.close:hover{background:#f8faf9;color:var(--ink)}.kicker{margin-bottom:7px;color:var(--primary);font-size:11px;font-weight:900;letter-spacing:.04em;text-transform:uppercase}.popover h2{margin:0 0 7px;font-size:16px}.popover p{margin:0;color:var(--muted);font-size:13px;line-height:1.5;white-space:pre-wrap}.popover a{display:inline-flex;margin-top:10px;color:#0d4f4a;font-weight:800}@media(max-width:640px){.bar{align-items:flex-start;flex-direction:column}.nav{width:100%;justify-content:space-between}.stage{min-height:calc(100vh - 135px);padding:12px}}
</style>
</head>
<body>
<div class="viewer">
  <header class="bar">
    <div>
      <h1>${escapeHtml(guide.title || "Navgator Guide")}</h1>
      <p>Interactive image guide</p>
    </div>
    <div class="nav">
      <div class="nav-group" aria-label="Zoom controls">
        <button id="zoomOut" type="button" title="Zoom out" aria-label="Zoom out">-</button>
        <button id="resetView" class="zoom-value" type="button" title="Reset view">100%</button>
        <button id="zoomIn" type="button" title="Zoom in" aria-label="Zoom in">+</button>
      </div>
      <div class="nav-group" aria-label="Hotspot navigation">
        <button id="prev" type="button" title="Previous hotspot" aria-label="Previous hotspot">&lt;</button>
        <span id="counter" class="counter">0 / 0</span>
        <button id="next" type="button" title="Next hotspot" aria-label="Next hotspot">&gt;</button>
      </div>
    </div>
  </header>
  <main id="stage" class="stage">
    <div id="wrap" class="image-wrap">
      <img id="image" alt="Guide image">
      <div id="layer" class="layer"></div>
    </div>
  </main>
</div>
<script>
const guide=${payload};
const image=document.querySelector("#image");
const layer=document.querySelector("#layer");
const counter=document.querySelector("#counter");
const prev=document.querySelector("#prev");
const next=document.querySelector("#next");
const stage=document.querySelector("#stage");
const wrap=document.querySelector("#wrap");
const zoomOut=document.querySelector("#zoomOut");
const zoomIn=document.querySelector("#zoomIn");
const resetViewButton=document.querySelector("#resetView");
const hotspots=[...(guide.hotspots||[])].sort((a,b)=>(a.step||0)-(b.step||0));
let selected=-1;
const viewport={scale:1,x:0,y:0};
const pan={active:false,pointerId:null,startX:0,startY:0,originX:0,originY:0,moved:false};
image.src=guide.imageDataUrl;
function clamp(value,min,max){return Math.min(max,Math.max(min,value))}
function applyViewportTransform(){
  wrap.style.transform="translate("+viewport.x+"px,"+viewport.y+"px) scale("+viewport.scale+")";
  resetViewButton.textContent=Math.round(viewport.scale*100)+"%";
}
function resetView(){
  viewport.scale=1;
  viewport.x=0;
  viewport.y=0;
  applyViewportTransform();
  render();
}
function zoomAtPoint(clientX,clientY,nextScale){
  const oldScale=viewport.scale;
  const scale=clamp(nextScale,.35,5);
  if(scale===oldScale)return;
  const rect=stage.getBoundingClientRect();
  const pointX=clientX-rect.left;
  const pointY=clientY-rect.top;
  viewport.x=pointX-((pointX-viewport.x)/oldScale)*scale;
  viewport.y=pointY-((pointY-viewport.y)/oldScale)*scale;
  viewport.scale=scale;
  applyViewportTransform();
  render();
}
function zoomFromCenter(multiplier){
  const rect=stage.getBoundingClientRect();
  zoomAtPoint(rect.left+rect.width/2,rect.top+rect.height/2,viewport.scale*multiplier);
}
function resizeImage(){
  if(!image.naturalWidth||!image.naturalHeight)return;
  const rect=stage.getBoundingClientRect();
  const maxWidth=Math.max(260,rect.width-40);
  const maxHeight=Math.max(260,rect.height-40);
  const scale=Math.min(maxWidth/image.naturalWidth,maxHeight/image.naturalHeight);
  wrap.style.width=Math.round(image.naturalWidth*scale)+"px";
  wrap.style.height=Math.round(image.naturalHeight*scale)+"px";
  applyViewportTransform();
}
function positionPopover(popover,hotspot){
  const layerWidth=layer.offsetWidth;
  const layerHeight=layer.offsetHeight;
  const popoverWidth=popover.offsetWidth;
  const popoverHeight=popover.offsetHeight;
  if(!layerWidth||!layerHeight||!popoverWidth||!popoverHeight)return;
  const margin=12;
  const gap=16;
  const markerRadius=(Number(hotspot.markerSize)||34)/2;
  const targetX=(hotspot.x/100)*layerWidth;
  const targetY=(hotspot.y/100)*layerHeight;
  const canFitAbove=targetY-markerRadius-gap-popoverHeight>=margin;
  const placeBelow=!canFitAbove;
  const maxLeft=Math.max(margin,layerWidth-popoverWidth-margin);
  const maxTop=Math.max(margin,layerHeight-popoverHeight-margin);
  const left=clamp(targetX-popoverWidth/2,margin,maxLeft);
  const preferredTop=placeBelow?targetY+markerRadius+gap:targetY-markerRadius-gap-popoverHeight;
  const top=clamp(preferredTop,margin,maxTop);
  const arrowLeft=clamp(targetX-left,18,popoverWidth-18);
  popover.classList.toggle("below",placeBelow);
  popover.classList.toggle("above",!placeBelow);
  popover.style.left=Math.round(left)+"px";
  popover.style.top=Math.round(top)+"px";
  popover.style.setProperty("--arrow-left",Math.round(arrowLeft)+"px");
}
function startPan(event){
  if(event.target.closest(".marker,.popover"))return;
  event.preventDefault();
  pan.active=true;
  pan.pointerId=event.pointerId;
  pan.startX=event.clientX;
  pan.startY=event.clientY;
  pan.originX=viewport.x;
  pan.originY=viewport.y;
  pan.moved=false;
  stage.classList.add("is-panning");
  stage.setPointerCapture(event.pointerId);
}
function movePan(event){
  if(!pan.active||event.pointerId!==pan.pointerId)return;
  const dx=event.clientX-pan.startX;
  const dy=event.clientY-pan.startY;
  if(Math.abs(dx)>2||Math.abs(dy)>2)pan.moved=true;
  viewport.x=pan.originX+dx;
  viewport.y=pan.originY+dy;
  applyViewportTransform();
}
function endPan(event){
  if(!pan.active||event.pointerId!==pan.pointerId)return;
  pan.active=false;
  pan.pointerId=null;
  stage.classList.remove("is-panning");
  if(stage.hasPointerCapture(event.pointerId))stage.releasePointerCapture(event.pointerId);
}
function render(){
  resizeImage();
  layer.innerHTML="";
  hotspots.forEach((hotspot,index)=>{
    const marker=document.createElement("button");
    marker.type="button";
    marker.className="marker"+(index===selected?" active":"");
    marker.dataset.type=hotspot.type;
    marker.style.left=hotspot.x+"%";
    marker.style.top=hotspot.y+"%";
    marker.style.setProperty("--marker-color",hotspot.markerColor||"#2563eb");
    marker.style.setProperty("--marker-size",(hotspot.markerSize||34)+"px");
    marker.textContent=String(hotspot.markerLabel??hotspot.step??index+1).slice(0,4);
    marker.title=hotspot.title || "Hotspot";
    marker.addEventListener("click",()=>{selected=index;render()});
    layer.append(marker);
  });
  if(hotspots[selected]){
    const hotspot=hotspots[selected];
    const popover=document.createElement("div");
    popover.className="popover above";
    const link=hotspot.type==="link"&&hotspot.url?'<a href="'+escapeAttribute(hotspot.url)+'" target="_blank" rel="noreferrer">Open link</a>':"";
    popover.innerHTML='<button class="close" type="button" aria-label="Close hotspot info" title="Close">x</button><div class="kicker">'+escapeHtml(hotspot.type||"info")+' / step '+escapeHtml(String(hotspot.step||selected+1))+'</div><h2>'+escapeHtml(hotspot.title||"Untitled hotspot")+'</h2><p>'+escapeHtml(hotspot.description||"No description yet.")+'</p>'+link;
    popover.querySelector(".close").addEventListener("pointerdown",(event)=>event.stopPropagation());
    popover.querySelector(".close").addEventListener("click",(event)=>{event.stopPropagation();selected=-1;render()});
    layer.append(popover);
    positionPopover(popover,hotspot);
    requestAnimationFrame(()=>positionPopover(popover,hotspot));
  }
  counter.textContent=hotspots.length&&selected!==-1?(selected+1)+" / "+hotspots.length:"0 / "+hotspots.length;
  prev.disabled=hotspots.length===0;
  next.disabled=hotspots.length===0;
}
function move(delta){if(!hotspots.length)return;selected=selected===-1?(delta>0?0:hotspots.length-1):(selected+delta+hotspots.length)%hotspots.length;render()}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,(char)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[char]))}
function escapeAttribute(value){return escapeHtml(value).replace(/"/g,"&quot;")}
prev.addEventListener("click",()=>move(-1));
next.addEventListener("click",()=>move(1));
zoomOut.addEventListener("click",()=>zoomFromCenter(.82));
zoomIn.addEventListener("click",()=>zoomFromCenter(1.22));
resetViewButton.addEventListener("click",resetView);
stage.addEventListener("wheel",(event)=>{event.preventDefault();zoomAtPoint(event.clientX,event.clientY,viewport.scale*Math.exp(-event.deltaY*.001))},{passive:false});
stage.addEventListener("pointerdown",startPan);
stage.addEventListener("pointermove",movePan);
stage.addEventListener("pointerup",endPan);
stage.addEventListener("pointercancel",endPan);
window.addEventListener("keydown",(event)=>{if(event.key==="Escape"&&selected!==-1){selected=-1;render();return}if(event.key==="ArrowLeft")move(-1);if(event.key==="ArrowRight")move(1)});
image.addEventListener("load",()=>{resizeImage();render()});
window.addEventListener("resize",()=>{resizeImage();render()});
render();
</script>
</body>
</html>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => (
    {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    }[char]
  ));
}

els.imageInput.addEventListener("change", (event) => readImage(event.target.files[0]));
els.emptyImageInput.addEventListener("change", (event) => readImage(event.target.files[0]));
els.guideImage.addEventListener("load", resizeImageToStage);
els.sampleButton.addEventListener("click", loadSampleGuide);
els.guideTitleInput.addEventListener("input", () => {
  state.guideTitle = els.guideTitleInput.value || "Untitled guide";
  save();
});
els.importJsonButton.addEventListener("click", () => els.jsonInput.click());
els.jsonInput.addEventListener("change", (event) => importJson(event.target.files[0]));
els.exportJsonButton.addEventListener("click", exportJson);
els.exportHtmlButton.addEventListener("click", exportHtml);
els.hotspotForm.addEventListener("submit", (event) => event.preventDefault());
els.editModeButton.addEventListener("click", () => setMode("edit"));
els.previewModeButton.addEventListener("click", () => setMode("preview"));
els.zoomOutButton.addEventListener("click", () => zoomFromCenter(0.82));
els.zoomInButton.addEventListener("click", () => zoomFromCenter(1.22));
els.resetViewButton.addEventListener("click", resetView);
els.prevButton.addEventListener("click", () => navigateStep(-1));
els.nextButton.addEventListener("click", () => navigateStep(1));
els.clearButton.addEventListener("click", clearGuide);
els.deleteButton.addEventListener("click", deleteSelected);
els.imageWrap.addEventListener("click", addHotspotFromEvent);
els.stage.addEventListener("wheel", (event) => {
  if (!state.imageDataUrl) return;
  event.preventDefault();
  const multiplier = Math.exp(-event.deltaY * 0.001);
  zoomAtPoint(event.clientX, event.clientY, viewport.scale * multiplier);
}, { passive: false });
els.stage.addEventListener("pointerdown", startCanvasPan);
els.stage.addEventListener("pointermove", moveCanvasPan);
els.stage.addEventListener("pointerup", endCanvasPan);
els.stage.addEventListener("pointercancel", endCanvasPan);

els.titleInput.addEventListener("input", () => updateSelected({ title: els.titleInput.value }));
els.descriptionInput.addEventListener("input", () => updateSelected({ description: els.descriptionInput.value }));
els.typeInput.addEventListener("change", () => updateSelected({ type: els.typeInput.value }));
els.stepInput.addEventListener("input", () => updateSelected({ step: Math.max(1, Number.parseInt(els.stepInput.value, 10) || 1) }));
els.urlInput.addEventListener("input", () => updateSelected({ url: els.urlInput.value }));
els.markerLabelInput.addEventListener("input", () => updateSelected({ markerLabel: els.markerLabelInput.value.slice(0, 4) }));
els.markerColorInput.addEventListener("input", () => updateSelected({ markerColor: normalizeColor(els.markerColorInput.value, "#2563eb") }));
els.markerSizeInput.addEventListener("input", () => updateSelected({ markerSize: clamp(Number(els.markerSizeInput.value) || 34, 24, 56) }));
els.xInput.addEventListener("input", () => updateSelected({ x: clamp(Number(els.xInput.value) || 0, 0, 100) }));
els.yInput.addEventListener("input", () => updateSelected({ y: clamp(Number(els.yInput.value) || 0, 0, 100) }));

document.querySelectorAll(".color-swatch").forEach((button) => {
  button.addEventListener("click", () => {
    updateSelected({ markerColor: button.dataset.color });
  });
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.mode === "preview" && state.selectedId) {
    event.preventDefault();
    closePreviewPopover();
    return;
  }
  if (event.target.matches("input, textarea, select")) return;
  if (event.code === "Space") {
    event.preventDefault();
    isSpacePressed = true;
    applyViewportTransform();
    return;
  }
  if (event.key === "ArrowLeft") navigateStep(-1);
  if (event.key === "ArrowRight") navigateStep(1);
  if (event.key === "Delete" || event.key === "Backspace") deleteSelected();
});
window.addEventListener("keyup", (event) => {
  if (event.code !== "Space") return;
  isSpacePressed = false;
  applyViewportTransform();
});
window.addEventListener("resize", resizeImageToStage);

load();
render();

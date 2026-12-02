const track = document.getElementById("project-cards");
const controls = document.querySelector(".work-controls");
const markers = document.querySelector(".project-markers");
const status = document.getElementById("project-status");
const cards = Array.from(track.children);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let pending = null;
let lastSettled = 0;
let frame = 0;
let settlingTimer;
let restoreVersion = 0;
let markerTrip = false;
const queuedDirections = [];

if (!CSS.supports("order: sibling-count()")) {
  track.style.setProperty("--children-count", cards.length);
}

const markerButtons = cards.map((card, index) => {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute(
    "aria-label",
    `Show ${card.querySelector("h3").textContent}`,
  );
  button.setAttribute("aria-controls", track.id);
  button.addEventListener("click", () => goTo(index, true));
  markers.append(button);
  return button;
});

function centerOffset(card) {
  const bounds = card.getBoundingClientRect();
  const viewport = track.getBoundingClientRect();
  return bounds.left + bounds.width / 2 - viewport.left - viewport.width / 2;
}

function nearestIndex() {
  const distances = cards.map((card) => Math.abs(centerOffset(card)));
  return distances.indexOf(Math.min(...distances));
}

function updateMarker(index) {
  markerButtons.forEach((button, position) => {
    if (position === index) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  });
}

// Reorder only the end cards and compensate before the browser paints.
function park(index, currentValue = index, lockOverflow = true) {
  const version = ++restoreVersion;
  const before = centerOffset(cards[index]);
  track.style.scrollSnapType = "none";
  track.style.overflowX = lockOverflow ? "hidden" : "auto";
  track.style.setProperty("--current", currentValue);
  const difference = centerOffset(cards[index]) - before;
  track.scrollBy({ left: difference, behavior: "instant" });
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (version !== restoreVersion) return;
      track.style.scrollSnapType = "";
      track.style.overflowX = "";
    }),
  );
}

function goTo(index, direct = false) {
  const current = nearestIndex();
  if (direct && index === current && pending === null) return;
  if (direct) {
    queuedDirections.length = 0;
    park(current, "initial", false);
    markerTrip = true;
  }
  pending = index;
  updateMarker(index);
  const distance = centerOffset(cards[index]);
  track.scrollBy({
    left: distance,
    behavior: reducedMotion.matches ? "instant" : "smooth",
  });
  if (Math.abs(distance) < 1) settle();
}

function move(direction) {
  if (pending !== null) {
    queuedDirections.push(direction);
    return;
  }
  const current = nearestIndex();
  const index = (current + direction + cards.length) % cards.length;
  goTo(index);
}

function settle() {
  // An earlier scrollend can arrive after a new navigation request.
  if (pending !== null && Math.abs(centerOffset(cards[pending])) > 2) return;
  const index = nearestIndex();
  pending = null;
  updateMarker(index);
  park(index, index, !markerTrip && queuedDirections.length === 0);
  markerTrip = false;
  if (index !== lastSettled) {
    status.textContent = `Project ${index + 1} of ${cards.length}: ${cards[index].querySelector("h3").textContent}`;
    lastSettled = index;
  }
  if (queuedDirections.length) move(queuedDirections.shift());
}

controls.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-scroll]");
  if (button) move(Number(button.dataset.scroll));
});
track.addEventListener("keydown", (event) => {
  if (
    event.target !== track ||
    !["ArrowLeft", "ArrowRight"].includes(event.key)
  )
    return;
  event.preventDefault();
  move(event.key === "ArrowLeft" ? -1 : 1);
});

function cancelPending() {
  pending = null;
  queuedDirections.length = 0;
  markerTrip = false;
}
track.addEventListener("pointerdown", cancelPending);
track.addEventListener("wheel", cancelPending, { passive: true });
track.addEventListener("focusin", (event) => {
  const index = cards.indexOf(event.target.closest(".card"));
  if (index >= 0) goTo(index, true);
});

const nativeScrollEnd = "onscrollend" in track;
track.addEventListener(
  "scroll",
  () => {
    if (pending === null && !frame) {
      frame = requestAnimationFrame(() => {
        updateMarker(nearestIndex());
        frame = 0;
      });
    }
    if (!nativeScrollEnd) {
      clearTimeout(settlingTimer);
      settlingTimer = setTimeout(settle, 160);
    }
  },
  { passive: true },
);
if (nativeScrollEnd) track.addEventListener("scrollend", settle);

let previousWidth = 0;
function resize() {
  const width = track.clientWidth;
  if (width === previousWidth) return;
  const current = previousWidth ? nearestIndex() : 0;
  previousWidth = width;
  cancelPending();
  const visible = Number(
    getComputedStyle(track).getPropertyValue("--visible-projects"),
  );
  const cardWidth =
    visible === 1 ? width * 0.88 : (width - 20 * (visible - 1)) / visible;
  track.style.setProperty("--card-width", `${cardWidth}px`);
  track.style.setProperty("--edge-padding", `${(width - cardWidth) / 2}px`);
  park(current);
  track.scrollBy({ left: centerOffset(cards[current]), behavior: "instant" });
  updateMarker(current);
}
resize();
new ResizeObserver(resize).observe(track);
controls.hidden = false;
markers.hidden = false;

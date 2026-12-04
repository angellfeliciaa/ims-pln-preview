"use strict";

const onboarding = document.getElementById("onboarding");
const onboardingCard = onboarding.querySelector(".tour-card");
const spotlight = onboarding.querySelector(".tour-spotlight");
const tourTitle = document.getElementById("tour-title");
const tourCopy = document.getElementById("tour-copy");
const tourProgress = document.getElementById("tour-progress");
const tourNext = onboarding.querySelector("[data-tour=next]");
const tourBack = onboarding.querySelector("[data-tour=back]");
const tourKey = "pln-ims-onboarding-v1:";
const completedTours = new Set();
const tourLength = 3;
let tourRun = null;

const stepForAction = {
  "plan-edit": 0, "plan-send": 1, "plan-confirm": 0, "audit-start": 1,
  "new-finding": 1, "start-closing": 2, lkpk: 2, finalize: 2,
  "internal-submit": 1, "internal-confirm": 2, "internal-return": 2,
  "corporate-confirm": 2, "deadline-edit": 2, record: 0, followup: 1,
  sufficient: 1, "request-changes": 1, approve: 2, upload: 1,
  "doc-create": 0, "doc-edit": 0, "doc-submit": 1, "doc-review": 2,
  "doc-return": 2, "doc-approve": 2, "doc-publish": 1
};

function alreadyToured(account) {
  if (completedTours.has(account)) return true;
  try { return localStorage.getItem(tourKey + account) === "seen"; } catch { return false; }
}

function clearOnboarding() {
  completedTours.clear();
  try {
    for (const account of Object.keys(accounts)) localStorage.removeItem(tourKey + account);
  } catch {}
}

function selectTourRoute(task) {
  if (!task) return "dashboard";
  if (task.route === "library" && task.status === "action") {
    const asset = visibleDocs().find(item => documentStages[item.stage][1] === role);
    if (asset) {
      selectedDocument = asset.id;
      return "document-record";
    }
  }
  return task.route;
}

function startOnboarding(onlyFirst = false) {
  if (!role || tourRun || (onlyFirst && alreadyToured(role))) return;
  tourRun = { step: 0, task: workItems()[0], origin: screen, document: selectedDocument, finding: focusedFollowUp, focus: document.activeElement, target: null };
  go("dashboard");
  onboarding.showModal();
  showTourStep();
}

function showTourStep() {
  const { step, task } = tourRun;
  const last = step === tourLength - 1;
  const route = last ? selectTourRoute(task) : "dashboard";
  if (screen !== route) go(route, last ? task?.findingId : undefined);

  let target;
  if (step === 0) {
    tourTitle.textContent = `Kenali dasbor ${roles[role]}`;
    tourCopy.textContent = "Lihat berapa pekerjaan yang bisa Anda kerjakan sekarang, sedang menunggu pihak lain, atau sudah selesai.";
    target = page.querySelector(".dash-summary");
  } else if (step === 1) {
    tourTitle.textContent = "Buka pekerjaan dari sini";
    tourCopy.textContent = task
      ? `Lihat status pekerjaan, lalu pilih “${task.label}” untuk masuk ke layarnya.`
      : "Pekerjaan akan muncul di bagian ini saat ada penugasan untuk akun Anda.";
    target = page.querySelector(".task-item .task-end") ?? page.querySelector(".dashboard .panel-head");
  } else {
    const available = role === "admin" ? page.querySelector("[data-action=deadline-edit]") : task?.status === "action" ?
      page.querySelector(".actionbar .primary, .workspace-content .primary, .workspace-content [data-action=upload]") : null;
    const label = available?.textContent.trim();
    const index = available ? stepForAction[available.dataset.action] : undefined;
    tourTitle.textContent = label ? `Gunakan “${label}” saat siap` : "Lihat status di layar pekerjaan";
    tourCopy.textContent = guides[role].steps[index]?.[1] ||
      task?.instruction || guides[role].scope;
    target = available || page.querySelector(".note, .heading .badge, .heading");
  }

  tourRun.target = target;
  tourProgress.textContent = `Langkah ${step + 1} dari ${tourLength}`;
  tourBack.disabled = step === 0;
  tourNext.textContent = last ? "Selesai" : "Lanjut";
  target?.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  positionTour();
  requestAnimationFrame(positionTour);
  tourTitle.focus({ preventScroll: true });
}

function positionTour() {
  if (!tourRun || !onboarding.open) return;
  const width = onboarding.clientWidth;
  const height = onboarding.clientHeight;
  const rect = tourRun.target?.getBoundingClientRect();
  const pad = 6;
  const gap = 14;
  const left = Math.max(6, (rect?.left ?? 0) - pad);
  const top = Math.max(6, (rect?.top ?? 0) - pad);
  const right = Math.min(width - 6, (rect?.right ?? 0) + pad);
  const bottom = Math.min(height - 6, (rect?.bottom ?? 0) + pad);
  const hasTarget = Boolean(rect && right > left && bottom > top);
  spotlight.hidden = !hasTarget;
  onboarding.classList.toggle("tour-without-target", !hasTarget);
  if (hasTarget) {
    Object.assign(spotlight.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
  }

  const cardWidth = onboardingCard.offsetWidth;
  const cardHeight = onboardingCard.offsetHeight;
  const center = hasTarget ? (left + right) / 2 : width / 2;
  const x = Math.min(Math.max(gap, center - cardWidth / 2), width - cardWidth - gap);
  const byTarget = bottom + cardHeight + gap * 2 < height ? bottom + gap :
    top - cardHeight - gap >= gap ? top - cardHeight - gap : height - cardHeight - gap;
  const y = hasTarget ? byTarget : (height - cardHeight) / 2;
  Object.assign(onboardingCard.style, { left: `${Math.max(gap, x)}px`, top: `${Math.max(gap, y)}px` });
}

function finishOnboarding(skipped) {
  if (!tourRun) return;
  const { origin, document: documentId, finding, focus, target } = tourRun;
  tourRun = null;
  completedTours.add(role);
  try { localStorage.setItem(tourKey + role, "seen"); } catch {}
  onboarding.close();
  if (skipped) {
    selectedDocument = documentId;
    if (screen !== origin && canOpen(origin)) go(origin, finding);
    if (focus?.isConnected && workspace.contains(focus)) focus.focus({ preventScroll: true });
    else focusOpenContent();
  } else if (target?.matches("button")) target.focus({ preventScroll: true });
  else page.focus({ preventScroll: true });
}

onboarding.addEventListener("click", event => {
  const signal = event.target.closest("[data-tour]")?.dataset.tour;
  if (!tourRun) return;
  if (signal === "skip") finishOnboarding(true);
  if (signal === "back" && tourRun.step > 0) {
    tourRun.step -= 1;
    showTourStep();
  }
  if (signal === "next") {
    if (tourRun.step === tourLength - 1) finishOnboarding(false);
    else {
      tourRun.step += 1;
      showTourStep();
    }
  }
});
onboarding.addEventListener("cancel", event => {
  event.preventDefault();
  finishOnboarding(true);
});
window.addEventListener("resize", positionTour);
window.addEventListener("scroll", positionTour, true);

"use strict";

const schemes = ["ISO 9001", "ISO 14001", "ISO 45001"];
const sampleQuestions = {
  "ISO 9001": [["9.2", "Apakah program dan bukti pelaksanaan audit tersedia?"], ["7.5", "Apakah informasi terdokumentasi yang digunakan masih berlaku?"]],
  "ISO 14001": [["6.1.2", "Apakah aspek lingkungan kegiatan sudah didata?"], ["8.1", "Apakah pengendalian operasi dapat ditunjukkan?"]],
  "ISO 45001": [["6.1.2", "Apakah identifikasi bahaya dan penilaian risiko tersedia?"], ["8.1", "Apakah pengendalian risiko diterapkan di area kerja?"]]
};
const samplePlanTemplates = {
  unit: { label: "Unit pembangkit", tasks: ["Pembukaan dan tinjauan dokumen", "Pemeriksaan area operasi dan bukti", "Konsolidasi temuan dan closing", "Verifikasi bukti dan penerimaan hasil"] },
  office: { label: "Head Office", tasks: ["Pembukaan dan tinjauan kebijakan IMS", "Tinjauan pemilik proses dan pengendalian", "Penelusuran bukti lintas fungsi", "Konsolidasi temuan dan closing"] },
  support: { label: "Unit pendukung", tasks: ["Pembukaan dan tinjauan layanan pendukung", "Pemeriksaan proses layanan dan bukti", "Konsolidasi temuan dan closing", "Verifikasi bukti dan penerimaan hasil"] }
};
const sampleEquivalence = {
  reference: "EQ-01",
  sources: [["ISO 14001", "8.1"], ["ISO 45001", "8.1"]],
  prompt: "Periksa satu rangkaian bukti pengendalian operasi. Catat penerapan untuk lingkungan dan K3 pada rujukan masing-masing."
};

function createAuditScenario() {
  return {
    phase: "planning",
    draft: { title: "Audit IMS Semester II", unit: "Unit Pembangkit A", date: "2026-12-07", scheme: ["ISO 9001", "ISO 14001"], duration: 3, team: "Aditya Pratama, Faris Pradana", focus: "Operasi, Pemeliharaan, dan Lingkungan" },
    saved: false, planNote: "", letter: "", amsStatus: "", checklist: null, followups: {}, dueHistory: [], approval: "", preparation: {}, lkpkAcceptance: "", lkpkSignature: ""
  };
}

const auditPhase = {
  planning: ["Draf rencana", "MBP HO / Perencana"], planReview: ["Menunggu tinjauan rencana", "Lead Auditor"],
  planCorporate: ["Menunggu persetujuan rencana", "MR Korporat"],
  scheduled: ["Terjadwal", "Lead Auditor"], fieldwork: ["Pelaksanaan audit", "Tim audit"],
  closing: ["Closing audit", "Lead Auditor"], followup: ["Tindak lanjut dan verifikasi", "Auditee, MR Unit, dan Auditor internal"],
  corporate: ["Menunggu pengesahan", "MR Korporat"], closed: ["Audit disahkan", "Selesai"]
};
const auditAccess = {
  program: ["planner", "internal", "auditor", "smt", "admin"],
  "audit-plan": ["planner", "internal", "auditor", "admin", "corporate"],
  assignment: ["planner", "internal", "auditor", "smt", "admin"],
  fieldwork: ["internal", "auditor"],
  "audit-checklist": ["planner", "internal", "auditor", "admin"],
  closing: ["internal"],
  lkpk: ["internal", "auditor", "auditee", "reviewerUnit", "corporate", "smt"],
  "internal-follow": ["auditee", "reviewerUnit", "auditor", "internal"],
  "corporate-review": ["corporate"],
  "audit-deadlines": ["admin"],
  "audit-master": ["admin", "planner"], "sample-admin": ["admin"], "sample-notices": ["auditee", "reviewerUnit", "corporate"]
};
const auditTitles = {
  program: "Program & Rencana Audit", "audit-plan": "Audit Plan", assignment: "Detail & Penugasan",
  fieldwork: "Pelaksanaan Audit", "audit-checklist": "Checklist Audit", closing: "Closing Audit",
  lkpk: "Finalisasi LKPK", "internal-follow": "Tindak Lanjut Internal", "corporate-review": "Pengesahan Audit",
  "audit-deadlines": "Tenggat Temuan", "audit-master": "Master Audit", "sample-admin": "Akses Eksternal", "sample-notices": "Notifikasi Tugas"
};
const treatmentLabels = {
  todo: ["Belum diajukan", "warning"], unit: ["Menunggu persetujuan MR Unit", "warning"],
  unitRevision: ["Perlu perbaikan", "warning"], verification: ["Menunggu verifikasi auditor", ""],
  auditorRevision: ["Perlu perbaikan", "warning"], verified: ["Terverifikasi", "success"]
};
let focusedFollowUp = "";

function canOpenInternal(target) {
  if (!(auditAccess[target] ?? []).includes(role)) return false;
  if (target === "closing") return state.audit.phase === "closing";
  if (target === "lkpk") return state.finalized || (["internal", "reviewerUnit"].includes(role) && state.audit.phase === "closing");
  if (target === "fieldwork") return ["fieldwork", "closing", "followup", "corporate", "closed"].includes(state.audit.phase);
  return true;
}

function auditStatus() {
  const phase = state.audit.phase;
  return badge(auditPhase[phase][0], phase === "closed" ? "success" : "warning");
}

function currentAuditMeta() {
  return `AUD-2026-042 · ${escapeHTML(state.audit.draft.unit)} · Audit internal IMS`;
}

function displayDate(value) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

function actionLink(label, action, id, kind = "primary small") {
  return button(label, action, kind, `data-id="${id}"`);
}

function textField(name, label, value = "", type = "text") {
  return field(name, label, `<input id="${name}" name="${name}" type="${type}" value="${escapeHTML(value)}" maxlength="120" required>`);
}

function localEvidence(name, label, example, previous = "") {
  return `<div class="field evidence-picker">
    <label for="${name}">${label}</label><input id="${name}" name="${name}" type="file" accept=".pdf,application/pdf">
    ${previous ? `<span class="meta">Berkas sebelumnya · ${escapeHTML(previous)}</span>` : ""}
    <label class="check-option"><input type="checkbox" name="${name}-example" value="yes" ${previous ? "" : "checked"}> Gunakan ${escapeHTML(example)}</label></div>`;
}

function evidenceName(data, key, example, previous = "") {
  const picked = data.get(key);
  if (picked?.name) {
    if (!/\.pdf$/i.test(picked.name) || picked.size > 10 * 1024 * 1024) return null;
    return picked.name;
  }
  return data.get(`${key}-example`) ? example : previous;
}

function activeInternalFindings() {
  return state.findings.filter(item => item.category !== "Dibatalkan");
}

function assignedAuditor(finding) {
  return finding.auditor || (finding.id === "018" ? "internal" : "auditor");
}

function exampleFindingDeadline(start, category) {
  const rules = state.samples.deadlineRule;
  if (category === "Observasi" && !rules.includeObservation) return "";
  const date = new Date(`${start}T00:00:00Z`);
  const days = category === "NC Major" ? rules.major : category === "NC Minor" ? rules.minor : rules.observation;
  for (let count = 0; count < days;) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (rules.calendar === "calendar" || (date.getUTCDay() > 0 && date.getUTCDay() < 6)) count++;
  }
  return date.toISOString().slice(0, 10);
}

function bankQuestions(scheme) {
  return [...sampleQuestions[scheme], ...state.samples.questionAdditions.filter(q => q.scheme === scheme).map(q => [q.clause, q.question])];
}

function treatmentFor(id) {
  return state.audit.followups[id] ?? { status: "todo", cause: "", correction: "", action: "", evidence: "", version: 0, note: "", history: [] };
}

function followUpOwner(finding, status) {
  if (["todo", "unitRevision", "auditorRevision"].includes(status)) return "auditee";
  if (status === "unit") return "reviewerUnit";
  if (status === "verification") return assignedAuditor(finding);
  return "";
}

function sampleFollowUpRecipient(finding, status) {
  const sender = { unit: "auditee", unitRevision: "reviewerUnit", verification: "reviewerUnit", auditorRevision: assignedAuditor(finding) }[status];
  return role === sender ? followUpOwner(finding, status) : "";
}

function ownFollowUpTasks() {
  if (state.audit.phase !== "followup" || !canOpen("internal-follow")) return [];
  return activeInternalFindings().flatMap(finding => {
    const follow = treatmentFor(finding.id);
    if (followUpOwner(finding, follow.status) !== role) return [];
    const [phase, tone] = treatmentLabels[follow.status];
    const label = { todo: "Isi tindak lanjut", unitRevision: "Lengkapi pengajuan", auditorRevision: "Lengkapi pengajuan", unit: "Tinjau bukti", verification: "Tinjau untuk verifikasi" }[follow.status];
    const instructions = { todo: "Isi tindakan dan lampirkan bukti.", unitRevision: "Baca catatan MR Unit sebelum mengirim ulang.", auditorRevision: "Baca catatan auditor sebelum mengirim ulang.", unit: "Periksa tindakan dan bukti yang diajukan Auditee.", verification: "Periksa pengajuan yang sudah disetujui MR Unit." };
    return [{ title: escapeHTML(finding.title), meta: `Temuan ${finding.id} · ${currentAuditMeta()}`, route: "internal-follow",
      findingId: finding.id, label, phase, tone, status: "action", instruction: instructions[follow.status] }];
  });
}

function treatmentDetails(finding, follow) {
  if (finding.category === "Observasi") return [
    ["Rencana perbaikan", escapeHTML(follow.action)], ["Bukti pendukung", escapeHTML(follow.evidence)]
  ];
  return [["Analisis penyebab", escapeHTML(follow.cause)], ["Koreksi", escapeHTML(follow.correction)], ["Bukti koreksi", escapeHTML(follow.correctionEvidence || "—")],
    ["Tindakan korektif", escapeHTML(follow.action)], ["Bukti tindakan korektif", escapeHTML(follow.evidence)]];
}

function advanceAudit(phase, message, target) {
  state.audit.phase = phase;
  if (target) screen = target;
  commit(message);
}

function internalTask() {
  if (!Object.values(auditAccess).some(r => r.includes(role))) return null;
  const phase = state.audit.phase;
  const needs = activeInternalFindings().map(f => treatmentFor(f.id).status);
  const mine = {
    planner: phase === "planning", internal: ["planReview", "scheduled", "fieldwork", "closing"].includes(phase) || phase === "followup" && activeInternalFindings().some(f => assignedAuditor(f) === role && treatmentFor(f.id).status === "verification"),
    auditor: phase === "fieldwork" || phase === "followup" && activeInternalFindings().some(f => assignedAuditor(f) === role && treatmentFor(f.id).status === "verification"),
    auditee: phase === "followup" && needs.some(s => ["todo", "unitRevision", "auditorRevision"].includes(s)),
    reviewerUnit: phase === "closing" && !state.audit.lkpkAcceptance || phase === "followup" && needs.includes("unit"), corporate: ["planCorporate", "corporate"].includes(phase), smt: phase === "scheduled" && !state.audit.preparation.notice, admin: false
  }[role];
  const route = {
    planner: ["planning", "planReview", "planCorporate"].includes(phase) ? "audit-plan" : "assignment",
    internal: { planning: "audit-plan", planReview: "audit-plan", planCorporate: "audit-plan", scheduled: "assignment", fieldwork: "fieldwork", closing: "closing", followup: "internal-follow", corporate: "lkpk", closed: "lkpk" }[phase],
    auditor: ["planning", "planReview", "planCorporate", "scheduled"].includes(phase) ? "assignment" : phase === "fieldwork" || phase === "closing" ? "fieldwork" : "internal-follow",
    auditee: "internal-follow", reviewerUnit: phase === "closing" ? "lkpk" : "internal-follow", corporate: phase === "planCorporate" ? "audit-plan" : "corporate-review", smt: "assignment", admin: "audit-deadlines"
  }[role];
  const label = { "audit-plan": "Buka Audit Plan", assignment: "Lihat penugasan", fieldwork: "Buka pelaksanaan audit", closing: "Buka rekap closing", lkpk: phase === "closing" ? "Tinjau hasil closing" : "Lihat hasil LKPK", "internal-follow": "Buka tindak lanjut internal", "corporate-review": "Buka pengesahan", "audit-deadlines": "Lihat tenggat temuan" }[route];
  return { title: escapeHTML(state.audit.draft.title), meta: currentAuditMeta(), route, label, phase: auditPhase[phase][0], tone: phase === "closed" ? "success" : "warning",
    status: phase === "closed" ? "complete" : mine ? "action" : "waiting", instruction: phase === "closed" ? "Rekap audit telah disahkan." : mine ? "Buka audit untuk mengerjakan tahap yang menjadi tanggung jawab Anda." : `Tahap ini ditangani oleh ${auditPhase[phase][1]}.` };
}

function auditProgram() {
  const work = internalTask();
  return `${header("Program Audit Tahunan", "Pantau jadwal dan status audit internal yang berada dalam lingkup Anda.")}
    <div class="stack">${panel("Jadwal audit", `<article class="audit-card"><div><h3>${work.title}</h3><p class="meta">${work.meta} · ${displayDate(state.audit.draft.date)}</p>${auditStatus()}</div>${button(work.label, work.route, "primary")}</article>`)}
    ${panel("Agenda 52 Weeks", annualAgenda(), "Contoh agenda lintas unit dan skema")}</div>`;
}

function annualAgenda() {
  const draft = state.audit.draft;
  const filters = state.samples.agendaFilter ?? { unit: "", type: "", scheme: "" };
  const records = [...annualSchedule, [draft.date, draft.unit, draft.scheme.join(", "), "Audit internal"]]
    .filter(([, unit, scheme, type]) => (!filters.unit || unit === filters.unit) && (!filters.type || type === filters.type) && (!filters.scheme || scheme.includes(filters.scheme)))
    .sort((a, b) => a[0].localeCompare(b[0]));
  return `<div class="table-wrap" tabindex="0" aria-label="Agenda mingguan"><table><thead><tr><th scope="col">Minggu</th><th scope="col">Tanggal</th><th scope="col">Unit</th><th scope="col">Skema</th><th scope="col">Kegiatan</th></tr></thead><tbody>
    ${records.map(([date, unit, scheme, type]) => {
      const thursday = new Date(`${date}T00:00:00Z`);
      thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
      const week = Math.ceil((1 + (thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / 86400000) / 7);
      return `<tr><td>W${String(week).padStart(2, "0")}</td><td>${displayDate(date)}</td><td>${escapeHTML(unit)}</td><td>${escapeHTML(scheme)}</td><td>${type}</td></tr>`;
    }).join("") || '<tr><td colspan="5">Tidak ada kegiatan untuk filter ini.</td></tr>'}</tbody></table></div>
    <div class="panel-body">${button("Filter jadwal", "audit-agenda-filter", "small")}${Object.values(filters).some(Boolean) ? ` <span class="meta">${escapeHTML(Object.values(filters).filter(Boolean).join(" · "))}</span>` : ""}</div>`;
}

function agendaSessions(plan) {
  const schedule = [["09:00", "10:30"], ["10:00", "12:00"], ["10:00", "13:30"], ["09:00", "11:00"]];
  if (plan.sessions) return plan.sessions.map((session, i) => ({ ...session, day: session.day ?? i + 1 }));
  const template = samplePlanTemplates[plan.template] ?? samplePlanTemplates.unit;
  return schedule.slice(0, plan.duration).map(([start, end], index) => ({
    day: index + 1, start, end, task: index + 1 === plan.duration ? `${index === 1 ? template.tasks[index] + ", " : ""}Konsolidasi temuan dan closing` : index === 2 ? "Penelusuran bukti tambahan" : template.tasks[index],
    area: plan.focus, clause: "8.1", auditor: plan.team.split(",")[0].trim()
  }));
}

function agendaMarkup(plan) {
  const editable = screen === "audit-plan" && role === "planner" && state.audit.phase === "planning" && state.audit.saved;
  return `<div class="table-wrap" tabindex="0" aria-label="Gulir agenda"><table aria-label="Agenda rancangan audit"><thead><tr><th scope="col">Hari</th><th scope="col">Waktu</th><th scope="col">Kegiatan / Area</th><th scope="col">Klausul</th><th scope="col">Auditor</th>${editable ? '<th scope="col">Aksi</th>' : ""}</tr></thead><tbody>
    ${agendaSessions(plan).map((session, i) => `<tr><td>Hari ${session.day}</td><td>${escapeHTML(session.start)}–${escapeHTML(session.end)}</td><td>${escapeHTML(session.task)}<br><span class="meta">${escapeHTML(session.area)}</span></td><td>${escapeHTML(session.clause)}</td><td>${escapeHTML(session.auditor)}</td>${editable ? `<td>${actionLink(`Ubah sesi ${i + 1}`, "plan-session", i, "small")}</td>` : ""}</tr>`).join("")}
    </tbody></table></div>${editable ? `<div class="panel-body">${button("Tambah sesi", "plan-session-add", "small")}</div>` : ""}`;
}

function auditPlan() {
  const { phase, draft, saved, planNote } = state.audit;
  const canEdit = role === "planner" && phase === "planning";
  const review = role === "internal" && phase === "planReview" || role === "corporate" && phase === "planCorporate";
  const editButtons = canEdit ? button(saved ? "Ubah rencana" : "Susun rencana", "plan-edit", saved ? "" : "primary") + (saved ? button("Ajukan rencana", "plan-send", "primary") : "") : "";
  const reviewButtons = review ? button("Minta revisi", "plan-return") + button(role === "internal" ? "Teruskan ke MR Korporat" : "Setujui paket perencanaan", "plan-confirm", "primary") : "";
  return `${header("Audit Plan", currentAuditMeta(), auditStatus())}
    <div class="stack">${phase === "planning" && planNote ? note("Catatan tinjauan", escapeHTML(planNote), "warning") : ""}
      ${panel("Cakupan dan penugasan", `<div class="panel-body">${facts([["Unit", escapeHTML(draft.unit)], ["Tanggal mulai", displayDate(draft.date)], ["Skema", draft.scheme.join(", ")], ["Durasi", `${draft.duration} hari`], ["Tim auditor", escapeHTML(draft.team)], ["Area audit", escapeHTML(draft.focus)]], "inline")}</div>`)}
      ${panel("Agenda harian", agendaMarkup(draft), `Template contoh · ${(samplePlanTemplates[draft.template] ?? samplePlanTemplates.unit).label} · ${draft.duration} hari`)}
      ${phase === "planCorporate" ? note("Skenario persetujuan contoh", "MR Korporat meninjau paket perencanaan sebelum pembekalan.") : ""}
    </div>${actions(review ? "Periksa cakupan, jadwal, dan tim sebelum menyetujui." : "Lihat status rencana dan tahapan berikutnya.",
      button("Kembali ke program", "program") + editButtons + reviewButtons)}`;
}

function assignmentView() {
  const { phase, draft, letter, preparation, amsStatus } = state.audit;
  const canStart = role === "internal" && phase === "scheduled";
  const ready = letter && sampleBriefings.every(([key]) => preparation[key]);
  const numbered = canStart ? button(letter ? "Uji ulang respons AMS" : "Ambil nomor surat AMS", "ams-sample", "", "aria-label=\"Simulasikan pengambilan nomor AMS\"") : "";
  const prep = sampleBriefings.map(([key, owner, label]) => `<article class="dash-item"><div><h3>${label}</h3><p class="meta">${owner}</p></div>${preparation[key] ? badge("Selesai", "success") : phase === "scheduled" && role === (key === "notice" ? "smt" : "internal") && (key !== "brief" || letter) ? actionLink("Tandai selesai", "audit-prepare", key, "small") : badge("Menunggu", "warning")}</article>`).join("");
  return `${header("Detail & penugasan audit", currentAuditMeta(), auditStatus())}
    <div class="stack">${panel("Informasi penugasan", `<div class="panel-body">${facts([["Jadwal mulai", displayDate(draft.date)], ["Tim auditor", escapeHTML(draft.team)], ["Durasi", `${draft.duration} hari`], ["Skema", draft.scheme.join(", ")], ["Area audit", escapeHTML(draft.focus)], ["Nomor surat tugas · AMS", escapeHTML(letter || "Menunggu nomor surat")]], "inline")}</div>`)}
    ${phase === "scheduled" && amsStatus ? note("Respons AMS contoh", escapeHTML(amsStatus), letter ? "success" : "warning") : ""}
    ${phase === "scheduled" ? panel("Persiapan audit", prep, "Skenario uji · surat, persiapan unit, dan pembekalan") : ""}
    ${letter ? panel("Surat penugasan contoh", `<div class="panel-body actions">${actionLink("Lihat surat tugas", "audit-letter", "assignment", "small")}${actionLink("Lihat surat pemberitahuan", "audit-letter", "notice", "small")}</div>`, "Dokumen simulasi berdasarkan rencana yang disetujui") : ""}
    ${panel("Agenda penugasan", agendaMarkup(draft))}</div>
    ${actions(canStart && !ready ? "Lengkapi persiapan dan nomor surat contoh untuk memulai audit." : "Agenda dan penugasan tersedia pada audit ini.",
        button("Kembali ke program", "program") + numbered + (canStart && ready ? button("Mulai audit", "audit-start", "primary") :
          phase === "fieldwork" && canOpen("fieldwork") ? button("Buka pelaksanaan audit", "fieldwork", "primary") : ""))}`;
}

function fieldworkView() {
  const { phase } = state.audit;
  const isActive = phase === "fieldwork";
  return `${header("Pelaksanaan audit", currentAuditMeta(), auditStatus())}
    <div class="stack">${panel("Cakupan pelaksanaan", `<div class="panel-body">${facts([["Skema", state.audit.draft.scheme.join(", ")], ["Area audit", escapeHTML(state.audit.draft.focus)], ["Tim auditor", escapeHTML(state.audit.draft.team)]], "inline")}</div>`)}
    ${panel("Temuan tercatat", table(state.findings, false), "Periksa temuan yang akan dibahas saat closing.")}</div>
    ${actions(isActive ? "Catat hasil pemeriksaan selama audit berlangsung." : "Tahap pelaksanaan dapat dimulai setelah rencana disetujui.",
      button("Lihat checklist", "audit-checklist") + (isActive ? button("Catat temuan", "new-finding", role === "internal" ? "" : "primary") : "") +
      (role === "internal" && isActive ? button("Buka closing audit", "start-closing", "primary") : ""))}`;
}

function checklistView() {
  const prepared = state.audit.checklist;
  const content = prepared
    ? state.audit.draft.scheme.map(scheme => panel(scheme, `<div class="panel-body"><ul class="plain-list">
        ${(prepared.items?.[scheme] ?? bankQuestions(scheme)).map(([id, question]) => `<li><strong>${escapeHTML(id)}</strong><span>${escapeHTML(question)}</span></li>`).join("")}</ul></div>`)).join("")
    : note("Checklist belum dibuat", "Saat rencana disetujui, checklist dapat disiapkan dari skema audit yang dipilih.", "warning");
  const combined = prepared?.equivalence;
  const canGenerate = role === "internal" && (state.audit.phase === "scheduled" || state.audit.phase === "fieldwork" && !prepared);
  return `${header("Checklist audit", currentAuditMeta(), badge(prepared ? "Draf tersedia" : "Belum tersedia", prepared ? "success" : "warning"))}
    <div class="stack">${content}${combined ? panel("Pemeriksaan gabungan · EQ-01", `<div class="panel-body"><p>${escapeHTML(combined.prompt)}</p><p>Rujukan: ${escapeHTML(combined.sources.map(source => source.join(" · ")).join(" / "))}</p></div>`, "Pemetaan contoh · kedua skema dipilih") : ""}</div>${actions(prepared ? `Checklist contoh · versi ${prepared.version || 1}` : "Gunakan bank pertanyaan contoh sesuai skema Audit Plan.",
        (state.audit.phase === "fieldwork" && canOpen("fieldwork") ? button("Kembali ke pelaksanaan", "fieldwork") : button("Lihat penugasan", "assignment")) +
        (canGenerate ? button(prepared ? "Perbarui checklist contoh" : "Siapkan checklist", "checklist-generate", "primary") : ""))}`;
}

function internalFollowView() {
  const phase = state.audit.phase;
  if (!state.finalized) return `${header("Tindak lanjut internal", currentAuditMeta(), auditStatus())}${note("Menunggu LKPK terbit", "Tugas temuan muncul setelah Lead Auditor menerbitkan LKPK.")}`;
  const findings = activeInternalFindings();
  const selected = findings.find(item => item.id === focusedFollowUp);
  const cards = (selected ? [selected] : findings).map(f => {
    const follow = treatmentFor(f.id);
    const [label, tone] = treatmentLabels[follow.status];
    const owner = followUpOwner(f, follow.status);
    const canSubmit = role === owner && role === "auditee";
    const canReview = role === owner && ["unit", "verification"].includes(follow.status);
    const recipient = sampleFollowUpRecipient(f, follow.status);
    const returnBy = follow.status === "unitRevision" ? roles.reviewerUnit : roles[assignedAuditor(f)];
    const next = {
      todo: "Auditee menyiapkan tindakan dan bukti.",
      unit: "Terkirim ke MR Unit untuk ditinjau.",
      verification: `Disetujui MR Unit dan diteruskan ke ${accounts[assignedAuditor(f)].name} untuk verifikasi.`,
      unitRevision: `Dikembalikan oleh ${returnBy}. Auditee dapat memperbarui dan mengirim ulang.`,
      auditorRevision: `Dikembalikan oleh ${returnBy}. Auditee dapat memperbarui dan mengirim ulang.`,
      verified: "Auditor telah memverifikasi tindakan dan bukti."
    }[follow.status];
    const rowActions = canSubmit ? actionLink(follow.status === "todo" ? "Isi tindak lanjut" : "Lengkapi pengajuan", "internal-submit", f.id)
      : canReview ? actionLink(role === "reviewerUnit" ? "Setujui tindak lanjut" : "Verifikasi temuan", "internal-confirm", f.id) + actionLink("Minta perbaikan", "internal-return", f.id, "small") : "";
    const content = `<div class="panel-body"><div class="task-caption">${categoryBadge(f.category)}<span class="meta">Tenggat ${escapeHTML(f.due)} · ${escapeHTML(f.pic)} · Auditor ${accounts[assignedAuditor(f)].name}</span></div>
      <p class="follow-next">${next}${follow.version ? ` <span class="meta">Versi ${follow.version}</span>` : ""}</p>
      ${follow.note && ["unitRevision", "auditorRevision"].includes(follow.status) ? `<div class="section-gap">${note("Catatan perbaikan", escapeHTML(follow.note), "warning")}</div>` : ""}
      ${follow.version ? facts(treatmentDetails(f, follow), "inline") : ""}
      ${rowActions || follow.history.length ? `<div class="actions section-gap">${rowActions}${follow.history.length ? actionLink("Riwayat pengajuan", "internal-history", f.id, "quiet small") : ""}</div>` : ""}
      ${recipient ? `<div class="follow-handoff"><span class="meta">Mode uji</span>${actionLink(`Lanjut sebagai ${roles[recipient]}`, "internal-handoff", f.id, "small")}</div>` : ""}</div>`;
    return `<section class="panel"><div class="panel-head"><div><h2 tabindex="-1" data-follow-heading="${f.id}">${escapeHTML(f.title)}</h2><p>Temuan ${f.id} · ${escapeHTML(f.iso)}</p></div>${badge(label, tone)}</div>${content}</section>`;
  });
  const hint = phase === "corporate" ? "Seluruh temuan terverifikasi dan audit menunggu pengesahan MR Korporat." :
    phase === "closed" ? "MR Korporat telah mengesahkan audit." : "Pengajuan baru masuk ke MR Unit, lalu ke Auditor internal untuk verifikasi.";
  return `${header("Tindak lanjut internal", currentAuditMeta(), auditStatus())}<div class="stack">
    ${note(phase === "closed" ? "Audit disahkan" : "Status tindak lanjut", hint, phase === "closed" ? "success" : "")}
    ${cards.join("") || note("Tidak ada temuan aktif", "LKPK tidak memuat temuan yang perlu ditindaklanjuti.")}</div>
    ${actions("", (selected ? button("Lihat semua temuan", "internal-follow") : "") + button("Lihat LKPK", "lkpk"))}`;
}

function corporateView() {
  const ready = state.audit.phase === "corporate";
  const closed = state.audit.phase === "closed";
  const active = activeInternalFindings();
  const done = active.filter(item => treatmentFor(item.id).status === "verified").length;
  return `${header("Pengesahan audit", currentAuditMeta(), auditStatus())}
    <div class="stack">${panel("Ringkasan pengesahan", `<div class="panel-body">${facts([["Temuan aktif", active.length], ["Terverifikasi", `${done} dari ${active.length}`], ["Pengesah", escapeHTML(state.audit.approval || "MR Korporat")]], "inline")}</div>`)}
    ${!ready && !closed ? note("Belum siap disahkan", "Audit masuk ke pengesahan setelah temuan aktif diverifikasi.") : ""}
    ${ready || closed ? panel("Rekap temuan", table(active, false)) : ""}
    ${panel("Antrean pengesahan", [...(ready || closed ? [{ id: "AUD-2026-042", unit: state.audit.draft.unit, count: done, signer: state.audit.approval }] : []), ...state.samples.otherApprovals].map(audit => `<article class="dash-item"><div><h3>${audit.id} · ${escapeHTML(audit.unit)}</h3><p class="meta">${audit.count} temuan terverifikasi</p></div>${badge(audit.signer ? "Disahkan" : "Siap disahkan", audit.signer ? "success" : "warning")}</article>`).join(""), "Skenario uji · pengesahan lebih dari satu audit")}</div>
    ${actions(closed ? "Pengesahan sudah tercatat." : "Tinjau rekap dan LKPK sebelum pengesahan.",
      (state.finalized ? button("Lihat LKPK", "lkpk") : "") + (ready ? button("Sahkan audit", "corporate-confirm", "primary") : "") + (state.samples.otherApprovals.some(a => !a.signer) ? button("Pilih audit untuk disahkan", "corporate-batch") : "") + button("Simulasikan ringkasan", "sample-digest"))}`;
}

function deadlinesView() {
  const rows = activeInternalFindings().map(f => `<article class="dash-item"><div><h3>Temuan ${f.id} · ${escapeHTML(f.title)}</h3><span class="meta">${escapeHTML(f.due)} · ${escapeHTML(f.pic)}</span></div>${state.audit.phase === "closed" ? badge("Audit disahkan", "success") : actionLink("Ubah tenggat", "deadline-edit", f.id, "small")}</article>`);
  const rule = state.samples.deadlineRule;
  return `${header("Tenggat temuan", currentAuditMeta(), button("Simulasikan eskalasi", "sample-reminders", "primary"))}<div class="stack">
    ${panel("Aturan tenggat contoh", `<div class="panel-body">${facts([["Jenis hari", rule.calendar === "workday" ? "Senin–Jumat" : "Kalender"], ["Major", `${rule.major} hari`], ["Minor", `${rule.minor} hari`], ["Observasi", rule.includeObservation ? `${rule.observation} hari` : "Tanpa tenggat"]], "inline")}${button("Atur tenggat contoh", "sample-deadline-rule", "small")}</div>`, "Berlaku pada temuan baru")}
    ${panel("Tenggat aktif", rows.join("") || '<div class="panel-body">Tidak ada temuan aktif.</div>')}
    ${panel("Riwayat perubahan", `<div class="panel-body">${state.audit.dueHistory.length ? `<ul class="plain-list">${state.audit.dueHistory.map(x => `<li>Temuan ${x.id} · ${escapeHTML(x.before)} → ${escapeHTML(x.after)} · ${escapeHTML(x.reason)}</li>`).join("")}</ul>` : "<p>Belum ada perubahan tenggat.</p>"}</div>`)}</div>`;
}

function masterAuditView() {
  return `${header("Bank pertanyaan", "Pertanyaan dipilih otomatis sesuai skema pada Audit Plan.", badge(simulation))}
    <div class="stack">${schemes.map(s => panel(s, `<div class="panel-body"><ul class="plain-list">${bankQuestions(s).map(([clause, question]) => `<li><strong>${escapeHTML(clause)}</strong><span>${escapeHTML(question)}</span></li>`).join("")}</ul></div>`)).join("")}
    ${panel("Pemetaan klausul contoh", `<div class="panel-body"><p>${sampleEquivalence.sources.map(source => source.join(" · ")).join(" / ")}</p><p>${sampleEquivalence.prompt}</p></div>`, "EQ-01 · gabungkan pemeriksaan hanya bila kedua skema dipilih")}</div>
    ${actions("Pertanyaan baru dipakai pada pembangkitan checklist berikutnya.", role === "admin" ? button("Tambah pertanyaan contoh", "checklist-bank-add", "primary") : "")}`;
}

const auditPages = {
  program: auditProgram, "audit-plan": auditPlan, assignment: assignmentView, fieldwork: fieldworkView,
  "audit-checklist": checklistView, "internal-follow": internalFollowView, "corporate-review": corporateView,
  "audit-deadlines": deadlinesView, "audit-master": masterAuditView, "sample-admin": sampleAdmin, "sample-notices": sampleNoticeView
};

function editPlan() {
  const draft = state.audit.draft;
  const checks = `<fieldset class="field"><legend>Skema audit</legend><div class="check-list">${schemes.map(s => `<label class="check-option"><input type="checkbox" name="scheme" value="${s}" ${draft.scheme.includes(s) ? "checked" : ""}> ${s}</label>`).join("")}</div></fieldset>`;
  const duration = field("duration", "Durasi", `<select id="duration" name="duration">${[2, 3, 4].map(n => `<option value="${n}"${draft.duration === n ? " selected" : ""}>${n} hari</option>`).join("")}</select>`);
  const unitTemplate = field("template", "Template agenda contoh", `<select id="template" name="template">${Object.entries(samplePlanTemplates).map(([key, template]) => `<option value="${key}"${(draft.template || "unit") === key ? " selected" : ""}>${template.label}</option>`).join("")}</select>`, "Perubahan template, durasi, atau tim membuat rancangan sesi baru.");
  openDialog("Susun Audit Plan", currentAuditMeta(), textField("title", "Nama audit", draft.title) + textField("unit", "Unit kerja", draft.unit) +
    unitTemplate + `<div class="form-row">${textField("date", "Tanggal mulai", draft.date, "date")}${duration}</div>` + checks + textField("team", "Tim auditor", draft.team) + textField("focus", "Area audit", draft.focus), "Simpan draf", data => {
    const scheme = data.getAll("scheme");
    if (!scheme.length) return dialogError("Pilih minimal satu skema audit.");
    const team = data.get("team").trim();
    const durationValue = Number(data.get("duration"));
    const template = data.get("template");
    state.audit.draft = { title: data.get("title").trim(), unit: data.get("unit").trim(), date: data.get("date"),
      scheme, duration: durationValue, team, template, focus: data.get("focus").trim(),
      sessions: draft.team === team && draft.duration === durationValue && (draft.template || "unit") === template ? draft.sessions : undefined };
    state.audit.saved = true;
    commit("Draf Audit Plan disimpan.");
  });
}

function editAgendaSession(id) {
  const { draft } = state.audit;
  const sessions = agendaSessions(draft);
  const adding = id === undefined;
  const session = adding ? { day: 1, start: "13:00", end: "14:00", task: "", area: draft.focus, clause: "8.1" } : sessions[id];
  if (!session) return;
  const team = draft.team.split(",").map(name => name.trim()).filter(Boolean);
  const days = field("day", "Hari audit", `<select id="day" name="day">${Array.from({ length: draft.duration }, (_, i) => i + 1).map(day => `<option value="${day}"${day === session.day ? " selected" : ""}>Hari ${day}</option>`).join("")}</select>`);
  openDialog(adding ? "Tambah sesi audit" : "Ubah sesi audit", currentAuditMeta(), days +
    `<div class="form-row">${textField("start", "Jam mulai", session.start, "time")}${textField("end", "Jam selesai", session.end, "time")}</div>` +
    textField("task", "Kegiatan", session.task) + textField("area", "Area", session.area) + textField("clause", "Klausul", session.clause) +
    field("auditor", "Auditor", `<select id="auditor" name="auditor">${team.map(name => `<option${name === session.auditor ? " selected" : ""}>${escapeHTML(name)}</option>`).join("")}</select>`), "Simpan sesi", data => {
      const start = data.get("start");
      const end = data.get("end");
      if (start >= end) return dialogError("Jam selesai harus setelah jam mulai.");
      const day = Number(data.get("day"));
      const auditor = data.get("auditor");
      const clash = sessions.find((item, i) => i !== Number(id) && item.day === day && item.auditor === auditor && start < item.end && end > item.start);
      if (clash) return dialogError(`Jadwal bertabrakan dengan sesi ${clash.task} pada hari ${day} (${clash.start}–${clash.end}).`);
      sessions[adding ? sessions.length : id] = { day, start, end, task: data.get("task").trim(), area: data.get("area").trim(), clause: data.get("clause").trim(), auditor };
      draft.sessions = sessions.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
      commit("Sesi diperbarui pada agenda Audit Plan.");
    });
}

function newInternalFinding() {
  const options = state.audit.draft.scheme.map(s => `<option>${s}</option>`).join("");
  openDialog("Catat temuan baru", currentAuditMeta(), field("scheme", "Skema ISO", `<select name="scheme" id="scheme">${options}</select>`) +
    textField("clause", "Klausul / kriteria", "8.1") + chooseCategory("NC Minor", false) + textarea("title", "Uraian temuan") + textField("pic", "PIC auditee", "Tim Operasi"), "Simpan temuan", data => {
    const id = String(Math.max(16, ...state.findings.map(item => Number(item.id))) + 1).padStart(3, "0");
    const category = data.get("category");
    const dueDate = exampleFindingDeadline(state.audit.draft.date, category);
    state.findings.push({ id, iso: `${data.get("scheme")} · ${data.get("clause").trim()}`,
      title: data.get("title").trim(), pic: data.get("pic").trim(), category, auditor: role, dueDate, due: dueDate ? displayDate(dueDate) : "Tanpa tenggat" });
    commit(`Temuan ${id} disimpan.`);
  });
}

function submitTreatment(finding) {
  const f = treatmentFor(finding.id);
  const observation = finding.category === "Observasi";
  const correction = observation ? "" : textarea("cause", "Analisis penyebab", f.cause || "Distribusi dokumen belum tercatat per penerima.") +
    textarea("correction", "Koreksi langsung", f.correction || "Bagikan revisi terbaru ke seluruh penerima.") +
    localEvidence("correctionEvidence", "Bukti koreksi (PDF)", "Bukti-koreksi.pdf", f.correctionEvidence);
  const evidenceExample = observation ? "Bukti-rencana-perbaikan.pdf" : "Bukti-tindakan-korektif.pdf";
  openDialog(f.version ? "Lengkapi tindak lanjut" : "Isi tindak lanjut", `Temuan ${finding.id} · ${escapeHTML(finding.title)}`, correction +
    textarea("action", observation ? "Rencana tindakan perbaikan" : "Tindakan korektif", f.action || "Perbarui daftar distribusi dan periksa penerimaan.") +
    localEvidence("evidence", observation ? "Bukti pendukung (PDF)" : "Bukti tindakan korektif (PDF)", evidenceExample, f.evidence), f.version ? "Kirim ulang" : "Ajukan ke MR Unit", data => {
    const evidence = evidenceName(data, "evidence", evidenceExample, f.evidence);
    const correctionEvidence = observation ? "" : evidenceName(data, "correctionEvidence", "Bukti-koreksi.pdf", f.correctionEvidence);
    if (!evidence || !observation && !correctionEvidence) return dialogError("Lengkapi bukti dengan PDF maksimal 10 MB atau gunakan bukti contoh.");
    const version = f.version + 1;
    const snapshot = { cause: data.get("cause")?.trim() || "", correction: data.get("correction")?.trim() || "", correctionEvidence, action: data.get("action").trim(), evidence };
    state.audit.followups[finding.id] = { ...f, ...snapshot, status: "unit", note: "", version,
      history: [...f.history, { role, version, event: "Pengajuan dikirim", snapshot }] };
    focusedFollowUp = finding.id;
    commit("Pengajuan diteruskan ke MR Unit.");
  });
}

function internalWorkflowAction(action, id) {
  const { phase, draft, preparation } = state.audit;
  const planReview = role === "internal" && phase === "planReview" || role === "corporate" && phase === "planCorporate";
  if (action === "plan-edit" && role === "planner" && phase === "planning") return editPlan();
  if (action === "plan-session" && role === "planner" && phase === "planning" && state.audit.saved) return editAgendaSession(id);
  if (action === "plan-session-add" && role === "planner" && phase === "planning" && state.audit.saved) return editAgendaSession();
  if (action === "audit-agenda-filter" && canOpen("program")) {
    const current = state.samples.agendaFilter ?? {};
    const units = [...new Set([...annualSchedule.map(row => row[1]), draft.unit])];
    const options = (key, label, labels) => field(key, label, `<select id="${key}" name="${key}"><option value="">Semua</option>${labels.map(value => `<option${current[key] === value ? " selected" : ""}>${escapeHTML(value)}</option>`).join("")}</select>`);
    return openDialog("Filter agenda mingguan", simulation, options("unit", "Unit", units) + options("type", "Jenis audit", ["Audit internal", "Audit eksternal"]) + options("scheme", "Skema", schemes), "Terapkan filter", data => {
      state.samples.agendaFilter = Object.fromEntries(data);
      commit();
    });
  }
  if (action === "plan-send" && role === "planner" && phase === "planning" && state.audit.saved)
    return advanceAudit("planReview", "Rencana diajukan ke Lead Auditor.");
  if (action === "plan-return" && planReview)
    return openDialog("Minta revisi Audit Plan", "Catatan akan tampil bagi perencana.", textarea("note", "Catatan revisi"), "Kirim catatan", data => {
      state.audit.planNote = data.get("note").trim();
      advanceAudit("planning", "Rencana dikembalikan ke perencana.");
    });
  if (action === "plan-confirm" && planReview) {
    if (role === "internal") return advanceAudit("planCorporate", "Paket perencanaan diteruskan ke MR Korporat.");
    return openDialog("Setujui paket perencanaan?", simulation, "", "Setujui rencana", () => advanceAudit("scheduled", "Rencana disetujui. Tim dapat memulai persiapan."));
  }
  if (action === "ams-sample" && role === "internal" && phase === "scheduled") {
    return openDialog("Simulasi pengambilan nomor surat AMS", "FR PL02 dan FR PL07 · pilih respons uji", field("response", "Respons AMS", '<select id="response" name="response"><option value="available">Nomor tersedia</option><option value="waiting">Surat belum terbit</option><option value="error">Layanan sementara tidak tersedia</option></select>'), "Jalankan simulasi", data => {
      const response = data.get("response");
      if (response === "available") state.audit.letter = `ST-042/IMS/${draft.date.slice(0, 4)}`;
      state.audit.amsStatus = { available: "Nomor surat contoh ditemukan.", waiting: "AMS belum menerbitkan nomor. Periksa kembali setelah surat terbit.", error: "AMS sementara tidak dapat dihubungi. Coba lagi." }[response];
      if (state.audit.letter && response !== "available") state.audit.amsStatus += " Nomor yang sudah diperoleh tetap tersimpan.";
      commit(state.audit.amsStatus);
    });
  }
  if (action === "audit-prepare" && phase === "scheduled" && sampleBriefings.some(([key]) => key === id) && role === (id === "notice" ? "smt" : "internal") && (id !== "brief" || state.audit.letter)) {
    preparation[id] = true;
    return commit("Tugas persiapan ditandai selesai.");
  }
  if (action === "audit-letter" && canOpen("assignment") && state.audit.letter && ["assignment", "notice"].includes(id)) {
    const title = id === "assignment" ? "Surat Tugas Auditor" : "Surat Pemberitahuan Audit";
    const letter = id === "assignment" ? state.audit.letter : `SP-042/IMS/${draft.date.slice(0, 4)}`;
    const entries = [["Nomor contoh", letter], ["Audit", draft.title], ["Unit", draft.unit], ["Jadwal mulai", displayDate(draft.date)], ["Tim", draft.team], ["Cakupan", draft.focus]];
    return openDialog(title, simulation, facts(entries.map(([label, value]) => [label, escapeHTML(value)]), "inline"), "Unduh PDF contoh", () => {
      downloadSamplePDF(`${id === "assignment" ? "Surat-Tugas" : "Surat-Pemberitahuan"}-AUD-2026-042.pdf`, title, entries.map(([label, value]) => `${label}: ${value}`));
    });
  }
  if (action === "audit-start" && role === "internal" && phase === "scheduled" && state.audit.letter && sampleBriefings.every(([key]) => preparation[key])) return advanceAudit("fieldwork", "Pelaksanaan audit dimulai.", "fieldwork");
  if (action === "checklist-bank-add" && role === "admin") {
    return openDialog("Tambah pertanyaan contoh", simulation, field("scheme", "Skema", `<select id="scheme" name="scheme">${schemes.map(scheme => `<option>${scheme}</option>`).join("")}</select>`) +
      textField("clause", "Klausul") + textarea("question", "Pertanyaan"), "Simpan pertanyaan", data => {
        state.samples.questionAdditions.push({ scheme: data.get("scheme"), clause: data.get("clause").trim(), question: data.get("question").trim() });
        commit("Pertanyaan contoh ditambahkan.");
      });
  }
  if (action === "checklist-generate" && role === "internal" && ["scheduled", "fieldwork"].includes(phase)) {
    if (phase === "fieldwork" && state.audit.checklist) return;
    const items = Object.fromEntries(draft.scheme.map(scheme => [scheme, bankQuestions(scheme)]));
    const equivalence = sampleEquivalence.sources.every(([scheme]) => draft.scheme.includes(scheme)) ? sampleEquivalence : null;
    if (equivalence) for (const [scheme, clause] of equivalence.sources) {
      const row = items[scheme].findIndex(([clauseNumber]) => clauseNumber === clause);
      if (row !== -1) items[scheme].splice(row, 1);
    }
    state.audit.checklist = { scheme: [...draft.scheme], items, equivalence, version: (state.audit.checklist?.version || 0) + 1 };
    return commit("Checklist contoh tersedia.");
  }
  if (action === "new-finding" && phase === "fieldwork" && ["internal", "auditor"].includes(role)) return newInternalFinding();
  if (action === "start-closing" && role === "internal" && phase === "fieldwork") return advanceAudit("closing", "Rekap closing siap ditinjau.", "closing");
  if (action === "corporate-confirm" && role === "corporate" && phase === "corporate")
    return openDialog("Sahkan audit internal?", "Pengesahan menutup audit dan hasil verifikasi.", "", "Konfirmasi pengesahan", () => {
      state.audit.approval = accounts[role].name;
      advanceAudit("closed", "Audit disahkan oleh MR Korporat.");
    });
  if (action === "corporate-batch" && role === "corporate") {
    const eligible = readySampleApprovals();
    if (!eligible.length) return;
    const candidates = `<fieldset class="field"><legend>Audit siap disahkan</legend>${eligible.map(audit => `<label class="check-option"><input type="checkbox" name="audit" value="${audit.id}"> ${audit.id} · ${escapeHTML(audit.unit)}</label>`).join("")}</fieldset>`;
    return openDialog("Sahkan audit terpilih", "Skenario uji · setiap audit dicatat atas nama MR Korporat.", candidates, "Sahkan audit terpilih", data => {
      const ids = data.getAll("audit");
      if (!ids.length) return dialogError("Pilih minimal satu audit.");
      for (const audit of state.samples.otherApprovals) if (!audit.signer && ids.includes(audit.id)) audit.signer = accounts[role].name;
      if (phase === "corporate" && ids.includes("AUD-2026-042")) {
        state.audit.approval = accounts[role].name;
        return advanceAudit("closed", "Audit terpilih disahkan.");
      }
      commit("Audit contoh terpilih disahkan.");
    });
  }
  const finding = activeInternalFindings().find(item => item.id === id);
  if (!finding) return;
  if (action === "internal-handoff" && screen === "internal-follow" && phase === "followup" && state.finalized) {
    const recipient = sampleFollowUpRecipient(finding, treatmentFor(id).status);
    if (recipient) enterAccount(recipient, "internal-follow", id);
    return;
  }
  if (action === "internal-history" && canOpen("internal-follow")) {
    const history = treatmentFor(id).history;
    const entries = history.map(item => `<article class="dash-item"><div><h3>Versi ${item.version} · ${escapeHTML(item.event || "Dikembalikan untuk perbaikan")}</h3><p class="meta">${escapeHTML(roles[item.role] || item.role)}</p>${item.note ? `<p>${escapeHTML(item.note)}</p>` : ""}${item.snapshot ? facts(treatmentDetails(finding, item.snapshot)) : ""}</div></article>`).join("");
    return openDialog(`Riwayat pengajuan ${id}`, escapeHTML(finding.title), entries, "Tutup", () => {});
  }
  if (action === "deadline-edit" && role === "admin" && phase !== "closed") {
    return openDialog("Ubah tenggat temuan", `Temuan ${finding.id} · tenggat saat ini ${escapeHTML(finding.due)}`,
      textField("due", "Tenggat baru", finding.dueDate || draft.date, "date") + textarea("reason", "Alasan perubahan"), "Simpan tenggat", data => {
        const before = finding.due;
        finding.dueDate = data.get("due");
        finding.due = displayDate(finding.dueDate);
        state.audit.dueHistory.unshift({ id, before, after: finding.due, reason: data.get("reason").trim() });
        commit("Tenggat diperbarui pada temuan dan LKPK.");
      });
  }
  if (phase !== "followup") return;
  const f = treatmentFor(id);
  if (action === "internal-submit" && role === "auditee" && ["todo", "unitRevision", "auditorRevision"].includes(f.status)) return submitTreatment(finding);
  const isMR = role === "reviewerUnit" && f.status === "unit";
  const isAuditor = assignedAuditor(finding) === role && f.status === "verification";
  if (!isMR && !isAuditor) return;
  if (action === "internal-return") return openDialog("Minta perbaikan", "Auditee akan menerima kembali pengajuan ini.",
    textarea("note", "Catatan perbaikan"), "Kirim ke Auditee", data => {
      f.status = isMR ? "unitRevision" : "auditorRevision";
      f.note = data.get("note").trim();
      focusedFollowUp = id;
      f.history.push({ role, note: f.note, version: f.version, event: "Dikembalikan untuk perbaikan" });
      commit("Pengajuan dikembalikan ke Auditee.");
    });
  if (action === "internal-confirm") return openDialog(isMR ? "Setujui tindak lanjut?" : "Verifikasi temuan?", `Temuan ${id} · pengajuan versi ${f.version}`, "",
    isMR ? "Setujui & teruskan" : "Konfirmasi verifikasi", () => {
      f.status = isMR ? "verification" : "verified";
      focusedFollowUp = id;
      f.history.push({ role, version: f.version, event: isMR ? "Disetujui MR Unit" : "Diverifikasi auditor" });
      if (!isMR && activeInternalFindings().every(item => treatmentFor(item.id).status === "verified")) return advanceAudit("corporate", "Semua temuan terverifikasi. Audit siap disahkan.");
      commit(isMR ? "Pengajuan diteruskan ke Auditor internal." : "Temuan terverifikasi.");
    });
}

"use strict";

const simulation = "Skenario uji · data contoh";
const sampleBriefings = [
  ["notice", "SMT Unit", "Terima jadwal dan beri tahu auditee"],
  ["support", "Lead Auditor", "Tinjau rencana dan minta data pendukung"],
  ["brief", "Lead Auditor", "Catat pembekalan auditor"]
];
const annualSchedule = [
  ["2026-08-10", "Unit Pembangkit B", "ISO 14001", "Audit internal"],
  ["2026-09-21", "Unit Pembangkit A", "ISO 9001", "Audit eksternal"],
  ["2026-11-16", "Head Office", "ISO 45001", "Audit internal"]
];

function sampleSettings() {
  return {
    externalAccess: true, externalValidation: false, questionAdditions: [], reminders: [], digests: [],
    deadlineRule: { calendar: "calendar", major: 21, minor: 21, observation: 21, includeObservation: true },
    otherApprovals: [{ id: "AUD-2026-038", unit: "Unit Pembangkit B", count: 2 }, { id: "AUD-2026-040", unit: "Head Office", count: 4 }]
  };
}

function sampleAdmin() {
  const s = state.samples;
  return `${header("Akses akun eksternal", "Kelola penugasan akun lembaga sertifikasi pada audit contoh.", badge(simulation))}
    <div class="stack">${panel("Penugasan EXT-2026-012", `<div class="panel-body">${facts([["Petugas", "Satria Mahendra"], ["Akun", accounts.external.email], ["Akses", s.externalAccess ? "Aktif untuk audit ini" : "Dicabut"], ["Metode", "Akun undangan contoh"]], "inline")}
      ${button(s.externalAccess ? "Cabut akses audit" : "Aktifkan undangan contoh", "sample-access", s.externalAccess ? "" : "primary")}</div>`)}
    ${panel("Validasi akhir eksternal · FR EK07", `<div class="panel-body"><p>${s.externalValidation ? "Skenario validasi tambahan aktif untuk pengajuan berikutnya." : "Persetujuan Auditor Eksternal langsung memvalidasi temuan."}</p>
      ${button(s.externalValidation ? "Gunakan persetujuan langsung" : "Coba validasi tambahan", "sample-ek07")}</div>`, "Opsi uji untuk dikonfirmasi PLN")}</div>`;
}

function sampleNoticeView() {
  const noticeItems = state.samples.reminders.filter(item => item.role === role);
  if (role === "corporate") {
    const rows = state.samples.digests.slice().reverse().map(digest => `<article class="dash-item"><div><h3>Ringkasan pengesahan · ${displayDate(digest.date)}</h3><p class="meta">${digest.audits.length} audit siap disahkan saat ringkasan dibuat</p><ul class="plain-list">${digest.audits.map(audit => `<li><strong>${escapeHTML(audit.id)}</strong><span>${escapeHTML(audit.unit)} · ${audit.count} terverifikasi</span></li>`).join("") || "<li>Belum ada audit siap disahkan.</li>"}</ul></div>${digest.read ? badge("Dibaca") : actionLink("Tandai dibaca", "sample-digest-read", digest.id, "small")}</article>`).join("");
    return `${header("Notifikasi MR Korporat", "Kotak masuk contoh untuk ringkasan pengesahan berkala.", badge(simulation))}
      ${panel("Ringkasan pengesahan", rows || '<div class="panel-body"><p>Belum ada ringkasan. Jalankan simulasi dari halaman Pengesahan Audit.</p></div>')}
      ${actions("Ringkasan mencatat kondisi antrean pada tanggal simulasi.", button("Buka pengesahan", "corporate-review", "primary"))}`;
  }
  return `${header("Notifikasi tugas", "Pemberitahuan yang dibuat pada skenario pengujian lokal.")}
    ${panel("Pengingat tenggat", noticeItems.length ? noticeItems.map(item => `<article class="dash-item"><div><h3>Temuan ${escapeHTML(item.id)} melewati tenggat</h3><p class="meta">${escapeHTML(item.title)} · ${displayDate(item.dueDate)}</p></div>${badge(`Uji ${displayDate(item.date)}`, "warning")}</article>`).join("") : '<div class="panel-body"><p>Belum ada pengingat untuk peran Anda.</p></div>')}`;
}

function readySampleApprovals() {
  const audits = state.samples.otherApprovals.filter(audit => !audit.signer);
  if (state.audit.phase === "corporate") audits.push({ id: "AUD-2026-042", unit: state.audit.draft.unit, count: activeInternalFindings().length });
  return audits;
}

function sampleGuide() {
  const groups = [
    ["Perencanaan sampai LKPK", [["planner", "Susun rencana dan ubah sesi"], ["internal", "Tinjau dan teruskan rencana"], ["corporate", "Setujui paket perencanaan"], ["smt", "Konfirmasi persiapan unit"], ["internal", "Uji AMS, siapkan checklist, lalu mulai audit dan closing"], ["reviewerUnit", "Terima hasil closing"], ["internal", "Tandatangani dan terbitkan LKPK contoh"]]],
    ["Tindak lanjut dan pengesahan", [["auditee", "Kirim tindakan dan bukti"], ["reviewerUnit", "Setujui atau kembalikan pengajuan"], ["auditor", "Verifikasi temuan yang ditugaskan"], ["internal", "Verifikasi temuan milik Lead Auditor"], ["corporate", "Coba ringkasan berkala, kotak masuk dan pengesahan beberapa audit"]]],
    ["Audit eksternal dan repository", [["admin", "Uji akses dan pilih skenario FR EK07"], ["external", "Catat hasil audit"], ["auditee", "Lengkapi tindak lanjut dan isian FD FD contoh"], ["examiner", "Periksa bukti dan jalankan validasi jika dipilih"], ["external", "Setujui tindak lanjut"], ["documents", "Unggah report dan LKPK, lalu buka riwayatnya"]]],
    ["Bank pertanyaan, tenggat, dan dokumen IMS", [["admin", "Tambah pertanyaan contoh atau uji eskalasi tenggat"], ["controller", "Registrasikan dokumen dan atur distribusi"], ["smt", "Buka dan unduh dokumen yang diterima"]]]
  ];
  return `${header("Panduan skenario uji", "Akun contoh berbagi data tersimpan pada browser ini. Pilih akun untuk melanjutkan tugas pada peran berikutnya.", badge(simulation))}
    <div class="stack">${groups.map(([title, items]) => panel(title, items.map(([account, task]) => `<article class="dash-item"><div><h3>${task}</h3><p class="meta">${roles[account]}</p></div>${role === account ? badge("Akun Anda") : actionLink("Pakai akun contoh", "sample-switch", account, "small")}</article>`).join(""))).join("")}</div>`;
}

function switchSampleAccount(account) {
  if (!Object.hasOwn(accounts, account) || screen !== "sample-guide") return;
  logOut(account);
  fillSample();
}

function sampleAction(action, id) {
  if (action === "sample-digest" && role === "corporate") {
    return openDialog("Simulasikan ringkasan mingguan", "Ringkasan contoh dikirim ke kotak masuk MR Korporat di browser ini.",
      textField("report-date", "Tanggal pengiriman contoh", "2027-01-04", "date"), "Kirim ringkasan", data => {
        const date = data.get("report-date");
        if (state.samples.digests.some(digest => digest.date === date)) return dialogError("Ringkasan sudah dikirim untuk tanggal ini. Pilih tanggal uji lain.");
        state.samples.digests.push({ id: `digest-${date}`, date, audits: readySampleApprovals().map(({ id, unit, count }) => ({ id, unit, count })), read: false });
        screen = "sample-notices";
        commit("Ringkasan contoh tersedia di notifikasi MR Korporat.");
      });
  }
  if (action === "sample-digest-read" && role === "corporate") {
    const digest = state.samples.digests.find(item => item.id === id);
    if (digest) { digest.read = true; commit(); }
    return;
  }
  if (role !== "admin") return;
  if (action === "sample-deadline-rule") {
    const current = state.samples.deadlineRule;
    const inputDays = (name, label) => field(name, label, `<input id="${name}" name="${name}" type="number" min="1" max="365" step="1" value="${current[name]}" required>`);
    const calendar = field("calendar", "Hitung hari", `<select id="calendar" name="calendar"><option value="calendar">Hari kalender</option><option value="workday"${current.calendar === "workday" ? " selected" : ""}>Hari kerja (Senin–Jumat)</option></select>`);
    return openDialog("Atur tenggat contoh", "Berlaku untuk temuan baru sejak tanggal mulai audit.", calendar + inputDays("major", "Major") + inputDays("minor", "Minor") + inputDays("observation", "Observasi") +
      `<label class="check-option"><input type="checkbox" name="includeObservation" value="yes"${current.includeObservation ? " checked" : ""}> Observasi memakai tenggat</label>`, "Simpan aturan contoh", data => {
        state.samples.deadlineRule = { calendar: data.get("calendar"), major: Number(data.get("major")), minor: Number(data.get("minor")), observation: Number(data.get("observation")), includeObservation: data.has("includeObservation") };
        commit("Aturan contoh akan dipakai untuk temuan baru.");
      });
  }
  if (action === "sample-access") {
    state.samples.externalAccess = !state.samples.externalAccess;
    return commit(state.samples.externalAccess ? "Akun contoh mendapat akses ke EXT-2026-012." : "Akses akun contoh ke audit telah dicabut.");
  }
  if (action === "sample-ek07") {
    if (state.external.status === "validation") return notify("Selesaikan validasi yang sedang berjalan terlebih dahulu.");
    state.samples.externalValidation = !state.samples.externalValidation;
    return commit("Skenario FR EK07 diperbarui.");
  }
  if (action === "sample-reminders") {
    return openDialog("Jalankan simulasi eskalasi", "Asumsi uji · temuan aktif yang lewat tenggat memberi pengingat ke Auditee dan MR Unit.",
      textField("as-of", "Tanggal pemeriksaan", "2027-01-05", "date"), "Periksa tenggat", data => {
        if (!state.finalized) return dialogError("Terbitkan LKPK terlebih dahulu agar temuan memiliki tugas tindak lanjut.");
        const date = data.get("as-of");
        const overdue = activeInternalFindings().filter(item => item.dueDate && item.dueDate < date && treatmentFor(item.id).status !== "verified");
        for (const item of overdue) {
          for (const recipient of ["auditee", "reviewerUnit"]) {
            const exists = state.samples.reminders.some(n => n.id === item.id && n.role === recipient && n.dueDate === item.dueDate);
            if (!exists) state.samples.reminders.push({ id: item.id, title: item.title, dueDate: item.dueDate, role: recipient, date });
          }
        }
        commit(overdue.length ? `${overdue.length} temuan lewat tenggat. Pengingat tersedia di akun penerima.` : "Tidak ada temuan lewat tenggat pada tanggal uji.");
      });
  }
}

function makeSamplePDF(title, entries) {
  const pdfText = value => String(value).normalize("NFKD").replace(/[^\x20-\x7e]/g, " ").replace(/[\\()]/g, "\\$&");
  const lines = entries.flatMap(entry => String(entry).match(/.{1,86}(?:\s|$)|.{1,86}/g) || [""]);
  const pages = Array.from({ length: Math.max(1, Math.ceil(lines.length / 44)) }, (_, i) => lines.slice(i * 44, (i + 1) * 44));
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  for (const [i, linesOnPage] of pages.entries()) {
    const content = `BT /F1 16 Tf 45 795 Td (${pdfText(title)}) Tj /F1 10 Tf 0 -22 Td (SIMULASI IMS PLN - DATA CONTOH) Tj 0 -20 Td (${i + 1} / ${pages.length}) Tj\n${linesOnPage.map(line => `0 -15 Td (${pdfText(line.trim())}) Tj`).join("\n")}\nET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  }
  let output = "%PDF-1.4\n";
  const offsets = ["0000000000 65535 f "];
  objects.forEach((object, i) => {
    offsets.push(`${String(output.length).padStart(10, "0")} 00000 n `);
    output += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = output.length;
  output += `xref\n0 ${offsets.length}\n${offsets.join("\n")}\ntrailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([output], { type: "application/pdf" });
}

function downloadPreviewBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function downloadSamplePDF(filename, title, entries) {
  downloadPreviewBlob(filename, makeSamplePDF(title, entries));
}

let previewFileDatabase;

function openPreviewFileDatabase() {
  if (!previewFileDatabase) {
    previewFileDatabase = new Promise((resolve, reject) => {
      const request = indexedDB.open("pln-ims-preview-files", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("pdf");
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => reject(request.error || new Error("Local storage unavailable"));
    }).catch(error => { previewFileDatabase = undefined; throw error; });
  }
  return previewFileDatabase;
}

async function previewFileRequest(mode, operation) {
  const database = await openPreviewFileDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("pdf", mode);
    const request = operation(transaction.objectStore("pdf"));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error || new Error("Local storage transaction aborted"));
  });
}

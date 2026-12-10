"use strict";

const simulation = "Skenario uji · data contoh";


function sampleSettings() {
  return { externalAccess: true, questionAdditions: [], notices: [], deadlineAsOf: "",
    deadlineRule: { calendar: "calendar", major: 21, minor: 21 } };
}

function sampleAdmin() {
  const rows = state.externalAudits.map(row => `<article class="dash-item"><div><h3>${escapeHTML(row.id + " · " + row.body)}</h3>
    <p class="meta">${escapeHTML(externalTeam(row).map(actor => accounts[actor].name).join(", "))}</p>
    <p class="meta">${escapeHTML(row.access ? [row.accessFrom || "Sejak ditetapkan", row.accessUntil || "Berakhir saat dicabut"].join(" · ") : "Akses dicabut")}</p></div>
    ${actionLink("Atur penugasan", "sample-access", row.id, "small")}</article>`).join("");
  return header("Akses auditor eksternal", "Akun contoh untuk masing-masing lembaga dan Audit Unit.", badge(simulation)) +
    panel("Penugasan", rows, "Akses produksi menggunakan akun AD dari ITD dan VPN PLN IP");
}

function sampleNoticeView() {
  const notices = state.samples.notices.filter(notice => notice.recipients.includes(role));
  const rows = notices.map(notice => `<article class="dash-item"><div><h3>${escapeHTML(notice.title)}</h3><p>${escapeHTML(notice.detail)}</p><p class="meta">${localeAuditTime(notice.at)}${notice.email ? " · Email tautan LKPK (simulasi)" : ""}</p></div></article>`).join("");
  return `${header("Notifikasi tugas", "Pemberitahuan audit untuk peran Anda", badge(simulation))}
    ${panel("Kotak masuk", rows || '<div class="panel-body">Belum ada notifikasi.</div>')}`;
}

function sampleGuide() {
  const groups = [
    ["Perencanaan dan pelaksanaan", [["planner", "Isi Audit Plan, pilih Lead Auditor, masukkan nomor surat AMS, lalu Tetapkan dan Kirim"],
      ["smt", "Konfirmasi penerimaan jadwal dan unggah data pendukung jika diminta"],
      ["auditor", "Mulai audit, isi checklist, catat temuan, lalu pilih Pelaksanaan selesai"]]],
    ["LKPK internal", [["internal", "Lengkapi temuan dan sampaikan hasil"], ["auditee", "Isi kolom wajib dan tanggapi temuan bila perlu"], ["smt", "Setujui hasil dan centang komitmen tindak lanjut"],
      ["internal", "Catat aksi Membuat"], ["reviewerUnit", "Catat aksi Mengesahkan khusus area unit"], ["corporate", "Gunakan Mengetahui untuk area unit atau Menyetujui untuk area HO"]]],
    ["Tindak lanjut internal", [["auditee", "Ajukan bukti setelah LKPK terbit"], ["auditor", "Verifikasi bukti atau kembalikan dengan alasan"], ["internal", "Verifikasi akhir hingga status otomatis Closed"]]],
    ["Audit eksternal", [["planner", "Tetapkan jadwal, pantau hasil dan kelola repository"], ["external", "Catat temuan, finalisasi, lalu sampaikan LKPK"], ["auditee", "Lengkapi isian LKPK"],
      ["smt", "Setujui hasil dan komitmen"], ["external", "Catat aksi Membuat"], ["reviewerUnit", "Sahkan LKPK eksternal"], ["corporate", "Lihat notifikasi LKPK terbit"]]]
  ];
  return `${header("Panduan skenario uji", "Gunakan akun contoh setiap peran untuk melanjutkan proses di browser ini.", badge(simulation))}
    <div class="stack">${groups.map(([title, items]) => panel(title, items.map(([account, task]) => `<article class="dash-item"><div><h3>${task}</h3><p class="meta">${roles[account]}</p></div>${role === account ? badge("Akun Anda") : actionLink("Pakai akun contoh", "sample-switch", account, "small")}</article>`).join(""))).join("")}</div>`;
}

function switchSampleAccount(account) {
  if (!Object.hasOwn(accounts, account) || screen !== "sample-guide") return;
  logOut(account);
  fillSample();
}

function sampleAction(action, id) {
  if (role !== "admin") return;
  if (action === "sample-deadline-rule") {
    const current = state.samples.deadlineRule;
    const inputDays = (name, label) => field(name, label, `<input id="${name}" name="${name}" type="number" min="1" max="365" step="1" value="${current[name]}" required>`);
    const calendar = field("calendar", "Hitung hari", `<select id="calendar" name="calendar"><option value="calendar">Hari kalender</option><option value="workday"${current.calendar === "workday" ? " selected" : ""}>Hari kerja (Senin–Jumat)</option></select>`);
    return openDialog("Atur tenggat NC", "Default berlaku untuk temuan baru.", calendar + inputDays("major", "Major") + inputDays("minor", "Minor"), "Simpan aturan", data => {
      state.samples.deadlineRule = { calendar: data.get("calendar"), major: Number(data.get("major")), minor: Number(data.get("minor")) };
      commit("Default tenggat NC tersimpan.");
    });
  }
  if (action === "sample-as-of") {
    return openDialog("Tanggal simulasi", "Tanggal ini digunakan untuk menampilkan status lewat tenggat pada data contoh.",
      textField("date", "Tanggal pemeriksaan", state.samples.deadlineAsOf || auditToday(), "date"), "Terapkan", data => {
        state.samples.deadlineAsOf = data.get("date");
        commit("Tanggal simulasi diterapkan.");
      });
  }
  if (action === "sample-access") {
    const row = state.externalAudits.find(item => item.id === id);
    if (!row) return;
    const roster = externalRoster[row.body];
    const fields = selectValues("lead", "Lead Auditor eksternal", roster.map(actor => [actor, accounts[actor].name]), externalLead(row)) +
      masterCheckboxes("members", "Anggota tim", roster.map(actor => [actor, accounts[actor].name]), externalTeam(row).slice(1)) +
      optionalInput("from", "Berlaku mulai", row.accessFrom || "", "date") + optionalInput("until", "Berlaku sampai", row.accessUntil || "", "date") +
      `<label class="check-option"><input type="checkbox" name="enabled" value="yes"${row.access ? " checked" : ""}> Aktifkan akses</label>`;
    return openDialog("Atur penugasan akun eksternal", escapeHTML(row.id + " · " + row.body), fields, "Simpan penugasan", data => {
      const from = data.get("from"), until = data.get("until");
      if (from && until && from > until) return dialogError("Masa berlaku penugasan tidak valid.");
      const lead = data.get("lead");
      if (row.lkpk.stage !== "draft" && lead !== externalLead(row)) return dialogError("Lead Auditor sudah tercatat pada alur persetujuan.");
      Object.assign(row, { access: data.has("enabled"), accessFrom: from, accessUntil: until, leadActor: lead, members: data.getAll("members").filter(actor => actor !== lead) });
      state.samples.externalAccess = true;
      commit("Penugasan akun eksternal diperbarui.");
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

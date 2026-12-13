(() => {
  const db = officeDatabase;
  const root = document.querySelector("#project-paperwork");
  const dialog = document.querySelector("#project-paperwork-dialog");
  const form = document.querySelector("#project-paperwork-form");
  const roles = {contract:"Signed Contract", certificate:"Completion Certificate"};
  const types = {contract:"Contract", certificate:"Completion Certificate"};
  let pdfEngine;
  let revision = 0;
  let role;
  let current;
  let documents = [];
  let combinedUrl;
  window.addEventListener("pagehide", event => {
    if (!event.persisted && combinedUrl) URL.revokeObjectURL(combinedUrl);
  });

  function loadPdfEngine() {
    if (window.PDFLib) return Promise.resolve(window.PDFLib);
    if (pdfEngine) return pdfEngine;
    pdfEngine = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "vendor/pdf-lib-1.17.1.min.js";
      script.onload = () => window.PDFLib ? resolve(window.PDFLib) : reject(new Error("The PDF engine could not start."));
      script.onerror = () => {
        script.remove();
        reject(new Error("The PDF engine could not load. Reload BAMS and retry."));
      };
      document.head.append(script);
    }).catch(error => { pdfEngine = null; throw error; });
    return pdfEngine;
  }

  async function validatePdf(file) {
    const header = await file.slice(0, 1024).text();
    if (!/%PDF-\d\.\d/.test(header)) throw new Error(file.name + " is not a valid PDF file.");
  }

  async function mergePdfs(engine, files) {
    const merged = await engine.PDFDocument.create();
    for (const file of files) {
      if (!file) throw new Error("An original PDF could not be opened.");
      const document = await engine.PDFDocument.load(await file.arrayBuffer());
      if (!document.getPageCount()) throw new Error("An original PDF has no pages.");
      const copies = await merged.copyPages(document, document.getPageIndices());
      for (const page of copies) merged.addPage(page);
    }
    return merged.save();
  }

  function options(select, rows) {
    const value = select.value;
    select.replaceChildren(new Option("Choose a filed PDF", ""), ...rows.map(row => new Option(row.title, row.id)));
    if (rows.some(row => row.id === value)) select.value = value;
  }

  function available(project, key) {
    return documents.filter(row => row.project === project?.id && row.type === types[key] &&
      (row.file || row.asset) && (row.mime === "application/pdf" || row.file?.type === "application/pdf"));
  }

  function updateCloseout(project, editor) {
    const selected = project && db.projectDocument(project, documents, "certificate");
    const choices = available(project, "certificate");
    const select = editor.elements.certificateId;
    options(select, choices);
    editor.querySelector("#closing-existing").hidden = choices.length === 0;
    editor.querySelector("#closing-paperwork-status").textContent = selected ? "Certificate on file: " + selected.title :
      "You can complete the project now and file the certificate later.";
  }

  function documentLink(row, text) {
    const link = document.createElement("a");
    link.className = "text-button";
    link.href = "Bantu-Office-Documents.html?" + new URLSearchParams({doc:row.id});
    link.textContent = text;
    return link;
  }

  function makeButton(label, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary-button";
    button.textContent = label;
    button.addEventListener("click", action);
    return button;
  }

  function openPicker(key) {
    role = key;
    form.reset();
    const choices = available(current, key);
    options(form.elements.existing, choices);
    form.querySelector("#paperwork-from-register").hidden = choices.length === 0;
    dialog.querySelector("h2").textContent = roles[key];
    form.querySelector("#paperwork-error").textContent = "";
    dialog.showModal();
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    if (submit.disabled) return;
    const error = form.querySelector("#paperwork-error");
    const file = form.elements.pdf.files[0];
    const id = form.elements.existing.value;
    if (Boolean(file) === Boolean(id)) {
      error.textContent = "Upload one PDF or choose one already filed.";
      return;
    }
    submit.disabled = true;
    error.textContent = "";
    try {
      if (file) await validatePdf(file);
      await db.saveProject({id:current.id}, {[role]:{id,file}});
      dialog.close();
      refresh(current.id);
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      submit.disabled = false;
    }
  });

  async function refresh(id) {
    const token = ++revision;
    try {
      const [project, rows] = await Promise.all([db.get("projects", id), db.list("documents")]);
      if (token !== revision || !project) return;
      current = project;
      documents = rows;
      if (combinedUrl) URL.revokeObjectURL(combinedUrl);
      const originals = Object.keys(roles).map(key => db.projectDocument(project, rows, key));
      const lines = document.createElement("div");
      lines.className = "project-paperwork";
      Object.entries(roles).forEach(([key, label], index) => {
        if (key === "certificate" && project.status !== "Completed" && !originals[index]) return;
        const line = document.createElement("div");
        line.className = "project-paperwork-actions";
        const original = originals[index];
        const name = document.createElement("strong");
        name.textContent = original ? label : label + " pending";
        line.append(name);
        if (original) line.append(documentLink(original, "Open original"));
        line.append(makeButton(original ? "Change " + label : "Add " + label, () => openPicker(key)));
        lines.append(line);
      });
      const combined = document.createElement("div");
      combined.className = "project-paperwork-actions";
      const status = document.createElement("span");
      status.setAttribute("role", "status");
      combined.append(status);
      lines.append(combined);
      root.replaceChildren(lines);

      if (!originals.every(Boolean)) return;
      const ids = originals.map(row => row.id);
      const key = "project-closeout-" + id;
      const existing = rows.find(row => row.id === key && ids.every((source, index) => row.sourceIds?.[index] === source));
      function showCombined(row) {
        const download = document.createElement("a");
        combinedUrl = URL.createObjectURL(row.file);
        download.href = combinedUrl;
        download.download = row.filename;
        download.className = "secondary-button";
        download.textContent = "Download Combined PDF";
        combined.replaceChildren(documentLink(row, "Open Signed Contract + Completion Certificate"), download);
      }
      if (existing) {
        showCombined(existing);
        return;
      }
      status.textContent = "Combining the signed contract and completion certificate…";
      try {
        const engine = await loadPdfEngine();
        const files = await Promise.all(originals.map(row => db.attachment(row)));
        const bytes = await mergePdfs(engine, files);
        if (token !== revision) return;
        const filename = (project.reference || project.name).replace(/[^\w.-]+/g, "-").slice(0, 90) + "-Contract-and-Completion.pdf";
        const file = new File([bytes], filename, {type:"application/pdf"});
        await db.saveCombinedProjectPdf(id, ids, file);
        if (token === revision) showCombined({id:key, file, filename});
      } catch (failure) {
        if (token !== revision) return;
        status.textContent = "Could not combine the PDFs. " + failure.message;
        combined.append(makeButton("Retry Merge", () => refresh(id)));
      }
    } catch (failure) {
      if (token === revision) root.textContent = "Could not load project paperwork. " + failure.message;
    }
  }

  window.officeProjectPaperwork = {refresh, updateCloseout, validatePdf, mergePdfs};
})();

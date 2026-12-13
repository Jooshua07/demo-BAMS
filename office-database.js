(() => {
  const name = "bantu-office-records-2026-11";
  const seed = window.officeSeed;

  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 4);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Close other Bantu Office tabs and retry."));
      request.onupgradeneeded = event => {
        if (event.oldVersion < 1) {
          for (const [table, records] of Object.entries(seed)) {
            const store = request.result.createObjectStore(table, {keyPath:"id"});
            for (const record of records) store.add(record);
          }
        }
        // Keep the storage layout compatible with browsers that already have cycle records.
        if (event.oldVersion < 2) {
          request.result.createObjectStore("fundingCycles", {keyPath:"id"});
          request.result.createObjectStore("fundingAllocations", {keyPath:"id"});
        }
        if (event.oldVersion < 4) {
          request.result.createObjectStore("reminders", {keyPath:"id"});
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
    });
  }

  async function transact(store, mode, run) {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        tx.onabort = () => reject(tx.error || new Error("Database operation cancelled."));
        try {
          const request = run(tx.objectStore(store));
          tx.oncomplete = () => resolve(request.result);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      });
    } finally {
      db.close();
    }
  }

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function atomic(names, mode, work) {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(names, mode);
        const stores = Object.fromEntries(names.map(name => [name, tx.objectStore(name)]));
        let result;
        let problem;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(problem || tx.error || new Error("Database operation cancelled."));
        work(stores).then(value => { result = value; }).catch(error => {
          problem = error;
          try { tx.abort(); } catch { reject(error); }
        });
      });
    } finally {
      db.close();
    }
  }

  async function activeCycle(cycles, id) {
    const cycle = await requestResult(cycles.get(id));
    if (cycle?.status !== "Active") throw new Error("This funding cycle is closed or unavailable.");
    return cycle;
  }

  function checkDate(date, earliest = "") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date || date < earliest) {
      throw new Error(earliest ? "Enter a valid date on or after " + earliest + "." : "Enter a valid date.");
    }
  }

  const cents = amount => Math.round(amount * 100);
  function positiveAmount(amount) {
    if (typeof amount !== "number" || !Number.isSafeInteger(cents(amount)) || cents(amount) <= 0 || amount > 999999999) {
      throw new Error("Enter a positive amount up to K999,999,999.");
    }
    return cents(amount) / 100;
  }

  function supportingFiles(row) {
    return [
      ...(row.asset ? [{name:row.filename || row.receipt || "Supporting document", url:row.asset, mime:row.mime}] : []),
      ...(row.file ? [{name:row.file.name, file:row.file, mime:row.file.type}] : []),
      ...(row.attachments || []).map(file => ({name:file.name, file, mime:file.type}))
    ];
  }

  const projectDocumentTypes = {contract:"Contract", certificate:"Completion Certificate"};

  function projectDocument(project, documents, role) {
    const candidates = documents.filter(row => row.project === project.id && row.type === projectDocumentTypes[role] &&
      (row.file || row.asset) && (row.mime === "application/pdf" || row.file?.type === "application/pdf"));
    const selected = project[role + "Id"];
    if (selected) return candidates.find(row => row.id === selected);
    if (role === "contract") {
      const signed = candidates.filter(row => row.signedContract || /^signed contract\b/i.test(row.title));
      return signed.length === 1 ? signed[0] : undefined;
    }
    return candidates.length === 1 ? candidates[0] : undefined;
  }

  function saveProject(record, selections, create = false) {
    return atomic(["projects", "documents"], "readwrite", async ({projects, documents}) => {
      const previous = await requestResult(projects.get(record.id));
      if (create ? previous : !previous) throw new Error("This project record has changed. Reload and try again.");
      const saved = {...previous, ...record};
      let changed = false;
      for (const role of Object.keys(projectDocumentTypes)) {
        const {file, id} = selections[role] || {};
        if (file) {
          const docId = newId();
          const title = role === "contract" ? "Signed Contract" : "Completion Certificate";
          documents.add({id:docId, project:saved.id, title, type:projectDocumentTypes[role], file,
            mime:"application/pdf", filename:file.name,
            date:(role === "contract" ? saved.start : saved.completed) || new Date().toISOString().slice(0, 10),
            ...(role === "contract" ? {signedContract:true} : {})});
          saved[role + "Id"] = docId;
          changed = true;
        } else if (id) {
          const candidate = await requestResult(documents.get(id));
          if (!candidate || !projectDocument({...saved, [role + "Id"]:id}, [candidate], role)) {
            throw new Error("The selected PDF is no longer available for this project.");
          }
          saved[role + "Id"] = id;
          changed ||= previous?.[role + "Id"] !== id;
        }
      }
      if (changed) documents.delete("project-closeout-" + saved.id);
      return requestResult(create ? projects.add(saved) : projects.put(saved));
    });
  }

  function saveCombinedProjectPdf(projectId, sourceIds, file) {
    return atomic(["projects", "documents"], "readwrite", async ({projects, documents}) => {
      const [project, rows] = await Promise.all([requestResult(projects.get(projectId)), requestResult(documents.getAll())]);
      if (!project || !["contract","certificate"].every((role, index) => projectDocument(project, rows, role)?.id === sourceIds[index])) {
        throw new Error("The selected project documents changed. Reload the project and try again.");
      }
      return requestResult(documents.put({id:"project-closeout-" + projectId, project:projectId, sourceIds, file,
        title:"Signed Contract + Completion Certificate", type:"Combined Project PDF", filename:file.name,
        mime:"application/pdf", date:project.completed || new Date().toISOString().slice(0, 10)}));
    });
  }

  async function checkFilingProject(projects, id, origin) {
    if (!id) return;
    const project = await requestResult(projects.get(id));
    if (!project || (project.status !== "Active" && id !== origin)) {
      throw new Error("For a completed project, file directly from its Project File.");
    }
  }

  async function consumePending(inbox, id) {
    if (!id) return;
    const item = await requestResult(inbox.get(id));
    if (!item || item.processed) throw new Error("This pending item has already been filed or is unavailable.");
    inbox.put({...item, processed:true});
  }

  function writeExpense(id, update, source = "", remove = false, origin = "") {
    return atomic(["expenses", "fundingCycles", "inbox", "projects"], "readwrite", async ({expenses, fundingCycles, inbox, projects}) => {
      const previous = id ? await requestResult(expenses.get(id)) : null;
      if (id && !previous) throw new Error("This expense is no longer available.");
      if (previous?.cycle && previous.paymentSource !== "direct") await activeCycle(fundingCycles, previous.cycle);
      if (remove) return requestResult(expenses.delete(id));
      const row = update(previous);
      if (source || previous?.project !== row.project || previous?.attachments !== row.attachments) {
        await checkFilingProject(projects, row.project, origin);
      }
      if (row.paymentSource === "site" && !row.cycle) throw new Error("Site expenses require an active funding cycle.");
      if (row.cycle) {
        const cycle = row.paymentSource === "direct" && row.cycle === previous?.cycle
          ? await requestResult(fundingCycles.get(row.cycle)) : await activeCycle(fundingCycles, row.cycle);
        if (cycle.project !== row.project || row.area !== "Project") throw new Error("This funding cycle belongs to another project.");
        checkDate(row.date, cycle.opened);
      } else {
        checkDate(row.date);
      }
      row.amount = positiveAmount(row.amount);
      if (!row.description?.trim()) throw new Error("Enter an expense description.");
      await consumePending(inbox, source);
      return requestResult(previous ? expenses.put({...row, id}) : expenses.add(row));
    });
  }

  function fileDocument(row, source = "", origin = "") {
    return atomic(["documents", "inbox", "projects"], "readwrite", async ({documents, inbox, projects}) => {
      await checkFilingProject(projects, row.project, origin);
      await consumePending(inbox, source);
      return requestResult(documents.add(row));
    });
  }

  async function pendingItems() {
    const rows = await transact("inbox", "readonly", table => table.getAll());
    return rows.filter(row => !row.processed).sort((a,b) => (b.addedAt || b.date || "").localeCompare(a.addedAt || a.date || ""));
  }

  function savePending(values) {
    return transact("inbox", "readwrite", table => table.add({...values, id:newId(), addedAt:new Date().toISOString()}));
  }

  function newId() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  }

  window.officeDatabase = {
    newId,
    supportingFiles, writeExpense,
    projectDocument, saveProject, saveCombinedProjectPdf,
    async attachment(item) {
      if (item?.file) return item.file;
      if (!item?.asset) return null;
      const response = await fetch(item.asset);
      if (!response.ok) throw new Error("Could not load the attachment.");
      return new File([await response.blob()], item.filename, {type:item.mime});
    },
    documentTypes(select) {
      const existing = new Set(Array.from(select.options, option => option.value));
      for (const type of [...new Set(seed.documents.map(item => item.type))].sort()) {
        if (!existing.has(type)) select.add(new Option(type,type));
      }
    },
    complianceStatus: due => officeDates.expiry(due),
    projects: async () => (await transact("projects", "readonly", table => table.getAll())).sort((a,b) => a.name.localeCompare(b.name)),
    filingProjects(projects, origin = "") {
      return projects.filter(project => project.status === "Active" || project.id === origin);
    },
    projectOptions(select, projects) {
      const first = select.options[0];
      const value = select.value;
      select.replaceChildren(first, ...projects.map(project => new Option(project.name, project.id)));
      if (Array.from(select.options).some(option => option.value === value)) select.value = value;
    },
    fileDocument, pendingItems, savePending,
    list: (store) => transact(store, "readonly", table => table.getAll()),
    get: (store, id) => transact(store, "readonly", table => table.get(id)),
    add: (store, row) => store === "expenses" ? writeExpense(null, () => row) : transact(store, "readwrite", table => table.add(row)),
    save: (store, row) => store === "expenses" ? writeExpense(row.id, () => row) : transact(store, "readwrite", table => table.put(row)),
    remove: (store, id) => store === "expenses" ? writeExpense(id, null, "", true) : transact(store, "readwrite", table => table.delete(id)),
    expenses: async () => (await transact("expenses", "readonly", table => table.getAll()))
      .sort((a,b) => b.date.localeCompare(a.date) || (b.savedAt || 0) - (a.savedAt || 0)),
    money: (amount) => "K" + amount.toLocaleString("en-ZM", {minimumFractionDigits:2, maximumFractionDigits:2})
  };
})();

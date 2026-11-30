(() => {
  const name = "bantu-office-records-2026-11";
  const seed = window.officeSeed;
  const referenceDate = "2026-11-30";

  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Close other Bantu Office tabs and retry."));
      request.onupgradeneeded = () => {
        for (const [table, records] of Object.entries(seed)) {
          const store = request.result.createObjectStore(table, {keyPath:"id"});
          for (const record of records) store.add(record);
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

  async function finishInbox(store, row, source, replace = false) {
    if (!source) return transact(store, "readwrite", table => replace ? table.put(row) : table.add(row));
    const db = await open();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction([store, "inbox"], "readwrite");
        const inbox = tx.objectStore("inbox");
        const target = tx.objectStore(store);
        let problem;
        tx.oncomplete = resolve;
        tx.onabort = () => reject(problem || tx.error || new Error("The Inbox action was cancelled."));
        const request = inbox.get(source);
        request.onsuccess = () => {
          const item = request.result;
          if (item?.processed) {
            problem = new Error("This Inbox item has already been filed or linked.");
            tx.abort();
            return;
          }
          if (replace) target.put(row);
          else target.add(row);
          inbox.put({...item, id:source, processed:true});
        };
      });
    } finally {
      db.close();
    }
  }

  function newId() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  }

  window.officeDatabase = {
    newId,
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
    complianceStatus(due) {
      const days = (Date.parse(due) - Date.parse(referenceDate)) / 86400000;
      return days < 0 ? "Overdue" : days <= 30 ? "Due Soon" : "Current";
    },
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
    finishInbox,
    list: (store) => transact(store, "readonly", table => table.getAll()),
    get: (store, id) => transact(store, "readonly", table => table.get(id)),
    add: (store, row) => transact(store, "readwrite", table => table.add(row)),
    save: (store, row) => transact(store, "readwrite", table => table.put(row)),
    remove: (store, id) => transact(store, "readwrite", table => table.delete(id)),
    expenses: async () => (await transact("expenses", "readonly", table => table.getAll()))
      .sort((a,b) => b.date.localeCompare(a.date) || (b.savedAt || 0) - (a.savedAt || 0)),
    money: (amount) => "K" + amount.toLocaleString("en-ZM", {minimumFractionDigits:2, maximumFractionDigits:2})
  };
})();
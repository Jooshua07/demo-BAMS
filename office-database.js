(() => {
  const name = "bantu-office-demo";
  const samples = [
    {id:"fuel",date:"2026-11-27",description:"Fuel receipt",area:"Project",project:"water",receipt:"Fuel Receipt.pdf",amount:450},
    {id:"internet",date:"2026-11-25",description:"Internet bundle",area:"Office",project:"",receipt:"Wi-Fi Receipt.pdf",amount:300},
    {id:"toll",date:"2026-11-23",description:"Toll fee",area:"Project",project:"school",receipt:"Toll Receipt.jpg",amount:50},
    {id:"materials",date:"2026-09-03",description:"Materials delivery",area:"Project",project:"drainage",receipt:"Delivery Receipt.pdf",amount:750}
  ];

  const sampleProjects = [
    {id:"water",name:"Chongwe Water Network Upgrade",client:"Chongwe Municipal Council",start:"2026-07-20",due:"2026-12-18",status:"Active",documents:["Payment Certificate 02","Signed Contract"]},
    {id:"school",name:"Kanchibiya Classroom Block",client:"Kanchibiya Town Council",start:"2026-11-09",due:"2027-02-12",status:"Active",documents:["Site Possession Letter","Signed Contract"]},
    {id:"drainage",name:"Kafue Market Drainage Works",client:"Kafue Town Council",start:"2026-05-11",completed:"2026-09-25",status:"Completed",documents:["Completion Certificate","Signed Contract"]}
  ];

  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 2);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Close other Bantu Office tabs and retry."));
      request.onupgradeneeded = (event) => {
        const db = request.result;
        if (event.oldVersion < 1) {
          for (const key of ["expenses", "inbox", "documents", "compliance"]) db.createObjectStore(key, {keyPath:"id"});
          for (const sample of samples) request.transaction.objectStore("expenses").add(sample);
        }
        if (event.oldVersion < 2) {
          const projects = db.createObjectStore("projects", {keyPath:"id"});
          for (const sample of sampleProjects) projects.add(sample);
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
    projects: async () => (await transact("projects", "readonly", table => table.getAll())).sort((a,b) => a.name.localeCompare(b.name)),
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
    expenses: async () => (await transact("expenses", "readonly", table => table.getAll()))
      .sort((a,b) => b.date.localeCompare(a.date) || (b.savedAt || 0) - (a.savedAt || 0)),
    money: (amount) => "K" + amount.toLocaleString("en-ZM", {minimumFractionDigits:2, maximumFractionDigits:2})
  };
})();
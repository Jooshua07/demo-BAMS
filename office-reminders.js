(() => {
  const priorities = ["Low", "Normal", "High"];
  const categories = ["General office","Compliance renewal","Project deadline","Document follow-up","Payment follow-up","Meeting","Other"];
  const {href} = officeShell;

  function state(row, now = new Date()) {
    if (row.completedAt) return "Completed";
    const today = officeDates.localParts(now);
    if (row.due < today.date || (row.due === today.date && row.time && row.time < today.time)) return "Overdue";
    return row.due === today.date ? "Due Today" : "Upcoming";
  }
  function compare(a, b, now = new Date()) {
    const order = {Overdue:0, "Due Today":1, Upcoming:2, Completed:3};
    return order[state(a,now)] - order[state(b,now)] ||
      (a.due + (a.time || "23:59")).localeCompare(b.due + (b.time || "23:59")) ||
      priorities.indexOf(b.priority) - priorities.indexOf(a.priority);
  }
  function dueText(row, now = new Date()) {
    const display = officeDates.format(row.due) + (row.time ? ", " + row.time : "");
    const relative = state(row,now) === "Overdue" && !officeDates.days(row.due,now)
      ? "Overdue today" : officeDates.relative(row.due,now);
    return display + " · " + (row.completedAt ? "Completed" : relative);
  }

  async function dashboard(list) {
    try {
      const rows = (await officeDatabase.list("reminders")).filter(row=>!row.completedAt);
      list.replaceChildren();
      if (!rows.length) {
        const empty = document.createElement("li");
        empty.className = "detail";
        empty.textContent = "No office reminders scheduled.";
        list.append(empty);
        return;
      }
      const now = new Date();
      for (const row of rows.sort((a,b)=>compare(a,b,now)).slice(0,3)) {
        const entry = document.createElement("li");
        const link = document.createElement("a");
        link.href = href("Reminders",{reminder:row.id});
        link.className = "row reminder-dashboard-row";
        const copy = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = row.title;
        const detail = document.createElement("span");
        detail.className = "detail";
        detail.textContent = dueText(row,now);
        copy.append(title,detail);
        link.append(copy);
        if (state(row,now) === "Overdue") {
          const badge = document.createElement("span");
          badge.className = "status urgent";
          badge.textContent = "Overdue";
          link.append(badge);
        }
        entry.append(link);
        list.append(entry);
      }
    } catch {
      const error = document.createElement("li");
      error.textContent = "Reminders are unavailable.";
      list.replaceChildren(error);
    }
  }

  function mount(root) {
    const dialog = document.querySelector("#reminder-dialog");
    const form = dialog.querySelector("form.reminder-form");
    const fields = form.elements;
    const error = dialog.querySelector('[role="alert"]');
    const message = root.querySelector('[role="status"]');
    const list = root.querySelector("#reminder-list");
    const filters = root.querySelectorAll("[data-reminder-filter]");
    const params = new URLSearchParams(location.search);
    let selected = params.get("reminder");
    let mode = selected ? "all" : "open";
    let editing;
    let rows = [];
    let related = new Map();
    fields.category.append(...categories.map(label=>new Option(label,label)));

    function control(label, onClick) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent = label;
      button.onclick = onClick;
      return button;
    }
    function render() {
      const now = new Date();
      for (const button of filters) button.setAttribute("aria-pressed", String(button.dataset.reminderFilter === mode));
      const displayed = rows.filter(row => mode === "all" || (mode === "open" && !row.completedAt) ||
        state(row,now) === mode || (mode === "Upcoming" && state(row,now) === "Due Today"));
      list.replaceChildren();
      for (const row of displayed.sort((a,b)=>compare(a,b,now))) {
        const item = document.createElement("li");
        item.className = "reminder-item";
        item.id = "reminder-" + row.id;
        const title = document.createElement("h3");
        title.textContent = row.title;
        const details = document.createElement("p");
        details.className = "detail";
        details.textContent = [dueText(row,now),row.category,row.priority + " priority"].join(" · ");
        item.append(title,details);
        if (row.notes) {
          const notes = document.createElement("p");
          notes.textContent = row.notes;
          item.append(notes);
        }
        const target = related.get(row.related);
        if (target) {
          const link = document.createElement("a");
          link.href = target.url;
          link.className = "text-button";
          link.textContent = target.label;
          item.append(link);
        }
        const actions = document.createElement("div");
        actions.className = "reminder-actions";
        actions.append(control("Edit", () => openEditor(row)), control(row.completedAt ? "Reopen" : "Mark Complete", event => mutate(event, async () => {
          await officeDatabase.save("reminders", {...row, completedAt:row.completedAt ? "" : new Date().toISOString()});
          message.textContent = row.completedAt ? "Reminder reopened." : "Reminder completed.";
        })), control("Delete", event => {
          if (window.confirm("Delete this reminder?")) mutate(event, async () => {
            await officeDatabase.remove("reminders",row.id);
            message.textContent = "Reminder deleted.";
          });
        }));
        item.append(actions);
        list.append(item);
      }
      if (!displayed.length) {
        const empty = document.createElement("li");
        empty.className = "detail";
        empty.textContent = mode === "open" ? "No office reminders scheduled." : "No reminders match this view.";
        list.append(empty);
      }
    }
    async function load() {
      rows = await officeDatabase.list("reminders");
      render();
    }
    async function mutate(event, run) {
      const button = event.currentTarget;
      button.disabled = true;
      try { await run(); await load(); }
      catch (failure) { message.textContent = "Could not update reminder. " + failure.message; }
      finally { button.disabled = false; }
    }
    function openEditor(row) {
      editing = row;
      form.reset();
      error.textContent = "";
      dialog.querySelector("h2").textContent = row ? "Edit Reminder" : "Add Reminder";
      if (row) for (const name of ["title","notes","due","time","priority","category","related"]) fields[name].value = row[name] || "";
      if (!dialog.open) dialog.showModal();
    }
    root.querySelector("#add-reminder").onclick = () => openEditor();
    for (const button of filters) button.onclick = () => { mode = button.dataset.reminderFilter; render(); };
    form.onsubmit = async event => {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      if (submit.disabled) return;
      const title = fields.title.value.trim();
      if (!title) { error.textContent = "Enter a reminder title."; return; }
      submit.disabled = true;
      try {
        const values = Object.fromEntries(["notes","due","time","priority","category","related"].map(name=>[name,fields[name].value.trim()]));
        if (!Number.isFinite(Date.parse(values.due)) || !priorities.includes(values.priority) ||
          !categories.includes(values.category) || (values.related && !related.has(values.related))) {
          throw new Error("Check the date, priority, category and related record.");
        }
        await officeDatabase.save("reminders", {...editing,...values,id:editing?.id || officeDatabase.newId(),title});
        mode = editing?.completedAt ? "Completed" : "open";
        message.textContent = editing ? "Reminder updated." : "Reminder created.";
        dialog.close();
        await load();
      } catch (failure) { error.textContent = "Could not save reminder. " + failure.message; }
      finally { submit.disabled = false; }
    };
    (async () => {
      const [projects,docs,compliance] = await Promise.all([
        officeDatabase.projects(),officeDatabase.list("documents"),officeDatabase.list("compliance")
      ]);
      for (const [name, records, key, page, param] of [
        ["Projects",projects,"name","Projects","project"], ["Documents",docs,"title","Documents","doc"],
        ["Compliance",compliance,"title","Compliance","record"]
      ]) {
        const group = document.createElement("optgroup");
        group.label = name;
        for (const record of records) {
          const value = page + ":" + record.id;
          const label = record[key];
          related.set(value,{label,url:href(page,{[param]:record.id})});
          group.append(new Option(label,value));
        }
        fields.related.append(group);
      }
      await load();
      if (params.has("new")) openEditor();
      if (selected) {
        const item = document.getElementById("reminder-" + selected);
        if (item) { item.tabIndex = -1; item.focus(); item.scrollIntoView({block:"nearest"}); }
        else message.textContent = "This reminder is unavailable.";
      }
    })().catch(failure=>{ message.textContent = "Could not load reminders. " + failure.message; });
  }

  window.officeReminders = {state, compare, dueText, dashboard, mount};
})();

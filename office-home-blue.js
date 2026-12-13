(() => {
  const blue = document.documentElement.dataset.homeLayout === "blue";
  if (blue) {
    document.querySelector("#home-preview-date").textContent = officeDates.full();
    for (const card of document.querySelectorAll(".home-stat[data-icon]")) {
      card.querySelector(".home-card-label").prepend(officeShell.icon(card.dataset.icon));
    }
    for (const entry of document.querySelectorAll(".office-quick-actions [data-icon]")) {
      entry.prepend(officeShell.icon(entry.dataset.icon));
    }
  } else {
    document.querySelector(".primary").prepend(document.querySelector(".office-quick-actions"));
  }
  function count(id, value) { document.getElementById(id).textContent = value; }
  window.officeHomeBlue = {
    update(pendingCount, projects, compliance) {
      if (!blue) return;
      const now = new Date();
      let overdue = 0, renewals = 0;
      for (const row of compliance) {
        const days = officeDates.days(row.due, now);
        if (days === null) continue;
        if (days < 0) overdue++;
        else if (days <= 30) renewals++;
      }
      count("home-pending-total", pendingCount);
      count("home-active-projects", projects.filter(project => project.status === "Active").length);
      count("home-overdue-total", overdue);
      count("home-renewals-total", renewals);
      document.querySelector("#home-overdue-card").classList.toggle("needs-attention", overdue > 0);
      document.querySelector("#home-renewals-card").classList.toggle("needs-attention", renewals > 0);
    }
  };
})();

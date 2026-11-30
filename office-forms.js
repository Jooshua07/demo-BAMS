(() => {
  for (const select of document.querySelectorAll('dialog select[name="project"]')) {
    const wrapper = document.createElement("span");
    wrapper.className = "project-picker";
    const text = document.createElement("span");
    text.setAttribute("aria-hidden", "true");
    select.before(wrapper);
    wrapper.append(text, select);
    const showName = () => { text.textContent = select.selectedOptions[0]?.textContent || "Choose a project"; };
    select.addEventListener("change", showName);
    select.form.addEventListener("reset", () => queueMicrotask(showName));
    const dialog = select.closest("dialog");
    new MutationObserver(showName).observe(dialog, {attributes:true, attributeFilter:["open"]});
    new MutationObserver(showName).observe(select, {childList:true});
    showName();
  }

  for (const zone of document.querySelectorAll("[data-upload-zone]")) {
    const input = zone.querySelector('input[type="file"]');
    const label = zone.querySelector("[data-file-name]");
    const clear = () => { label.textContent = input.files[0]?.name || ""; };
    input.addEventListener("change", clear);
    input.form.addEventListener("reset", () => { label.textContent = ""; });
    zone.addEventListener("dragover", event => {
      event.preventDefault();
      zone.dataset.dragging = "";
    });
    zone.addEventListener("dragleave", event => {
      if (!zone.contains(event.relatedTarget)) delete zone.dataset.dragging;
    });
    zone.addEventListener("drop", event => {
      event.preventDefault();
      delete zone.dataset.dragging;
      const file = event.dataTransfer.files[0];
      if (!file) return;
      if (file.type !== "application/pdf" && !file.type.startsWith("image/")) {
        label.textContent = "Choose a PDF or image.";
        return;
      }
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", {bubbles:true}));
    });
  }
})();
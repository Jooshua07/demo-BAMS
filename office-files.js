(() => {
  function preview(container, item) {
    container.replaceChildren();
    const url = item.object || item.asset;
    if (!url) {
      container.textContent = "No file attached.";
      return;
    }
    const image = item.mime?.startsWith("image/");
    const viewer = document.createElement(image ? "img" : "iframe");
    viewer.src = url;
    if (image) viewer.alt = item.title;
    else viewer.title = item.title;
    container.append(viewer);
    if (!image) {
      const open = document.createElement("a");
      open.className = "text-button";
      open.href = url;
      open.target = "_blank";
      open.rel = "noopener";
      open.textContent = "Open PDF in a new tab";
      container.append(open);
    }
  }
  function previewButton(button, id, panel, open, activate) {
    button.id = "preview-row-" + id;
    button.setAttribute("aria-controls", panel);
    button.setAttribute("aria-expanded", String(open));
    if (open) button.setAttribute("aria-current", "true");
    button.addEventListener("click", event => {
      activate();
      if (event.detail === 0) document.getElementById(button.id)?.focus({preventScroll:true});
    });
  }
  window.officeFiles = {preview,previewButton};
})();

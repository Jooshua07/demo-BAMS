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
  window.officeFiles = {preview};
})();

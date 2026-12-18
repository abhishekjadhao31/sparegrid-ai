// Extensions can annotate controls after the initial HTML scan, while React
// is still hydrating streamed sections. Leave all other attributes untouched.
const marker = "fdprocessedid";
const controls = "input,button,select,textarea";
function clean(element: Element) {
  if (element.hasAttribute(marker) && element.matches(controls)) {
    element.removeAttribute(marker);
  }
}

function scan(root: ParentNode) {
  root.querySelectorAll("[fdprocessedid]").forEach(clean);
}

scan(document);
const observer = new MutationObserver((changes) => {
  for (const change of changes) {
    if (change.type === "attributes") {
      clean(change.target as Element);
      continue;
    }
    for (const node of change.addedNodes) {
      if (node instanceof Element) {
        clean(node);
        scan(node);
      }
    }
  }
});
observer.observe(document, {
  subtree: true,
  childList: true,
  attributeFilter: [marker],
});
// Limit observation to startup, including slow client bundles.
setTimeout(() => observer.disconnect(), 10_000);

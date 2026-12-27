// Burmese stacks marks above and below the line, so it clips inside the tight
// line heights and truncate/line-clamp boxes the Latin UI uses. Tagging every
// element whose own text is Burmese with lang="my" lets the :lang(my) rule in
// main.css give it room, without each component having to remember textLang().
// Editors are skipped: ProseMirror owns its DOM and re-parses attribute changes.
export default defineNuxtPlugin(() => {
  // Only untag what this plugin tagged: templates set :lang on wrappers whose
  // Burmese sits in child elements (v-html), and that must stay.
  const tagged = new WeakSet<Element>();

  const tagLanguage = (element: Element | null) => {
    if (!element || element === document.documentElement) return;
    if (element.closest('[contenteditable="true"]')) return;
    const ownText = Array.from(element.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent)
      .join('');
    if (textLang(ownText)) {
      if (element.hasAttribute('lang')) return;
      element.setAttribute('lang', 'my');
      tagged.add(element);
    } else if (tagged.has(element)) {
      element.removeAttribute('lang');
      tagged.delete(element);
    }
  };

  const tagSubtree = (root: Node) => {
    if (root.nodeType === Node.TEXT_NODE)
      return tagLanguage(root.parentElement);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const parents = new Set<Element>();
    while (walker.nextNode()) {
      if (walker.currentNode.parentElement)
        parents.add(walker.currentNode.parentElement);
    }
    parents.forEach(tagLanguage);
  };

  tagSubtree(document.body);
  new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'characterData')
        tagLanguage(mutation.target.parentElement);
      else {
        mutation.addedNodes.forEach(tagSubtree);
        if (mutation.removedNodes.length)
          tagLanguage(mutation.target as Element);
      }
    }
  }).observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  });
});

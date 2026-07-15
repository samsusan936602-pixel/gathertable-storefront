type IsolationRecord = { count: number; inert: boolean; ariaHidden: string | null };

const isolationOwnership = new WeakMap<HTMLElement, IsolationRecord>();

export function acquireModalIsolation(elements: Iterable<HTMLElement>) {
  const acquired = Array.from(elements);
  for (const element of acquired) {
    const owned = isolationOwnership.get(element);
    if (owned) {
      owned.count += 1;
      continue;
    }
    isolationOwnership.set(element, {
      count: 1,
      inert: element.hasAttribute("inert"),
      ariaHidden: element.getAttribute("aria-hidden"),
    });
    element.setAttribute("inert", "");
    element.setAttribute("aria-hidden", "true");
  }

  return () => {
    for (const element of acquired) {
      const owned = isolationOwnership.get(element);
      if (!owned) continue;
      owned.count -= 1;
      if (owned.count > 0) continue;
      isolationOwnership.delete(element);
      if (element.hasAttribute("inert")) {
        if (owned.inert) element.setAttribute("inert", "");
        else element.removeAttribute("inert");
      }
      if (element.getAttribute("aria-hidden") === "true") {
        if (owned.ariaHidden === null) element.removeAttribute("aria-hidden");
        else element.setAttribute("aria-hidden", owned.ariaHidden);
      }
    }
  };
}

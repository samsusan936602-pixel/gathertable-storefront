"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Funnel, MagnifyingGlass, X } from "@phosphor-icons/react";
import type { ConsumerProduct } from "@/types/catalog";
import { formatMoney } from "@/lib/catalog";
import { categories, categoryLabels } from "@/lib/categories";
import {
  discoverProducts,
  parseShopState,
  predictProducts,
  serializeShopState,
  type ShopCategory,
  type ShopSort,
  type ShopState,
} from "@/lib/product-discovery";
import { ProductCard } from "./product-card";

function useMediaQuery(query: string, onChange?: (matches: boolean) => void) {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia(query);
    const update = () => {
      setMatches(mediaQuery.matches);
      onChange?.(mediaQuery.matches);
    };
    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, [query, onChange]);

  return matches;
}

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

function useModalIsolation(active: boolean, modalRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const modal = modalRef.current;
    if (!active || !modal) return;

    const outside = new Set<HTMLElement>();
    let branch: HTMLElement = modal;
    let parent = branch.parentElement;

    while (parent) {
      for (const sibling of Array.from(parent.children)) {
        if (!(sibling instanceof HTMLElement) || sibling === branch || sibling.dataset.modalBackdrop !== undefined) continue;
        outside.add(sibling);
      }
      if (parent === document.body) break;
      branch = parent;
      parent = parent.parentElement;
    }

    return acquireModalIsolation(outside);
  }, [active, modalRef]);
}

export function ShopBrowser({ products }: { products: ConsumerProduct[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlKey = searchParams.toString();
  const state = useMemo(() => parseShopState(new URLSearchParams(urlKey)), [urlKey]);
  const pending = useRef<ShopState>(state);
  const latestRequestedSearch = useRef<string | null>(null);
  const outstandingRequestedSearches = useRef(new Set<string>());
  const [pendingState, setPendingState] = useState<ShopState | null>(null);
  const viewState = pendingState ?? state;
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const handleFilterBreakpoint = useCallback((matches: boolean) => {
    if (!matches) setFiltersOpen(false);
  }, []);
  const isFilterDrawer = useMediaQuery("(max-width: 1000px)", handleFilterBreakpoint);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const filterDrawerRef = useRef<HTMLElement>(null);
  const filterCloseRef = useRef<HTMLButtonElement>(null);
  const filterWasOpen = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  useModalIsolation(isFilterDrawer && filtersOpen, filterDrawerRef);
  const categoryCounts = useMemo(() => new Map(categories.map(({ slug }) => [
    slug,
    products.filter((product) => product.category === slug).length,
  ])), [products]);
  const visible = discoverProducts(products, viewState);
  const suggestions = useMemo(
    () => predictProducts(products, viewState.query, 5),
    [viewState.query, products],
  );
  const showSuggestions = suggestionsOpen && Boolean(viewState.query.trim());

  useEffect(() => {
    const canonicalSearch = serializeShopState(state);
    if (outstandingRequestedSearches.current.has(canonicalSearch)) {
      outstandingRequestedSearches.current.delete(canonicalSearch);
      if (canonicalSearch !== latestRequestedSearch.current) return;
    }
    outstandingRequestedSearches.current.clear();
    latestRequestedSearch.current = null;
    pending.current = state;
    // Matching navigation commits and external navigation reconcile transient state.
    setPendingState(null);
  }, [state]);

  useEffect(() => {
    if (!isFilterDrawer) return;
    if (filtersOpen) filterCloseRef.current?.focus();
    else if (filterWasOpen.current) filterTriggerRef.current?.focus();
    filterWasOpen.current = filtersOpen;
  }, [filtersOpen, isFilterDrawer]);

  function updateState(patch: Partial<ShopState>) {
    const nextState = { ...pending.current, ...patch };
    pending.current = nextState;
    setPendingState(nextState);
    const queryString = serializeShopState(nextState);
    latestRequestedSearch.current = queryString;
    outstandingRequestedSearches.current.add(queryString);
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false });
  }

  function chooseCategory(category: ShopCategory) {
    updateState({ category });
    setFiltersOpen(false);
  }

  function closeSuggestions() {
    setSuggestionsOpen(false);
  }

  function handleFilterKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!isFilterDrawer || !filtersOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setFiltersOpen(false);
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(filterDrawerRef.current?.querySelectorAll<HTMLElement>(
      'a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])',
    ) ?? []).filter((element) => {
      if (element.matches(":disabled") || element.hidden) return false;
      if (element.closest('[inert],[aria-hidden="true"]')) return false;
      const style = window.getComputedStyle(element);
      return style.display !== "none" && style.visibility !== "hidden";
    });
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return <div className="shop-layout">
    <button ref={filterTriggerRef} className="filter-toggle button outline" aria-expanded={filtersOpen} aria-controls="shop-filters" onClick={() => setFiltersOpen(!filtersOpen)}><Funnel/> Filters</button>
    {isFilterDrawer && filtersOpen && <button type="button" className="filter-backdrop" data-modal-backdrop aria-label="Close filter drawer" aria-hidden="true" tabIndex={-1} onClick={() => setFiltersOpen(false)}/>} 
    <aside ref={filterDrawerRef} id="shop-filters" className={filtersOpen ? "filters open" : "filters"} role={isFilterDrawer && filtersOpen ? "dialog" : undefined} aria-modal={isFilterDrawer && filtersOpen ? true : undefined} aria-labelledby="shop-filters-title" aria-hidden={isFilterDrawer && !filtersOpen ? true : undefined} inert={isFilterDrawer && !filtersOpen ? true : undefined} onKeyDown={handleFilterKeyDown}>
      <div className="filter-head"><h2 id="shop-filters-title">Shop by</h2><button ref={filterCloseRef} aria-label="Close filters" onClick={() => setFiltersOpen(false)}><X/></button></div>
      <button className={viewState.category === "all" ? "active" : ""} onClick={() => chooseCategory("all")}>All accessories <span>{products.length}</span></button>
      {categories.map((item) => <button key={item.slug} className={viewState.category === item.slug ? "active" : ""} onClick={() => chooseCategory(item.slug)}>{item.name}<span>{categoryCounts.get(item.slug)}</span></button>)}
    </aside>
    <div className="shop-results">
      <div className="shop-tools">
        <div
          className="predictive-search"
          onFocus={() => { if (viewState.query.trim()) setSuggestionsOpen(true); }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) closeSuggestions();
          }}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !showSuggestions) return;
            event.preventDefault();
            searchInputRef.current?.focus();
            closeSuggestions();
          }}
        >
          <label><MagnifyingGlass/><input ref={searchInputRef} aria-label="Search products" aria-controls={showSuggestions ? "search-suggestions" : undefined} aria-describedby="search-suggestion-instructions" value={viewState.query} onChange={(event) => { updateState({ query: event.target.value }); setSuggestionsOpen(Boolean(event.target.value.trim())); }} placeholder="Search the collection"/></label>
          <span id="search-suggestion-instructions" className="sr-only">Suggestions appear below as product links. Use Tab to move through them.</span>
          {showSuggestions && <div className="suggestion-panel">
            <div className="sr-only" role="status" aria-live="polite">{suggestions.length} {suggestions.length === 1 ? "suggestion" : "suggestions"} available for &quot;{viewState.query.trim()}&quot;</div>
            {suggestions.length ? <ul id="search-suggestions" aria-label="Search suggestions">
              {suggestions.map((product) => <li key={product.id}>
                <Link href={`/product/${product.slug}/`}>
                  <Image src={product.images[0]} alt="" width={72} height={72}/>
                  <span className="suggestion-copy"><strong>{product.title}</strong><small>{categoryLabels[product.category]}</small></span>
                  <span className="suggestion-price">{formatMoney(product.price)}</span>
                </Link>
              </li>)}
            </ul> : <p id="search-suggestions" className="suggestion-empty">No matching products.</p>}
          </div>}
        </div>
        <span>{visible.length} pieces</span>
        <select value={viewState.sort} onChange={(event) => updateState({ sort: event.target.value as ShopSort })} aria-label="Sort products"><option value="featured">Featured</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
      </div>
      {visible.length ? <div className="product-grid">{visible.map((product) => <ProductCard product={product} key={product.id}/>)}</div> : <div className="no-results"><h2>No gear found.</h2><p>Try a different category or search.</p></div>}
    </div>
  </div>;
}

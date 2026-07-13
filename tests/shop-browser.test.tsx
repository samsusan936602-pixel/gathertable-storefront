import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acquireModalIsolation, ShopBrowser } from "@/components/shop-browser";
import { StoreProvider } from "@/components/store-provider";
import type { CategorySlug, ConsumerProduct } from "@/types/catalog";

const navigation = vi.hoisted(() => ({
  pathname: "/shop/",
  replace: vi.fn(),
  search: "",
}));
const viewport = vi.hoisted(() => ({ mobile: true }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

function product(id: string, title: string, category: CategorySlug, price: number): ConsumerProduct {
  return {
    id,
    slug: id,
    sku: `SKU-${id}`,
    title,
    description: "Tabletop accessory",
    category,
    price,
    images: [`/${id}.webp`],
    materials: ["Acrylic"],
    colors: ["Blue"],
    specs: {},
    options: [], variants: [],
  };
}

const fixtures = [
  product("token-low", "Dry Erase Tokens", "game-night", 1299),
  product("token-high", "Premium Counters", "game-night", 2499),
  product("travel-tray", "Travel Tray", "rpg-accessories", 1899),
];

afterEach(cleanup);

function renderBrowser(products = fixtures) {
  return render(<StoreProvider><ShopBrowser products={products} /></StoreProvider>);
}

const predictionFixtures = Array.from({ length: 7 }, (_, index) =>
  product(`token-${index + 1}`, `Token Set ${index + 1}`, "game-night", 1000 + index * 100),
);

describe("ShopBrowser URL state", () => {
  beforeEach(() => {
    navigation.pathname = "/shop/";
    navigation.search = "";
    navigation.replace.mockReset();
    viewport.mobile = true;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      get matches() { return query === "(max-width: 1000px)" && viewport.mobile; },
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    localStorage.clear();
  });

  it("restores controls and results from URL state", () => {
    navigation.search = "category=game-night&query=token&sort=low";
    renderBrowser();

    expect(screen.getByRole("textbox", { name: /search products/i })).toHaveValue("token");
    expect(screen.getByRole("combobox", { name: /sort products/i })).toHaveValue("low");
    expect(screen.getByRole("button", { name: /game night/i, hidden: true })).toHaveClass("active");
    expect(screen.getByRole("heading", { name: "Dry Erase Tokens" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Travel Tray" })).not.toBeInTheDocument();
  });

  it("preserves the complete query during per-keystroke URL updates", async () => {
    navigation.search = "category=game-night&sort=low";
    renderBrowser();
    const user = userEvent.setup();

    await user.type(screen.getByRole("textbox", { name: /search products/i }), "tray");

    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/shop/?category=game-night&query=tray&sort=low",
      { scroll: false },
    );
  });

  it("preserves a pending category when sort changes before navigation rerenders", () => {
    navigation.search = "query=token&sort=high";
    renderBrowser();

    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByRole("button", { name: /game night/i }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/shop/?category=game-night&query=token&sort=high",
      { scroll: false },
    );

    fireEvent.change(screen.getByRole("combobox", { name: /sort products/i }), { target: { value: "low" } });
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/shop/?category=game-night&query=token&sort=low",
      { scroll: false },
    );
  });

  it("updates results, category, and sort optimistically before navigation commits", async () => {
    renderBrowser();
    const user = userEvent.setup();

    const input = screen.getByRole("textbox", { name: /search products/i });
    await user.type(input, "token");
    expect(screen.getByRole("heading", { name: "Dry Erase Tokens" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Travel Tray" })).not.toBeInTheDocument();

    await user.clear(input);
    await user.selectOptions(screen.getByRole("combobox", { name: /sort products/i }), "low");
    expect(screen.getByRole("combobox", { name: /sort products/i })).toHaveValue("low");
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([
      "Dry Erase Tokens", "Travel Tray", "Premium Counters",
    ]);

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.click(screen.getByRole("button", { name: /rpg accessories/i }));
    expect(screen.getByRole("button", { name: /rpg accessories/i, hidden: true })).toHaveClass("active");
    expect(screen.getByRole("heading", { name: "Travel Tray" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Dry Erase Tokens" })).not.toBeInTheDocument();
  });

  it("ignores stale URL commits, reconciles the latest commit, then accepts external navigation", async () => {
    const view = renderBrowser();
    const user = userEvent.setup();
    const input = screen.getByRole("textbox", { name: /search products/i });
    await user.type(input, "tr");

    navigation.search = "query=t";
    view.rerender(<StoreProvider><ShopBrowser products={fixtures} /></StoreProvider>);
    expect(input).toHaveValue("tr");

    navigation.search = "query=tr";
    view.rerender(<StoreProvider><ShopBrowser products={fixtures} /></StoreProvider>);
    expect(input).toHaveValue("tr");

    navigation.search = "query=travel";
    view.rerender(<StoreProvider><ShopBrowser products={fixtures} /></StoreProvider>);
    expect(input).toHaveValue("travel");
    expect(screen.getByRole("heading", { name: "Travel Tray" })).toBeInTheDocument();
  });

  it("accepts unrelated external navigation while the latest replace is still pending", async () => {
    const view = renderBrowser();
    const user = userEvent.setup();
    const input = screen.getByRole("textbox", { name: /search products/i });
    await user.type(input, "tr");

    navigation.search = "category=game-night&query=token&sort=high";
    view.rerender(<StoreProvider><ShopBrowser products={fixtures} /></StoreProvider>);

    expect(input).toHaveValue("token");
    expect(screen.getByRole("combobox", { name: /sort products/i })).toHaveValue("high");
    expect(screen.getByRole("button", { name: /game night/i, hidden: true })).toHaveClass("active");
    expect(screen.getByRole("heading", { name: "Dry Erase Tokens" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Travel Tray" })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: /sort products/i }), "low");
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/shop/?category=game-night&query=token&sort=low",
      { scroll: false },
    );
  });

  it("collapses default state to the pathname", () => {
    navigation.search = "category=game-night";
    renderBrowser();

    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByRole("button", { name: /all accessories/i }));

    expect(navigation.replace).toHaveBeenLastCalledWith("/shop/", { scroll: false });
  });

  it("closes the mobile filter after choosing a category", () => {
    const { container } = renderBrowser();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    expect(container.querySelector("aside")).toHaveClass("open");

    fireEvent.click(screen.getByRole("button", { name: /game night/i }));

    expect(container.querySelector("aside")).not.toHaveClass("open");
  });

  it("exposes drawer state and keeps closed filter controls inaccessible", async () => {
    renderBrowser();
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "Filters" });
    const drawer = screen.getByRole("complementary", { hidden: true });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAttribute("aria-controls", drawer.id);
    expect(drawer).toHaveAttribute("aria-hidden", "true");
    expect(drawer).toHaveAttribute("inert");

    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("dialog", { name: "Shop by" })).toBe(drawer);
    expect(drawer).toHaveAttribute("aria-modal", "true");
    expect(drawer).not.toHaveAttribute("aria-hidden");
    expect(drawer).not.toHaveAttribute("inert");
    expect(trigger).toHaveAttribute("aria-hidden", "true");
    expect(trigger).toHaveAttribute("inert");
    expect(document.querySelector(".shop-results")).toHaveAttribute("aria-hidden", "true");
    expect(document.querySelector(".shop-results")).toHaveAttribute("inert");
    expect(screen.getByRole("button", { name: "Close filters" })).toHaveFocus();
  });

  it("keeps focus inside the open mobile drawer and closes from its backdrop", async () => {
    renderBrowser();
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "Filters" });
    await user.click(trigger);

    const close = screen.getByRole("button", { name: "Close filters" });
    const categoryButtons = within(screen.getByRole("dialog", { name: "Shop by" })).getAllByRole("button");
    const lastCategory = categoryButtons.at(-1)!;

    expect(close).toHaveFocus();
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(lastCategory).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();

    const drawerLink = document.createElement("a");
    drawerLink.href = "#drawer-help";
    drawerLink.textContent = "Drawer help";
    screen.getByRole("dialog", { name: "Shop by" }).append(drawerLink);
    drawerLink.focus();
    await user.tab();
    expect(close).toHaveFocus();

    const backdrop = document.querySelector<HTMLButtonElement>(".filter-backdrop")!;
    expect(backdrop).toHaveAttribute("aria-hidden", "true");
    await user.click(backdrop);
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("ref-counts overlapping isolation owners and preserves divergent external changes", () => {
    const background = document.createElement("div");
    background.setAttribute("aria-hidden", "false");
    document.body.append(background);

    const releaseFirst = acquireModalIsolation([background]);
    const releaseSecond = acquireModalIsolation([background]);
    expect(background).toHaveAttribute("inert");
    expect(background).toHaveAttribute("aria-hidden", "true");

    releaseFirst();
    expect(background).toHaveAttribute("inert");
    expect(background).toHaveAttribute("aria-hidden", "true");

    background.removeAttribute("inert");
    background.setAttribute("aria-hidden", "external");
    releaseSecond();
    expect(background).not.toHaveAttribute("inert");
    expect(background).toHaveAttribute("aria-hidden", "external");
    background.remove();
  });

  it("clears an open drawer when switching to desktop mode", async () => {
    const listeners = new Set<() => void>();
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      get matches() { return query === "(max-width: 1000px)" && viewport.mobile; },
      media: query,
      onchange: null,
      addEventListener: (_name: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_name: string, listener: () => void) => listeners.delete(listener),
      addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    renderBrowser();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByRole("dialog", { name: "Shop by" })).toBeInTheDocument();

    viewport.mobile = false;
    listeners.forEach((listener) => listener());

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Filters" })).toHaveAttribute("aria-expanded", "false");
      expect(screen.getByRole("complementary")).not.toHaveClass("open");
    });
  });

  it("isolates and exactly restores every ancestor-level branch outside the mobile modal", async () => {
    const user = userEvent.setup();
    render(<>
      <header data-testid="site-header" aria-hidden="false">Header controls</header>
      <main>
        <section data-testid="shop-hero">Shop hero</section>
        <StoreProvider><ShopBrowser products={fixtures} /></StoreProvider>
      </main>
      <footer data-testid="site-footer" inert>Footer links</footer>
    </>);

    await user.click(screen.getByRole("button", { name: "Filters" }));

    expect(screen.getByTestId("site-header")).toHaveAttribute("inert");
    expect(screen.getByTestId("site-header")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByTestId("shop-hero")).toHaveAttribute("inert");
    expect(screen.getByTestId("shop-hero")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByTestId("site-footer")).toHaveAttribute("inert");
    expect(screen.getByTestId("site-footer")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("dialog", { name: "Shop by" })).not.toHaveAttribute("inert");

    await user.keyboard("{Escape}");

    expect(screen.getByTestId("site-header")).not.toHaveAttribute("inert");
    expect(screen.getByTestId("site-header")).toHaveAttribute("aria-hidden", "false");
    expect(screen.getByTestId("shop-hero")).not.toHaveAttribute("inert");
    expect(screen.getByTestId("shop-hero")).not.toHaveAttribute("aria-hidden");
    expect(screen.getByTestId("site-footer")).toHaveAttribute("inert");
    expect(screen.getByTestId("site-footer")).not.toHaveAttribute("aria-hidden");
  });

  it("keeps the closed desktop sidebar exposed and interactive", async () => {
    viewport.mobile = false;
    renderBrowser();
    const sidebar = screen.getByRole("complementary");

    expect(sidebar).not.toHaveAttribute("role");
    expect(sidebar).not.toHaveAttribute("aria-modal");
    expect(sidebar).not.toHaveAttribute("aria-hidden");
    expect(sidebar).not.toHaveAttribute("inert");
    expect(screen.queryByRole("button", { name: "Close filter drawer" })).not.toBeInTheDocument();
    expect(document.querySelector(".shop-results")).not.toHaveAttribute("aria-hidden");
    expect(document.querySelector(".shop-results")).not.toHaveAttribute("inert");
    fireEvent.click(screen.getByRole("button", { name: /game night/i }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/shop/?category=game-night",
      { scroll: false },
    );
  });

  it("closes the drawer with Escape and restores focus to its trigger", async () => {
    renderBrowser();
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "Filters" });
    await user.click(trigger);
    expect(screen.getByRole("button", { name: "Close filters" })).toHaveFocus();

    await user.keyboard("{Escape}");

    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("derives controls and results again when search params change", () => {
    navigation.search = "category=game-night&query=token&sort=low";
    const view = renderBrowser();
    expect(screen.getByText("Dry Erase Tokens")).toBeInTheDocument();

    navigation.search = "category=rpg-accessories&query=travel&sort=high";
    view.rerender(<StoreProvider><ShopBrowser products={fixtures} /></StoreProvider>);

    expect(screen.getByRole("textbox", { name: /search products/i })).toHaveValue("travel");
    expect(screen.getByRole("combobox", { name: /sort products/i })).toHaveValue("high");
    expect(screen.getByRole("button", { name: /rpg accessories/i, hidden: true })).toHaveClass("active");
    expect(screen.getByText("Travel Tray")).toBeInTheDocument();
    expect(screen.queryByText("Dry Erase Tokens")).not.toBeInTheDocument();
  });

  it("retains the no-results message", () => {
    navigation.search = "query=missing";
    renderBrowser();

    expect(screen.getByRole("heading", { name: "No gear found." })).toBeInTheDocument();
    expect(screen.getByText("Try a different category or search.")).toBeInTheDocument();
  });

  describe("predictive search", () => {
    it("shows at most five rich, linked suggestions and announces the result count", async () => {
      renderBrowser(predictionFixtures);
      const user = userEvent.setup();

      await user.type(screen.getByRole("textbox", { name: /search products/i }), "token");

      const suggestions = screen.getByRole("list", { name: "Search suggestions" });
      const input = screen.getByRole("textbox", { name: /search products/i });
      expect(suggestions).toHaveAttribute("id", "search-suggestions");
      expect(input).toHaveAttribute("aria-controls", suggestions.id);
      expect(input).toHaveAttribute("aria-describedby", "search-suggestion-instructions");
      expect(screen.getByText(/suggestions appear below as product links/i)).toHaveClass("sr-only");
      const links = within(suggestions).getAllByRole("link");
      expect(links).toHaveLength(5);
      expect(links[0]).toHaveAttribute("href", "/product/token-1");
      expect(links[0].querySelector("img")).toHaveAttribute("alt", "");
      expect(within(links[0]).getByText("Token Set 1")).toBeInTheDocument();
      expect(within(links[0]).getByText("Game Night")).toBeInTheDocument();
      expect(within(links[0]).getByText("$10.00")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent('5 suggestions available for "token"');
    });

    it("keeps blank searches hidden, reports no matches, and hides again when cleared", async () => {
      renderBrowser();
      const user = userEvent.setup();
      const input = screen.getByRole("textbox", { name: /search products/i });

      await user.click(input);
      await user.type(input, "   ");
      expect(input).not.toHaveAttribute("aria-controls");
      expect(screen.queryByRole("list", { name: "Search suggestions" })).not.toBeInTheDocument();

      await user.clear(input);
      await user.type(input, "missing");
      expect(screen.getByText("No matching products.")).toBeInTheDocument();

      await user.clear(input);
      expect(screen.queryByText("No matching products.")).not.toBeInTheDocument();
    });

    it("stays open while focus moves to a result, supports its native link, and closes outside", async () => {
      renderBrowser();
      const user = userEvent.setup();
      const input = screen.getByRole("textbox", { name: /search products/i });
      await user.type(input, "travel");
      const link = within(screen.getByRole("list", { name: "Search suggestions" })).getByRole("link");
      const clicked = vi.fn((event: MouseEvent) => event.preventDefault());
      link.addEventListener("click", clicked);

      await user.click(link);
      expect(clicked).toHaveBeenCalledOnce();
      expect(link).toHaveFocus();
      expect(screen.getByRole("list", { name: "Search suggestions" })).toBeInTheDocument();

      await user.click(screen.getByRole("combobox", { name: /sort products/i }));
      expect(screen.queryByRole("list", { name: "Search suggestions" })).not.toBeInTheDocument();
    });

    it("closes with Escape, restores input focus, and preserves the query", async () => {
      renderBrowser();
      const user = userEvent.setup();
      const input = screen.getByRole("textbox", { name: /search products/i });
      await user.type(input, "travel");
      await user.tab();

      await user.keyboard("{Escape}");

      expect(input).toHaveFocus();
      expect(input).toHaveValue("travel");
      expect(screen.queryByRole("list", { name: "Search suggestions" })).not.toBeInTheDocument();
    });
  });
});

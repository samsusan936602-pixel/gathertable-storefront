import { expect, test } from "@playwright/test";

test("guest can browse a product, add it to cart, and load embedded Stripe checkout", async ({ page }) => {
  await page.goto("https://elvorace.com/shop", { waitUntil: "domcontentloaded" });

  const firstProduct = page.locator("a[href^='/product/']").first();
  await expect(firstProduct).toBeVisible();
  await firstProduct.click();
  await page.waitForURL("**/product/**");

  await page.getByRole("button", { name: /Add to bag/i }).first().click();
  await expect.poll(async () => {
    const raw = await page.evaluate(() => localStorage.getItem("gathertable-cart"));
    return raw ? JSON.parse(raw).length : 0;
  }).toBeGreaterThan(0);

  const checkoutResponse = page.waitForResponse((response) =>
    response.url().includes("/api/checkout/") && response.request().method() === "POST" && response.status() !== 308,
  );
  await page.goto("https://elvorace.com/checkout", { waitUntil: "domcontentloaded" });

  await expect(page.getByText("Your cart is empty")).toHaveCount(0);
  await expect(page.locator("#stripe-embedded-checkout")).toBeAttached();
  await expect((await checkoutResponse).status()).toBe(201);
  await expect.poll(async () => page.locator("iframe[src*='stripe.com'], iframe[name*='stripe']").count(), { timeout: 30000 })
    .toBeGreaterThan(0);
  await expect(page.locator(".form-error")).toHaveCount(0);
});

test("signed-in buyer can add a product to cart and load embedded Stripe checkout", async ({ page }) => {
  const email = `checkout-test-${Date.now()}@example.com`;
  const password = "CheckoutTest123!";
  await page.goto("https://elvorace.com/", { waitUntil: "domcontentloaded" });
  const register = await page.request.post("https://elvorace.com/api/auth/register/", {
    data: { email, password, firstName: "Checkout", lastName: "Tester" },
  });
  expect(register.status()).toBe(201);

  await page.goto("https://elvorace.com/shop", { waitUntil: "domcontentloaded" });
  await page.locator("a[href^='/product/']").first().click();
  await page.waitForURL("**/product/**");
  await page.getByRole("button", { name: /Add to bag/i }).first().click();
  await expect.poll(async () => {
    const raw = await page.evaluate(() => localStorage.getItem("gathertable-cart"));
    return raw ? JSON.parse(raw).length : 0;
  }).toBeGreaterThan(0);

  const checkoutResponse = page.waitForResponse((response) =>
    response.url().includes("/api/checkout/") && response.request().method() === "POST" && response.status() !== 308,
  );
  await page.goto("https://elvorace.com/checkout", { waitUntil: "domcontentloaded" });

  await expect(page.getByText("Your cart is empty")).toHaveCount(0);
  await expect(page.locator("#stripe-embedded-checkout")).toBeAttached();
  await expect((await checkoutResponse).status()).toBe(201);
  await expect.poll(async () => page.locator("iframe[src*='stripe.com'], iframe[name*='stripe']").count(), { timeout: 30000 })
    .toBeGreaterThan(0);
  await expect(page.locator(".form-error")).toHaveCount(0);
});

/**
 * End-to-end against a REAL local chain (gnodev, chain id "dev").
 * Every write is a signed transaction (gnokey, local dev keys only); every
 * assertion about state is a real vm/qeval read. Nothing here is mocked
 * except the wallet's UI (the Adena stand-in forwards to gnokey).
 *
 * Run: FX_E2E_GNODEV=1 FX_GNOKEY_HOME=... FX_GNOKEY_KEYS='{"g1..":"devtest",...}'
 *      FX_GNOKEY_PASSWORD=... npx playwright test --project=gnodev
 */
import { ADDR, envSigner, expect, PKG, qeval, test } from "./fixtures";

type Ev = { id: string; type: string; author: string; reviewState?: string; decision?: string };

async function register(page: import("@playwright/test").Page) {
  await page.goto("/app/assets/new");
  await page.getByLabel("Make").fill("Toyota");
  await page.getByLabel("Model", { exact: true }).fill("Hilux");
  await page.getByLabel("Model year").fill("2019");
  await page.getByLabel("Current odometer (km)").fill("84210");
  await page.getByRole("button", { name: "Sign and register" }).click();
  await expect(page).toHaveURL(/\/app\/assets\/FX-[0-9A-Z]{10}$/, { timeout: 60_000 });
  return page.url().split("/").pop()!;
}

async function events(id: string): Promise<Ev[]> {
  return JSON.parse(await qeval(`ListEvents("${id}", 0, 50)`)).items as Ev[];
}

test.describe.configure({ timeout: 240_000 });

test("full lifecycle on a real chain: register, grant, technician record, owner review, transfer, public verify", async ({ page, wallet }) => {
  await page.goto("/app");
  await expect(page.getByText(/Read from dev/)).toBeVisible().catch(() => undefined);
  const id = await register(page);
  const asset = JSON.parse(await qeval(`GetAsset("${id}")`));
  expect(asset.owner).toBe(ADDR.owner);
  expect(asset.initialMeter).toBe(84210);

  await page.getByRole("tab", { name: "Permissions" }).click();
  await page.getByLabel("Technician address").fill(ADDR.technician);
  await page.getByRole("button", { name: "Sign grant" }).click();
  await expect(page.getByText("Confirmed on-chain")).toBeVisible({ timeout: 90_000 });

  await wallet.setAccount(ADDR.technician);
  await page.goto("/app/work");
  await expect(page.getByText(id)).toBeVisible();
  await page.goto(`/app/assets/${id}`);
  await page.getByRole("button", { name: "Service record" }).click();
  await page.getByLabel("Odometer (km)").fill("86000");
  await page.getByLabel("Summary").fill("Brake pads replaced");
  await page.getByRole("button", { name: "Sign and submit" }).click();
  await expect(page.getByText("Confirmed on-chain")).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: "Close", exact: true }).click();
  const svc = (await events(id)).find((e) => e.type === "service")!;
  expect(svc.author).toBe(ADDR.technician);

  await wallet.setAccount(ADDR.owner);
  await page.goto(`/app/assets/${id}`);
  await page.getByRole("button", { name: "Review" }).click();
  await page.getByLabel("Confirm").check();
  await page.getByRole("button", { name: "Sign review" }).click();
  await expect(page.getByText("Confirmed on-chain")).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: "Close", exact: true }).click();
  expect((await events(id)).filter((e) => e.type === "review")).toHaveLength(1);

  await page.goto(`/app/assets/${id}?tab=transfer`);
  await page.getByLabel("Recipient address").fill(ADDR.buyer);
  await page.getByLabel(/I understand/).check();
  await page.getByRole("button", { name: "Sign transfer offer" }).click();
  await expect(page.getByText("Confirmed on-chain")).toBeVisible({ timeout: 90_000 });
  await wallet.setAccount(ADDR.buyer);
  await page.goto(`/app/assets/${id}?tab=transfer`);
  await page.getByRole("button", { name: "Accept ownership" }).click();
  await expect(page.getByText("Confirmed on-chain")).toBeVisible({ timeout: 90_000 });
  const after = JSON.parse(await qeval(`GetAsset("${id}")`));
  expect(after.owner).toBe(ADDR.buyer);
  const perms = JSON.parse(await qeval(`GetPermissions("${id}")`));
  expect(JSON.stringify(perms)).toContain("ownership_transferred");

  // Public verification: no wallet involved.
  await wallet.setAccount(null);
  await page.goto(`/verify/${id}`);
  await expect(page.getByText("Brake pads replaced")).toBeVisible();
  await expect(page.getByText(/sample/i)).toHaveCount(0);
});

test("a stale permission is rejected by the realm, and the UI shows the realm's reason", async ({ page, wallet }) => {
  await page.goto("/app");
  const id = await register(page);
  const sign = envSigner();
  const granted = await sign(ADDR.owner, "GrantTechnician", [id, ADDR.technician]);
  expect(granted.ok).toBe(true);

  await wallet.setAccount(ADDR.technician);
  await page.goto(`/app/assets/${id}`);
  await page.getByRole("button", { name: "Service record" }).click();
  await page.getByLabel("Odometer (km)").fill("85000");
  await page.getByLabel("Summary").fill("Oil and filter");

  // The owner revokes access while the technician's form is open.
  const revoked = await sign(ADDR.owner, "RevokeTechnician", [id, ADDR.technician, "test revoke"]);
  expect(revoked.ok).toBe(true);

  await page.getByRole("button", { name: "Sign and submit" }).click();
  await expect(page.getByText(/The realm rejected the transaction: .*not the owner or an authorised technician/)).toBeVisible({ timeout: 90_000 });
  expect((await events(id)).some((e) => e.type === "service")).toBe(false);
  expect(PKG).toBe("gno.land/r/dev/fixtrace");
});

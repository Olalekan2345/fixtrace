import path from "node:path";
import { fileURLToPath } from "node:url";
import { ADDR, expect, test } from "./fixtures";

const SAMPLES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../samples");

async function register(page: import("@playwright/test").Page, opts: { make?: string; vin?: string } = {}) {
  await page.goto("/app/assets/new");
  await page.getByLabel("Make").fill(opts.make ?? "Toyota");
  await page.getByLabel("Model", { exact: true }).fill("Hilux");
  await page.getByLabel("Model year").fill("2019");
  await page.getByLabel("Current odometer (km)").fill("84210");
  if (opts.vin) {
    await page.getByLabel(/VIN or serial number/).fill(opts.vin);
    await page.getByRole("button", { name: "Next: disclosure card" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download disclosure card" }).click();
    await download;
  }
  await page.getByRole("button", { name: "Sign and register" }).click();
  await expect(page).toHaveURL(/\/app\/assets\/FX-[0-9A-Z]{10}$/);
  return page.url().split("/").pop()!;
}

test.describe("public verification", () => {
  test("landing shows live counts read from the realm, not made-up numbers", async ({ page, realm }) => {
    await page.goto("/");
    await expect(page.getByText(/Read from\s+dev\s+just now/)).toContainText("0 passports");
    realm!.call(ADDR.owner, "RegisterAsset", ["FX-0000000001", "vehicle", "Toyota", "Hilux", "2019", "km", "100", ""]);
    await page.reload();
    await expect(page.getByText(/Read from/)).toContainText("1 passports, 1 recorded events");
  });

  test("sample passport is labelled and evidence can be checked locally", async ({ page }) => {
    await page.goto("/verify/SAMPLE-HILUX");
    await expect(page.getByText("Sample passport: illustrative data, not recorded on any chain.")).toBeVisible();
    await expect(page.getByText("Meter reading lower than earlier accepted record").first()).toBeVisible();
    const card = page.locator("li#EV-SAMPLE000003");
    await expect(card.getByText("Simulated data")).toBeVisible();
    await expect(card.getByText("Sample data, not on-chain")).toBeVisible();
    await card.getByRole("button", { name: "Evidence" }).click();
    await card.locator('input[type="file"]').setInputFiles(path.join(SAMPLES, "vehicle-obd-simulated.json"));
    await expect(card.getByText("Evidence matches")).toBeVisible();
    await card.locator('input[type="file"]').setInputFiles(path.join(SAMPLES, "vehicle-obd-simulated.csv"));
    await expect(card.getByText("Evidence does not match")).toBeVisible();
  });

  test("history export downloads what was read, labelled as sample", async ({ page }) => {
    await page.goto("/app/assets/SAMPLE-HILUX?tab=passport");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download history (JSON)" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("fixtrace-SAMPLE-HILUX-history-SAMPLE.json");
    const body = JSON.parse(await (await import("node:fs/promises")).readFile((await file.path())!, "utf8"));
    expect(body.format).toBe("fixtrace.history-export/v1");
    expect(body.source.kind).toBe("sample");
    expect(body.asset.id).toBe("SAMPLE-HILUX");
    expect(body.events.length).toBeGreaterThan(0);
  });

  test("unknown passport and invalid ID are handled without a wallet", async ({ page }) => {
    await page.goto("/verify/FX-ZZZZZZZZZZ");
    await expect(page.getByText("No passport with this ID")).toBeVisible();
    await page.goto("/verify/not-an-id");
    await expect(page.getByText(/not a FIXTRACE passport ID/)).toBeVisible();
  });
});

test.describe("owner and technician flows", () => {
  test("register with identifier commitment, add service, verify publicly", async ({ page, wallet, realm }) => {
    await page.goto("/app");
    const id = await register(page, { vin: "JTDKB20U793123456" });
    const asset = realm!.assets.get(id)!;
    expect(asset.commitment).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(wallet.calls)).not.toContain("JTDKB20U793123456"); // VIN never sent

    await page.getByRole("button", { name: "Service record" }).click();
    await page.getByLabel("Odometer (km)").fill("85000");
    await page.getByLabel("Summary").fill("Oil and filter changed");
    await page.getByRole("button", { name: "Sign and submit" }).click();
    await expect(page.getByText("Confirmed on-chain")).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByText("Oil and filter changed")).toBeVisible();
    await expect(page.getByText("Owner-reported (no independent signature)")).toBeVisible();

    await page.goto(`/verify/${id}`);
    await expect(page.getByText("Oil and filter changed")).toBeVisible();
    await expect(page.getByText("Recorded on-chain").first()).toBeVisible();
  });

  test("technician record awaits review; dispute needs a reason", async ({ page, wallet, realm }) => {
    await page.goto("/app");
    const id = await register(page);
    await page.getByRole("tab", { name: "Permissions" }).click();
    await page.getByLabel("Technician address").fill(ADDR.technician);
    await page.getByRole("button", { name: "Sign grant" }).click();
    await expect(page.getByText("Confirmed on-chain")).toBeVisible();

    await wallet.setAccount(ADDR.technician);
    await page.goto("/app/work");
    await expect(page.getByText(id)).toBeVisible();
    await page.goto(`/app/assets/${id}`);
    await page.getByRole("button", { name: "Service record" }).click();
    await page.getByLabel("Odometer (km)").fill("86000");
    await page.getByLabel("Summary").fill("Brake pads replaced");
    await page.getByRole("button", { name: "Sign and submit" }).click();
    await expect(page.getByText("Confirmed on-chain")).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("tabpanel", { name: "History" }).getByText("Awaiting owner review")).toBeVisible();

    await wallet.setAccount(ADDR.owner);
    await page.goto(`/app/assets/${id}`);
    await page.getByRole("button", { name: "Review" }).click();
    await page.getByLabel("Dispute").check();
    await page.getByRole("button", { name: "Sign review" }).click();
    await expect(page.getByRole("alert")).toContainText("Explain why you dispute this record");
    await page.getByLabel("Reason (required)").fill("No workshop visit on that date");
    await page.getByRole("button", { name: "Sign review" }).click();
    await expect(page.getByText("Confirmed on-chain")).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("tabpanel", { name: "History" }).getByText("Disputed by owner")).toBeVisible();
    await expect(page.getByText("Record disputed by the owner", { exact: true })).toBeVisible();
    expect(realm!.assets.get(id)!.events.filter((e) => e.type === "review")).toHaveLength(1);
  });

  test("transfer resets technician access", async ({ page, wallet, realm }) => {
    await page.goto("/app");
    const id = await register(page);
    realm!.call(ADDR.owner, "GrantTechnician", [id, ADDR.technician]);
    await page.goto(`/app/assets/${id}?tab=transfer`);
    await page.getByLabel("Recipient address").fill(ADDR.buyer);
    await page.getByLabel(/I understand/).check();
    await page.getByRole("button", { name: "Sign transfer offer" }).click();
    await expect(page.getByText("Confirmed on-chain")).toBeVisible();

    await wallet.setAccount(ADDR.buyer);
    await page.goto("/app");
    await expect(page.getByText("Incoming transfers (1)")).toBeVisible();
    await page.goto(`/app/assets/${id}?tab=transfer`);
    await page.getByRole("button", { name: "Accept ownership" }).click();
    await expect(page.getByText("Confirmed on-chain")).toBeVisible();
    const a = realm!.assets.get(id)!;
    expect(a.owner).toBe(ADDR.buyer);
    expect(a.grants.every((g) => !g.active && g.revokeReason === "ownership_transferred")).toBe(true);
  });
});

test.describe("wallet states", () => {
  test("rejection, insufficient funds and wrong network are reported, nothing is recorded", async ({ page, wallet, realm }) => {
    await page.goto("/app");
    const id = await register(page);
    const before = realm!.assets.get(id)!.events.length;

    await page.getByRole("button", { name: "Service record" }).click();
    await page.getByLabel("Odometer (km)").fill("85000");
    await page.getByLabel("Summary").fill("Test");
    wallet.failNext("reject");
    await page.getByRole("button", { name: "Sign and submit" }).click();
    await expect(page.getByText("Rejected in wallet")).toBeVisible();

    wallet.failNext("insufficient");
    await page.getByRole("button", { name: "Sign and submit" }).click();
    await expect(page.getByText(/not have enough GNOT/)).toBeVisible();
    expect(realm!.assets.get(id)!.events.length).toBe(before);
    await page.keyboard.press("Escape");

    await wallet.setChain("other-chain");
    await expect(page.getByText(/Adena is on “other-chain”/)).toBeVisible();
    await page.getByRole("button", { name: "Switch network" }).click();
    await expect(page.getByText(/Adena is on “other-chain”/)).toBeHidden();
  });

  test("write-time flags appear on the record", async ({ page, realm }) => {
    realm!.call(ADDR.owner, "RegisterAsset", ["FX-0000000002", "vehicle", "A", "B", "2019", "km", "1", ""]);
    await page.goto("/app/assets/FX-0000000002");
    await page.getByRole("button", { name: "Service record" }).click();
    await page.getByLabel("Odometer (km)").fill("10");
    await page.getByLabel("Summary").fill("x");
    await page.getByLabel("Date of work").fill("2016-01-01");
    await page.getByRole("button", { name: "Sign and submit" }).click();
    await expect(page.getByText("Confirmed on-chain")).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByText("Flag: Service date before the model year")).toBeVisible();
  });
});

test.describe("diagnostics", () => {
  test("import simulated report: preview, rule-based explanations, labelled record", async ({ page, realm }) => {
    await page.goto("/app");
    const id = await register(page);
    await page.goto(`/app/import?asset=${id}`);
    await page.locator('input[type="file"]').setInputFiles(path.join(SAMPLES, "vehicle-obd-simulated.json"));
    await expect(page.getByText("This report is SIMULATED")).toBeVisible();
    await expect(page.getByText(/The report names asset “SAMPLE-HILUX”/)).toBeVisible();
    await expect(page.getByText("Rule-based").first()).toBeVisible();
    await page.getByLabel(/I checked this preview/).check();
    await page.getByRole("button", { name: "Sign and record" }).click();
    await expect(page.getByText("Confirmed on-chain")).toBeVisible();
    const diag = realm!.assets.get(id)!.events.find((e) => e.type === "diagnostic")!;
    expect(diag.source).toBe("simulated");
    expect(diag.evidenceHash).toBe("885ab31e631cd848e0a88b9839264d6419feabdb0d793329c26a162f27a12d65");
    await page.getByRole("link", { name: "View on passport" }).click();
    await expect(page.getByText("Simulated data").first()).toBeVisible();
  });

  test("unknown and manufacturer codes are not interpreted", async ({ page }) => {
    await page.goto("/app");
    const id = await register(page);
    await page.getByRole("button", { name: "Diagnostic codes" }).click();
    await page.getByLabel("Codes", { exact: true }).fill("P1ABC, P0420");
    await page.getByRole("button", { name: "Sign and submit" }).click();
    await expect(page.getByText("Confirmed on-chain")).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.goto(`/app/assets/${id}?tab=diagnostics`);
    await expect(page.getByText(/manufacturer-specific code. FIXTRACE does not interpret it/)).toBeVisible();
    await expect(page.getByText("Catalyst efficiency below threshold", { exact: false })).toBeVisible();
  });
});

test.describe("layout", () => {
  test("mobile navigation and sample mode banner", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/app");
    const nav = page.getByRole("navigation", { name: "Main (mobile)" });
    await expect(nav).toBeVisible();
    await nav.getByRole("link", { name: "Verify" }).click();
    await expect(page).toHaveURL(/\/verify$/);
    await page.goto("/app");
    await page.getByRole("button", { name: "Sample" }).first().click();
    await expect(page.getByText("Sample data, not on-chain.")).toBeVisible();
    await expect(page.getByRole("link", { name: /Toyota Hilux \(2019\) SAMPLE-HILUX/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Register asset" })).toHaveCount(0);
  });
});

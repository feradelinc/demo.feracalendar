import { test, expect } from "@playwright/test";
import { config, instance, user } from "../fixture.js";

test("firm account sees a personal preview and can elect to restore the named schedule", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  let restored = false;
  await page.route("**/demo/**", async route => {
    const path = new URL(route.request().url()).pathname.slice(6);
    const send = json => route.fulfill({ json });
    if (path === "config") return send(config);
    if (path === "session") return send({ authenticated: true, instance, user, created: [] });
    if (path === "retail/capabilities") return send({ features: { calendly: true, firmCalendarOnly: true }, calendars: [] });
    if (path === "retail/calendly/disconnect") {
      restored = route.request().postDataJSON().restoreOriginal;
      return send({});
    }
    if (path === "retail/calendly") return send({ calendar: "Personal", source: "matters", duration: 30,
      types: [], connected: true, selected: true, status: restored ? "disconnecting" : "active", canRestore: true,
      preview: { role: "Intake", link: "https://calendly.com/example/30min", starts: ["2032-08-01T15:00:00Z"] } });
    return send({ items: [] });
  });
  await page.goto("/calendly/callback?code=test&state=test-state");
  const panel = page.getByRole("region", { name: "Calendly" });
  await expect(panel.getByText(/Personal · 30 minutes/)).toBeVisible();
  await expect(panel.getByText(/Intake/)).toBeVisible();
  await expect(page.getByText("Add task")).toHaveCount(0);
  await panel.getByText(/proposed start/).click();
  await expect(panel.getByText(/Tentative events count as busy/)).toBeVisible();
  await panel.getByText("Disconnect Calendly").click();
  expect(await panel.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await panel.getByText("Restore original hours and disconnect").click();
  await expect(panel.getByText(/Closing availability/)).toBeVisible();
  expect(restored).toBe(true);
});

for (const width of [1440, 820, 375]) {
  test("Calendly callback, opt-in and disconnect at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const uri = "https://api.calendly.com/event_types/abc";
    let status = "disconnected";
    await page.route("**/demo/**", async route => {
      const path = new URL(route.request().url()).pathname.slice(6);
      const send = json => route.fulfill({ json });
      if (path === "config") return send(config);
      if (path === "session") return send({ authenticated: true, instance, user, created: [] });
      if (path === "retail/capabilities") return send({ features: { calendly: true }, calendars: [] });
      if (path === "retail/calendly/complete") {
        expect(route.request().postDataJSON()).toEqual({ code: "test", state: "test-state" });
        status = "connected";
        return send({});
      }
      if (path === "retail/calendly/enable") {
        expect(route.request().postDataJSON()).toEqual({ eventType: uri });
        status = "active";
        return send({});
      }
      if (path === "retail/calendly/disconnect") { status = "disconnecting"; return send({}); }
      if (path === "retail/calendly") return send({ calendar: "Consultations", source: "matters", duration: 30,
        types: [{ uri, name: "Intake" }], connected: status !== "disconnected", selected: status === "active", status });
      return send({ items: [] });
    });
    await page.goto("/calendly/callback?code=test&state=test-state");
    await expect(page.getByText(/FeraMatters role availability/)).toBeVisible();
    expect(new URL(page.url()).search).toBe("");
    await page.getByLabel("Calendly event type").selectOption(uri);
    const panel = page.getByRole("region", { name: "Calendly" });
    expect(await panel.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await panel.getByRole("button", { name: "Apply schedule and sync" }).press("Enter");
    await expect(panel.getByText("Sync is active.")).toBeVisible();
    await panel.getByText("Disconnect Calendly").click();
    await panel.getByText("Confirm disconnect").click();
    await expect(panel.getByText(/Closing availability/)).toBeVisible();
  });
}

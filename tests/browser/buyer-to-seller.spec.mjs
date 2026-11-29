import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { expect, test } from "@playwright/test";

async function signedInPage(browser, baseURL, name) {
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error("Run this test against a disposable local Supabase instance.");
  }
  const context = await browser.newContext({ baseURL });
  const cookies = new Map();
  const client = createServerClient(url.href, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => Array.from(cookies.values()),
      setAll: updates => {
        for (const { name, value } of updates) cookies.set(name, { name, value });
      },
    },
  });
  const email = `${name}-${randomUUID()}@example.test`;
  const { data, error } = await client.auth.signUp({
    email, password: randomUUID(), options: { data: { name } },
  });
  if (error) throw error;
  expect(data.session, "Local email signup must create a confirmed session").toBeTruthy();
  await context.addCookies(Array.from(cookies.values(), cookie => ({ ...cookie, url: baseURL })));
  return context.newPage();
}

test("a verified buyer finds a listing, contacts its seller, and sees availability changes", async ({ browser, baseURL }) => {
  const seller = await signedInPage(browser, baseURL, "Vendedor");
  const buyer = await signedInPage(browser, baseURL, "Comprador");
  const neighborhood = `Centro ${randomUUID().slice(0, 8)}`;
  const contactEmail = "visitas@example.test";
  const message = "Me interesa visitar esta casa el sábado.";

  // Begin with a completed draft. Publication, messaging and availability use the real app.
  await seller.goto("/venta/particular");
  await seller.evaluate(({ neighborhood, contactEmail }) => {
    localStorage.setItem("property_listing_draft", JSON.stringify({
      currentStep: 6,
      data: {
        type: "CASA", status: "VENTA", street: "Calle Reforma", colonia: neighborhood,
        municipality: "Puebla", state: "Puebla", postalCode: "72000", price: 1_500_000,
        bedrooms: 3, area: 100, description: "Casa con jardín en Puebla.",
        contactName: "Visitas", contactPhone: "2221111111", contactEmail, preferredContact: "email",
        photos: [{ url: "https://images.unsplash.com/photo-1568605114967-8130f3a36994", isUploaded: true }],
      },
    }));
  }, { neighborhood, contactEmail });
  await seller.reload();
  await seller.getByRole("main").getByRole("button", { name: "Publicar Propiedad" }).click();
  await expect(seller).toHaveURL(/\/venta\/particular\/success\?/);
  const slug = new URL(seller.url()).searchParams.get("slug");
  expect(slug).toBeTruthy();
  const detailPath = "/propiedades/" + slug;

  await buyer.goto("/propiedades?type=CASA&minBedrooms=3");
  await buyer.getByPlaceholder("Ciudad, colonia o codigo postal").fill(neighborhood);
  const listing = buyer.locator(`a[href="${detailPath}"]`).first();
  await listing.click();
  await expect(buyer.getByRole("heading", { name: "Contactar al vendedor" })).toBeVisible();
  const emailLink = buyer.getByRole("link", { name: "Enviar correo" });
  await expect(emailLink).toHaveCount(0);
  await buyer.getByRole("button", { name: "Enviar mensaje", exact: true }).click();
  await buyer.getByPlaceholder("Escribe tu mensaje aqui...").fill(message);
  await buyer.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(buyer).toHaveURL(/\/dashboard\/mensajes/);

  await seller.goto("/dashboard/mensajes");
  const received = seller.waitForResponse(response =>
    /\/api\/conversations\/[^/]+\/messages(?:\?|$)/.test(response.url()) && response.request().method() === "GET"
  );
  await seller.getByRole("button", { name: new RegExp(neighborhood) }).click();
  expect(await (await received).json()).toEqual(expect.arrayContaining([
    expect.objectContaining({ content: message }),
  ]));
  await buyer.goto(detailPath);
  await expect(emailLink).toHaveAttribute("href", "mailto:" + contactEmail);

  await seller.goto("/dashboard/mis-propiedades");
  const actions = seller.getByRole("button", { name: new RegExp("Acciones para .*" + neighborhood) });
  const searchPath = "/propiedades?type=CASA&minBedrooms=3&q=" + encodeURIComponent(neighborhood);
  await actions.click();
  await seller.getByRole("menuitem", { name: "Desactivar" }).click();
  await expect(seller.getByText("Inactiva", { exact: true }).first()).toBeVisible();
  await buyer.goto(searchPath);
  await expect(buyer.getByText("No se encontraron propiedades", { exact: true }).first()).toBeVisible();
  await expect(listing).toHaveCount(0);

  await seller.reload();
  await actions.click();
  const updated = seller.waitForResponse(response =>
    response.request().method() === "PATCH" && response.url().includes("/api/properties/")
  );
  await seller.getByRole("menuitem", { name: "Activar", exact: true }).click();
  expect((await updated).ok()).toBe(true);
  await buyer.reload();
  await expect(listing).toBeVisible();
});

import { API_BASE_URL } from "./env";

export const product = {
  name: "",
  logo: "",
};

export async function loadProduct() {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3000);
  try {
    const url = `${API_BASE_URL}/api/product`;
    const response = await fetch(url, { signal: controller.signal, credentials: "omit", cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    if (typeof data.name === "string") product.name = data.name.trim();
    if (data.has_logo === true) product.logo = `${url}/logo`;
  } catch {
    // Optional settings must not prevent login during a rolling upgrade.
  } finally {
    window.clearTimeout(timeout);
  }
}

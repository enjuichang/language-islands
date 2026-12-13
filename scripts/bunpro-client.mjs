import {readFile} from "node:fs/promises";

const base = "https://api.bunpro.jp/api/frontend/user_stats/";
export const stages = ["beginner","adept","seasoned","expert","master"];

export function reader(token, request = fetch, {settingsToken = true} = {}) {
  const authorization = settingsToken ? `Token token="${token}"` : `Bearer ${token}`;
  return async function read(path) {
    const url = new URL(path, base);
    if (settingsToken) url.searchParams.set("dangerously_authenticate_using_api_token", "true");
    const response = await request(url, {
      method:"GET", redirect:"error", signal:AbortSignal.timeout(15000),
      headers:{Accept:"application/json", Authorization:authorization},
    });
    if (!response.ok) {
      if (response.status === 429) throw Error("Bunpro rate-limited the check. Retry after the indicated waiting period: " + (response.headers.get("retry-after") || "unspecified"));
      throw Error("Bunpro returned HTTP " + response.status + ". Check the access method and permissions.");
    }
    try { return await response.json(); }
    catch { throw Error("Bunpro returned an unreadable response."); }
  };
}

export async function localToken() {
  let token = process.env.BUNPRO_API_TOKEN;
  if (!token) {
    try {
      const config = await readFile(new URL("../.env.local", import.meta.url), "utf8");
      const value = config.match(/^\s*BUNPRO_API_TOKEN\s*=\s*(.+)$/m)?.[1]?.trim();
      token = value?.replace(/^(['"])(.*)\1$/, "$2");
    } catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  if (!token) throw Error("Set BUNPRO_API_TOKEN in the project’s .env.local before checking live access.");
  return token;
}

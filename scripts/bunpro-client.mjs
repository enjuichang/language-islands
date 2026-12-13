import {readFile} from "node:fs/promises";

// The reader runs in the browser too, so it lives with the site modules.
export {reader, stages} from "../site/bunpro-fetch.js";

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

import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Lets tests understand the same "@/..." import shortcut that Next.js uses
// (set in tsconfig.json: "@/*" means "from the project root").
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
});
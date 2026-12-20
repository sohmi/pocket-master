import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  expect(buf[0]).toBe(0x89);
  expect(buf[1]).toBe(0x50);
  expect(buf[2]).toBe(0x4e);
  expect(buf[3]).toBe(0x47);
  // IHDR width/height are big-endian UInt32 at offsets 16 and 20
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe("Phase 5 — Polish, Hygiene & Production-Safe PWA", () => {
  it("removes personal Windows paths from README.md and StudentWorkspace.tsx", () => {
    const readme = fs.readFileSync(path.resolve(process.cwd(), "README.md"), "utf8");
    const workspace = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/student/StudentWorkspace.tsx"),
      "utf8",
    );
    expect(readme).not.toMatch(/C:\\Users\\soham/i);
    expect(workspace).not.toMatch(/C:\\Users\\soham/i);
  });

  it("ignores *.tsbuildinfo in .gitignore", () => {
    const gitignore = fs.readFileSync(path.resolve(process.cwd(), ".gitignore"), "utf8");
    expect(gitignore).toMatch(/^\*\.tsbuildinfo$/m);
  });

  it("provides valid 192x192, 512x512, and maskable PNG icons listed in manifest.ts", () => {
    const icon192 = path.resolve(process.cwd(), "public/icons/icon-192.png");
    const icon512 = path.resolve(process.cwd(), "public/icons/icon-512.png");
    const iconMask = path.resolve(process.cwd(), "public/icons/icon-maskable-512.png");

    expect(fs.existsSync(icon192)).toBe(true);
    expect(fs.existsSync(icon512)).toBe(true);
    expect(fs.existsSync(iconMask)).toBe(true);

    expect(readPngDimensions(icon192)).toEqual({ width: 192, height: 192 });
    expect(readPngDimensions(icon512)).toEqual({ width: 512, height: 512 });
    expect(readPngDimensions(iconMask)).toEqual({ width: 512, height: 512 });

    const mf = manifest();
    const icons = mf.icons ?? [];
    expect(icons.some((i) => i.src === "/icons/icon-192.png" && i.sizes === "192x192")).toBe(true);
    expect(icons.some((i) => i.src === "/icons/icon-512.png" && i.sizes === "512x512")).toBe(true);
    expect(
      icons.some((i) => i.src === "/icons/icon-maskable-512.png" && i.purpose === "maskable"),
    ).toBe(true);
  });

  it("ships an offline page and production-only service worker that never caches /api/* or authenticated pages", () => {
    const swPath = path.resolve(process.cwd(), "public/sw.js");
    const offlinePath = path.resolve(process.cwd(), "public/offline.html");
    const registrarPath = path.resolve(process.cwd(), "src/components/PwaRegistrar.tsx");

    expect(fs.existsSync(swPath)).toBe(true);
    expect(fs.existsSync(offlinePath)).toBe(true);
    expect(fs.existsSync(registrarPath)).toBe(true);

    const sw = fs.readFileSync(swPath, "utf8");
    expect(sw).toContain("/api/");
    expect(sw).toContain("/student");
    expect(sw).toContain("/teacher");
    expect(sw).toContain("/offline.html");

    const registrar = fs.readFileSync(registrarPath, "utf8");
    expect(registrar).toContain('process.env.NODE_ENV === "production"');
    expect(registrar).toContain("/sw.js");
  });
});

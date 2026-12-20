import { describe, expect, it } from "vitest";
import { validateUploadedImageBytes } from "@/server/validation/schemas";

describe("ADR-002 / ADR-014 In-Memory Image Validation & Zero Persistence", () => {
  it("accepts valid JPEG and PNG magic bytes under 2 MB", () => {
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    const res = validateUploadedImageBytes(jpegBytes, "image/jpeg");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.mimeType).toBe("image/jpeg");
    }

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(validateUploadedImageBytes(pngBytes, "image/png").ok).toBe(true);
  });

  it("rejects disguised executables / invalid magic bytes with 415", () => {
    // MZ header pretending to be image/jpeg
    const exeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    const res = validateUploadedImageBytes(exeBytes, "image/jpeg");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(415);
    }
  });

  it("rejects images larger than 2 MB hard cap with 413", () => {
    const oversize = new Uint8Array(2 * 1024 * 1024 + 16);
    oversize[0] = 0xff;
    oversize[1] = 0xd8;
    oversize[2] = 0xff;
    const res = validateUploadedImageBytes(oversize, "image/jpeg");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(413);
    }
  });
});

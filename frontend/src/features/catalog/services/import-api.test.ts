import { afterEach, describe, expect, it, vi } from "vitest";
import { httpClient } from "../../../shared/api/http-client";
import { IMPORT_CONFIRM_TIMEOUT_MS, importApi } from "./import-api";

afterEach(() => {
  vi.restoreAllMocks();
});
const job = { id: "job", status: "DONE" };

describe("importApi.confirm", () => {
  it("sends the mode and the Faculty's choices with a timeout long enough for a large file", async () => {
    const post = vi
      .spyOn(httpClient, "post")
      .mockResolvedValue({ data: { data: job } });
    await expect(
      importApi.confirm("job", "STRICT", "student", {
        inTerm: "UPDATE",
        otherTerm: "SKIP",
      }),
    ).resolves.toBe(job);
    expect(post).toHaveBeenCalledWith(
      "/imports/job/confirm",
      { mode: "STRICT", inTerm: "UPDATE", otherTerm: "SKIP" },
      { timeout: IMPORT_CONFIRM_TIMEOUT_MS },
    );
    // Băm mật khẩu cho hàng trăm tài khoản lâu hơn nhiều so với 20 giây mặc định.
    expect(IMPORT_CONFIRM_TIMEOUT_MS).toBeGreaterThan(60_000);
  });
  it("sends only the mode for lecturers, which have no duplicate choices", async () => {
    const post = vi
      .spyOn(httpClient, "post")
      .mockResolvedValue({ data: { data: job } });
    await importApi.confirm("job", "VALID_ONLY", "lecturer", {
      inTerm: "UPDATE",
      otherTerm: "SKIP",
    });
    expect(post).toHaveBeenCalledWith(
      "/imports/lecturers/job/confirm",
      { mode: "VALID_ONLY" },
      { timeout: IMPORT_CONFIRM_TIMEOUT_MS },
    );
  });
  it("sends just the mode when no choices were made", async () => {
    const post = vi
      .spyOn(httpClient, "post")
      .mockResolvedValue({ data: { data: job } });
    await importApi.confirm("job", "STRICT");
    expect(post.mock.calls[0][1]).toEqual({ mode: "STRICT" });
  });
  it("explains a client-side timeout instead of showing axios's English text", async () => {
    vi.spyOn(httpClient, "post").mockRejectedValue(
      new Error("timeout of 180000ms exceeded"),
    );
    const error = await importApi.confirm("job", "STRICT").catch((e) => e);
    expect(error.message).toContain("Tải lại kết quả");
    expect(error.message).not.toContain("timeout of");
    expect(error.code).toBe("IMPORT_CONFIRM_TIMEOUT");
  });
  it("leaves every other failure, such as a validation message from the server, untouched", async () => {
    const failure = Object.assign(new Error("Đợt đã khóa"), { status: 409 });
    vi.spyOn(httpClient, "post").mockRejectedValue(failure);
    await expect(importApi.confirm("job", "STRICT")).rejects.toBe(failure);
  });
});

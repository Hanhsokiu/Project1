import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import {
  LECTURER_FLOW,
  ProcessFlow,
  STAFF_FLOW,
  flowForRoles,
} from "./process-flow";

const render = (
  entry: string,
  props: Parameters<typeof ProcessFlow>[0],
) =>
  renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [entry] },
      createElement(ProcessFlow, props),
    ),
  );

describe("quy trình của đợt đồ án", () => {
  it("chọn quy trình theo vai trò", () => {
    expect(flowForRoles(["FACULTY"])).toBe(STAFF_FLOW);
    expect(flowForRoles(["ADMIN"])).toBe(STAFF_FLOW);
    expect(flowForRoles(["LECTURER"])).toBe(LECTURER_FLOW);
    expect(flowForRoles(["LECTURER", "FACULTY"])).toBe(STAFF_FLOW);
    expect(flowForRoles(["STUDENT"])).toBeUndefined();
    expect(flowForRoles(["COMMITTEE"])).toBeUndefined();
  });

  it("tên bước trùng với tên nhóm trên menu trái để dễ đối chiếu", () => {
    expect(STAFF_FLOW.map((step) => step.title)).toEqual([
      "Chuẩn bị đợt đồ án",
      "Đăng ký & phân công",
      "Đề cương & xét duyệt",
      "Hướng dẫn & báo cáo tuần",
      "Bảo vệ & chấm điểm",
    ]);
    expect(LECTURER_FLOW.map((step) => step.title)).toEqual([
      "Đăng ký & phân công",
      "Đề cương & xét duyệt",
      "Hướng dẫn & báo cáo tuần",
      "Bảo vệ & chấm điểm",
    ]);
  });
});

describe("thanh Bạn đang ở bước nào", () => {
  it("đánh dấu bước hiện tại và gợi ý việc tiếp theo", () => {
    const html = render("/registration/assignment", {
      group: "Đăng ký & đề cương",
      path: "/registration/assignment",
      roles: ["FACULTY"],
    });
    expect(html).toContain('aria-current="step"');
    expect(html).toContain("Bước 2: Đăng ký &amp; phân công");
    expect(html).toContain("Việc tiếp theo");
    expect(html).toContain('href="/registration/result"');
  });

  it("điền mã đợt đang xem vào đường dẫn gợi ý", () => {
    const html = render("/terms/dot1", {
      group: "Danh mục & kế hoạch",
      path: "/terms/:id",
      roles: ["FACULTY"],
    });
    expect(html).toContain('href="/terms/dot1/roster"');
  });

  it("giữ đợt đang chọn khi chuyển sang trang xét duyệt", () => {
    const html = render("/topic/review-groups", {
      group: "Đề cương & xét duyệt",
      path: "/topic/review-groups",
      roles: ["FACULTY"],
      termId: "dot1",
    });
    expect(html).toContain("termId=dot1");
  });

  it("không hiển thị cho vai trò không có quy trình hoặc trang ngoài quy trình", () => {
    expect(
      render("/registration", {
        group: "Đăng ký & đề cương",
        path: "/registration",
        roles: ["STUDENT"],
      }),
    ).toBe("");
    expect(
      render("/", {
        group: "Không gian làm việc",
        path: "/",
        roles: ["FACULTY"],
      }),
    ).toBe("");
  });
});

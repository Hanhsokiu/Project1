import type { Prisma } from "@prisma/client";

type AssignmentClient = Pick<Prisma.TransactionClient, "advisorAssignment">;

/**
 * Số sinh viên mỗi giảng viên đang hướng dẫn chính thức (phân công đã công bố
 * hoặc đã chốt) trong các đợt chưa hoàn thành/hủy. Chỉ tiêu tính theo từng đợt
 * nên lấy số lớn nhất trong các đợt đó, giống cách `saveRoster` kiểm tra quota.
 */
export async function officialAdvisingLoad(
  db: AssignmentClient,
  lecturerIds: string[],
): Promise<Record<string, number>> {
  if (!lecturerIds.length) return {};
  const assignments = await db.advisorAssignment.findMany({
    where: {
      advisorId: { in: lecturerIds },
      assignmentPlan: {
        status: { in: ["PUBLISHED", "FINALIZED"] },
        term: { status: { notIn: ["COMPLETED", "CANCELLED"] } },
      },
    },
    select: { advisorId: true, assignmentPlan: { select: { termId: true } } },
  });
  const perTerm = new Map<string, Map<string, number>>();
  for (const a of assignments) {
    const terms = perTerm.get(a.advisorId) ?? new Map<string, number>();
    terms.set(
      a.assignmentPlan.termId,
      (terms.get(a.assignmentPlan.termId) ?? 0) + 1,
    );
    perTerm.set(a.advisorId, terms);
  }
  const load: Record<string, number> = {};
  for (const [lecturerId, terms] of perTerm)
    load[lecturerId] = Math.max(...terms.values());
  return load;
}

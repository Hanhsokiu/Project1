import { Prisma } from "@prisma/client";

/** One ACADEMIC_TERM_GRANT row with the departments it is restricted to. */
export type TermGrant = Prisma.AcademicTermGrantGetPayload<{
  include: { pr2bGrantDepartmentGrantId: true };
}>;

/** Per-transaction memo of scope reads (see cachedFacultyTermGrants). */
export type TermGrantCache = Map<string, Promise<TermGrant[]>>;

type GrantReader = Pick<
  Prisma.TransactionClient,
  "academicTermGrant" | "thesisTerm"
>;

/**
 * Default scope of an unrestricted FACULTY account for a term it has no grant
 * row for: every department of that term. It only exists in memory (the id is
 * not a real row id) and is never written to the database.
 */
export function implicitTermGrant(userId: string, termId: string): TermGrant {
  const now = new Date();
  return {
    id: `implicit:${userId}:${termId}`,
    createdAt: now,
    updatedAt: now,
    allDepartments: true,
    revision: 0,
    userId,
    termId,
    pr2bGrantDepartmentGrantId: [],
  };
}

/**
 * Faculty term scope, shared by every workflow session.
 *
 * - A grant row stays authoritative for its term, exactly as stored.
 * - A restricted account holds at least one row that limits it to some
 *   departments, or to none (a revoked grant). Its rows are the whole truth,
 *   exactly as before this default existed: no other term is added.
 * - Any other account (no rows at all, or only all-department rows such as the
 *   one creating a term writes) is unrestricted. For every term it has no row
 *   for it gets every department, so a faculty account sees the terms it did
 *   not create too.
 *
 * The default is computed while reading; the table is left untouched.
 *
 * Callers must already have checked that the principal holds the FACULTY role
 * with the permission the action needs. The scope only narrows what that role
 * may reach; it never grants a permission by itself.
 */
export async function facultyTermGrants(
  tx: GrantReader,
  userId: string,
  termId?: string,
): Promise<TermGrant[]> {
  const explicit = await tx.academicTermGrant.findMany({
    where: { userId, termId },
    include: { pr2bGrantDepartmentGrantId: true },
  });
  // The row for the asked term exists: use it exactly as stored.
  if (termId && explicit.length) return explicit;
  // Asked for one term: the rows read above are only that term's, so look for
  // a restricting row anywhere else on the account.
  const restricted = termId
    ? !!(await tx.academicTermGrant.findFirst({
        where: { userId, allDepartments: false },
        select: { id: true },
      }))
    : explicit.some((g) => !g.allDepartments);
  if (restricted) return explicit;
  const covered = new Set(explicit.map((g) => g.termId));
  const terms = await tx.thesisTerm.findMany({
    where: termId
      ? { id: termId }
      : covered.size
        ? { id: { notIn: [...covered] } }
        : undefined,
    select: { id: true },
  });
  return [
    ...explicit,
    ...terms
      .filter((t) => !covered.has(t.id))
      .map((t) => implicitTermGrant(userId, t.id)),
  ];
}

/**
 * facultyTermGrants memoized for the life of one transaction session, so the
 * per-row scope checks of list endpoints cost one set of reads per term instead
 * of one per row. The caller owns the cache; hand out copies so a consumer
 * cannot disturb what later calls see.
 */
export async function cachedFacultyTermGrants(
  tx: GrantReader,
  cache: TermGrantCache,
  userId: string,
  termId?: string,
): Promise<TermGrant[]> {
  const key = JSON.stringify([userId, termId ?? null]);
  let read = cache.get(key);
  if (!read) {
    read = facultyTermGrants(tx, userId, termId);
    cache.set(key, read);
  }
  return [...(await read)];
}

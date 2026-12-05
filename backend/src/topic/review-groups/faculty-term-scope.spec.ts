import { describe, expect, it, vi } from "vitest";
import {
  cachedFacultyTermGrants,
  facultyTermGrants,
  implicitTermGrant,
  type TermGrant,
  type TermGrantCache,
} from "./faculty-term-scope";
import {
  ProposalReviewSession,
  type ProposalReviewRepository,
} from "../proposal-reviews/proposal-review.repository";
import { ProposalReviewService } from "../proposal-reviews/proposal-review.service";
import { ProposalReviewValidator } from "../proposal-reviews/proposal-review.validator";
import {
  ReviewGroupSession,
  type ReviewGroupRepository,
} from "./review-group.repository";
import { ReviewGroupService } from "./review-group.service";
import { ReviewGroupValidator } from "./review-group.validator";

const TERMS = ["t1", "t2", "t3"];
const DEPARTMENTS = ["d1", "d2"];

type TermWhere = {
  OR?: TermWhere[];
  id?: string | { in?: string[]; notIn?: string[] };
};

/** A stored ACADEMIC_TERM_GRANT row (what the default must never override). */
const stored = (
  termId: string,
  allDepartments: boolean,
  departmentIds: string[] = [],
  userId = "faculty",
): TermGrant => ({
  id: `row-${userId}-${termId}`,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  allDepartments,
  revision: 0,
  userId,
  termId,
  pr2bGrantDepartmentGrantId: departmentIds.map((departmentId) => ({
    id: `gd-${termId}-${departmentId}`,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    grantId: `row-${userId}-${termId}`,
    departmentId,
  })),
});

/** Just enough of Prisma's term filter for these tests; anything else fails loudly. */
function termMatches(where: TermWhere | undefined, id: string): boolean {
  if (!where) return true;
  if (where.OR) return where.OR.some((w) => termMatches(w, id));
  const f = where.id;
  if (f === undefined) return true;
  if (typeof f === "string") return f === id;
  if (f.in) return f.in.includes(id);
  if (f.notIn) return !f.notIn.includes(id);
  throw new Error(`Unsupported term filter ${JSON.stringify(where)}`);
}

const account = (roles: Record<string, Record<string, string[]>>) => ({
  id: "faculty",
  status: "ACTIVE",
  student: null,
  lecturer: null,
  userRoles: Object.entries(roles).map(([name, resources]) => ({
    role: {
      name,
      rolePermissions: Object.entries(resources).flatMap(
        ([resource, actions]) =>
          actions.map((action) => ({ permission: { resource, action } })),
      ),
    },
  })),
});
const faculty = account({
  FACULTY: {
    proposal: ["read", "assign"],
    "review-group": ["read", "manage"],
  },
});

/**
 * In-memory stand-in for the transaction client. It only exposes the READ
 * methods the scope code needs, so an attempted write would throw.
 */
function fakeDb(
  grants: TermGrant[] = [],
  principal: unknown = faculty,
  termIds: string[] = TERMS,
) {
  const term = (id: string) => ({
    id,
    code: id,
    name: `Đợt ${id}`,
    status: "IN_PROGRESS",
    trainingSystem: null,
    pr2bTermWorkflowTermId: null,
  });
  return {
    userAccount: { findUnique: vi.fn(async () => principal) },
    academicTermGrant: {
      findMany: vi.fn(
        async ({ where }: { where: { userId: string; termId?: string } }) =>
          grants.filter(
            (g) =>
              g.userId === where.userId &&
              (where.termId === undefined || g.termId === where.termId),
          ),
      ),
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: { userId: string; allDepartments?: boolean };
        }) =>
          grants.find(
            (g) =>
              g.userId === where.userId &&
              (where.allDepartments === undefined ||
                g.allDepartments === where.allDepartments),
          ) ?? null,
      ),
    },
    thesisTerm: {
      findMany: vi.fn(async ({ where }: { where?: TermWhere }) =>
        termIds.filter((id) => termMatches(where, id)).map(term),
      ),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        termIds.includes(where.id) ? term(where.id) : null,
      ),
    },
    termPhaseWorkflow: { findUnique: vi.fn(async () => null) },
    department: {
      findMany: vi.fn(
        async ({ where }: { where?: { id?: { in: string[] } } }) =>
          DEPARTMENTS.filter(
            (id) => !where?.id || where.id.in.includes(id),
          ).map((id) => ({ id, name: `Bộ môn ${id}` })),
      ),
    },
    proposal: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
    },
  };
}
type FakeDb = ReturnType<typeof fakeDb>;

const proposalService = (db: FakeDb) =>
  new ProposalReviewService(
    {
      transaction: async (fn: (s: ProposalReviewSession) => unknown) =>
        fn(new ProposalReviewSession(db as never)),
    } as unknown as ProposalReviewRepository,
    new ProposalReviewValidator(),
  );
const groupService = (db: FakeDb) =>
  new ReviewGroupService(
    {
      transaction: async (fn: (s: ReviewGroupSession) => unknown) =>
        fn(new ReviewGroupSession(db as never)),
    } as unknown as ReviewGroupRepository,
    new ReviewGroupValidator(),
  );

describe("Faculty term scope: default for an account that is not restricted", () => {
  it("gives every department of every term and only reads", async () => {
    const db = fakeDb();
    const grants = await facultyTermGrants(db as never, "faculty");
    expect(grants.map((g) => g.termId)).toEqual(TERMS);
    expect(
      grants.every(
        (g) =>
          g.allDepartments &&
          g.userId === "faculty" &&
          g.pr2bGrantDepartmentGrantId.length === 0 &&
          g.id.startsWith("implicit:"),
      ),
    ).toBe(true);
    expect(Object.keys(db.academicTermGrant)).toEqual([
      "findMany",
      "findFirst",
    ]);
    expect(Object.keys(db.thesisTerm)).toEqual(["findMany", "findUnique"]);
  });

  it("keeps the all-department rows a term creator got and defaults the other terms", async () => {
    const creator = stored("t1", true);
    const db = fakeDb([creator]);
    const all = await facultyTermGrants(db as never, "faculty");
    expect(all.map((g) => g.termId)).toEqual(["t1", "t2", "t3"]);
    expect(all[0]).toBe(creator);
    expect(all.slice(1).every((g) => g.id.startsWith("implicit:"))).toBe(true);
    const other = await facultyTermGrants(db as never, "faculty", "t2");
    expect(other.map((g) => [g.termId, g.allDepartments])).toEqual([
      ["t2", true],
    ]);
  });

  it("keeps a restricted account on exactly its own rows", async () => {
    const restricted = stored("t1", false, ["d1"]);
    const db = fakeDb([restricted]);
    const all = await facultyTermGrants(db as never, "faculty");
    expect(all).toEqual([restricted]);
    expect(all[0]).toBe(restricted);
    expect(all[0].allDepartments).toBe(false);
    expect(
      all[0].pr2bGrantDepartmentGrantId.map((d) => d.departmentId),
    ).toEqual(["d1"]);
    expect(await facultyTermGrants(db as never, "faculty", "t1")).toEqual([
      restricted,
    ]);
    // No default for a term it has no row for, exactly as before the default.
    expect(await facultyTermGrants(db as never, "faculty", "t2")).toEqual([]);
    expect(db.thesisTerm.findMany).not.toHaveBeenCalled();
  });

  it("never widens a stored row that grants no department (a revoked grant)", async () => {
    const closed = stored("t2", false, []);
    const db = fakeDb([closed]);
    expect(await facultyTermGrants(db as never, "faculty", "t2")).toEqual([
      closed,
    ]);
    expect(await facultyTermGrants(db as never, "faculty", "t1")).toEqual([]);
    const all = await facultyTermGrants(db as never, "faculty");
    // Same test the services apply to decide whether a term is reachable.
    expect(
      all.filter(
        (g) => g.allDepartments || g.pr2bGrantDepartmentGrantId.length,
      ),
    ).toEqual([]);
  });

  it("stays restricted when a restricting row sits next to an all-department one", async () => {
    const db = fakeDb([stored("t1", true), stored("t2", false, ["d2"])]);
    const all = await facultyTermGrants(db as never, "faculty");
    expect(all.map((g) => g.termId)).toEqual(["t1", "t2"]);
    expect(await facultyTermGrants(db as never, "faculty", "t3")).toEqual([]);
  });

  it("uses the stored row of the asked term without looking anything else up", async () => {
    const db = fakeDb([stored("t1", true)]);
    const grants = await facultyTermGrants(db as never, "faculty", "t1");
    expect(grants).toHaveLength(1);
    expect(grants[0].id).toBe("row-faculty-t1");
    expect(db.academicTermGrant.findFirst).not.toHaveBeenCalled();
    expect(db.thesisTerm.findMany).not.toHaveBeenCalled();
  });

  it("defaults a known term and returns nothing for an unknown one", async () => {
    const db = fakeDb();
    const known = await facultyTermGrants(db as never, "faculty", "t2");
    expect(known.map((g) => [g.termId, g.allDepartments])).toEqual([
      ["t2", true],
    ]);
    expect(await facultyTermGrants(db as never, "faculty", "missing")).toEqual(
      [],
    );
  });

  it("ignores grant rows that belong to other accounts", async () => {
    const db = fakeDb([stored("t1", false, [], "someone-else")]);
    const grants = await facultyTermGrants(db as never, "faculty");
    expect(grants.map((g) => g.termId)).toEqual(TERMS);
    expect(grants.every((g) => g.allDepartments)).toBe(true);
    const one = await facultyTermGrants(db as never, "faculty", "t1");
    expect(one.map((g) => [g.termId, g.allDepartments])).toEqual([
      ["t1", true],
    ]);
  });

  it("has nothing to give when there are no terms", async () => {
    expect(
      await facultyTermGrants(fakeDb([], faculty, []) as never, "faculty"),
    ).toEqual([]);
  });

  it("builds the default without touching storage", () => {
    const g = implicitTermGrant("u", "t");
    expect([g.userId, g.termId, g.allDepartments, g.revision]).toEqual([
      "u",
      "t",
      true,
      0,
    ]);
    expect(g.pr2bGrantDepartmentGrantId).toEqual([]);
  });

  it("reads once per account and term inside one session and hands out copies", async () => {
    const db = fakeDb();
    const cache: TermGrantCache = new Map();
    const first = await cachedFacultyTermGrants(
      db as never,
      cache,
      "faculty",
      "t1",
    );
    first.pop();
    const second = await cachedFacultyTermGrants(
      db as never,
      cache,
      "faculty",
      "t1",
    );
    expect(second).toHaveLength(1);
    expect(db.academicTermGrant.findMany).toHaveBeenCalledTimes(1);
    await cachedFacultyTermGrants(db as never, cache, "faculty");
    expect(db.academicTermGrant.findMany).toHaveBeenCalledTimes(2);
  });

  it("is what both workflow sessions return from grants()", async () => {
    const db = fakeDb([stored("t3", true)]);
    const views = [
      await new ProposalReviewSession(db as never).grants("faculty"),
      await new ReviewGroupSession(db as never).grants("faculty"),
    ];
    for (const grants of views)
      expect(grants.map((g) => [g.termId, g.allDepartments])).toEqual([
        ["t3", true],
        ["t1", true],
        ["t2", true],
      ]);
  });

  it("returns only the stored rows of a restricted account from both sessions", async () => {
    const db = fakeDb([stored("t3", false, ["d2"])]);
    const views = [
      await new ProposalReviewSession(db as never).grants("faculty"),
      await new ReviewGroupSession(db as never).grants("faculty"),
      await new ProposalReviewSession(db as never).grants("faculty", "t1"),
      await new ReviewGroupSession(db as never).grants("faculty", "t1"),
    ];
    expect(views.map((grants) => grants.map((g) => g.termId))).toEqual([
      ["t3"],
      ["t3"],
      [],
      [],
    ]);
  });
});

describe("Workflow services apply the default faculty scope", () => {
  it("lists every term for a faculty account without grant rows (proposal reviews)", async () => {
    const terms = await proposalService(fakeDb()).terms("faculty");
    expect(terms.map((t) => t.id)).toEqual(TERMS);
  });

  it("lists every term for a faculty account without grant rows (review groups)", async () => {
    const terms = await groupService(fakeDb()).terms("faculty");
    expect(terms.map((t) => t.id)).toEqual(TERMS);
  });

  it("lists every term for an account that only holds the rows terms gave their creator", async () => {
    const db = fakeDb([stored("t2", true)]);
    expect(
      (await proposalService(db).terms("faculty")).map((t) => t.id),
    ).toEqual(TERMS);
    expect((await groupService(db).terms("faculty")).map((t) => t.id)).toEqual(
      TERMS,
    );
  });

  it("keeps an account with a revoked row closed everywhere", async () => {
    const db = fakeDb([stored("t2", false, [])]);
    expect(await proposalService(db).terms("faculty")).toEqual([]);
    expect(await groupService(db).terms("faculty")).toEqual([]);
    await expect(
      proposalService(db).options("faculty", "t1"),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("opens a term and may assign in it without a grant row", async () => {
    const options = await proposalService(fakeDb()).options("faculty", "t2");
    expect(options.term.id).toBe("t2");
    expect(options.canAssign).toBe(true);
    expect(options.departments.map((d) => d.id)).toEqual(DEPARTMENTS);
  });

  it("keeps a restricted account restricted to its terms and departments", async () => {
    const db = fakeDb([stored("t1", false, ["d1"])]);
    const service = proposalService(db);
    expect(
      (await service.options("faculty", "t1")).departments.map((d) => d.id),
    ).toEqual(["d1"]);
    expect((await service.terms("faculty")).map((t) => t.id)).toEqual(["t1"]);
    await expect(service.options("faculty", "t2")).rejects.toMatchObject({
      status: 404,
    });
  });

  it("answers 404 for a term that does not exist", async () => {
    await expect(
      proposalService(fakeDb()).options("faculty", "missing"),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("returns an empty page instead of 404 when the term has no proposals yet", async () => {
    const db = fakeDb();
    const page = await proposalService(db).list("faculty", "t2", {
      page: 1,
      limit: 20,
    } as never);
    expect([page.total, page.data]).toEqual([0, []]);
    // The query is scoped to proposals routed to any department.
    const [countArgs] = (db.proposal.count.mock.calls as unknown[][])[0];
    expect(JSON.stringify(countArgs)).toContain('"departmentId":{"not":null}');
  });

  it("gives nothing to an account without the FACULTY role", async () => {
    const admin = account({
      ADMIN: { proposal: ["read", "assign"], "review-group": ["read"] },
    });
    const db = fakeDb([], admin);
    expect(await proposalService(db).terms("faculty")).toEqual([]);
    expect(db.academicTermGrant.findMany).not.toHaveBeenCalled();
    expect(db.academicTermGrant.findFirst).not.toHaveBeenCalled();
    await expect(groupService(db).terms("faculty")).rejects.toMatchObject({
      status: 403,
    });
  });
});

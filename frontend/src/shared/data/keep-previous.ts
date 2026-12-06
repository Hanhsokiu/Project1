/**
 * Dùng cho `placeholderData` của React Query: khi người dùng đổi trang, bộ lọc
 * hoặc từ khóa, giữ danh sách đang hiển thị trong lúc chờ kết quả mới, thay vì
 * xóa trắng rồi hiện "Đang tải". Chỉ giữ khi yêu cầu trước thuộc CÙNG phạm vi
 * (cùng tài khoản, cùng đợt…): đổi đợt hoặc đổi tài khoản thì không bao giờ
 * hiện dữ liệu của phạm vi cũ.
 */
type PreviousQuery = { queryKey: readonly unknown[] } | undefined;

export function keepPreviousWhen(
  sameScope: (previousKey: readonly unknown[]) => boolean,
) {
  return <T>(previous: T | undefined, previousQuery?: PreviousQuery) =>
    previous !== undefined && previousQuery && sameScope(previousQuery.queryKey)
      ? previous
      : undefined;
}

/** Giữ dữ liệu cũ khi các phần đầu của khóa truy vấn trùng đúng `prefix`. */
export function keepPreviousInScope(...prefix: readonly unknown[]) {
  return keepPreviousWhen((key) =>
    prefix.every((part, index) => Object.is(key[index], part)),
  );
}

/**
 * Danh sách có khóa dạng `[tên, tài khoản, { termId, … }]`: giữ trang/bộ lọc cũ
 * khi chỉ đổi từ khóa, trang hoặc bộ lọc trong cùng đợt và cùng tài khoản.
 */
export function keepPreviousForTerm(
  name: string,
  actor: unknown,
  termId: string,
) {
  return keepPreviousWhen(
    (key) =>
      key[0] === name &&
      key[1] === actor &&
      (key[2] as { termId?: unknown } | null | undefined)?.termId === termId,
  );
}

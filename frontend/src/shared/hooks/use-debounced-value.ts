import { useEffect, useState } from "react";

/** Thời gian chờ sau lần gõ phím cuối trước khi gửi tìm kiếm lên máy chủ. */
export const SEARCH_DEBOUNCE_MS = 350;

/**
 * Trả về `value` sau khi nó đứng yên `delay` ms. Ô nhập vẫn hiện ngay từng chữ,
 * nhưng yêu cầu tới máy chủ chỉ gửi một lần khi người dùng ngừng gõ, thay vì
 * mỗi phím một yêu cầu. Lần hiển thị đầu tiên dùng ngay giá trị ban đầu, nên
 * mở trang có sẵn từ khóa trên địa chỉ vẫn tải luôn, không phải chờ.
 * Xóa hết từ khóa thì áp dụng ngay để danh sách đầy đủ hiện lại không trễ.
 */
export function useDebouncedValue<T>(value: T, delay = SEARCH_DEBOUNCE_MS): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (Object.is(value, settled)) return;
    if (value === "" || value === undefined || value === null) {
      setSettled(value);
      return;
    }
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, settled, delay]);
  return settled;
}

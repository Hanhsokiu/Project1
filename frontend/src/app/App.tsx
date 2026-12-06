import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router-dom";
import { router } from "./router/routes";
import { Toaster } from "sonner";
import { useEffect } from "react";
import { installAutoRefresh } from "../shared/data/auto-refresh";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Quay lại trang vừa xem trong 1 phút thì hiện ngay dữ liệu đã có, không tải lại.
      // Mọi thao tác ghi (lưu, chốt, xóa…) vẫn làm mới dữ liệu ngay lập tức, kể cả ở tab khác.
      staleTime: 60000,
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});

export function App() {
  useEffect(() => installAutoRefresh(queryClient), []);
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster richColors position="top-right" closeButton />
    </QueryClientProvider>
  );
}

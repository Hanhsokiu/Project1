// Quyền của tài khoản mà JwtAuthGuard vừa đọc từ database trong CHÍNH yêu cầu
// HTTP này. PermissionsGuard dùng lại để không phải nạp lại toàn bộ hồ sơ tài
// khoản lần thứ hai cho cùng một yêu cầu. Không giữ lại giữa các yêu cầu: yêu
// cầu sau vẫn đọc mới từ database, nên khóa tài khoản, đổi quyền hay thu hồi
// phiên vẫn có hiệu lực ngay như trước.
const REQUEST_PERMISSIONS = Symbol("requestPermissions");

type Carrier = { [REQUEST_PERMISSIONS]?: ReadonlySet<string> };

export function rememberRequestPermissions(
  request: object,
  permissions: readonly string[],
) {
  Object.defineProperty(request, REQUEST_PERMISSIONS, {
    value: new Set(permissions),
    enumerable: false,
    configurable: true,
    writable: false,
  });
}

export function requestPermissions(
  request: object,
): ReadonlySet<string> | undefined {
  return (request as Carrier)[REQUEST_PERMISSIONS];
}

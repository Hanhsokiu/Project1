import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { UserAccountRepository } from "../../auth/repository/user-account.repository";
import { accountDto } from "../../auth/mapper/account.mapper";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { ALLOW_PASSWORD_CHANGE } from "./allow-password-change.decorator";
import { rememberRequestPermissions } from "./request-permissions";
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly users: UserAccountRepository,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride(IS_PUBLIC_KEY, [
        ctx.getHandler(),
        ctx.getClass(),
      ])
    )
      return true;
    const req = ctx.switchToHttp().getRequest();
    const auth = req.headers.authorization;
    let payload: { sub: string; sid: string };
    try {
      if (typeof auth !== "string" || !auth.startsWith("Bearer "))
        throw new Error();
      payload = await this.jwt.verifyAsync(auth.slice(7));
      if (!payload.sub || !payload.sid) throw new Error();
    } catch {
      throw new UnauthorizedException("Token không hợp lệ hoặc đã hết hạn");
    }
    const [user, session] = await Promise.all([
      this.users.findById(payload.sub),
      this.users.session(payload.sid),
    ]);
    if (
      !user ||
      !session ||
      session.userId !== user.id ||
      session.revokedAt ||
      session.expiresAt < new Date()
    )
      throw new UnauthorizedException(
        "Phiên đăng nhập đã kết thúc hoặc tài khoản bị khóa",
      );
    if (user.status !== "ACTIVE")
      throw new ForbiddenException({
        error: { code: "AUTH_002", message: "Tài khoản không hoạt động." },
      });
    if (
      user.mustChangePassword &&
      !this.reflector.getAllAndOverride(ALLOW_PASSWORD_CHANGE, [
        ctx.getHandler(),
        ctx.getClass(),
      ])
    )
      throw new ForbiddenException({
        error: {
          code: "PASSWORD_CHANGE_REQUIRED",
          message:
            "Bạn phải đổi mật khẩu lần đầu trước khi sử dụng chức năng nghiệp vụ",
        },
      });
    const account = accountDto(user);
    req.user = {
      ...account,
      sub: user.id,
      userId: user.id,
      sid: session.id,
    };
    // Quyền vừa đọc từ database ở trên; PermissionsGuard dùng lại trong cùng yêu cầu.
    rememberRequestPermissions(req, account.permissions);
    return true;
  }
}

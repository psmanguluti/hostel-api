import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const req = context.switchToHttp().getRequest();
    const header: string | undefined = req.headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (token) {
      try {
        const payload = await this.jwt.verifyAsync(token);
        req.user = {
          id: payload.sub,
          email: payload.email,
          roles: payload.roles ?? [],
          permissions: payload.permissions ?? [],
          hostelIds: payload.hostelIds ?? [],
          globalScope: !!payload.globalScope,
        };
        return true;
      } catch {
        if (!isPublic) throw new UnauthorizedException('Invalid or expired token');
        return true; // public route: ignore a bad token
      }
    }
    if (isPublic) return true;
    throw new UnauthorizedException('Authentication required');
  }
}

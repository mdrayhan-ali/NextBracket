import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const user = ctx.switchToHttp().getRequest<{ user?: Record<string, unknown> }>().user;
    return typeof data === 'string' ? user?.[data] : user;
  },
);

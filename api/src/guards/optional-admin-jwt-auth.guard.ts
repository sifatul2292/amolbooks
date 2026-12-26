import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PASSPORT_ADMIN_TOKEN_TYPE } from '../core/global-variables';

/** For routes the shop also reads: req.user is the signed-in admin, or null for everyone else. */
@Injectable()
export class OptionalAdminJwtAuthGuard extends AuthGuard(PASSPORT_ADMIN_TOKEN_TYPE) {
  handleRequest(_err, user) {
    return user || null;
  }
}

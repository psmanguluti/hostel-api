import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
/** Marks a route as reachable without a token (a valid token is still read if sent). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

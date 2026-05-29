// src/lib/auth.ts
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { prisma } from './prisma';

const SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? 'fallback-secret-change-this'
);

export interface JwtPayload {
  userId: string;
  companyId: string;
  email: string;
  role: string;
  permissions: Record<string, string[]>;
}

export async function signToken(payload: JwtPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(SECRET);
}

export async function verifyToken(token: string): Promise<JwtPayload> {
  const { payload } = await jwtVerify(token, SECRET);
  return payload as unknown as JwtPayload;
}

export async function getSession(): Promise<JwtPayload | null> {
  try {
    const cookieStore = cookies();
    const token = cookieStore.get('auth_token')?.value;
    if (!token) return null;
    return await verifyToken(token);
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<JwtPayload> {
  const session = await getSession();
  if (!session) throw new Error('UNAUTHORIZED');
  return session;
}

export function hasPermission(
  session: JwtPayload,
  module: string,
  action: string
): boolean {
  const perms = session.permissions?.[module] ?? [];
  return perms.includes(action);
}

export async function requirePermission(
  session: JwtPayload,
  module: string,
  action: string
): Promise<void> {
  if (!hasPermission(session, module, action)) {
    throw new Error(`FORBIDDEN: requires ${module}.${action}`);
  }
}

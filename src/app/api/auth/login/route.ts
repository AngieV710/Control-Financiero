// src/app/api/auth/login/route.ts
import { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { signToken } from '@/lib/auth';
import { ok, handleError } from '@/lib/api-response';
import { cookies } from 'next/headers';
import { PrismaClient } from '@prisma/client';

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return handleError(new Error('Email y contraseña requeridos'));
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { role: true, company: true },
    });

    if (!user || !user.isActive) {
      return handleError(Object.assign(new Error('Credenciales inválidas'), { status: 401 }));
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return handleError(Object.assign(new Error('UNAUTHORIZED'), {}));
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    const token = await signToken({
      userId: user.id,
      companyId: user.companyId,
      email: user.email,
      role: user.role.name,
      permissions: user.role.permissions as Record<string, string[]>,
    });

    const cookieStore = cookies();
    cookieStore.set('auth_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 8, // 8 hours
      path: '/',
    });

    return ok({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role.name,
        company: user.company.name,
        permissions: user.role.permissions,
      },
      token,
    });
  } catch (error) {
    return handleError(error);
  }
}

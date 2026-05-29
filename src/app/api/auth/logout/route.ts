// src/app/api/auth/logout/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

export async function POST(_req: NextRequest) {
  const cookieStore = cookies();
  cookieStore.delete('auth_token');
  return NextResponse.json({ success: true });
}

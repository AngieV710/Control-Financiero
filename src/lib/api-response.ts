// src/lib/api-response.ts
import { NextResponse } from 'next/server';
import { FinancialValidationError } from './validators/financial';

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function created<T>(data: T) {
  return ok(data, 201);
}

export function handleError(error: unknown) {
  console.error('[API Error]', error);

  if (error instanceof FinancialValidationError) {
    return NextResponse.json(
      { success: false, error: error.message, code: 'FINANCIAL_VALIDATION' },
      { status: 422 }
    );
  }

  if (error instanceof Error) {
    if (error.message === 'UNAUTHORIZED') {
      return NextResponse.json(
        { success: false, error: 'No autenticado', code: 'UNAUTHORIZED' },
        { status: 401 }
      );
    }
    if (error.message.startsWith('FORBIDDEN')) {
      return NextResponse.json(
        { success: false, error: error.message, code: 'FORBIDDEN' },
        { status: 403 }
      );
    }
    // Prisma unique constraint
    if ((error as any).code === 'P2002') {
      return NextResponse.json(
        { success: false, error: 'Registro duplicado', code: 'DUPLICATE' },
        { status: 409 }
      );
    }
  }

  return NextResponse.json(
    { success: false, error: 'Error interno del servidor', code: 'INTERNAL' },
    { status: 500 }
  );
}

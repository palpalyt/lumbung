import { ArgumentsHost } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { PrismaExceptionFilter } from './prisma-exception.filter';

function prismaError(code: string, meta?: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError('failed', { code, clientVersion: 'test', meta });
}

function run(error: Prisma.PrismaClientKnownRequestError) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = { switchToHttp: () => ({ getResponse: () => ({ status }) }) } as unknown as ArgumentsHost;
  new PrismaExceptionFilter().catch(error, host);
  return { status, json };
}

describe('PrismaExceptionFilter', () => {
  it('turns a missing record (P2025) into 404', () => {
    const { status, json } = run(prismaError('P2025'));
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Record not found' }));
  });

  it('turns a duplicate (P2002) into 409 and names the field, without businessId', () => {
    const { status, json } = run(prismaError('P2002', { target: ['businessId', 'sku'] }));
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ message: 'This sku is already in use' }));
  });

  it('turns a foreign key conflict (P2003) and a write conflict (P2034) into 409', () => {
    expect(run(prismaError('P2003')).status).toHaveBeenCalledWith(409);
    expect(run(prismaError('P2034')).status).toHaveBeenCalledWith(409);
  });

  it('passes unknown Prisma errors to Nest, which answers 500', () => {
    const fallback = jest.spyOn(BaseExceptionFilter.prototype, 'catch').mockImplementation(() => undefined);
    run(prismaError('P1001'));
    expect(fallback).toHaveBeenCalled();
    fallback.mockRestore();
  });
});

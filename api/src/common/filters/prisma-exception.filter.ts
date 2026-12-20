// Turns known Prisma errors into proper HTTP errors, so a missing row is a 404 and a duplicate
// value (like an SKU that already exists) is a 409 instead of a generic 500.
import { ArgumentsHost, Catch, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    switch (exception.code) {
      case 'P2025':
        response.status(HttpStatus.NOT_FOUND).json({ statusCode: 404, error: 'Not Found', message: 'Record not found' });
        return;
      case 'P2002': {
        const target = (exception.meta?.target as string[] | string | undefined) ?? 'value';
        const fields = Array.isArray(target) ? target.filter((f) => f !== 'businessId').join(', ') : target;
        response
          .status(HttpStatus.CONFLICT)
          .json({ statusCode: 409, error: 'Conflict', message: `This ${fields} is already in use` });
        return;
      }
      case 'P2003':
        response
          .status(HttpStatus.CONFLICT)
          .json({ statusCode: 409, error: 'Conflict', message: 'This record is still used by other data' });
        return;
      case 'P2034':
        response
          .status(HttpStatus.CONFLICT)
          .json({ statusCode: 409, error: 'Conflict', message: 'Another change happened at the same time. Please retry.' });
        return;
      default:
        super.catch(exception, host);
    }
  }
}

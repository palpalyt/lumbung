// Purchase order routes. Owner: create, edit drafts, order, cancel, delete attachments.
// Owner and staff: read, receive goods, upload the supplier's invoice or delivery note.
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Response } from 'express';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { uploadOptions } from '../uploads/upload-rules';
import { ChangeStatusDto, CreatePurchaseOrderDto, ListPurchaseOrdersQueryDto } from './purchase-orders.dto';
import { PurchaseOrdersService } from './purchase-orders.service';

@ApiTags('purchase-orders')
@ApiBearerAuth()
@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(private readonly purchaseOrders: PurchaseOrdersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListPurchaseOrdersQueryDto) {
    return this.purchaseOrders.list(user, query);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.purchaseOrders.findOne(user, id);
  }

  @Roles(Role.OWNER)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePurchaseOrderDto) {
    return this.purchaseOrders.create(user, dto);
  }

  @Roles(Role.OWNER)
  @Put(':id')
  replaceDraft(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CreatePurchaseOrderDto) {
    return this.purchaseOrders.replaceDraft(user, id, dto);
  }

  /** Role rules for each status live in the service (staff may only set RECEIVED). */
  @Patch(':id/status')
  changeStatus(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ChangeStatusDto) {
    return this.purchaseOrders.changeStatus(user, id, dto.status);
  }

  @Post(':id/attachments')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', uploadOptions('document')))
  addAttachment(@CurrentUser() user: AuthUser, @Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.purchaseOrders.addAttachment(user, id, file);
  }

  /** Guarded (needs a token and the right shop), unlike product images. Shown inline in the browser. */
  @Get(':id/attachments/:attachmentId')
  async openAttachment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { attachment, stream } = await this.purchaseOrders.openAttachment(user, id, attachmentId);
    res.set({
      'Content-Type': attachment.mimeType,
      // encodeURIComponent keeps quotes or odd characters in the original name from breaking the header.
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
      'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(stream);
  }

  @Roles(Role.OWNER)
  @Delete(':id/attachments/:attachmentId')
  @HttpCode(204)
  removeAttachment(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('attachmentId') attachmentId: string) {
    return this.purchaseOrders.removeAttachment(user, id, attachmentId);
  }
}

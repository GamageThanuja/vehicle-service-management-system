import { Controller, Get, Query } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as bwipjs from 'bwip-js';
import * as QRCode from 'qrcode';

@ApiTags('labels')
@ApiBearerAuth()
@Controller('labels')
export class LabelsController {
  @Get('barcode')
  @ApiOperation({ summary: 'Generate a Code128 barcode PNG data URL for text' })
  async barcode(@Query('text') text: string) {
    const png = await bwipjs.toBuffer({
      bcid: 'code128',
      text: text || 'VSMS',
      scale: 3,
      height: 12,
      includetext: true,
      textxalign: 'center',
    });
    return { dataUrl: `data:image/png;base64,${png.toString('base64')}` };
  }

  @Get('qr')
  @ApiOperation({ summary: 'Generate a QR code PNG data URL for text' })
  async qr(@Query('text') text: string) {
    const dataUrl = await QRCode.toDataURL(text || 'VSMS', { margin: 1, width: 220 });
    return { dataUrl };
  }
}

@Module({
  controllers: [LabelsController],
})
export class LabelsModule {}

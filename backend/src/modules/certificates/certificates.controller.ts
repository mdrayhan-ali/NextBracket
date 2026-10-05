import { Controller, Get, Post, Body, Param, Patch, UseGuards, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CertificatesService } from './certificates.service.js';
import { CertificatePdfService } from './certificate-pdf.service.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { IssueCertificateDto } from './dto/issue-certificate.dto.js';
import { Roles } from '../../common/decorators/roles.decorator.js';

@Controller('v1/certificates')
export class CertificatesController {
  constructor(
    private readonly certificatesService: CertificatesService,
    private readonly certificatePdfService: CertificatePdfService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get('eligibility/:targetRoleId')
  getEligibility(
    @CurrentUser('id') userId: string,
    @Param('targetRoleId') targetRoleId: string,
  ) {
    return this.certificatesService.getEligibility(userId, targetRoleId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('my')
  async getMyCertificates(@CurrentUser('id') userId: string) {
    return this.certificatesService.getMyCertificates(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('issue')
  async issueCertificate(
    @CurrentUser('id') userId: string,
    @Body() dto: IssueCertificateDto,
  ) {
    return this.certificatesService.issueCertificate(
      userId,
      dto.targetRoleId,
      {
        fatherName: dto.fatherName,
        motherName: dto.motherName,
        institution: dto.institution,
      }
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  async createCertificate(
    @CurrentUser('id') userId: string,
    @Body() dto: IssueCertificateDto,
  ) {
    return this.certificatesService.issueCertificate(userId, dto.targetRoleId, dto);
  }

  @Public()
  @Get('verify/:code')
  async verifyCertificate(@Param('code') code: string) {
    return this.certificatesService.verifyCertificate(code);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':certificateCode/pdf')
  async downloadPdf(
    @CurrentUser('id') userId: string,
    @Param('certificateCode') certificateCode: string,
    @Res() response: Response,
  ) {
    const pdf = await this.certificatePdfService.createPdf(userId, certificateCode);
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${certificateCode}.pdf"`,
      'Content-Length': pdf.length.toString(),
      'Cache-Control': 'private, no-store',
    });
    response.end(pdf);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Patch(':certificateId/revoke')
  revokeCertificate(@Param('certificateId') certificateId: string) {
    return this.certificatesService.revokeCertificate(certificateId);
  }
}

import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaService } from '../../prisma/prisma.service.js';

const NAVY = '#102A43';
const GOLD = '#C89B3C';
const CREAM = '#FBF7EE';
const MUTED = '#52606D';
const LIGHT_GOLD = '#E9D39A';

@Injectable()
export class CertificatePdfService {
  constructor(private readonly prisma: PrismaService) {}

  async createPdf(userId: string, certificateCode: string): Promise<Buffer> {
    const certificate = await this.prisma.certificate.findUnique({
      where: { certificateCode },
      include: {
        user: { select: { id: true, fullName: true } },
        targetRole: {
          include: {
            roleTopicMaps: {
              where: { importance: 'CORE' },
              orderBy: { priorityOrder: 'asc' },
              include: { topic: { select: { name: true } } },
            },
          },
        },
      },
    });

    if (!certificate) throw new NotFoundException('Certificate not found');
    if (certificate.userId !== userId) throw new ForbiddenException('You can only download your own certificate');
    if (certificate.status === 'REVOKED') throw new ForbiddenException('Revoked certificates cannot be downloaded');

    const roleName = certificate.targetRole.name;
    const verificationUrl = this.getVerificationUrl(certificate.certificateCode);
    const qrData = await QRCode.toDataURL(verificationUrl, { margin: 1, width: 180, errorCorrectionLevel: 'M' });
    const logoPath = path.resolve(process.cwd(), 'assets/logo_transparent.png');
    const logo = fs.existsSync(logoPath) ? logoPath : undefined;
    const skills = certificate.targetRole.roleTopicMaps.slice(0, 8).map((map) => map.topic.name);
    const recipient = certificate.user.fullName || 'NextBracket Learner';
    const issueDate = certificate.issuedAt.toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
    });

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, compress: true });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    const finished = new Promise<Buffer>((resolve, reject) => {
      doc.once('end', () => resolve(Buffer.concat(chunks)));
      doc.once('error', reject);
    });

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const contentLeft = 178;
    const contentRight = pageWidth - 42;
    const contentWidth = contentRight - contentLeft;

    // Reference-inspired background: navy side panel with a sweeping gold ribbon.
    doc.rect(0, 0, pageWidth, pageHeight).fill(CREAM);
    doc.rect(0, 0, 166, pageHeight).fill(NAVY);
    doc.save();
    doc.moveTo(132, -20).bezierCurveTo(224, 100, 224, 235, 146, 365).bezierCurveTo(105, 435, 76, 520, 26, 620);
    doc.lineWidth(15).strokeColor(GOLD).stroke();
    doc.moveTo(145, -20).bezierCurveTo(237, 105, 237, 240, 158, 375).bezierCurveTo(115, 447, 86, 530, 36, 620);
    doc.lineWidth(3).strokeColor(LIGHT_GOLD).stroke();
    doc.restore();

    doc.lineWidth(2).strokeColor(GOLD).roundedRect(20, 20, pageWidth - 40, pageHeight - 40, 10).stroke();
    doc.lineWidth(0.75).strokeColor(NAVY).roundedRect(28, 28, pageWidth - 56, pageHeight - 56, 8).stroke();
    doc.lineWidth(0.35).strokeColor('#D9C79B').roundedRect(35, 35, pageWidth - 70, pageHeight - 70, 6).stroke();

    const logoGroupWidth = 205;
    const logoGroupX = contentLeft + (contentWidth - logoGroupWidth) / 2;
    if (logo) doc.image(logo, logoGroupX, 43, { width: 50, height: 38, fit: [50, 38], valign: 'center' });
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(25).text('NextBracket', logoGroupX + 62, 45, { lineBreak: false });
    doc.fillColor(MUTED).font('Helvetica').fontSize(8).text('Learn  ·  Build  ·  Grow  ·  Succeed', logoGroupX + 63, 77, { lineBreak: false, characterSpacing: 0.45 });
    doc.fillColor(NAVY).font('Helvetica').fontSize(8).text(`Certificate ID: ${certificate.certificateCode}`, contentRight - 180, 48, { width: 180, align: 'right' });
    doc.text(`Issued on: ${issueDate}`, contentRight - 180, 62, { width: 180, align: 'right' });
    doc.strokeColor(GOLD).lineWidth(0.8).moveTo(contentRight - 190, 45).lineTo(contentRight - 190, 77).stroke();

    doc.fillColor(NAVY).font('Times-Bold').fontSize(45).text('CERTIFICATE', contentLeft, 105, { width: contentWidth, align: 'center', characterSpacing: 1.2, lineBreak: false });
    doc.fillColor(GOLD).font('Helvetica').fontSize(14).text('—  O F   C O M P L E T I O N  —', contentLeft, 163, { width: contentWidth, align: 'center', characterSpacing: 1.2 });
    doc.fillColor(NAVY).font('Helvetica').fontSize(10).text('THIS IS TO CERTIFY THAT', contentLeft, 201, { width: contentWidth, align: 'center', characterSpacing: 1.6 });

    const fitCentered = (value: string, font: string, maxSize: number, minSize: number, x: number, y: number, width: number) => {
      let size = maxSize;
      doc.font(font).fontSize(size);
      while (size > minSize && doc.widthOfString(value) > width - 8) {
        size -= 1;
        doc.fontSize(size);
      }
      doc.text(value, x, y, { width, align: 'center', lineBreak: false });
      return size;
    };

    doc.fillColor(NAVY);
    fitCentered(recipient, 'Times-Italic', 34, 19, contentLeft + 22, 220, contentWidth - 44);
    doc.strokeColor(GOLD).lineWidth(0.9).moveTo(contentLeft + 55, 263).lineTo(contentRight - 55, 263).stroke();
    doc.fillColor(NAVY).font('Helvetica').fontSize(10).text('has successfully completed the learning path and assessments for', contentLeft, 281, { width: contentWidth, align: 'center' });
    doc.fillColor(NAVY);
    fitCentered(roleName, 'Helvetica-Bold', 24, 14, contentLeft + 20, 301, contentWidth - 40);

    const description = `This certificate recognizes your dedication, hard work, and achievement in building the skills required for a ${roleName} through NextBracket.`;
    doc.fillColor(MUTED).font('Helvetica').fontSize(9.5).text(description, contentLeft + 45, 339, { width: contentWidth - 90, align: 'center', lineGap: 2 });

    const statY = 386;
    const stats = [['TOPICS COMPLETED', `${skills.length} CORE SKILLS`], ['LEARNING PATH', 'COMPLETED'], ['VERIFICATION', 'VALID']];
    const statW = contentWidth / stats.length;
    stats.forEach(([label, value], index) => {
      const x = contentLeft + index * statW;
      if (index > 0) doc.strokeColor(GOLD).lineWidth(0.5).moveTo(x, statY - 4).lineTo(x, statY + 34).stroke();
      doc.fillColor(MUTED).font('Helvetica').fontSize(7.5).text(label, x + 8, statY, { width: statW - 16, align: 'center', characterSpacing: 0.5 });
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(11).text(value, x + 8, statY + 14, { width: statW - 16, align: 'center' });
    });

    const signatureY = 468;
    const signatureWidth = 145;
    const leftSigX = contentLeft + 34;
    const rightSigX = contentRight - signatureWidth - 92;
    doc.strokeColor(GOLD).lineWidth(0.7).moveTo(leftSigX, signatureY + 25).lineTo(leftSigX + signatureWidth, signatureY + 25).stroke();
    doc.moveTo(rightSigX, signatureY + 25).lineTo(rightSigX + signatureWidth, signatureY + 25).stroke();
    doc.fillColor(NAVY).font('Times-Italic').fontSize(17).text('Diya Roy', leftSigX, signatureY, { width: signatureWidth, align: 'center' });
    doc.text('Md. Rayhan Ali', rightSigX, signatureY, { width: signatureWidth, align: 'center' });
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8.5).text('Diya Roy', leftSigX, signatureY + 32, { width: signatureWidth, align: 'center' });
    doc.text('Md. Rayhan Ali', rightSigX, signatureY + 32, { width: signatureWidth, align: 'center' });
    doc.fillColor(MUTED).font('Helvetica').fontSize(7.5).text('Co-Founder & CEO', leftSigX, signatureY + 45, { width: signatureWidth, align: 'center' });
    doc.text('Co-Founder & CTO', rightSigX, signatureY + 45, { width: signatureWidth, align: 'center' });

    // Compact verification seal and QR stay inside the inner border.
    const sealX = 92;
    const sealY = 424;
    doc.save().circle(sealX, sealY, 39).fillAndStroke('#F4E5B7', GOLD).restore();
    doc.lineWidth(1).strokeColor(GOLD).circle(sealX, sealY, 31).stroke();
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(7).text('NEXTBRACKET', sealX - 34, sealY - 16, { width: 68, align: 'center', lineBreak: false });
    doc.fontSize(7).text('& CERTIFIED &', sealX - 34, sealY + 8, { width: 68, align: 'center', lineBreak: false });

    doc.image(Buffer.from(qrData.split(',')[1], 'base64'), contentRight - 74, 455, { width: 55, height: 55 });
    doc.fillColor(MUTED).font('Helvetica').fontSize(6.5).text('Scan to verify', contentRight - 78, 512, { width: 63, align: 'center' });
    doc.end();
    return finished;
  }

  private getVerificationUrl(code: string) {
    const configured = process.env.PUBLIC_CERTIFICATE_URL || 'http://localhost:8765/verify.html?code=';
    return configured.includes('{code}') ? configured.replace('{code}', encodeURIComponent(code)) : `${configured}${encodeURIComponent(code)}`;
  }
}

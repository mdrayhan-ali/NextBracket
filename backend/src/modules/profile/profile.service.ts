import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: {
          include: {
            currentTargetRole: true,
          }
        },
        goalEnrollments: {
          include: {
            targetRole: { select: { id: true, name: true, slug: true } },
          },
          orderBy: { selectedAt: 'desc' },
        },
        _count: {
          select: {
            badges: true,
            certificates: true,
          }
        }
      },
    });

    if (!user) throw new NotFoundException('User not found');
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      emailVerified: user.emailVerified,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      profile: user.profile,
      goalEnrollments: user.goalEnrollments,
      counts: user._count,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const updateData: any = {};
    if (dto.avatarUrl !== undefined) {
      updateData.avatarUrl = dto.avatarUrl;
    }
    const userUpdate: any = {};
    if (dto.phone !== undefined) {
      userUpdate.phone = dto.phone;
    }
    if (dto.fullName !== undefined) {
      userUpdate.fullName = dto.fullName;
    }

    if (Object.keys(userUpdate).length > 0) {
      await this.prisma.user.update({
        where: { id: userId },
        data: userUpdate,
      });
    }

    if (Object.keys(updateData).length > 0) {
      await this.prisma.profile.upsert({
        where: { userId },
        update: updateData,
        create: { userId, ...updateData },
      });
    }

    return this.getProfile(userId);
  }
}

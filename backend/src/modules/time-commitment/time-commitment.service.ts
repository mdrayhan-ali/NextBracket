import { Injectable } from '@nestjs/common';
import { CalculateDurationDto } from './dto/calculate-duration.dto.js';

@Injectable()
export class TimeCommitmentService {
  calculateDuration(dto: CalculateDurationDto) {
    const weeklyMinutes = dto.minutesPerDay * dto.daysPerWeek;
    const weeklyHours = weeklyMinutes / 60;
    const bufferedRemainingHours = dto.remainingHours * 1.15; // 15% buffer
    const estimatedWeeks = bufferedRemainingHours / weeklyHours;
    const estimatedDays = Math.ceil(estimatedWeeks * 7);
    
    const now = new Date();
    const estimatedCompletionDate = new Date(now.getTime() + estimatedDays * 86400000);

    let feasibilityWarning: {
      feasible: false;
      message: string;
      requiredDailyMinutes?: number;
      requiredWeeklyHours?: number;
    } | null = null;
    if (dto.targetDeadline) {
      const deadline = new Date(dto.targetDeadline);
      deadline.setUTCHours(23, 59, 59, 999);
      if (deadline.getTime() <= now.getTime()) {
        feasibilityWarning = {
          feasible: false,
          message: 'Your target date has passed. Choose a later date to get a realistic estimate.',
        };
      } else if (estimatedCompletionDate > deadline) {
        const requiredWeeks = (deadline.getTime() - now.getTime()) / (7 * 86400000);
        const requiredWeeklyHours = bufferedRemainingHours / requiredWeeks;
        const requiredDailyMinutes = Math.ceil((requiredWeeklyHours / dto.daysPerWeek) * 60);
        const completionMonthYear = estimatedCompletionDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        const deadlineMonthYear = deadline.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        const months = Math.ceil(estimatedWeeks / 4.3);

        feasibilityWarning = {
          feasible: false,
          message: `At your current commitment, estimated completion is ${completionMonthYear} — ${months} months. To reach your ${deadlineMonthYear} target, you need approximately ${Math.round(requiredWeeklyHours * 10) / 10} hours/week (${requiredDailyMinutes} min/day at ${dto.daysPerWeek} days/week).`,
          requiredDailyMinutes,
          requiredWeeklyHours: Math.round(requiredWeeklyHours * 10) / 10,
        };
      }
    }

    return {
      weeklyHours: Math.round(weeklyHours * 10) / 10,
      estimatedWeeks: Math.ceil(estimatedWeeks),
      estimatedMonths: Math.ceil(estimatedWeeks / 4.3),
      estimatedCompletionDate: estimatedCompletionDate.toISOString().split('T')[0],
      feasibilityWarning,
    };
  }
}

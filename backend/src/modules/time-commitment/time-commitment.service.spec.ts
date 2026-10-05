import { describe, expect, it } from 'vitest';
import { TimeCommitmentService } from './time-commitment.service.js';

describe('TimeCommitmentService', () => {
  const service = new TimeCommitmentService();

  it('calculates duration from remaining hours and weekly capacity', () => {
    const estimate = service.calculateDuration({
      minutesPerDay: 60,
      daysPerWeek: 5,
      remainingHours: 100,
    });

    expect(estimate.weeklyHours).toBe(5);
    expect(estimate.estimatedWeeks).toBe(23);
    expect(estimate.feasibilityWarning).toBeNull();
  });

  it('reports a dated target that is infeasible at the current commitment', () => {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const estimate = service.calculateDuration({
      minutesPerDay: 60,
      daysPerWeek: 5,
      remainingHours: 100,
      targetDeadline: tomorrow,
    });

    expect(estimate.feasibilityWarning?.feasible).toBe(false);
    expect(estimate.feasibilityWarning?.requiredWeeklyHours).toBeGreaterThan(0);
    expect(estimate.feasibilityWarning?.message).toContain('hours/week');
  });

  it('does not represent an already-passed target date as feasible', () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const estimate = service.calculateDuration({
      minutesPerDay: 60,
      daysPerWeek: 5,
      remainingHours: 0,
      targetDeadline: yesterday,
    });

    expect(estimate.feasibilityWarning?.feasible).toBe(false);
    expect(estimate.feasibilityWarning?.message).toContain('has passed');
  });
});

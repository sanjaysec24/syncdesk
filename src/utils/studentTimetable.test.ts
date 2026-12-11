import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentDayTimetable,
  countFreeSlots,
  countScheduledSlots,
  recoverAssignmentsFromDayTimetable,
  removeIndividualSlotFromAssignments,
  StudentSubjectAssignment,
  upsertSubjectAssignment
} from './studentTimetable.ts';

describe('studentTimetable day-wise selection & conflict validation', () => {
  it('assigns independent periods per day for the same subject without cross-day leakage', () => {
    const res = upsertSubjectAssignment({
      assignments: [],
      subCode: '19AI301',
      subName: 'Machine Learning',
      facultyName: 'Dr. Anand',
      selectedDays: ['Monday', 'Tuesday', 'Thursday'],
      dayPeriods: {
        Monday: ['P1', 'P2'],
        Tuesday: ['P2', 'P3'],
        Thursday: ['P1', 'P3', 'P4']
      }
    });

    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.equal(res.slotCount, 7);
    assert.equal(res.assignments.length, 1);
    assert.deepEqual(res.assignments[0].dayPeriods, {
      Monday: ['P1', 'P2'],
      Tuesday: ['P2', 'P3'],
      Thursday: ['P1', 'P3', 'P4']
    });
    assert.equal(countScheduledSlots(res.assignments), 7);
    assert.equal(countFreeSlots(res.assignments), 17);

    // Round-trip via DayTimetable must preserve exact day-wise slots (no Cartesian bleed!)
    const dayTimetable = buildStudentDayTimetable(res.assignments);
    assert.equal(dayTimetable.Monday?.[0].code, '19AI301');
    assert.equal(dayTimetable.Monday?.[1].code, '19AI301');
    assert.equal(dayTimetable.Monday?.[2].type, 'free');
    assert.equal(dayTimetable.Tuesday?.[0].type, 'free');
    assert.equal(dayTimetable.Tuesday?.[1].code, '19AI301');

    const recovered = recoverAssignmentsFromDayTimetable(dayTimetable);
    assert.equal(recovered.length, 1);
    assert.deepEqual(recovered[0].dayPeriods, {
      Monday: ['P1', 'P2'],
      Tuesday: ['P2', 'P3'],
      Thursday: ['P1', 'P3', 'P4']
    });
  });

  it('prevents overlapping entries for both different subjects and duplicate same-subject slots', () => {
    const initial: StudentSubjectAssignment[] = [
      {
        id: 'cls-1',
        subCode: '19AI301',
        subName: 'Machine Learning',
        facultyName: 'Dr. Anand',
        dayPeriods: { Monday: ['P1', 'P2'] }
      }
    ];

    const differentConflict = upsertSubjectAssignment({
      assignments: initial,
      subCode: '19CS302',
      subName: 'Operating Systems',
      facultyName: 'Prof. Meera',
      selectedDays: ['Monday'],
      dayPeriods: { Monday: ['P2', 'P3'] }
    });
    assert.equal(differentConflict.ok, false);
    if (!differentConflict.ok) {
      assert.match(differentConflict.error, /Monday P2/);
      assert.match(differentConflict.error, /19AI301/);
    }

    const sameConflict = upsertSubjectAssignment({
      assignments: initial,
      subCode: '19AI301',
      subName: 'Machine Learning',
      facultyName: 'Dr. Anand',
      selectedDays: ['Monday'],
      dayPeriods: { Monday: ['P1'] }
    });
    assert.equal(sameConflict.ok, false);
    if (!sameConflict.ok) {
      assert.match(sameConflict.error, /Monday P1/);
    }
  });

  it('merges additional non-conflicting slots into the same subject and supports editing', () => {
    const initial: StudentSubjectAssignment[] = [
      {
        id: 'cls-1',
        subCode: '19AI301',
        subName: 'Machine Learning',
        facultyName: 'Dr. Anand',
        dayPeriods: { Monday: ['P1', 'P2'] }
      }
    ];

    const merged = upsertSubjectAssignment({
      assignments: initial,
      subCode: '19AI301',
      subName: 'Machine Learning',
      facultyName: 'Dr. Anand',
      selectedDays: ['Wednesday'],
      dayPeriods: { Wednesday: ['P3'] }
    });
    assert.equal(merged.ok, true);
    if (!merged.ok) return;
    assert.equal(merged.action, 'merged');
    assert.equal(merged.assignments.length, 1);
    assert.deepEqual(merged.assignments[0].dayPeriods, {
      Monday: ['P1', 'P2'],
      Wednesday: ['P3']
    });

    const edited = upsertSubjectAssignment({
      assignments: merged.assignments,
      editingId: 'cls-1',
      subCode: '19AI301',
      subName: 'Machine Learning Lab',
      facultyName: 'Dr. Anand',
      selectedDays: ['Tuesday', 'Friday'],
      dayPeriods: { Tuesday: ['P1'], Friday: ['P3', 'P4'] }
    });
    assert.equal(edited.ok, true);
    if (!edited.ok) return;
    assert.equal(edited.action, 'updated');
    assert.equal(edited.assignments[0].subName, 'Machine Learning Lab');
    assert.deepEqual(edited.assignments[0].dayPeriods, {
      Tuesday: ['P1'],
      Friday: ['P3', 'P4']
    });
  });

  it('removes individual slots without deleting the rest of the subject', () => {
    const initial: StudentSubjectAssignment[] = [
      {
        id: 'cls-1',
        subCode: '19AI301',
        subName: 'Machine Learning',
        facultyName: 'Dr. Anand',
        dayPeriods: { Monday: ['P1', 'P2'], Tuesday: ['P3'] }
      }
    ];

    const afterSingleSlot = removeIndividualSlotFromAssignments(initial, 'cls-1', 'Monday', 'P1');
    assert.equal(afterSingleSlot.length, 1);
    assert.deepEqual(afterSingleSlot[0].dayPeriods, { Monday: ['P2'], Tuesday: ['P3'] });

    const afterLastMonday = removeIndividualSlotFromAssignments(afterSingleSlot, 'cls-1', 'Monday', 'P2');
    assert.equal(afterLastMonday.length, 1);
    assert.deepEqual(afterLastMonday[0].dayPeriods, { Tuesday: ['P3'] });

    const afterAllRemoved = removeIndividualSlotFromAssignments(afterLastMonday, 'cls-1', 'Tuesday', 'P3');
    assert.equal(afterAllRemoved.length, 0);
  });
});

import { timetableService } from './timetableService';
import { userService } from './userService';

export const availabilityService = {
  async calculateDeskAvailability(deskMemberUids: string[], day: string, periodNumber: number) {
    let freeCount = 0;
    let busyCount = 0;
    const freeMembers: any[] = [];
    const busyMembers: any[] = [];

    for (const uid of deskMemberUids) {
      const user = await userService.getUserProfile(uid);
      const timetable = await timetableService.getTimetable(uid);

      if (!user) continue;

      let isBusy = false;
      if (timetable && timetable[day as keyof typeof timetable]) {
        const slots = timetable[day as keyof typeof timetable];
        const slot = slots.find(s => s.periodNumber === periodNumber);
        if (slot && (slot.type === 'lecture' || slot.type === 'lab')) {
          isBusy = true;
        }
      }

      if (isBusy) {
        busyCount++;
        busyMembers.push({ ...user, slotStatus: 'busy' });
      } else {
        freeCount++;
        freeMembers.push({ ...user, slotStatus: 'free' });
      }
    }

    return { freeCount, busyCount, freeMembers, busyMembers };
  }
};

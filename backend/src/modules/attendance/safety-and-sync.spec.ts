import { ApiException } from '../../common/errors/api-error';
import { AttendanceService } from '../attendance/attendance.service';
import { ClassroomService } from '../classroom/classroom.service';

describe('Safety & Offline Sync Rules', () => {
  const ctx = {
    orgId: '00000000-0000-0000-0000-000000000001',
    branchId: '00000000-0000-0000-0000-000000000002',
    role: 'TEACHER',
    userId: '00000000-0000-0000-0000-000000000003',
    branchIds: ['00000000-0000-0000-0000-000000000002'],
  };

  it('blocks unapproved pickup checkout with 403 UNAUTHORIZED_PICKUP', async () => {
    const tx = {
      room: { findFirst: jest.fn().mockResolvedValue({ id: 'room-1', branchId: ctx.branchId }) },
      approvedPickup: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const prisma = {
      withTenantContext: jest.fn((_c, fn) => fn(tx)),
    } as never;
    const audit = { logTx: jest.fn().mockResolvedValue({}) } as never;
    const realtime = { emit: jest.fn() } as never;

    const service = new AttendanceService(prisma, audit, realtime);

    await expect(
      service.checkOut(ctx, {
        student_id: 'stu-1',
        room_id: 'room-1',
        pickup_id: 'bad-pickup',
      }),
    ).rejects.toThrow(ApiException);

    try {
      await service.checkOut(ctx, {
        student_id: 'stu-1',
        room_id: 'room-1',
        pickup_id: 'bad-pickup',
      });
    } catch (e) {
      expect((e as ApiException).getStatus()).toBe(403);
      expect((e as ApiException).getResponse()).toMatchObject({
        error: { code: 'UNAUTHORIZED_PICKUP' },
      });
    }
  });

  it('returns DUPLICATE on repeated client_event_id in teacher/sync', async () => {
    const prisma = {
      syncReceipt: {
        findUnique: jest.fn().mockResolvedValue({
          result: { attendance_event_id: 'evt-existing' },
        }),
      },
    } as never;
    const service = new AttendanceService(prisma, {} as never, {} as never);

    const res = await service.syncEvents(ctx, [
      {
        client_event_id: '11111111-1111-1111-1111-111111111111',
        kind: 'CHECK_IN',
        payload: { student_id: 'stu-1', room_id: 'room-1' },
      },
    ]);

    expect(res.results).toEqual([
      {
        client_event_id: '11111111-1111-1111-1111-111111111111',
        status: 'DUPLICATE',
        server_ids: { attendance_event_id: 'evt-existing' },
      },
    ]);
  });

  it('blocks meal activity with 409 ALLERGEN_CONFLICT when student has matching allergen', async () => {
    const tx = {
      room: { findFirst: jest.fn().mockResolvedValue({ id: 'room-1', branchId: ctx.branchId }) },
      allergy: {
        findMany: jest.fn().mockResolvedValue([
          { studentId: 'stu-1', allergens: ['Peanuts'] },
        ]),
      },
    };
    const prisma = {
      withTenantContext: jest.fn((_c, fn) => fn(tx)),
    } as never;
    const service = new ClassroomService(prisma, {} as never, {} as never, {} as never);

    await expect(
      service.batchActivities(ctx, {
        student_ids: ['stu-1'],
        room_id: 'room-1',
        type: 'MEAL',
        data: { meal: 'PB&J', allergens: ['peanuts'] },
        visibility: 'FAMILY',
        media_ids: [],
      }),
    ).rejects.toThrow(ApiException);

    try {
      await service.batchActivities(ctx, {
        student_ids: ['stu-1'],
        room_id: 'room-1',
        type: 'MEAL',
        data: { meal: 'PB&J', allergens: ['peanuts'] },
        visibility: 'FAMILY',
        media_ids: [],
      });
    } catch (e) {
      expect((e as ApiException).getStatus()).toBe(409);
      expect((e as ApiException).getResponse()).toMatchObject({
        error: { code: 'ALLERGEN_CONFLICT' },
      });
    }
  });
});

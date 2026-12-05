import { PrismaClient, Role } from '@prisma/client';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';

const prisma = new PrismaClient();

function hashSecret(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

async function main() {
  const existingOrg = await prisma.organization.findFirst({
    where: { name: 'Xorbay Play' },
  });
  if (existingOrg) {
    console.log('Database already seeded for Xorbay Play:', { orgId: existingOrg.id });
    return;
  }

  const org = await prisma.organization.create({
    data: {
      name: 'Xorbay Play',
      regionPack: 'IN',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
    },
  });

  const branch = await prisma.branch.create({
    data: {
      organizationId: org.id,
      name: 'Main Campus',
      settings: {
        quick_scan: true,
        quiet_hours: { start: '21:00', end: '07:00' },
        parents_can_add_activities: false,
      },
    },
  });

  const passwordHash = hashSecret('Xorbay@123');

  const superAdminUser = await prisma.user.upsert({
    where: { email: 'superadmin@xorbay.local' },
    update: { passwordHash },
    create: {
      email: 'superadmin@xorbay.local',
      fullName: 'Platform Super Admin',
      passwordHash,
    },
  });

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@xorbay.local' },
    update: { passwordHash },
    create: {
      email: 'admin@xorbay.local',
      fullName: 'Center Director',
      passwordHash,
    },
  });

  const teacherUser = await prisma.user.upsert({
    where: { email: 'teacher@xorbay.local' },
    update: { passwordHash, pinHash: hashSecret('1234') },
    create: {
      email: 'teacher@xorbay.local',
      fullName: 'Anjali Verma',
      passwordHash,
      pinHash: hashSecret('1234'),
    },
  });

  const staffUser = await prisma.user.upsert({
    where: { email: 'staff@xorbay.local' },
    update: { passwordHash, pinHash: hashSecret('5678') },
    create: {
      email: 'staff@xorbay.local',
      fullName: 'Meera Joshi',
      passwordHash,
      pinHash: hashSecret('5678'),
    },
  });

  const parentOne = await prisma.user.upsert({
    where: { email: 'parent1@xorbay.local' },
    update: { passwordHash },
    create: {
      email: 'parent1@xorbay.local',
      fullName: 'Bhoopender Yadav',
      passwordHash,
    },
  });

  const parentTwo = await prisma.user.upsert({
    where: { email: 'parent2@xorbay.local' },
    update: { passwordHash },
    create: {
      email: 'parent2@xorbay.local',
      fullName: 'Sonal Yadav',
      passwordHash,
    },
  });

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.org_id', ${org.id}, true)`;
    await tx.$executeRaw`SELECT set_config('app.branch_id', ${branch.id}, true)`;
    await tx.$executeRaw`SELECT set_config('app.role', 'HQ_SUPER_ADMIN', true)`;
    await tx.$executeRaw`SELECT set_config('app.user_id', ${adminUser.id}, true)`;

    const demoRoom = await tx.room.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        name: 'Demo Room',
        ageBand: '2-3y',
        capacity: 12,
        maxRatio: 6,
        isDemo: true,
      },
    });

    const toddlerRoom = await tx.room.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        name: 'Toddler Sunbeams',
        ageBand: '1-2y',
        capacity: 8,
        maxRatio: 4,
      },
    });

    await tx.membership.createMany({
      data: [
        { userId: superAdminUser.id, organizationId: org.id, branchId: branch.id, role: Role.HQ_SUPER_ADMIN },
        { userId: adminUser.id, organizationId: org.id, branchId: branch.id, role: Role.BRANCH_ADMIN },
        { userId: teacherUser.id, organizationId: org.id, branchId: branch.id, role: Role.TEACHER, assignedRoomIds: [demoRoom.id] },
        { userId: staffUser.id, organizationId: org.id, branchId: branch.id, role: Role.STAFF, assignedRoomIds: [toddlerRoom.id] },
        { userId: parentOne.id, organizationId: org.id, branchId: branch.id, role: Role.PARENT },
        { userId: parentTwo.id, organizationId: org.id, branchId: branch.id, role: Role.PARENT },
      ],
    });

    const teacherProfile = await tx.staffProfile.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        userId: teacherUser.id,
        isQualified: true,
      },
    });

    await tx.staffProfile.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        userId: staffUser.id,
        isQualified: true,
      },
    });

    await tx.timeEntry.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        staffId: teacherProfile.id,
        roomId: demoRoom.id,
        clockIn: new Date(),
        source: 'WEB',
      },
    });

    const samarth = await tx.student.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        firstName: 'Samarth',
        lastName: 'Yadav',
        dob: new Date('2022-06-15'),
      },
    });

    const riya = await tx.student.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        firstName: 'Riya',
        lastName: 'Mehta',
        dob: new Date('2023-02-10'),
      },
    });

    await tx.roomAssignment.createMany({
      data: [
        { organizationId: org.id, branchId: branch.id, studentId: samarth.id, roomId: demoRoom.id },
        { organizationId: org.id, branchId: branch.id, studentId: riya.id, roomId: demoRoom.id },
      ],
    });

    await tx.guardianship.createMany({
      data: [
        {
          organizationId: org.id,
          branchId: branch.id,
          guardianId: parentOne.id,
          studentId: samarth.id,
          isPrimary: true,
          approvedByAdmin: true,
          approvedBy: adminUser.id,
          approvedAt: new Date(),
        },
        {
          organizationId: org.id,
          branchId: branch.id,
          guardianId: parentTwo.id,
          studentId: samarth.id,
          isPrimary: false,
          approvedByAdmin: true,
          approvedBy: adminUser.id,
          approvedAt: new Date(),
        },
      ],
    });

    await tx.allergy.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        studentId: samarth.id,
        allergens: ['Peanuts', 'Dairy'],
      },
    });

    await tx.approvedPickup.createMany({
      data: [
        {
          organizationId: org.id,
          branchId: branch.id,
          studentId: samarth.id,
          fullName: 'Bhoopender Yadav',
          relation: 'Father',
        },
        {
          organizationId: org.id,
          branchId: branch.id,
          studentId: samarth.id,
          fullName: 'Sonal Yadav',
          relation: 'Mother',
        },
      ],
    });

    await tx.attendanceEvent.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        studentId: samarth.id,
        roomId: demoRoom.id,
        type: 'CHECK_IN',
        occurredAt: new Date(),
        staffId: teacherUser.id,
        clientEventId: randomUUID(),
      },
    });

    await tx.inquiry.createMany({
      data: [
        {
          organizationId: org.id,
          branchId: branch.id,
          parentName: 'Neha Sharma',
          parentEmail: 'neha@example.com',
          studentName: 'Kabir Sharma',
          stage: 'NEW_INQUIRY',
          siblingEnrolled: false,
        },
        {
          organizationId: org.id,
          branchId: branch.id,
          parentName: 'Vikram Rao',
          parentEmail: 'vikram@example.com',
          studentName: 'Ananya Rao',
          stage: 'WAITLISTED',
          siblingEnrolled: true,
        },
      ],
    });

    await tx.invoice.create({
      data: {
        organizationId: org.id,
        branchId: branch.id,
        studentId: samarth.id,
        status: 'ISSUED',
        totalMinor: BigInt(1450000),
        currency: 'INR',
        dueDate: new Date('2026-12-15'),
        lines: {
          create: {
            description: 'Monthly Tuition - Demo Room',
            amountMinor: BigInt(1450000),
          },
        },
      },
    });
  });

  console.log('Seeded Xorbay Play:', { orgId: org.id, branchId: branch.id });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

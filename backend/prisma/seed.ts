import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const org = await prisma.organization.create({
    data: {
      name: 'Xorbay Play School',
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

  const demoRoom = await prisma.room.create({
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

  const adminUser = await prisma.user.create({
    data: { email: 'admin@xorbay.local', fullName: 'Center Director' },
  });

  const parentOne = await prisma.user.create({
    data: { email: 'parent1@xorbay.local', fullName: 'Bhoopender Yadav' },
  });

  const parentTwo = await prisma.user.create({
    data: { email: 'parent2@xorbay.local', fullName: 'Sonal Yadav' },
  });

  await prisma.membership.createMany({
    data: [
      { userId: adminUser.id, organizationId: org.id, branchId: branch.id, role: Role.BRANCH_ADMIN },
      { userId: parentOne.id, organizationId: org.id, branchId: branch.id, role: Role.PARENT },
      { userId: parentTwo.id, organizationId: org.id, branchId: branch.id, role: Role.PARENT },
    ],
  });

  const student = await prisma.student.create({
    data: {
      organizationId: org.id,
      branchId: branch.id,
      firstName: 'Samarth',
      lastName: 'Yadav',
      dob: new Date('2022-06-15'),
    },
  });

  await prisma.roomAssignment.create({
    data: {
      organizationId: org.id,
      branchId: branch.id,
      studentId: student.id,
      roomId: demoRoom.id,
    },
  });

  // Two admin-approved parents linked to Samarth Yadav
  await prisma.guardianship.createMany({
    data: [
      {
        organizationId: org.id,
        branchId: branch.id,
        guardianId: parentOne.id,
        studentId: student.id,
        isPrimary: true,
        approvedByAdmin: true,
        approvedBy: adminUser.id,
        approvedAt: new Date(),
      },
      {
        organizationId: org.id,
        branchId: branch.id,
        guardianId: parentTwo.id,
        studentId: student.id,
        isPrimary: false,
        approvedByAdmin: true,
        approvedBy: adminUser.id,
        approvedAt: new Date(),
      },
    ],
  });

  console.log('Seeded Xorbay Play School:', { orgId: org.id, branchId: branch.id, studentId: student.id });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

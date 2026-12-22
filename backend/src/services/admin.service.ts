import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { generateRandomCode, hashPassword } from '../utils/security';

export async function listTeachers(page: number, limit: number) {
  const skip = (page - 1) * limit;
  const [teachers, total] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'TEACHER' },
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
      select: {
        id: true,
        name: true,
        login_id: true,
        must_change_password: true,
        created_at: true,
        _count: { select: { quizzes: true } },
      },
    }),
    prisma.user.count({ where: { role: 'TEACHER' } }),
  ]);

  return { teachers, total, page, limit };
}

export async function createTeacher(name: string, loginId: string) {
  const existing = await prisma.user.findUnique({ where: { login_id: loginId } });
  if (existing) {
    throw new AppError(409, `Login ID "${loginId}" already exists`);
  }

  const tempPassword = generateRandomCode(8);
  const passwordHash = await hashPassword(tempPassword);
  const teacher = await prisma.user.create({
    data: {
      role: 'TEACHER',
      name,
      login_id: loginId,
      password_hash: passwordHash,
      must_change_password: true,
    },
    select: {
      id: true,
      name: true,
      login_id: true,
      must_change_password: true,
      created_at: true,
    },
  });

  return { teacher, temp_password: tempPassword };
}

export async function updateTeacher(
  teacherId: number,
  input: { name?: string; reset_password?: boolean }
) {
  const existing = await prisma.user.findUnique({ where: { id: teacherId } });
  if (!existing || existing.role !== 'TEACHER') {
    throw new AppError(404, 'Teacher not found');
  }

  let tempPassword: string | undefined;
  let passwordHash: string | undefined;
  if (input.reset_password) {
    tempPassword = generateRandomCode(8);
    passwordHash = await hashPassword(tempPassword);
  }

  const teacher = await prisma.user.update({
    where: { id: teacherId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(passwordHash !== undefined ? { password_hash: passwordHash, must_change_password: true } : {}),
    },
    select: {
      id: true,
      name: true,
      login_id: true,
      must_change_password: true,
      created_at: true,
    },
  });

  return { teacher, ...(tempPassword ? { temp_password: tempPassword } : {}) };
}

export async function deleteTeacher(teacherId: number) {
  const existing = await prisma.user.findUnique({ where: { id: teacherId } });
  if (!existing || existing.role !== 'TEACHER') {
    throw new AppError(404, 'Teacher not found');
  }

  await prisma.user.delete({ where: { id: teacherId } });
}

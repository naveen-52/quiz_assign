import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { hashPassword, verifyPassword } from '../utils/security';

export async function loginUser(loginId: string, password: string) {
  const user = await prisma.user.findUnique({ where: { login_id: loginId } });
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    throw new AppError(401, 'Invalid login ID or password');
  }

  return {
    id: user.id,
    role: user.role,
    name: user.name,
    login_id: user.login_id,
    must_change_password: user.must_change_password,
  };
}

export async function registerUser(
  role: 'STUDENT' | 'TEACHER',
  name: string,
  loginId: string,
  password: string
) {
  const existing = await prisma.user.findUnique({ where: { login_id: loginId } });
  if (existing) {
    throw new AppError(409, 'Login ID or email already exists');
  }

  const passwordHash = await hashPassword(password);
  return prisma.user.create({
    data: {
      role,
      name,
      login_id: loginId,
      password_hash: passwordHash,
      must_change_password: false,
    },
    select: {
      id: true,
      role: true,
      name: true,
      login_id: true,
      must_change_password: true,
    },
  });
}

export async function changeUserPassword(
  userId: number,
  currentPassword: string,
  newPassword: string
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !(await verifyPassword(currentPassword, user.password_hash))) {
    throw new AppError(400, 'Current password is incorrect');
  }

  const passwordHash = await hashPassword(newPassword);
  return prisma.user.update({
    where: { id: userId },
    data: { password_hash: passwordHash, must_change_password: false },
    select: {
      id: true,
      role: true,
      name: true,
      login_id: true,
      must_change_password: true,
    },
  });
}

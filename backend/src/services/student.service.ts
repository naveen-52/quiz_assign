import * as XLSX from 'xlsx';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { generateRandomCode, hashPassword } from '../utils/security';
import { StudentRowInput, studentRowSchema } from '../validators/student.validator';

export async function listStudents(page: number, limit: number) {
  const skip = (page - 1) * limit;
  const [students, total] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'STUDENT' },
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
      select: {
        id: true,
        name: true,
        login_id: true,
        must_change_password: true,
        created_at: true,
      },
    }),
    prisma.user.count({ where: { role: 'STUDENT' } }),
  ]);
  return { students, total, page, limit };
}

export function parseSpreadsheetRows(buffer: Buffer): Array<Record<string, unknown>> {
  try {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new AppError(400, 'Uploaded file has no sheets');
    }
    return XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], {
      defval: '',
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(400, 'Failed to parse CSV/Excel file');
  }
}

export async function importStudents(rawRows: Array<Record<string, unknown>>, confirm: boolean) {
  const validRows: StudentRowInput[] = [];
  const errors: Array<{ row: number; error: string }> = [];
  const seenInFile = new Set<string>();

  const candidateIds: string[] = [];
  const normalizedRows = rawRows.map((r) => ({
    name: String(r.name ?? r.Name ?? r.NAME ?? '').trim(),
    login_id: String(
      r.login_id ?? r.loginId ?? r.LOGIN_ID ?? r.email ?? r.Email ?? r.EMAIL ?? r.id ?? r.ID ?? ''
    ).trim(),
  }));

  for (const row of normalizedRows) {
    if (row.login_id) candidateIds.push(row.login_id);
  }

  const existingUsers = await prisma.user.findMany({
    where: { login_id: { in: candidateIds } },
    select: { login_id: true },
  });
  const existingSet = new Set(existingUsers.map((u) => u.login_id));

  for (let i = 0; i < normalizedRows.length; i++) {
    const parsed = studentRowSchema.safeParse(normalizedRows[i]);
    if (!parsed.success) {
      errors.push({
        row: i + 1,
        error: parsed.error.issues.map((iss) => iss.message).join('; '),
      });
      continue;
    }

    const { login_id } = parsed.data;
    if (seenInFile.has(login_id)) {
      errors.push({ row: i + 1, error: `Duplicate login_id "${login_id}" in uploaded file` });
      continue;
    }
    if (existingSet.has(login_id)) {
      errors.push({ row: i + 1, error: `login_id "${login_id}" already exists` });
      continue;
    }

    seenInFile.add(login_id);
    validRows.push(parsed.data);
  }

  if (!confirm) {
    return { validRows, errors, savedCount: 0, created: [] };
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Fix invalid or duplicate rows before confirming import', {
      validRows,
      errors,
    });
  }

  const prepared = await Promise.all(
    validRows.map(async (row) => {
      const tempPassword = generateRandomCode(8);
      const passwordHash = await hashPassword(tempPassword);
      return { ...row, tempPassword, passwordHash };
    })
  );

  const created = await prisma.$transaction(async (tx) => {
    const out: Array<{ id: number; name: string; login_id: string; temp_password: string }> = [];
    for (const item of prepared) {
      const user = await tx.user.create({
        data: {
          role: 'STUDENT',
          name: item.name,
          login_id: item.login_id,
          password_hash: item.passwordHash,
          must_change_password: true,
        },
        select: { id: true, name: true, login_id: true },
      });
      out.push({ ...user, temp_password: item.tempPassword });
    }
    return out;
  });

  return { validRows, errors: [], savedCount: created.length, created };
}

import { Request, Response } from 'express';
import * as studentService from '../services/student.service';
import { AppError } from '../utils/errors';
import { paginationQuerySchema } from '../validators/admin.validator';

export async function listStudents(req: Request, res: Response) {
  const { page, limit } = paginationQuerySchema.parse(req.query);
  const result = await studentService.listStudents(page, limit);
  res.json(result);
}

export async function downloadTemplate(_req: Request, res: Response) {
  const csv = 'name,login_id\nAlice Johnson,stu001\nBob Smith,stu002\n';
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="students_template.csv"');
  res.send(csv);
}

export async function importStudents(req: Request, res: Response) {
  let rawRows: Array<Record<string, unknown>> = [];
  if (req.file) {
    rawRows = studentService.parseSpreadsheetRows(req.file.buffer);
  } else if (Array.isArray(req.body?.students)) {
    rawRows = req.body.students;
  } else {
    throw new AppError(400, 'Provide a CSV/Excel file or students array');
  }

  const confirm =
    req.query.confirm === 'true' || req.body?.confirm === true || req.body?.confirm === 'true';

  const result = await studentService.importStudents(rawRows, confirm);
  res.status(confirm ? 201 : 200).json(result);
}

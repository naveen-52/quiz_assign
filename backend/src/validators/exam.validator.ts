import { z } from 'zod';

export const joinRoomSchema = z.object({
  room_code: z.string().trim().min(1, 'Room ID is required').max(20),
  room_password: z.string().min(1, 'Room password is required').max(50),
});

export const saveAnswerSchema = z.object({
  option_id: z.coerce.number().int().positive(),
});

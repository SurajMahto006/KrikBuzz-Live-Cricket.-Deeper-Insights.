import type { Request, Response } from 'express';
import { healthService } from '../services/health.service.js';

export function getHealth(_req: Request, res: Response): void {
  res.status(200).json(healthService.getStatus());
}

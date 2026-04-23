import { Response, NextFunction } from 'express';
import { getDb } from '../db/database.js';
import { AuthRequest } from './auth.js';

export function auditLog(resourceType: string) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    const db = getDb();
    const action = req.method;
    const resourceId = req.params.id ? parseInt(req.params.id) : null;
    const changedBy = req.user?.username || 'system';

    db.prepare(
      'INSERT INTO audit_logs (action, resource_type, resource_id, new_value, changed_by) VALUES (?, ?, ?, ?, ?)'
    ).run(action, resourceType, resourceId, JSON.stringify(req.body || {}), changedBy);

    next();
  };
}

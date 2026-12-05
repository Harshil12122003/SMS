import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('API Foundation', () => {
  const app = createApp({ corsOrigin: 'http://localhost:3000' });

  it('GET /api/v1/health returns 200 OK with Asia/Kolkata timezone', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('baps-sabha-api');
    expect(res.body.timezone).toBe('Asia/Kolkata');
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('returns structured 404 JSON for unknown routes', async () => {
    const res = await request(app).get('/api/v1/non-existent');

    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({
      code: 'NOT_FOUND',
      message: 'Route not found: GET /api/v1/non-existent',
    });
  });
});

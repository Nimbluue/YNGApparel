import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ApiResponse, RegionOptionDto } from '@yng/shared';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.SKIP_DOTENV = 'true';
process.env.JWT_SECRET = 'test_secret_minimal_32_karakter_12345';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';

const { errorHandler, notFoundHandler } = await import('../src/middleware/errorHandler.js');
const { createRegionModel } = await import('../src/models/regionModel.js');
const { createRegionRouter } = await import('../src/routes/regionRoutes.js');
const { createRegionService, formatIndonesianRegionName, REGION_CACHE_TTL_MS } =
  await import('../src/services/regionService.js');

describe('Proxy Wilayah Indonesia (/api/regions)', () => {
  describe('formatIndonesianRegionName', () => {
    it('mengubah nama ALL CAPS menjadi Title Case Indonesia yang wajar', () => {
      expect(formatIndonesianRegionName('KEPULAUAN RIAU')).toBe('Kepulauan Riau');
      expect(formatIndonesianRegionName('KOTA BATAM')).toBe('Kota Batam');
      expect(formatIndonesianRegionName('DKI JAKARTA')).toBe('DKI Jakarta');
      expect(formatIndonesianRegionName('DI YOGYAKARTA')).toBe('DI Yogyakarta');
      expect(formatIndonesianRegionName('KABUPATEN KEPULAUAN SERIBU')).toBe(
        'Kabupaten Kepulauan Seribu'
      );
      expect(formatIndonesianRegionName('SEBERANG ULU II')).toBe('Seberang Ulu II');
      expect(formatIndonesianRegionName('DANAU DI ATAS')).toBe('Danau di Atas');
    });
  });

  describe('HTTP endpoints, caching TTL, validasi ID, & fallback 503', () => {
    let server: http.Server;
    let baseUrl = '';
    let mockNow = 1_700_000_000_000;

    const fetchMock = vi.fn<typeof fetch>();

    beforeAll(async () => {
      const repo = createRegionModel({
        baseUrl: 'https://regions.example.test/api',
        timeoutMs: 80,
        fetchImpl: fetchMock,
      });
      const service = createRegionService(repo, {
        ttlMs: REGION_CACHE_TTL_MS,
        nowFn: () => mockNow,
      });

      const app = express();
      app.use('/api/regions', createRegionRouter({ regionService: service }));
      app.use(notFoundHandler);
      app.use(errorHandler);

      server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
    });

    beforeEach(() => {
      fetchMock.mockReset();
      mockNow += REGION_CACHE_TTL_MS + 10_000;
    });

    afterAll(async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    });

    it('memformat nama wilayah, mengurutkan alfabetis, dan menyimpan hasil di cache selama TTL 24 jam', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { id: '21', name: 'KEPULAUAN RIAU' },
            { id: '31', name: 'DKI JAKARTA' },
            { id: '34', name: 'DI YOGYAKARTA' },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const firstRes = await fetch(`${baseUrl}/api/regions/provinces`);
      expect(firstRes.status).toBe(200);
      const firstBody = (await firstRes.json()) as ApiResponse<RegionOptionDto[]>;
      expect(firstBody.success).toBe(true);
      expect(firstBody.data).toEqual([
        { id: '34', name: 'DI Yogyakarta' },
        { id: '31', name: 'DKI Jakarta' },
        { id: '21', name: 'Kepulauan Riau' },
      ]);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Panggilan kedua dalam masa TTL tidak memanggil fetch upstream lagi
      const secondRes = await fetch(`${baseUrl}/api/regions/provinces`);
      expect(secondRes.status).toBe(200);
      const secondBody = (await secondRes.json()) as ApiResponse<RegionOptionDto[]>;
      expect(secondBody.data).toEqual(firstBody.data);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Setelah TTL 24 jam lewat, service mengambil data ulang dari upstream
      mockNow += REGION_CACHE_TTL_MS + 1;
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: '21', name: 'KEPULAUAN RIAU' }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const expiredRes = await fetch(`${baseUrl}/api/regions/provinces`);
      expect(expiredRes.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('mengambil & men-cache kota/kabupaten dan kecamatan per ID', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { id: '2171', name: 'KOTA BATAM' },
            { id: '2102', name: 'KABUPATEN KARIMUN' },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const regenciesRes = await fetch(`${baseUrl}/api/regions/regencies/21`);
      expect(regenciesRes.status).toBe(200);
      const regenciesBody = (await regenciesRes.json()) as ApiResponse<RegionOptionDto[]>;
      expect(regenciesBody.data).toEqual([
        { id: '2102', name: 'Kabupaten Karimun' },
        { id: '2171', name: 'Kota Batam' },
      ]);

      await fetch(`${baseUrl}/api/regions/regencies/21`);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { id: '2171040', name: 'BATAM KOTA' },
            { id: '2171030', name: 'NONGSA' },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

      const districtsRes = await fetch(`${baseUrl}/api/regions/districts/2171`);
      expect(districtsRes.status).toBe(200);
      const districtsBody = (await districtsRes.json()) as ApiResponse<RegionOptionDto[]>;
      expect(districtsBody.data).toEqual([
        { id: '2171040', name: 'Batam Kota' },
        { id: '2171030', name: 'Nongsa' },
      ]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('menolak provinceId dan regencyId berformat tidak valid dengan 400 tanpa memanggil upstream', async () => {
      const invalidProvince = await fetch(`${baseUrl}/api/regions/regencies/abc`);
      expect(invalidProvince.status).toBe(400);

      const invalidProvinceLen = await fetch(`${baseUrl}/api/regions/regencies/123`);
      expect(invalidProvinceLen.status).toBe(400);

      const invalidRegency = await fetch(`${baseUrl}/api/regions/districts/21`);
      expect(invalidRegency.status).toBe(400);

      const invalidRegencyAlpha = await fetch(`${baseUrl}/api/regions/districts/abcd`);
      expect(invalidRegencyAlpha.status).toBe(400);

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('mengembalikan 503 terstruktur saat upstream timeout/gagal dan tidak men-cache kegagalan', async () => {
      fetchMock.mockImplementationOnce((_input, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        });
      });

      const timeoutRes = await fetch(`${baseUrl}/api/regions/regencies/99`);
      expect(timeoutRes.status).toBe(503);
      const timeoutBody = (await timeoutRes.json()) as ApiResponse<null>;
      expect(timeoutBody.success).toBe(false);
      expect(timeoutBody.data).toBeNull();
      expect(timeoutBody.message).toContain('tidak tersedia');

      // Request berikutnya untuk ID yang sama harus tetap mencoba fetch lagi (tidak tersimpan error di cache)
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: '9901', name: 'KABUPATEN CONTOH' }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const recoveredRes = await fetch(`${baseUrl}/api/regions/regencies/99`);
      expect(recoveredRes.status).toBe(200);
      const recoveredBody = (await recoveredRes.json()) as ApiResponse<RegionOptionDto[]>;
      expect(recoveredBody.data).toEqual([{ id: '9901', name: 'Kabupaten Contoh' }]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });
});

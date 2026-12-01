import { asyncHandler, created, ok, paginated, parsePagination } from '../../utils/response.js';
import * as service from './service.js';

export const list = asyncHandler(async (req, res) => {
  const { skip, limit, page } = parsePagination(req.query);
  const { items, pagination } = await service.listQueue({
    status: req.query.status,
    q: req.query.q,
    page,
    limit,
    skip,
  });
  return paginated(res, items, pagination);
});

export const mine = asyncHandler(async (req, res) => {
  const items = await service.listMine(req.user.id);
  return ok(res, items);
});

export const detail = asyncHandler(async (req, res) => {
  const data = await service.getDetail(req.params.id, req.user);
  return ok(res, data);
});

export const ambil = asyncHandler(async (req, res) => {
  const data = await service.ambil(req.params.id, req.user, req.ip);
  return ok(res, data, 'Pengajuan berhasil diambil');
});

export const tahap = asyncHandler(async (req, res) => {
  const data = await service.updateTahap({
    id: req.params.id,
    n: Number(req.params.n),
    items: req.body.items,
    user: req.user,
    ip: req.ip,
  });
  return ok(res, data, 'Hasil pemeriksaan tahap disimpan');
});

export const rekomendasi = asyncHandler(async (req, res) => {
  const data = await service.rekomendasi({
    id: req.params.id,
    user: req.user,
    ip: req.ip,
    ...req.body,
  });
  return ok(res, data, 'Rekomendasi tersimpan');
});

export const keputusan = asyncHandler(async (req, res) => {
  const data = await service.keputusan({
    id: req.params.id,
    user: req.user,
    ip: req.ip,
    ...req.body,
  });
  return ok(res, data, 'Keputusan kurasi tersimpan');
});

export const ajukanUlang = asyncHandler(async (req, res) => {
  const data = await service.ajukanUlang({ id: req.params.id, user: req.user, ip: req.ip });
  return created(res, data, 'Pengajuan kurasi diajukan ulang');
});

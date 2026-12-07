import { asyncHandler, ok } from '../../utils/response.js';
import * as service from './service.js';

export const list = asyncHandler(async (req, res) => {
  const result = await service.listProducts(req.query);
  return ok(res, result.items, 'Katalog produk terkurasi dinas', result.pagination);
});

export const exportPdf = asyncHandler(async (req, res) => {
  const pdfBuffer = await service.exportCatalogPdf(req.query);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="EKatalog_UMKM_Terkurasi_Lebak_${Date.now()}.pdf"`,
  );
  return res.send(pdfBuffer);
});

export const getById = asyncHandler(async (req, res) => {
  const item = await service.getProductById(req.params.id);
  return ok(res, item);
});

export const getContact = asyncHandler(async (req, res) => {
  const kontak = await service.getContact(req.params.id);
  return ok(res, kontak);
});

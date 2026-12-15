import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { UPLOADS_ROOT } from './middleware/upload.js';
import { Product } from './models/Product.js';
import { renderProductPlaceholderWebp } from './utils/seedAssets.js';
import authRoutes from './modules/auth/routes.js';
import umkmRoutes from './modules/umkm/routes.js';
import directoryRoutes from './modules/umkm/directoryRoutes.js';
import documentsRoutes from './modules/documents/routes.js';
import productRoutes from './modules/products/routes.js';
import kurasiRoutes from './modules/kurasi/routes.js';
import catalogRoutes from './modules/catalog/routes.js';
import referencePriceRoutes from './modules/reference-price/routes.js';
import rfqRoutes from './modules/rfq/routes.js';
import quotaRoutes from './modules/quota/routes.js';
import rfqVerificationRoutes from './modules/rfq-verification/routes.js';
import poRoutes from './modules/po/routes.js';
import eventsRoutes from './modules/events/routes.js';
import sintesaRoutes from './modules/sintesa/routes.js';
import forumRoutes from './modules/forum/routes.js';
import dashboardRoutes from './modules/dashboard/routes.js';
import accountRoutes from './modules/accounts/routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  const allowedOrigins = env.CLIENT_URL
    ? env.CLIENT_URL.split(',').map((o) => o.trim()).filter(Boolean)
    : [];
  app.use(
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  // Catatan: folder uploads/private TIDAK diserve statis (hanya lewat endpoint ber-otorisasi).

  // [PBI-03/PBI-05] Foto produk publik (WebP hasil kompresi) di /uploads/products/...
  // Hanya folder uploads/public yang dibuka. Nama file UUID dan tidak pernah berubah,
  // jadi aman di-cache. CORP cross-origin agar <img> dari frontend beda port/domain tetap tampil.
  app.use(
    '/uploads',
    (req, res, next) => {
      res.set('Cross-Origin-Resource-Policy', 'cross-origin');
      next();
    },
    express.static(path.join(UPLOADS_ROOT, 'public'), { index: false, dotfiles: 'deny', maxAge: '7d' }),
  );

  // Fallback otomatis untuk foto produk saat berjalan di lingkungan serverless (Vercel /tmp ephemeral)
  app.get('/uploads/products/:productId/:filename', async (req, res, next) => {
    try {
      const { productId, filename } = req.params;
      if (!/^[a-f0-9]{24}$/i.test(productId) || !/^[a-z0-9_.-]+\.webp$/i.test(filename)) {
        return next();
      }
      const product = await Product.findById(productId).select('nama subKomoditas kategori').lean();
      if (!product) return next();
      const isThumb = filename.includes('_thumb');
      const buf = await renderProductPlaceholderWebp(product, isThumb);
      res.set({
        'Content-Type': 'image/webp',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      return res.send(buf);
    } catch (err) {
      return next(err);
    }
  });

  const api = express.Router();
  api.get('/health', (req, res) =>
    res.json({ success: true, data: { status: 'ok' }, message: 'SIPK-Lebak API berjalan' }),
  );
  api.use('/auth', authRoutes);
  api.use('/profil', umkmRoutes);
  api.use('/umkm', directoryRoutes);
  api.use('/documents', documentsRoutes);
  api.use('/products', productRoutes);
  api.use('/kurasi', kurasiRoutes);
  api.use('/catalog', catalogRoutes);
  api.use('/reference-prices', referencePriceRoutes);
  api.use('/rfq', rfqRoutes);
  api.use('/rfq', quotaRoutes);
  api.use('/rfq', rfqVerificationRoutes);
  api.use('/rfq-verifikasi', rfqVerificationRoutes);
  api.use('/po', poRoutes);
  api.use('/events', eventsRoutes);
  api.use('/sintesa', sintesaRoutes);
  api.use('/forum', forumRoutes);
  api.use('/dashboard', dashboardRoutes);
  api.use('/', accountRoutes);

  app.use('/api/v1', api);

  // Sajikan build React SPA (frontend/dist) saat berjalan satu-layanan di production/staging
  const frontendDistDir = path.resolve('../frontend/dist');
  const frontendIndexHtml = path.join(frontendDistDir, 'index.html');
  if (env.SERVE_FRONTEND && fs.existsSync(frontendIndexHtml)) {
    app.use(express.static(frontendDistDir, { index: false, maxAge: '1d' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
        return next();
      }
      return res.sendFile(frontendIndexHtml);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

export default createApp;

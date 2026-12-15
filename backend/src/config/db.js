import mongoose from 'mongoose';
import { env } from './env.js';

let mongodInstance = null;
let connectPromise = null;

export async function connectDB(uri = env.MONGODB_URI) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (connectPromise) {
    return connectPromise;
  }

  mongoose.set('strictQuery', true);
  connectPromise = (async () => {
    try {
      // Coba koneksi ke MongoDB (timeout lebih longgar di production/Atlas)
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: env.isProduction ? 15000 : 2500,
      });
      console.log(`[SIPK] Terhubung ke MongoDB`);

      if (env.AUTO_SEED_IF_EMPTY) {
        const { default: User } = await import('../models/User.js');
        const userCount = await User.countDocuments();
        if (userCount === 0) {
          console.log('[SIPK] Database kosong, menjalankan seeder demo otomatis...');
          const { runSeeders } = await import('../seeders/index.js');
          await runSeeders();
        }
      }
      return mongoose.connection;
    } catch (err) {
      connectPromise = null;
      if (env.isDevelopment) {
        console.warn(`[INFO] MongoDB lokal (${uri}) tidak terdeteksi.`);
        console.log(`[INFO] Mengaktifkan embedded MongoMemoryServer untuk pengujian lokal...`);
        const { MongoMemoryServer } = await import('mongodb-memory-server');
        mongodInstance = await MongoMemoryServer.create();
        const memUri = mongodInstance.getUri();
        await mongoose.connect(memUri);
        console.log(`[OK] Embedded MongoMemoryServer aktif di ${memUri}`);

        // Jalankan seeding otomatis
        try {
          const { runSeeders } = await import('../seeders/index.js');
          await runSeeders();
        } catch (seedErr) {
          console.warn(`[WARN] Gagal auto-seeding:`, seedErr.message);
        }
        return mongoose.connection;
      }
      throw err;
    }
  })();

  return connectPromise;
}

export async function disconnectDB() {
  connectPromise = null;
  await mongoose.disconnect();
  if (mongodInstance) {
    await mongodInstance.stop();
  }
}

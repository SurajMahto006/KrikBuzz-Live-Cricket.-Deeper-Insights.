import { PrismaClient } from '@prisma/client';
import { loadApiDatabaseEnv } from './helpers/env.js';
import { clearRunState, readRunState } from './helpers/state.js';

async function globalTeardown(): Promise<void> {
  let state;
  try {
    state = readRunState();
  } catch {
    return;
  }

  loadApiDatabaseEnv();
  const prisma = new PrismaClient();
  try {
    // Delete only isolated E2E matches and users created by this test run.
    await prisma.match.deleteMany({
      where: { id: { in: [state.liveMatchId, state.simMatchId] } },
    });

    await prisma.user.deleteMany({
      where: {
        OR: [
          { id: { in: state.seededUserIds } },
          { email: { startsWith: state.emailPrefix } },
        ],
      },
    });

    console.log(`[e2e-teardown] Cleaned up isolated run ${state.runId}`);
  } finally {
    await prisma.$disconnect();
    clearRunState();
  }
}

export default globalTeardown;


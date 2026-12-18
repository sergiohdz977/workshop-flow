import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";

const username = process.env.SEED_ADMIN_USERNAME?.trim();
const password = process.env.SEED_ADMIN_PASSWORD;

if (!username || !password) {
  throw new Error("SEED_ADMIN_USERNAME and SEED_ADMIN_PASSWORD are required");
}

const seedUsername: string = username;
const seedPassword: string = password;

if (seedPassword.length < 8) {
  throw new Error("SEED_ADMIN_PASSWORD must have at least 8 characters");
}

async function main(): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { username: seedUsername } });

  if (existing) {
    console.log(`seed: user '${seedUsername}' already exists, skipping`);
    return;
  }

  await prisma.user.create({
    data: {
      username: seedUsername,
      passwordHash: await bcrypt.hash(seedPassword, 10),
      role: "ADMIN",
      isActive: true,
      mustChangePassword: true,
    },
  });

  console.log(`seed: admin '${seedUsername}' created`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

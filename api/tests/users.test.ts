import assert from "node:assert/strict";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import { config as loadEnv } from "dotenv";

loadEnv();

if (!process.env.DATABASE_URL_TEST) {
  throw new Error("DATABASE_URL_TEST is not configured");
}

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

type AppModule = typeof import("../src/app");
type PrismaModule = typeof import("../src/lib/prisma");

let app: AppModule["app"];
let prisma: PrismaModule["prisma"];
let server: Server | undefined;
let baseUrl = "";

const jsonHeaders = { "content-type": "application/json" };
const authHeaders = (token: string) => ({ authorization: `Bearer ${token}` });
const authJsonHeaders = (token: string) => ({ ...jsonHeaders, ...authHeaders(token) });

async function login(username: string, password: string) {
  const res = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ username, password }),
  });
  const body = await res.json();
  return { res, body };
}

before(async () => {
  const appModule = await import("../src/app");
  const prismaModule = await import("../src/lib/prisma");

  app = appModule.app;
  prisma = prismaModule.prisma;

  await prisma.user.deleteMany({ where: { username: { startsWith: "tmp_" } } });

  server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address === "object");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  const currentServer = server;

  if (currentServer) {
    currentServer.closeAllConnections();
    await new Promise<void>((resolve) => currentServer.close(() => resolve()));
  }

  if (prisma) {
    await prisma.user.deleteMany({ where: { username: { startsWith: "tmp_" } } });
    await prisma.$disconnect();
  }
});

test("admin can manage users and mechanic is blocked", async () => {
  const suffix = Date.now();
  const admin = await prisma.user.create({
    data: {
      username: `tmp_admin_${suffix}`,
      passwordHash: await bcrypt.hash("admin-pass-123", 10),
      role: "ADMIN",
      isActive: true,
      mustChangePassword: false,
    },
  });
  const mechanic = await prisma.user.create({
    data: {
      username: `tmp_mech_${suffix}`,
      passwordHash: await bcrypt.hash("mech-pass-123", 10),
      role: "MECHANIC",
      isActive: true,
      mustChangePassword: false,
    },
  });

  try {
    const adminLogin = await login(admin.username, "admin-pass-123");
    assert.equal(adminLogin.res.status, 200);
    const adminToken = adminLogin.body.token as string;

    const mechLogin = await login(mechanic.username, "mech-pass-123");
    assert.equal(mechLogin.res.status, 200);
    const mechToken = mechLogin.body.token as string;

    const forbidden = await fetch(`${baseUrl}/users`, { headers: authHeaders(mechToken) });
    assert.equal(forbidden.status, 403);

    const created = await fetch(`${baseUrl}/users`, {
      method: "POST",
      headers: authJsonHeaders(adminToken),
      body: JSON.stringify({
        username: `tmp_new_${suffix}`,
        password: "new-pass-123",
        role: "MECHANIC",
      }),
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    assert.equal(createdBody.user.mustChangePassword, true);
    assert.equal("passwordHash" in createdBody.user, false);
    const newUserId = createdBody.user.id as number;

    const list = await fetch(`${baseUrl}/users`, { headers: authHeaders(adminToken) });
    assert.equal(list.status, 200);
    const listBody = await list.json();
    const names = (listBody.users as Array<{ username: string }>).map((u) => u.username);
    assert.ok(names.includes(`tmp_new_${suffix}`));

    const deactivated = await fetch(`${baseUrl}/users/${newUserId}/active`, {
      method: "PATCH",
      headers: authJsonHeaders(adminToken),
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(deactivated.status, 200);
    const deactivatedBody = await deactivated.json();
    assert.equal(deactivatedBody.user.isActive, false);

    const disabledLogin = await login(`tmp_new_${suffix}`, "new-pass-123");
    assert.equal(disabledLogin.res.status, 401);

    const reactivated = await fetch(`${baseUrl}/users/${newUserId}/active`, {
      method: "PATCH",
      headers: authJsonHeaders(adminToken),
      body: JSON.stringify({ isActive: true }),
    });
    assert.equal(reactivated.status, 200);

    const reset = await fetch(`${baseUrl}/users/${newUserId}/reset-password`, {
      method: "POST",
      headers: authJsonHeaders(adminToken),
      body: JSON.stringify({ password: "reset-pass-123" }),
    });
    assert.equal(reset.status, 200);
    const resetBody = await reset.json();
    assert.equal(resetBody.user.mustChangePassword, true);

    const resetLogin = await login(`tmp_new_${suffix}`, "reset-pass-123");
    assert.equal(resetLogin.res.status, 200);
    assert.equal(resetLogin.body.user.mustChangePassword, true);
  } finally {
    await prisma.user.deleteMany({
      where: { username: { startsWith: `tmp_` }, id: { not: undefined } },
    });
  }
});

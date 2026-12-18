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

  await prisma.orderHistoryEvent.deleteMany({ where: { actor: { username: { startsWith: "tmp_" } } } });
  await prisma.orderAssignment.deleteMany({ where: { mechanic: { username: { startsWith: "tmp_" } } } });
  await prisma.workOrder.deleteMany({ where: { createdBy: { username: { startsWith: "tmp_" } } } });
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
    await prisma.orderHistoryEvent.deleteMany({ where: { actor: { username: { startsWith: "tmp_" } } } });
    await prisma.orderAssignment.deleteMany({ where: { mechanic: { username: { startsWith: "tmp_" } } } });
    await prisma.workOrder.deleteMany({ where: { createdBy: { username: { startsWith: "tmp_" } } } });
    await prisma.user.deleteMany({ where: { username: { startsWith: "tmp_" } } });
    await prisma.$disconnect();
  }
});

test("admin creates orders and mechanic sees only assigned orders", async () => {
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

  const adminLogin = await login(admin.username, "admin-pass-123");
  assert.equal(adminLogin.res.status, 200);
  const adminToken = adminLogin.body.token as string;

  const mechLogin = await login(mechanic.username, "mech-pass-123");
  assert.equal(mechLogin.res.status, 200);
  const mechToken = mechLogin.body.token as string;

  const forbidden = await fetch(`${baseUrl}/orders`, {
    method: "POST",
    headers: authJsonHeaders(mechToken),
    body: JSON.stringify({
      customerName: "Ana",
      customerPhone: "555-111",
      vehiclePlate: "ABC-123",
      vehicleBrand: "Toyota",
      vehicleModel: "Corolla",
      reportedProblem: "No enciende",
    }),
  });
  assert.equal(forbidden.status, 403);

  const created = await fetch(`${baseUrl}/orders`, {
    method: "POST",
    headers: authJsonHeaders(adminToken),
    body: JSON.stringify({
      customerName: "Ana",
      customerPhone: "555-111",
      vehiclePlate: "ABC-123",
      vehicleBrand: "Toyota",
      vehicleModel: "Corolla",
      vehicleYear: 2018,
      reportedProblem: "No enciende",
    }),
  });
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.order.status, "RECEIVED");
  assert.equal(createdBody.order.priority, "NORMAL");
  assert.match(createdBody.order.orderNumber, /^OT-\d{6}$/);

  const created2 = await fetch(`${baseUrl}/orders`, {
    method: "POST",
    headers: authJsonHeaders(adminToken),
    body: JSON.stringify({
      customerName: "Luis",
      customerPhone: "555-222",
      vehiclePlate: "XYZ-999",
      vehicleBrand: "Honda",
      vehicleModel: "Civic",
      reportedProblem: "Ruido",
    }),
  });
  assert.equal(created2.status, 201);
  const created2Body = await created2.json();

  const adminList = await fetch(`${baseUrl}/orders`, { headers: authHeaders(adminToken) });
  assert.equal(adminList.status, 200);
  const adminListBody = await adminList.json();
  assert.equal(adminListBody.orders.length, 2);

  const mechListBefore = await fetch(`${baseUrl}/orders`, { headers: authHeaders(mechToken) });
  assert.equal(mechListBefore.status, 200);
  const mechListBeforeBody = await mechListBefore.json();
  assert.equal(mechListBeforeBody.orders.length, 0);

  await prisma.orderAssignment.create({
    data: {
      orderId: createdBody.order.id,
      mechanicId: mechanic.id,
      assignedById: admin.id,
    },
  });

  const mechListAfter = await fetch(`${baseUrl}/orders`, { headers: authHeaders(mechToken) });
  assert.equal(mechListAfter.status, 200);
  const mechListAfterBody = await mechListAfter.json();
  assert.equal(mechListAfterBody.orders.length, 1);
  assert.equal(mechListAfterBody.orders[0].id, createdBody.order.id);

  const history = await prisma.orderHistoryEvent.findMany({
    where: { orderId: { in: [createdBody.order.id, created2Body.order.id] } },
    orderBy: { createdAt: "asc" },
  });
  assert.equal(history.length, 2);
  assert.ok(history.every((event) => event.type === "CREATED"));
});

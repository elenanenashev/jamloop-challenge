// Seeded users from src/lib/mock-db.ts. Override via .env (see .env.example);
// the fallbacks are the public demo logins, so the suite also runs without a .env.
export const CUSTOMER_1 = {
  id: "1",
  username: process.env.CUSTOMER_1_USERNAME ?? "1@test.com",
  password: process.env.CUSTOMER_1_PASSWORD ?? "Test123",
  storageState: "tests/.auth/customer1.json",
};

export const CUSTOMER_2 = {
  id: "2",
  username: process.env.CUSTOMER_2_USERNAME ?? "2@test.com",
  password: process.env.CUSTOMER_2_PASSWORD ?? "Test123",
  storageState: "tests/.auth/customer2.json",
};

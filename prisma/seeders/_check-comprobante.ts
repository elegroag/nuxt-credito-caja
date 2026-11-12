import prisma from "../../lib/prisma.ts";

async function main() {
  const info = await prisma.$queryRawUnsafe<
    Array<{ hostname: string, port: number | bigint, db: string, user: string }>
  >("SELECT @@hostname AS hostname, @@port AS port, DATABASE() AS db, USER() AS user");

  const cols = await prisma.$queryRawUnsafe<Array<{ COLUMN_NAME: string, COLUMN_TYPE: string }>>(
    `SELECT COLUMN_NAME, COLUMN_TYPE
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'solicitudes_credito'
       AND COLUMN_NAME = 'numero_comprobante'`
  );

  const url =
    process.env.DATABASE_ENV === "dev"
      ? process.env.DATABASE_URL_DEV
      : process.env.DATABASE_URL_PRO;
  const safeUrl = url?.replace(/:\/\/([^:]+):([^@]+)@/, "://$1:***@");

  console.log({
    DATABASE_ENV: process.env.DATABASE_ENV,
    url: safeUrl,
    info: info[0],
    numero_comprobante: cols[0] ?? null
  });
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });

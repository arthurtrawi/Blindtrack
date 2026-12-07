-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "bloqueado_ate" TIMESTAMPTZ(3),
ADD COLUMN     "deve_trocar_senha" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "tentativas_login_falhas" INTEGER NOT NULL DEFAULT 0;

-- O contador de senhas erradas nunca é negativo.
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_tentativas_login_falhas_check" CHECK ("tentativas_login_falhas" >= 0);

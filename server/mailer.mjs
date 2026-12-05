import nodemailer from "nodemailer";
import { logger } from "./logger.mjs";

export function createMailer(config) {
  const configured = Boolean(config.mail.host);
  const transport = configured
    ? nodemailer.createTransport({
        host: config.mail.host,
        port: config.mail.port,
        secure: config.mail.secure,
        auth: config.mail.user ? {user: config.mail.user, pass: config.mail.pass} : undefined
      })
    : null;

  async function send(to, subject, text, html) {
    if (!transport) {
      if (config.requireEmailVerification) throw new Error("SMTP is not configured");
      logger.warn("mail.skipped", {subject, to});
      return;
    }
    await transport.sendMail({from: config.mail.from, to, subject, text, html});
  }

  return {
    configured,
    async sendVerification(email, token) {
      const link = `${config.appOrigin}/account.html?verify=${encodeURIComponent(token)}`;
      await send(
        email,
        "验证你的知识回响账户",
        `请在 24 小时内打开以下链接验证账户：\n${link}`,
        `<p>请在 24 小时内验证你的知识回响账户。</p><p><a href="${link}">验证账户</a></p>`
      );
    },
    async sendPasswordReset(email, token) {
      const link = `${config.appOrigin}/account.html?reset=${encodeURIComponent(token)}`;
      await send(
        email,
        "重置你的知识回响密码",
        `请在 1 小时内打开以下链接重置密码：\n${link}`,
        `<p>请在 1 小时内重置你的知识回响密码。</p><p><a href="${link}">重置密码</a></p>`
      );
    }
  };
}

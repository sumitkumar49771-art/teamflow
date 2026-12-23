// Sends email for the automation builder. SMTP works on your own computer and most hosts.
// Render's free plan blocks SMTP ports, so there you use Resend (plain HTTPS) by setting RESEND_API_KEY instead.
let smtp = null
exports.configured = () => !!(process.env.BREVO_API_KEY || process.env.SMTP_HOST || process.env.RESEND_API_KEY)
exports.send = async ({ to, subject, html }) => {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'TeamFlow <onboarding@resend.dev>'
  if (process.env.BREVO_API_KEY) {
    // HTTPS, so it works where SMTP is blocked. MAIL_FROM must be a sender verified in Brevo: "TeamFlow <you@gmail.com>"
    const [, name = 'TeamFlow', address = from] = from.match(/^\s*(.*?)\s*<(.+)>\s*$/) || []
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ sender: { name: name || 'TeamFlow', email: address }, to: [to].flat().map((email) => ({ email })), subject, htmlContent: html }),
    })
    if (!r.ok) throw new Error(`Brevo refused the email: ${(await r.text()).slice(0, 160)}`)
    return 'Brevo'
  }
  if (process.env.SMTP_HOST) {
    smtp ||= require('nodemailer').createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    })
    await smtp.sendMail({ from, to, subject, html })
    return 'SMTP'
  }
  if (process.env.RESEND_API_KEY) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to, subject, html }),
    })
    if (!r.ok) throw new Error(`Resend refused the email: ${(await r.text()).slice(0, 160)}`)
    return 'Resend'
  }
  throw new Error('Email is not set up on the server. Add SMTP_HOST (or RESEND_API_KEY) to backend/.env')
}

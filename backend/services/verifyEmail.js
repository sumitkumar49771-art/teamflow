// E-mail verification for new member sign-ups. OFF unless REQUIRE_EMAIL_VERIFICATION=true AND e-mail is set up,
// so a missing mail key can never lock people out. Accounts made before this have no emailVerified field and stay allowed.
const jwt = require('jsonwebtoken')
const mail = require('./email')
const User = require('../models/User')
const { allow } = require('../utils/limit')

const secret = () => `${process.env.JWT_SECRET}|verify-email` // its own key: this link can never work as a sign-in token
const site = () => (process.env.API_PUBLIC_URL || process.env.CLIENT_URL || 'http://localhost:5000').split(',')[0].trim().replace(/\/$/, '')
const appUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '')

exports.required = () => process.env.REQUIRE_EMAIL_VERIFICATION === 'true' && mail.configured()

exports.sendLink = async (user) => {
  if (!allow(`verify:${user.email}`, 3, 15 * 60000)) return
  const link = `${site()}/api/auth/verify-email?token=${jwt.sign({ u: user.id }, secret(), { expiresIn: '24h' })}`
  try {
    await mail.send({
      to: user.email,
      subject: 'Verify your TeamFlow e-mail',
      html: `<p>Confirm your e-mail address to start using TeamFlow. The link expires in 24 hours.</p><p><a href="${link}">Verify e-mail</a></p>`,
    })
  } catch (e) {
    console.error('verification e-mail failed:', e.message)
  }
}

exports.confirm = async (req, res) => {
  let text = 'This link is invalid or has expired. Sign in to get a new one.'
  try {
    const { u } = jwt.verify(String(req.query.token), secret())
    const r = await User.updateOne({ _id: u }, { emailVerified: true })
    if (r.matchedCount) text = 'Your e-mail is verified. You can sign in now.'
  } catch {
    /* bad or expired token: the message above says what to do */
  }
  res.type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><p>${text}</p><p><a href="${appUrl()}/login">Go to sign in</a></p>`)
}

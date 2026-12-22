// a cell that starts with = + - @ would run as a formula when the file is opened in Excel: a single quote in front stops that
exports.cell = (v) => {
  let s = String(v ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

const { v2: cloudinary } = require('cloudinary')
const { httpError } = require('../utils/http')
exports.enabled = () => !!(process.env.CLOUDINARY_URL || process.env.CLOUDINARY_CLOUD_NAME)
const configure = () => {
  if (process.env.CLOUDINARY_CLOUD_NAME)
    cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET })
}
// best effort: a failed clean-up must never break the request that asked for it
exports.remove = async (publicId, resourceType = 'image') => {
  try {
    if (publicId && exports.enabled()) {
      configure()
      await cloudinary.uploader.destroy(publicId, { resource_type: resourceType })
    }
  } catch (e) {
    console.error('Cloudinary delete failed:', e.message)
  }
}
exports.upload = (buffer, folder) =>
  new Promise((resolve, reject) => {
    if (!exports.enabled())
      return reject(httpError(503, 'Voice messages and file uploads are not set up on this server yet. Ask an admin to add the Cloudinary keys.'))
    configure()
    cloudinary.uploader.upload_stream({ folder: `teamflow/${folder}`, resource_type: 'auto' }, (e, r) => (e ? reject(e) : resolve(r))).end(buffer)
  })

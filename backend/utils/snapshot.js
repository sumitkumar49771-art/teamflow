// The progress and summary screens each read every task, project and person. When many people open them at once,
// that is the same heavy read repeated. This shares one read between them, and throws it away the moment a
// task, project or person is created, changed or deleted, so nobody ever sees old numbers after their own action.
// (The 15 second limit is only a safety net for changes made outside the app.)
let cached = null,
  at = 0
exports.read = (load) => {
  if (!cached || Date.now() - at > 15000) {
    const mine = (cached = load().catch((e) => {
      if (cached === mine) cached = null
      throw e
    }))
    at = Date.now()
  }
  return cached
}
exports.touch = () => {
  cached = null
}
// attach to a schema before its model is created
exports.watch = (schema) => {
  for (const op of ['save', 'insertMany', 'bulkWrite']) schema.post(op, exports.touch)
  for (const op of ['updateOne', 'updateMany', 'deleteOne', 'deleteMany', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'replaceOne'])
    schema.post(op, { document: true, query: true }, exports.touch)
}

// Jest-only stand-in for the ESM-only `uuid` package (pulled in by
// @langchain/community). Node 22 can require() ESM at runtime; Jest's CJS
// module loader cannot, so tests resolve `uuid` to this shim instead.
// Production code always supplies explicit ids, so only the generator
// functions LangChain may call as fallbacks are provided.
const { randomUUID } = require('node:crypto');

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = {
  v1: randomUUID,
  v4: randomUUID,
  validate: (value) => typeof value === 'string' && UUID_PATTERN.test(value),
};

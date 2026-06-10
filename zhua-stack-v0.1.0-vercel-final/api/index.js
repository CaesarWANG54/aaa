const os = require("os");
const path = require("path");

process.env.ZHUA_DATA_DIR = process.env.ZHUA_DATA_DIR || path.join(os.tmpdir(), "zhua-stack-data");
process.env.ZHUA_ACCESS_LOG = process.env.ZHUA_ACCESS_LOG || "0";
process.env.ZHUA_PRODUCTION_READY = process.env.ZHUA_PRODUCTION_READY || "1";

const { handleRequest } = require("../server");

module.exports = handleRequest;

const { app, ensureReady } = require('../backend/server');

module.exports = async (req, res) => {
  await ensureReady();
  return app(req, res);
};

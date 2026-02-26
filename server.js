const http = require('http');
const fs = require('fs');
const path = require('path');

const START_PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const CACHE_SECONDS = 300;
const MAX_PORT_TRIES = 20;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg'
};

function safeJoin(baseDir, requestPath) {
  const normalized = path.normalize(requestPath).replace(/^([.][.][/\\])+/, '');
  const fullPath = path.join(baseDir, normalized);
  return fullPath.startsWith(baseDir) ? fullPath : null;
}

function sendText(statusCode, message, res) {
  res.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(message);
}

function sendFile(filePath, res) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': `public, max-age=${CACHE_SECONDS}`
  });

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => sendText(500, 'Internal server error', res));
  stream.pipe(res);
}

function route(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(405, 'Method not allowed', res);
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  if (pathname === '/favicon.ico') {
    sendText(204, '', res);
    return;
  }

  if (pathname === '/' || pathname === '/index.html') {
    sendFile(path.join(PUBLIC_DIR, 'index.html'), res);
    return;
  }

  if (pathname.startsWith('/data/')) {
    const filePath = safeJoin(DATA_DIR, pathname.replace('/data/', ''));
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      sendText(404, 'Not found', res);
      return;
    }
    sendFile(filePath, res);
    return;
  }

  const publicFilePath = safeJoin(PUBLIC_DIR, pathname.replace(/^\//, ''));
  if (!publicFilePath || !fs.existsSync(publicFilePath) || fs.statSync(publicFilePath).isDirectory()) {
    sendText(404, 'Not found', res);
    return;
  }

  sendFile(publicFilePath, res);
}

function startServer(port, attempt = 0) {
  const server = http.createServer(route);

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE' && attempt < MAX_PORT_TRIES) {
      const nextPort = port + 1;
      console.log(`Port ${port} is busy, retrying on ${nextPort}...`);
      startServer(nextPort, attempt + 1);
      return;
    }

    console.error('Server failed to start:', error.message);
    process.exit(1);
  });

  server.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
  });
}

startServer(START_PORT);

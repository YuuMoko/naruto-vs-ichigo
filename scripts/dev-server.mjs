import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createRoomManager } from './onlineRooms.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const initialPort = Number(process.env.PORT || 5173);
const serverMode = process.argv.includes('--local') ? 'local' : 'online';
const onlineEnabled = serverMode === 'online';
const roomManager = onlineEnabled ? createRoomManager() : null;

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

const server = createServer((request, response) => {
  const url = new URL(request.url || '/', `http://${request.headers.host}`);
  const requestedPath = decodeURIComponent(url.pathname);
  const relativePath = requestedPath === '/' ? 'index.html' : requestedPath.slice(1);
  const filePath = normalize(join(root, relativePath));

  if (!filePath.startsWith(root) || !existsSync(filePath) || !statSync(filePath).isFile()) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('未找到页面');
    return;
  }

  response.writeHead(200, {
    'Content-Type': mimeTypes[extname(filePath)] || 'application/octet-stream'
  });
  createReadStream(filePath).pipe(response);
});

if (onlineEnabled) {
  const webSocketServer = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', `http://${request.headers.host}`);
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
      webSocketServer.emit('connection', webSocket, request);
    });
  });

  webSocketServer.on('connection', (socket) => {
    roomManager.attachClient(socket);
  });

  setInterval(() => {
    roomManager.tick(1 / 60);
  }, 1000 / 60);
}

listen(initialPort);

function listen(port) {
  server.once('error', (error) => {
    if (error.code === 'EADDRINUSE' && port < initialPort + 20) {
      listen(port + 1);
      return;
    }

    throw error;
  });

  server.listen(port, () => {
    console.log(`格斗原型已启动：http://localhost:${port}`);
    console.log(`运行模式：${onlineEnabled ? '本地 + 在线房间' : '仅本地'}`);
    if (onlineEnabled) {
      console.log(`WebSocket 房间服务：ws://localhost:${port}/ws`);
    }
  });
}

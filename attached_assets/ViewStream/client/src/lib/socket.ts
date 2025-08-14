import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socket) {
    socket = io({
      path: '/socket.io',
      autoConnect: false
    });
  }
  return socket;
};

export const connectSocket = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    const sock = getSocket();
    
    if (sock.connected) {
      resolve();
      return;
    }

    sock.connect();
    
    sock.on('connect', () => {
      resolve();
    });

    sock.on('connect_error', (error) => {
      reject(error);
    });
  });
};

export const disconnectSocket = (): void => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

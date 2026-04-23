import { Response } from 'express';

type SSEClient = {
  id: number;
  res: Response;
};

let clients: SSEClient[] = [];
let nextClientId = 1;

export function addClient(res: Response): number {
  const id = nextClientId++;
  clients.push({ id, res });
  return id;
}

export function removeClient(id: number): void {
  clients = clients.filter(c => c.id !== id);
}

export function broadcast(event: string, data: unknown): void {
  const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  clients.forEach(client => {
    try {
      client.res.write(message);
    } catch {
      removeClient(client.id);
    }
  });
}

export function getClientCount(): number {
  return clients.length;
}

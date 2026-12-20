import { DurableObject } from 'cloudflare:workers';

// Singleton container: rooms live in the Node process memory, so every
// request must land on the same instance.
const PORT = 8080;
const INACTIVITY_TIMEOUT_MS = 24 * 60 * 60 * 1000;

interface Env {
  GAME: DurableObjectNamespace<GameContainer>;
}

export class GameContainer extends DurableObject<Env> {
  private starting: Promise<void> | undefined;

  async fetch(request: Request): Promise<Response> {
    this.starting ??= this.startAndWaitForPort(new URL(request.url).origin)
      .finally(() => { this.starting = undefined; });
    await this.starting;

    const url = new URL(request.url);
    url.protocol = 'http:';
    url.host = 'container';
    const forwarded = new Request(url, request);
    forwarded.headers.delete('host');
    return this.ctx.container!.getTcpPort(PORT).fetch(forwarded);
  }

  private async startAndWaitForPort(origin: string): Promise<void> {
    const container = this.ctx.container!;
    if (!container.running) {
      container.start({
        image: container.images.base,
        instance: 'basic',
        enableInternet: false,
        env: { PUBLIC_ORIGIN: origin },
      });
    }
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
    const port = container.getTcpPort(PORT);
    for (let attempt = 0; attempt < 150; attempt++) {
      try {
        const response = await port.fetch('http://container/health', {
          signal: AbortSignal.timeout(1000),
        });
        await response.body?.cancel();
        if (response.ok) return;
      } catch { /* not listening yet */ }
      await scheduler.wait(200);
    }
    throw new Error('Container did not become ready');
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return env.GAME.getByName('singleton').fetch(request);
  },
};

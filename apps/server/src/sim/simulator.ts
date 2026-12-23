import { EventEmitter } from 'node:events';
import { advanceActiveOrders } from '@twiggy/core';
import type { Db } from '@twiggy/db';
import type { OrderStatus } from '@twiggy/shared';

export interface OrderStatusEvent {
  orderId: string;
  userId: string;
  status: OrderStatus;
  at: string;
}

export class OrderSimulator {
  private readonly emitter = new EventEmitter();
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;

  constructor(
    private readonly db: Db,
    private readonly simSpeed: number,
  ) {}

  subscribe(orderId: string, listener: (event: OrderStatusEvent) => void): () => void {
    const channel = `order:${orderId}`;
    this.emitter.on(channel, listener);
    return () => {
      this.emitter.off(channel, listener);
    };
  }

  emitStatus(event: OrderStatusEvent) {
    this.emitter.emit(`order:${event.orderId}`, event);
  }

  async tickOnce(now = new Date()): Promise<OrderStatusEvent[]> {
    const transitions = await advanceActiveOrders(this.db, now);
    for (const event of transitions) {
      this.emitStatus(event);
    }
    return transitions;
  }

  start(intervalMs = 2000) {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.ticking) return;
      this.ticking = true;
      this.tickOnce()
        .catch((err) => {
          console.error('Simulator tick error:', err instanceof Error ? err.message : err);
        })
        .finally(() => {
          this.ticking = false;
        });
    }, intervalMs);
    this.timer.unref();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getSpeed(): number {
    return this.simSpeed;
  }
}

import { Injectable } from '@nestjs/common';
import { Observable, Subject, filter, map } from 'rxjs';

export type RealtimeEventType =
  | 'ratio.updated'
  | 'feed.new'
  | 'status.changed'
  | 'allergy.updated'
  | 'chat.message'
  | 'invoice.updated';

export interface RealtimeEvent {
  type: RealtimeEventType;
  organizationId: string;
  branchId: string | null;
  payload: Record<string, unknown>;
  timestamp: string;
}

@Injectable()
export class RealtimeService {
  private readonly subject = new Subject<RealtimeEvent>();

  emit(
    type: RealtimeEventType,
    organizationId: string,
    branchId: string | null,
    payload: Record<string, unknown>,
  ) {
    this.subject.next({
      type,
      organizationId,
      branchId,
      payload,
      timestamp: new Date().toISOString(),
    });
  }

  streamForTenant(orgId: string, branchId: string | null): Observable<{ type: string; data: string }> {
    return this.subject.asObservable().pipe(
      filter(
        (evt) =>
          evt.organizationId === orgId &&
          (!branchId || !evt.branchId || evt.branchId === branchId),
      ),
      map((evt) => ({
        type: evt.type,
        data: JSON.stringify({
          type: evt.type,
          branch_id: evt.branchId,
          payload: evt.payload,
          timestamp: evt.timestamp,
        }),
      })),
    );
  }
}

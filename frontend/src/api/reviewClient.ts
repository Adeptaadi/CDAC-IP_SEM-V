import { request } from './client';

export interface PendingReview {
  review_id: string;
  investigation_id: string;
  requested_action: string;
  risk_level: string;
  status: string;
  created_at: string;
}

export interface ReviewSubmission {
  decision: 'approved' | 'rejected' | 'request_changes';
  analyst_id?: string;
  analyst_comments: string;
  modified_action?: string;
}

export interface SimulationRequest {
  investigation_id?: string;
  action_type: 'isolate_endpoint' | 'block_ip' | 'suspend_user' | 'terminate_process';
  target_identifier: string;
  parameters?: Record<string, any>;
}

export interface SimulationResult {
  simulation_id: string;
  investigation_id?: string;
  action: string;
  target_identifier: string;
  status: string;
  blast_radius: string;
  service_disruption: string;
  safety_assessment: string;
  rollback_plan: string;
  parameters?: Record<string, any>;
  simulated_at: string;
}

export const reviewClient = {
  /**
   * Lists pending human reviews requiring analyst adjudication
   * GET /api/reviews/pending
   */
  listPendingReviews: (): Promise<PendingReview[]> => {
    return request<PendingReview[]>({
      method: 'GET',
      url: '/api/reviews/pending',
    });
  },

  /**
   * Submits analyst approval, rejection, or modification on a review item
   * POST /api/reviews/{review_id}/decision
   */
  submitDecision: (reviewId: string, submission: ReviewSubmission): Promise<any> => {
    return request<any>({
      method: 'POST',
      url: `/api/reviews/${reviewId}/decision`,
      data: submission,
    });
  },

  /**
   * Simulates containment action computing blast radius, disruption, and rollback
   * POST /api/reviews/simulate
   */
  simulateAction: (
    actionOrPayload: string | SimulationRequest,
    targetIdentifierOrEntities?: string | string[]
  ): Promise<SimulationResult> => {
    let payload: Record<string, any>;
    if (typeof actionOrPayload === 'string') {
      const target = Array.isArray(targetIdentifierOrEntities)
        ? targetIdentifierOrEntities[0]
        : targetIdentifierOrEntities || '';
      payload = {
        action_type: actionOrPayload,
        target_identifier: target,
      };
    } else {
      payload = actionOrPayload;
    }

    return request<SimulationResult>({
      method: 'POST',
      url: '/api/reviews/simulate',
      data: payload,
    });
  },
};
